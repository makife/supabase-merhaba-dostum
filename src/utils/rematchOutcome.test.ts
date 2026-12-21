import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { enterRematchRoom, isCurrentRoomCountdown, incomingRematchAction, rematchAcceptAction, rematchRejectionNotice, rematchSendAction } from "./rematchOutcome";

describe("rematch yeni maç başlangıcı", () => {
  it("kabul eden ve gönderen yeni odayı yüklemeden maç ekranını açmaz", async () => {
    const steps: string[] = [];
    let release: () => void;
    const loaded = new Promise<void>((resolve) => { release = resolve; });
    const entry = enterRematchRoom("new-room", async () => { steps.push("clear"); }, async (id) => {
      steps.push(id);
      await loaded;
      return true;
    }, () => { steps.push("navigate"); });
    await Promise.resolve();
    assert.deepEqual(steps, ["clear", "new-room"]);
    release!();
    await entry;
    assert.deepEqual(steps, ["clear", "new-room", "navigate"]);
  });

  it("yeni oda yüklenemezse eski oda ile maç açılmaz", async () => {
    let navigated = false;
    await assert.rejects(enterRematchRoom("new-room", async () => {}, async () => false, () => { navigated = true; }));
    assert.equal(navigated, false);
  });

  it("önceki maçın geri sayımı yeni maçın süresini bitiremez", () => {
    const countdown = "2026-12-20T08:00:00Z";
    assert.equal(isCurrentRoomCountdown({ id: "old", status: "active", countdown_started_at: countdown }, "new", countdown), false);
    assert.equal(isCurrentRoomCountdown({ id: "new", status: "finished", countdown_started_at: countdown }, "new", countdown), false);
  });

  it("gecikmiş eski olay yeni odanın geri sayımını değiştiremez", () => {
    const room = { id: "new", status: "active", countdown_started_at: "2026-12-20T08:10:00Z" };
    assert.equal(isCurrentRoomCountdown(room, "new", "2026-12-20T08:00:00Z"), false);
    assert.equal(isCurrentRoomCountdown(room, "new", room.countdown_started_at), true);
  });

  it("doğru oda kodu ve ilk güncel geri sayım kabul edilir", () => {
    const room = { id: "new", room_code: "ABC123", status: "waiting" };
    assert.equal(isCurrentRoomCountdown(room, "ABC123", "2026-12-20T08:10:00Z"), true);
    assert.equal(isCurrentRoomCountdown(null, "new", "2026-12-20T08:10:00Z"), false);
    assert.equal(isCurrentRoomCountdown(room, "ABC123", "invalid"), false);
  });
});

describe("aynı anda gönderilen rematch istekleri", () => {
  it("rakip önce istek gönderdiyse yeni oda açılmaz, rakibin odasına girilir", () => {
    assert.deepEqual(
      rematchSendAction({ matched: true, room_id: "room-a", room_code: "AAA111", game_type: "timed", request_id: "req-a" }),
      { kind: "enter-room", roomId: "room-a", gameType: "timed", requestId: "req-a" },
    );
  });

  it("karşı istek yoksa kendi odasında yanıt beklenir", () => {
    assert.deepEqual(
      rematchSendAction({ matched: false, room_id: "room-b", room_code: "BBB222", game_type: "score", request_id: "req-b" }),
      { kind: "wait", roomId: "room-b", roomCode: "BBB222", requestId: "req-b" },
    );
  });

  it("rakip bizim isteğimizi önce kabul ettiyse kabul eden de aynı odaya girer", () => {
    assert.deepEqual(
      rematchAcceptAction({ status: "already_matched", room_id: "room-b", game_type: "timed", request_id: "req-b" }),
      { kind: "enter-room", roomId: "room-b", gameType: "timed", ownRequestId: "req-b" },
    );
  });

  it("oda bilgisi olmayan yanıtla odaya girilmez", () => {
    assert.deepEqual(rematchSendAction({ matched: true }), { kind: "error" });
    assert.deepEqual(rematchAcceptAction({ status: "accepted" }), { kind: "expired" });
    assert.deepEqual(rematchAcceptAction({ status: "room_missing" }), { kind: "room-missing" });
  });
});

describe("reklam izlerken gelen rematch isteği", () => {
  it("reklam izleyen oyuncuya istek gösterilmez, izlemeyene gösterilir", () => {
    assert.equal(incomingRematchAction(true), "dismiss");
    assert.equal(incomingRematchAction(false), "show");
  });

  it("rakip reklamdayken kapanan istek gönderene 'oyuncu ayrıldı' olarak bildirilir", () => {
    const now = Date.parse("2026-12-17T14:00:00Z");
    assert.equal(rematchRejectionNotice({ opt_out_until: "2026-12-17T14:04:00Z" }, now), "left");
  });

  it("rakip kendi eliyle reddettiyse 'reddedildi' bildirimi kalır", () => {
    const now = Date.parse("2026-12-17T14:00:00Z");
    assert.equal(rematchRejectionNotice(null, now), "declined");
    assert.equal(rematchRejectionNotice({ opt_out_until: "2026-12-17T13:59:00Z" }, now), "declined");
  });
});
