import { assertEquals } from "jsr:@std/assert@1";
import { pickSpeakers, unansweredMessages, type Bot, type ChatRow } from "./pick.ts";

const bot = (id: string, username: string): Bot => ({ id, username, avatar_url: null });
const bots = [bot("1", "Ceren"), bot("2", "ceren_Kaya"), bot("3", "49_öykü"), bot("4", "bahar"), bot("5", "Mert")];
const row = (username: string, message: string, ids: { user?: string; bot?: string } = {}): ChatRow =>
  ({ user_id: ids.user ?? null, bot_id: ids.bot ?? null, username, message, created_at: "" });
const base = { bots, roll: 0.9, shuffle: <T>(l: T[]) => l, isOnline: (id: string) => id === "5" };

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

Deno.test("cevap bekleyenler yalnız son bot mesajından sonraki oyuncu mesajlarıdır", () => {
  const rows = [row("iklim", "eski", { user: "u" }), row("bahar", "cevap", { bot: "4" }), row("kelimele", "resmi"), row("iklim", "yeni", { user: "u" })];
  assertEquals(unansweredMessages(rows).map((r) => r.message), ["yeni"]);
});
