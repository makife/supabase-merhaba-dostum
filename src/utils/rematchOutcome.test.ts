import { describe, expect, it } from "vitest";
import { rematchAcceptAction, rematchSendAction } from "./rematchOutcome";

describe("aynı anda gönderilen rematch istekleri", () => {
  it("rakip önce istek gönderdiyse yeni oda açılmaz, rakibin odasına girilir", () => {
    expect(
      rematchSendAction({ matched: true, room_id: "room-a", room_code: "AAA111", game_type: "timed", request_id: "req-a" }),
    ).toEqual({ kind: "enter-room", roomId: "room-a", gameType: "timed", requestId: "req-a" });
  });

  it("karşı istek yoksa kendi odasında yanıt beklenir", () => {
    expect(
      rematchSendAction({ matched: false, room_id: "room-b", room_code: "BBB222", game_type: "score", request_id: "req-b" }),
    ).toEqual({ kind: "wait", roomId: "room-b", roomCode: "BBB222", requestId: "req-b" });
  });

  it("rakip bizim isteğimizi önce kabul ettiyse kabul eden de aynı odaya girer", () => {
    expect(
      rematchAcceptAction({ status: "already_matched", room_id: "room-b", game_type: "timed", request_id: "req-b" }),
    ).toEqual({ kind: "enter-room", roomId: "room-b", gameType: "timed", ownRequestId: "req-b" });
  });

  it("oda bilgisi olmayan yanıtla odaya girilmez", () => {
    expect(rematchSendAction({ matched: true })).toEqual({ kind: "error" });
    expect(rematchAcceptAction({ status: "accepted" })).toEqual({ kind: "expired" });
    expect(rematchAcceptAction({ status: "room_missing" })).toEqual({ kind: "room-missing" });
  });
});
