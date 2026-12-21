// src/utils/botBehavior.ts içindeki botPresence ile aynı hesap: sohbete yazan oyuncu
// sıralamada ve mini pencerede de çevrimiçi görünmeli. Orası değişirse burası da değişir.
const ONLINE_WINDOW_MS = 3 * 60 * 1000;
const BOT_ONLINE_PERCENT = 22;

export const hashText = (text: string): number => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

export const botPresence = (id: string, nowMs: number): "offline" | "online" | "playing" => {
  const offset = hashText(`${id}:offset`) % ONLINE_WINDOW_MS;
  const window = Math.floor((nowMs + offset) / ONLINE_WINDOW_MS);
  const roll = hashText(`presence:${window}:${id}:state`) % 100;
  return roll < 8 ? "playing" : roll < BOT_ONLINE_PERCENT ? "online" : "offline";
};

/** Konuşma boyunca (yaklaşık 2 dakika) çevrimiçi kalacak oyuncular. */
export const staysOnline = (id: string, nowMs: number): boolean =>
  botPresence(id, nowMs) === "online" && botPresence(id, nowMs + 110_000) === "online";
