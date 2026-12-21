export type Bot = { id: string; username: string; avatar_url: string | null };
export type ChatRow = { id?: string; user_id: string | null; bot_id: string | null; username: string; message: string; created_at: string };

const lower = (text: string) => text.toLocaleLowerCase("tr");
const words = (text: string): string[] => lower(text).split(/[^a-zçğıöşü]+/).filter((w) => w.length >= 3);

const namedBots = (message: string, bots: Bot[]): Bot[] => {
  const called = new Set(words(message));
  return bots.filter((b) => words(b.username).some((w) => called.has(w)));
};

/**
 * Henüz karşılık almamış oyuncu mesajları (son 6 dakika). Birine adıyla seslenildiyse yalnız o kişinin
 * sonraki mesajı cevap sayılır: önceden hazırlanmış başka bir mesajın araya düşmesi soruyu kapatmaz.
 */
export const unansweredMessages = (rows: ChatRow[], bots: Bot[], nowMs: number): ChatRow[] =>
  rows.filter((row, index) => {
    if (!row.user_id || Date.parse(row.created_at) < nowMs - 6 * 60 * 1000) return false;
    const named = new Set(namedBots(row.message, bots).map((b) => b.id));
    return !rows.slice(index + 1).some((later) => later.bot_id && (named.size === 0 || named.has(later.bot_id)));
  });

/**
 * Yalnız çevrimiçi kişiler: önce adıyla seslenilen, sonra az önce konuşanlar.
 * Adıyla çağrılan herkes çevrimdışıysa başka biri onun yerine cevap vermez.
 */
export const pickSpeakers = (input: {
  mode: "idle" | "reply";
  bots: Bot[];
  rows: ChatRow[];
  isOnline: (id: string) => boolean;
  roll: number;
  nowMs: number;
  shuffle: <T>(list: T[]) => T[];
}): Bot[] => {
  const { mode, bots, rows, isOnline, roll, nowMs, shuffle } = input;
  const recentIds = rows.slice(-10).map((r) => r.bot_id).filter(Boolean).reverse() as string[];
  const hourIds = new Set(rows.map((r) => r.bot_id).filter(Boolean));
  const waiting = mode === "reply" ? unansweredMessages(rows, bots, nowMs) : [];
  const nameMatches = [...new Set(waiting.flatMap((r) => namedBots(r.message, bots)))];
  const onlineMatches = nameMatches.filter((b) => isOnline(b.id));
  if (nameMatches.length > 0 && onlineMatches.length === 0) return [];
  const addressed = onlineMatches.filter((b) => hourIds.has(b.id));
  if (addressed.length === 0 && onlineMatches.length > 0) {
    addressed.push(onlineMatches[0]);
  }
  const recent = [...new Set(recentIds)].map((id) => bots.find((b) => b.id === id && isOnline(id))).filter(Boolean) as Bot[];
  const others = shuffle(bots.filter((b) => isOnline(b.id)));
  const ordered = [...new Set([...addressed, ...recent, ...others])];
  const wanted = mode === "reply"
    ? (addressed.length > 0 ? Math.min(addressed.length, 2) : 1 + Math.floor(roll * 2))
    : 2 + Math.floor(roll * 2);
  return ordered.slice(0, wanted);
};
