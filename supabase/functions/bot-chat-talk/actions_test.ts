import { assertEquals } from "jsr:@std/assert@1";
import { gameAction, latestRequests, actionText } from "./actions.ts";
import type { ChatRow } from "./pick.ts";

Deno.test("adıyla davet ve oda açma istekleri gerçek davet seçer", () => {
  for (const text of ["çınar_52 davet gönder", "davet gönderde oynayalım", "bana davet at", "tamam aç kodu gönder", "özel oda açalım"] ) {
    assertEquals(gameAction(text), { action: "invite", code: null });
  }
});
Deno.test("oda kodu büyük küçük harfte katılım seçer", () => {
  for (const text of ["çınar_52 abc123 gel", "mehmet oda kodu ABC123", "davet kodu ABC123", "ABC123", "oda kodu abcdef", "ABCDEF"]) {
    assertEquals(gameAction(text), { action: "join", code: text.includes("abcdef") || text === "ABCDEF" ? "ABCDEF" : "ABC123" });
  }
});
Deno.test("normal konuşma ve vazgeçme işlem başlatmaz", () => {
  for (const text of ["oyun oynayalım mı", "çınar nasılsın", "davet gönderme", "ABC123 girme", "odayı açma", "kodunu gönder"]) assertEquals(gameAction(text), null);
});
Deno.test("aynı oyuncunun eski isteği yeni mesajın önüne geçmez", () => {
  const row = (user_id: string, message: string): ChatRow => ({ user_id, message, username: user_id, bot_id: null, created_at: "" });
  assertEquals(latestRequests([row("a", "davet gönder"), row("b", "ABC123"), row("a", "iptal")]).map((r) => r.message), ["ABC123", "iptal"]);
});
Deno.test("başarısız işlem başarı iddiası üretmez", () => {
  assertEquals(actionText("room_full", "iklim"), "iklim odada başka biri var boş bir oda açalım");
  assertEquals(actionText("joined", "iklim"), "iklim odana girdim hazırım sen de hazır ol");
});