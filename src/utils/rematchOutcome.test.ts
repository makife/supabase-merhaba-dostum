import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { rematchAcceptAction, rematchSendAction } from "./rematchOutcome";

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
