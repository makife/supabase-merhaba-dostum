import type {} from "../_shared/ai-gateway/models.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { streamResponse } from "npm:@lovable.dev/ai-gateway@0.3.8";
import { z } from "npm:zod@3";
import { personaFor } from "./personas.ts";
import { staysOnline } from "./presence.ts";

type Bot = { id: string; username: string; avatar_url: string | null };
type Line = { speaker: string; text: string };

const MAX_POST_WINDOW_MS = 100_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const shuffle = <T>(list: T[]): T[] => list.map((v) => [Math.random(), v] as const).sort((a, b) => a[0] - b[0]).map((p) => p[1]);

const RULES = `Türkçe bir mobil kelime oyununun (kelimele) genel sohbet odasındaki oyuncuların mesajlarını yazıyorsun.
Amaç: oyun arasında telefondan yazışan sıradan insanların doğal, hayatın içinden muhabbeti. Senaryo ya da tanıtım metni gibi durmamalı.

Nasıl yazılır:
- Mesajlar kısa: çoğu 2-12 kelime, en fazla 140 karakter. Bazen tek kelime ("aynen", "yok ya", "hadi ya").
- Herkes kendi kişiliğine ve yazım tarzına sadık kalır; kimlik bilgilerini tek tek saymaz, yeri gelince laf arasında geçer.
- Konular günün saatine uyar: iş/okul çıkışı, yorgunluk, yemek, çay-kahve, trafik, hava, uykusuzluk, dizi, halı saha, hafta sonu planı; arada oyun (az önceki maç, kaçan uzun kelime, rank, joker, turnuva, şans çarkı).
- Gerçek sohbet gibi: laf yarım kalabilir, biri konuyu değiştirebilir, biri geç cevap verir. Her mesaj soru-cevap olmak zorunda değil; vedalaşmayla bitmek zorunda değil.
- Geçmiş mesajlarda konuşulanı tekrar etme; aynı kişinin önceden söylediğiyle çelişme. Son mesajlar bir oyuncuya aitse ve uygunsa ona adıyla, doğal biçimde karşılık ver; soruları cevapsız bırakma.
- Kimse kendini tanıtarak girmez ("Merhaba ben X, 25 yaşındayım" yok). Selam bile şart değil.

Yasaklar:
- Yazanların sıradan oyuncular dışında bir şey olduğunu ima eden hiçbir söz yok. Biri bunu sorarsa gülüp geçilir, konu değişir.
- Doğrulanabilir güncel olay uydurma: maç skoru, haber, deprem, ünlülerle ilgili iddia, fiyat/kur rakamı yok.
- Siyaset, din, küfür, hakaret, cinsellik, flört, kumar, sağlık/hukuk/para tavsiyesi yok.
- Telefon, adres, sosyal medya hesabı, link yok; kimseyi oyun dışına çağırma, kimseden kişisel bilgi isteme.
- Oyun hakkında yalnızca şu bilgiler doğru: maçlar 120 saniye; modlar rastgele rakip, turnuva, yapay zekâ, özel oda; jokerler Değiştir, Fısılda, Sen Yaz; uzun kelime daha çok puan; rank yalnız rastgele maçtan gelir (galibiyet +50, mağlubiyet -30); günlük mini oyunlar: Kelime Puzzle, Harf Koşusu, Refleks, Kelime Hafıza, Karma. Bunların dışında özellik, ödül ya da kampanya uydurma.`;

const SCHEMA = {
  type: "object",
  properties: {
    messages: {
      type: "array",
      items: {
        type: "object",
        properties: { speaker: { type: "string" }, text: { type: "string" } },
        required: ["speaker", "text"],
        additionalProperties: false,
      },
    },
  },
  required: ["messages"],
  additionalProperties: false,
} as const;

const clean = (text: string): string =>
  text.replace(/https?:\/\/\S+|www\.\S+/gi, "").replace(/\s+/g, " ").trim().slice(0, 160);
const REVEALING = /yapay zek[aâ]|dil modeli|asistan[ıi]y[ıi]m|bir bot(um|uz)/i;

async function writeConversation(mode: "idle" | "reply", bots: Bot[], history: string): Promise<Line[]> {
  const now = new Intl.DateTimeFormat("tr-TR", {
    timeZone: "Europe/Istanbul", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit",
  }).format(new Date());
  const count = mode === "reply" ? "1 ile 3 arası" : "3 ile 6 arası";
  const task = mode === "reply"
    ? "Sohbette az önce bir oyuncu yazdı. Aşağıdaki kişiler ona doğal biçimde karşılık versin; gerekirse kendi aralarında bir iki laf etsinler."
    : "Sohbet bir süredir sessiz. Aşağıdaki kişilerden biri gündelik bir lafla söze girsin, diğerleri katılsın.";
  const stream = await streamResponse({
    model: "openai/gpt-6-astra",
    instructions: RULES,
    input: [{
      role: "user",
      content: `Şu an: ${now} (Türkiye saati).\n\nKonuşacak kişiler (speaker alanına adı aynen yaz):\n${bots.map((b) => personaFor(b.id, b.username)).join("\n")}\n\nSon bir saatteki sohbet (en yeni en altta):\n${history || "(sohbet boş)"}\n\nGörev: ${task} Toplam ${count} mesaj yaz. Sonucu JSON olarak ver.`,
    }],
    text: { format: { type: "json_schema", name: "sohbet", schema: SCHEMA, strict: true } },
  });
  let raw = "";
  for await (const event of stream) {
    if (event.type === "response.output_text.delta") raw += event.delta;
  }
  const parsed = z.object({ messages: z.array(z.object({ speaker: z.string(), text: z.string() })) }).safeParse(JSON.parse(raw));
  if (!parsed.success) return [];
  const names = new Set(bots.map((b) => b.username));
  return parsed.data.messages
    .map((m) => ({ speaker: m.speaker.trim(), text: clean(m.text) }))
    .filter((m) => names.has(m.speaker) && m.text.length > 0 && !REVEALING.test(m.text))
    .slice(0, mode === "reply" ? 3 : 6);
}

Deno.serve(async (req) => {
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
  if (req.method === "OPTIONS") return reply({});
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!key) return reply({ error: "Server not configured" }, 503);
  const client = createClient(Deno.env.get("SUPABASE_URL")!, key);
  if (req.headers.get("Authorization") !== `Bearer ${key}`) {
    const ticket = req.headers.get("X-Scheduler-Ticket");
    if (!ticket || !z.string().uuid().safeParse(ticket).success) return reply({ error: "Unauthorized" }, 401);
    const { data, error } = await client.rpc("consume_bot_push_ticket", { ticket });
    if (error || data !== true) return reply({ error: "Unauthorized" }, 401);
  }
  const parsed = z.object({ mode: z.enum(["idle", "reply"]), dryRun: z.boolean().optional() }).strict()
    .safeParse(await req.json().catch(() => null));
  if (!parsed.success) return reply({ error: "Invalid request" }, 400);
  const { mode, dryRun } = parsed.data;

  try {
    const startedAt = new Date();
    const [{ data: allBots, error: botError }, { data: recent, error: chatError }] = await Promise.all([
      client.from("leaderboard_bots").select("id, username, avatar_url"),
      client.from("global_chat").select("user_id, bot_id, username, message, created_at")
        .gte("created_at", new Date(startedAt.getTime() - 60 * 60 * 1000).toISOString())
        .order("created_at", { ascending: false }).limit(30),
    ]);
    if (botError || chatError) throw botError || chatError;
    const rows = (recent || []).reverse();
    // Son konuşanlar yeniden çevrimiçiyse söze devam edebilir; kalanlar rastgele seçilir.
    const online = shuffle(((allBots || []) as Bot[]).filter((b) => staysOnline(b.id, startedAt.getTime())));
    const recentIds = new Set(rows.slice(-8).map((r) => r.bot_id).filter(Boolean));
    const ordered = [...online.filter((b) => recentIds.has(b.id)), ...online.filter((b) => !recentIds.has(b.id))];
    const wanted = mode === "reply" ? 1 + Math.floor(Math.random() * 2) : 2 + Math.floor(Math.random() * 2);
    const bots = ordered.slice(0, wanted);
    if (bots.length === 0) return reply({ success: true, posted: 0, reason: "nobody-online" });

    const history = rows.map((r) => `${r.username}: ${String(r.message).slice(0, 200)}`).join("\n");
    const lines = await writeConversation(mode, bots, history);
    if (dryRun) return reply({ success: true, dryRun: true, speakers: bots.map((b) => b.username), lines });

    const post = async () => {
      let posted = 0;
      let waited = 0;
      for (const line of lines) {
        // Yazma süresi: okuma payı + mesaj uzunluğu + biraz dağınıklık.
        const delay = (posted === 0 ? 2000 : 6000) + line.text.length * 110 + Math.random() * 9000;
        if (waited + delay > MAX_POST_WINDOW_MS) break;
        await sleep(delay);
        waited += delay;
        // Araya gerçek bir oyuncu girdiyse hazır metin bağlamını yitirir; kalanı atılır.
        // Oyuncuya verilen karşılık ise yarıda kesilmez: peş peşe yazan oyuncu cevapsız kalmasın.
        if (mode === "idle") {
          const { count } = await client.from("global_chat").select("id", { count: "exact", head: true })
            .not("user_id", "is", null).gt("created_at", startedAt.toISOString());
          if (count && count > 0) break;
        }
        const bot = bots.find((b) => b.username === line.speaker)!;
        const { error } = await client.from("global_chat").insert({
          user_id: null, bot_id: bot.id, username: bot.username, avatar_url: bot.avatar_url, message: line.text,
        });
        if (error) { console.error("Bot chat insert failed", error.message); break; }
        posted++;
      }
      await client.from("bot_chat_sessions").update({ message_count: posted })
        .gte("started_at", new Date(startedAt.getTime() - 60_000).toISOString()).eq("message_count", 0);
    };
    // deno-lint-ignore no-explicit-any
    const runtime = (globalThis as any).EdgeRuntime;
    if (runtime?.waitUntil) runtime.waitUntil(post()); else await post();
    return reply({ success: true, queued: lines.length });
  } catch (error) {
    console.error("Bot chat failed", error);
    return reply({ error: "Chat failed" }, 500);
  }
});
