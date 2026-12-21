import { assertEquals } from "jsr:@std/assert@1";
import { pickSpeakers, unansweredMessages, type Bot, type ChatRow } from "./pick.ts";

const bot = (id: string, username: string): Bot => ({ id, username, avatar_url: null });
const bots = [bot("1", "Ceren"), bot("2", "ceren_Kaya"), bot("3", "49_öykü"), bot("4", "bahar"), bot("5", "Mert")];
const row = (username: string, message: string, ids: { user?: string; bot?: string } = {}): ChatRow =>
  ({ user_id: ids.user ?? null, bot_id: ids.bot ?? null, username, message, created_at: new Date(NOW - 60_000).toISOString() });
const NOW = Date.parse("2026-12-21T11:00:00Z");
const base = { bots, nowMs: NOW, roll: 0.9, shuffle: <T>(l: T[]) => l, isOnline: (id: string) => id === "5" };

Deno.test("adıyla seslenilen kişi çevrimdışı görünse de cevap verir", () => {
  const rows = [row("Ceren", "selam", { bot: "1" }), row("iklim", "ceren nasılsın", { user: "u" })];
  assertEquals(pickSpeakers({ ...base, mode: "reply", rows }).map((b) => b.username), ["Ceren"]);
});

Deno.test("sohbette olmayan ada seslenilirse o adı taşıyan biri cevap verir", () => {
  const rows = [row("iklim", "Öykü burada mı", { user: "u" })];
  assertEquals(pickSpeakers({ ...base, mode: "reply", rows }).map((b) => b.username), ["49_öykü"]);
});

Deno.test("isim geçmeyen mesaja az önce konuşanlar karşılık verir, yeni kişiler değil", () => {
  const rows = [row("bahar", "mutfak bırakmıyor", { bot: "4" }), row("iklim", "herkes acıkmış", { user: "u" })];
  assertEquals(pickSpeakers({ ...base, mode: "reply", rows }).map((b) => b.username), ["bahar", "Mert"]);
});

Deno.test("cevap bekleyenler: genel söze herhangi bir karşılık yeter, eski mesajlar sayılmaz", () => {
  const rows = [row("iklim", "eski", { user: "u" }), row("bahar", "cevap", { bot: "4" }), row("kelimele", "resmi"), row("iklim", "yeni", { user: "u" })];
  assertEquals(unansweredMessages(rows, bots, NOW).map((r) => r.message), ["yeni"]);
  assertEquals(unansweredMessages(rows, bots, NOW + 6 * 60_000).length, 0);
});

Deno.test("adıyla sorulan soru, araya başka biri yazsa da o kişi cevaplayana kadar bekler", () => {
  const asked = [row("iklim", "ceren nasılsın", { user: "u" }), row("Mert", "niye doymuyom ya", { bot: "5" })];
  assertEquals(unansweredMessages(asked, bots, NOW).map((r) => r.message), ["ceren nasılsın"]);
  assertEquals(pickSpeakers({ ...base, mode: "reply", rows: [row("Ceren", "selam", { bot: "1" }), ...asked] })[0].username, "Ceren");
  assertEquals(unansweredMessages([...asked, row("Ceren", "iyiyim", { bot: "1" })], bots, NOW).length, 0);
});
