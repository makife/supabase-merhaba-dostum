import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { globalChatCutoff, visibleGlobalChatMessages } from "./globalChatHistory";

const now = Date.parse("2026-12-18T20:45:00Z");
const message = (id: string, age: number) => ({ id, created_at: new Date(now - age).toISOString() });

describe("genel sohbet geçmişi", () => {
  it("son bir saati gösterir, daha eski mesajları gizler", () => {
    assert.equal(globalChatCutoff(now), "2026-12-18T19:45:00.000Z");
    assert.deepEqual(visibleGlobalChatMessages([message("old", 3600001), message("edge", 3600000), message("new", 0)], now).map(m => m.id), ["edge", "new"]);
  });
  it("ilk yükleme ve yeni mesajlarla yalnızca en yeni 100 mesajı tutar", () => {
    const items = Array.from({ length: 105 }, (_, i) => message(String(i), (105 - i) * 1000));
    const visible = visibleGlobalChatMessages(items.reverse(), now);
    assert.equal(visible.length, 100);
    assert.equal(visible[0].id, "5");
    assert.equal(visible[99].id, "104");
    const updated = visibleGlobalChatMessages([...visible, message("live", 0)], now);
    assert.equal(updated.length, 100);
    assert.equal(updated[0].id, "6");
    assert.equal(updated[99].id, "live");
  });
  it("sohbet açıkken süresi dolan mesajları çıkarır, tekrar girişte yakın geçmişi korur", () => {
    const items = [message("expiring", 3599999), message("recent", 1000)];
    assert.deepEqual(visibleGlobalChatMessages(items, now), items);
    assert.deepEqual(visibleGlobalChatMessages(items, now + 2).map(m => m.id), ["recent"]);
    assert.deepEqual(visibleGlobalChatMessages(items, now + 60000).map(m => m.id), ["recent"]);
  });
});
describe("sohbet yazarı", () => {
  it("hazır oyuncu mesajında yazar kimliği olarak bot_id kullanılır, gerçek oyuncu ve resmî yardımcı değişmez", async () => {
    const { withChatAuthor } = await import("./globalChatHistory");
    assert.equal(withChatAuthor({ user_id: null, bot_id: "b07b07b0-1" }).user_id, "b07b07b0-1");
    const real = { user_id: "u1", bot_id: null };
    assert.equal(withChatAuthor(real), real);
    assert.equal(withChatAuthor({ user_id: null, bot_id: null }).user_id, null);
  });
});
