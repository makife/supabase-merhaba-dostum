// Sunucunun rematch yanıtını tek bir karara çevirir. Hangi odaya girileceğini
// her zaman sunucu söyler; böylece iki oyuncu aynı odayı ve aynı ızgarayı görür.
export type RematchGameType = "timed" | "score";

// The shared GameContext outlives GamePage. Hydrate the new room before mounting
// the new page, otherwise its first effects can consume the previous match.
export async function enterRematchRoom(
  roomId: string,
  clearLastRoom: () => Promise<void>,
  joinRoom: (roomId: string) => Promise<boolean>,
  navigate: () => void,
): Promise<void> {
  await clearLastRoom();
  if (!await joinRoom(roomId)) throw new Error("Yeni maç odasına bağlanılamadı");
  navigate();
}

export function isCurrentRoomCountdown(
  room: { id: string; room_code?: string | null; status: string; countdown_started_at?: string | null } | null,
  target: string | null,
  countdown: string,
): boolean {
  if (!room || (room.status !== "waiting" && room.status !== "active")) return false;
  if (target && room.id !== target && room.room_code !== target) return false;
  const timestamp = Date.parse(countdown);
  if (!Number.isFinite(timestamp)) return false;
  return !room.countdown_started_at || Date.parse(room.countdown_started_at) === timestamp;
}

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

// Reklam izleyen oyuncuya rematch penceresi gösterilmez; istek hemen kapatılır.
export function incomingRematchAction(adBusy: boolean): "show" | "dismiss" {
  return adBusy ? "dismiss" : "show";
}

// Reddedilen isteğin sahibine ne söyleneceği: rakip reklam izliyor ya da maçtan
// çıktıysa (geçerli opt-out) "oyuncu ayrıldı", kendi eliyle reddettiyse "reddedildi".
export function rematchRejectionNotice(
  optOut: { opt_out_until?: string | null } | null | undefined,
  nowMs: number,
): "left" | "declined" {
  const until = optOut?.opt_out_until ? new Date(optOut.opt_out_until).getTime() : NaN;
  return Number.isFinite(until) && until > nowMs ? "left" : "declined";
}
