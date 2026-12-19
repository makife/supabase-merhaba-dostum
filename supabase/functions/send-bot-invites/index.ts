import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';

Deno.serve(async (req) => {
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
  if (req.method === 'OPTIONS') return reply({});
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!key) return reply({ error: 'Server not configured' }, 503);
  const client = createClient(Deno.env.get('SUPABASE_URL')!, key);
  const internal = req.headers.get('Authorization') === `Bearer ${key}`;
  if (!internal) {
    const ticket = req.headers.get('X-Scheduler-Ticket');
    if (!ticket || !z.string().uuid().safeParse(ticket).success) return reply({ error: 'Unauthorized' }, 401);
    const { data, error } = await client.rpc('consume_bot_push_ticket', { ticket });
    if (error || data !== true) return reply({ error: 'Unauthorized' }, 401);
  }
  const parsed = z.object({ dryRun: z.boolean().optional() }).strict().safeParse(await req.json().catch(() => null));
  if (!parsed.success) return reply({ error: 'Invalid request' }, 400);
  if (parsed.data.dryRun) return reply({ success: true, dryRun: true });
  try {
    const { data: invites, error } = await client.rpc('prepare_bot_push_invites');
    if (error) throw error;
    let queued = 0, failed = 0;
    for (const invite of invites || []) {
      const { data, error: pushError } = await client.functions.invoke('send-push-notification', {
        body: { receiverId: invite.receiver_id, title: '🎮 Oyun Daveti',
          body: `${invite.bot_name} seni oyuna davet etti!`, skipIfOnline: true,
          data: { type: 'bot_game_invite', notificationId: invite.notification_id } },
      });
      if (pushError || data?.success === false) {
        failed++;
        console.error('Bot invite push failed', invite.notification_id, pushError?.message || data?.errorCode);
      } else queued++;
    }
    return reply({ success: true, queued, failed });
  } catch (error) {
    console.error('Bot invite dispatch failed', error);
    return reply({ error: 'Dispatch failed' }, 500);
  }
});
