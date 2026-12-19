CREATE TABLE public.bot_push_invites (user_id uuid NOT NULL, invite_date date NOT NULL, bot_id uuid NOT NULL, notification_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,invite_date));
GRANT ALL ON public.bot_push_invites TO service_role;
ALTER TABLE public.bot_push_invites ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.bot_push_tickets (ticket_hash text PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.bot_push_tickets TO service_role;
ALTER TABLE public.bot_push_tickets ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.consume_bot_push_ticket(ticket text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE ok boolean; BEGIN DELETE FROM public.bot_push_tickets WHERE ticket_hash=encode(extensions.digest(ticket,'sha256'),'hex') AND created_at>now()-interval '2 minutes' RETURNING true INTO ok; RETURN coalesce(ok,false); END; $$;
REVOKE ALL ON FUNCTION public.consume_bot_push_ticket(text) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.consume_bot_push_ticket(text) TO service_role;
CREATE FUNCTION public.prepare_bot_push_invites(p_now timestamptz DEFAULT now()) RETURNS TABLE(receiver_id uuid,bot_name text,bot_id uuid,notification_id uuid) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE local_now timestamp := p_now AT TIME ZONE 'Europe/Istanbul'; d date := local_now::date; r record; b record; n uuid; inserted_count integer;
BEGIN
IF extract(hour FROM local_now)<9 OR extract(hour FROM local_now)>=22 THEN RETURN; END IF;
FOR r IN SELECT p.id FROM public.profiles p WHERE p.accepts_game_invites=true AND nullif(trim(p.push_token),'') IS NOT NULL AND (p.banned_until IS NULL OR p.banned_until<p_now) AND p.last_seen<p_now-interval '30 minutes' AND p.last_seen>p_now-interval '7 days' AND NOT EXISTS(SELECT 1 FROM public.user_presence u WHERE u.user_id=p.id AND u.is_online=true AND u.last_seen>(p_now-interval '2 minutes') AT TIME ZONE 'UTC') AND (('x'||substr(md5(p.id::text||d::text||':chance'),1,8))::bit(32)::bigint %100)<15 AND 9+(('x'||substr(md5(p.id::text||d::text||':hour'),1,8))::bit(32)::bigint %13)=extract(hour FROM local_now) AND NOT EXISTS(SELECT 1 FROM public.bot_push_invites i WHERE i.user_id=p.id AND i.invite_date=d) ORDER BY p.id LIMIT 100
LOOP
SELECT l.id,l.username INTO b FROM public.leaderboard_bots l ORDER BY md5(l.id::text||r.id::text||d::text) LIMIT 1;
IF b.id IS NULL THEN CONTINUE; END IF;
n:=gen_random_uuid();
INSERT INTO public.bot_push_invites(user_id,invite_date,bot_id,notification_id,created_at,updated_at) VALUES(r.id,d,b.id,n,p_now,p_now) ON CONFLICT DO NOTHING;
GET DIAGNOSTICS inserted_count=ROW_COUNT; IF inserted_count=0 THEN CONTINUE; END IF;
INSERT INTO public.notifications(id,user_id,type,message,related_id,is_read,created_at) VALUES(n,r.id,'room_invite',b.username||' seni oyuna davet ediyor!','bot:'||b.id::text,false,p_now);
receiver_id:=r.id; bot_name:=b.username; bot_id:=b.id; notification_id:=n; RETURN NEXT;
END LOOP;
END; $$;
REVOKE ALL ON FUNCTION public.prepare_bot_push_invites(timestamptz) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.prepare_bot_push_invites(timestamptz) TO service_role;
CREATE FUNCTION public.dispatch_bot_push_invites() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE ticket text := gen_random_uuid()::text; BEGIN IF extract(hour FROM now() AT TIME ZONE 'Europe/Istanbul') NOT BETWEEN 9 AND 21 THEN RETURN; END IF; DELETE FROM public.bot_push_tickets WHERE created_at<now()-interval '5 minutes'; INSERT INTO public.bot_push_tickets(ticket_hash) VALUES(encode(extensions.digest(ticket,'sha256'),'hex')); PERFORM net.http_post(url:='https://nnlvtqmuwmrqfinsgvwc.supabase.co/functions/v1/send-bot-invites',headers:=jsonb_build_object('Content-Type','application/json','X-Scheduler-Ticket',ticket),body:='{}'::jsonb); END; $$;
REVOKE ALL ON FUNCTION public.dispatch_bot_push_invites() FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.dispatch_bot_push_invites() TO service_role;