/** Sıralamadaki hazır oyuncuların davranış kuralları (saf fonksiyonlar; ayarlar tek yerde). */
export const BOT_ID_PREFIX = "b07b07b0-";
export const BOT_INVITE_ACCEPT_CHANCE = 0.65;
export const BOT_INVITE_MIN_DELAY_MS = 4000;
export const BOT_INVITE_MAX_DELAY_MS = 13000;
export const BOT_READY_MIN_DELAY_MS = 2000;
export const BOT_READY_MAX_DELAY_MS = 5000;
/** Bir oyuncuya iki bot daveti arasında en az bu kadar süre geçer. */
export const BOT_OUTGOING_INVITE_GAP_MS = 6 * 60 * 60 * 1000;
export const BOT_OUTGOING_INVITE_CHANCE = 0.3;
export const BOT_ONLINE_PERCENT = 22;
const ONLINE_WINDOW_MS = 10 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

export const isLeaderboardBotId = (id: string | null | undefined): boolean =>
  typeof id === "string" && id.startsWith(BOT_ID_PREFIX);

export const hashText = (text: string): number => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

const clampRoll = (roll: number) => Math.min(Math.max(roll, 0), 0.999999);

export const botInviteDecision = (roll: number): "accept" | "reject" =>
  clampRoll(roll) < BOT_INVITE_ACCEPT_CHANCE ? "accept" : "reject";

export const botInviteDelayMs = (roll: number): number =>
  Math.round(BOT_INVITE_MIN_DELAY_MS + clampRoll(roll) * (BOT_INVITE_MAX_DELAY_MS - BOT_INVITE_MIN_DELAY_MS));

export const botReadyDelayMs = (roll: number): number =>
  Math.round(BOT_READY_MIN_DELAY_MS + clampRoll(roll) * (BOT_READY_MAX_DELAY_MS - BOT_READY_MIN_DELAY_MS));

export const shouldBotSendInvite = (input: {
  nowMs: number;
  lastInviteAtMs: number | null;
  roll: number;
  acceptsInvites: boolean;
  busy: boolean;
}): boolean => {
  if (!input.acceptsInvites || input.busy) return false;
  if (input.lastInviteAtMs !== null && input.nowMs - input.lastInviteAtMs < BOT_OUTGOING_INVITE_GAP_MS) return false;
  return clampRoll(input.roll) < BOT_OUTGOING_INVITE_CHANCE;
};

/** 10 dakikalık dilimlerde sabit kalan çevrimiçi durumu; herkes aynı anda aynı sonucu görür. */
export const isBotOnline = (id: string, nowMs: number): boolean =>
  hashText(`${id}:${Math.floor(nowMs / ONLINE_WINDOW_MS)}`) % 100 < BOT_ONLINE_PERCENT;

export const botLastSeenIso = (id: string, nowMs: number): string => {
  if (isBotOnline(id, nowMs)) return new Date(nowMs).toISOString();
  const hour = Math.floor(nowMs / HOUR_MS);
  const minutesAgo = 12 + (hashText(`${id}:seen:${hour}`) % 600);
  return new Date(hour * HOUR_MS - minutesAgo * 60 * 1000).toISOString();
};
