// Sunucunun rematch yanıtını tek bir karara çevirir. Hangi odaya girileceğini
// her zaman sunucu söyler; böylece iki oyuncu aynı odayı ve aynı ızgarayı görür.
export type RematchGameType = "timed" | "score";

export type RematchSendAction =
  | { kind: "enter-room"; roomId: string; gameType: RematchGameType; requestId: string | null }
  | { kind: "wait"; roomId: string; roomCode: string; requestId: string }
  | { kind: "error" };

export type RematchAcceptAction =
  | { kind: "enter-room"; roomId: string; gameType: RematchGameType; ownRequestId: string | null }
  | { kind: "expired" }
  | { kind: "room-missing" };

const isText = (value: unknown): value is string => typeof value === "string" && value.length > 0;
const toGameType = (value: unknown): RematchGameType => (value === "score" ? "score" : "timed");

export function rematchSendAction(result: unknown): RematchSendAction {
  const row = (result ?? {}) as Record<string, unknown>;
  if (!isText(row.room_id)) return { kind: "error" };

  if (row.matched === true) {
    return {
      kind: "enter-room",
      roomId: row.room_id,
      gameType: toGameType(row.game_type),
      requestId: isText(row.request_id) ? row.request_id : null,
    };
  }

  if (!isText(row.request_id) || !isText(row.room_code)) return { kind: "error" };
  return { kind: "wait", roomId: row.room_id, roomCode: row.room_code, requestId: row.request_id };
}

export function rematchAcceptAction(result: unknown): RematchAcceptAction {
  const row = (result ?? {}) as Record<string, unknown>;
  const entersRoom = row.status === "accepted" || row.status === "already_matched";

  if (entersRoom && isText(row.room_id)) {
    return {
      kind: "enter-room",
      roomId: row.room_id,
      gameType: toGameType(row.game_type),
      // Rakip bizim isteğimizi önce kabul ettiyse girilen oda bizim odamızdır.
      ownRequestId: row.status === "already_matched" && isText(row.request_id) ? row.request_id : null,
    };
  }

  return row.status === "room_missing" ? { kind: "room-missing" } : { kind: "expired" };
}
