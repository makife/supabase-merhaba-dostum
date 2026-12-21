export type Bot = { id: string; username: string; avatar_url: string | null };
export type ChatRow = { user_id: string | null; bot_id: string | null; username: string; message: string; created_at: string };

const lower = (text: string) => text.toLocaleLowerCase("tr");
const words = (text: string): string[] => lower(text).split(/[^a-zçğıöşü]+/).filter((w) => w.length >= 3);

/** Son hazır oyuncu mesajından sonra yazılmış, henüz karşılık almamış oyuncu mesajları. */
export const unansweredMessages = (rows: ChatRow[]): ChatRow[] => {
  let lastBot = -1;
  rows.forEach((row, index) => { if (row.bot_id) lastBot = index; });
  return rows.slice(lastBot + 1).filter((row) => row.user_id);
};

/**
 * Kimin konuşacağı: önce adıyla seslenilen kişi (çevrimiçi görünmese de cevap verir),
 * sonra az önce sohbette olanlar, en son o an çevrimiçi olan başkaları.
 */
export const pickSpeakers = (input: {
  mode: "idle" | "reply";
  bots: Bot[];
  rows: ChatRow[];
  isOnline: (id: string) => boolean;
  roll: number;
  shuffle: <T>(list: T[]) => T[];
}): Bot[] => {
  const { mode, bots, rows, isOnline, roll, shuffle } = input;
  const recentIds = rows.slice(-10).map((r) => r.bot_id).filter(Boolean).reverse() as string[];
  const hourIds = new Set(rows.map((r) => r.bot_id).filter(Boolean));
  const called = new Set(mode === "reply" ? unansweredMessages(rows).flatMap((r) => words(r.message)) : []);
  const nameMatches = bots.filter((b) => words(b.username).some((w) => called.has(w)));
  // "ceren" birkaç kişiye uyabilir: sohbette az önce yazan, yoksa çevrimiçi olan, yoksa herhangi biri.
  const addressed = nameMatches.filter((b) => hourIds.has(b.id));
  if (addressed.length === 0 && nameMatches.length > 0) {
    addressed.push(nameMatches.find((b) => isOnline(b.id)) ?? nameMatches[0]);
  }
  const recent = [...new Set(recentIds)].map((id) => bots.find((b) => b.id === id)).filter(Boolean) as Bot[];
  const others = shuffle(bots.filter((b) => isOnline(b.id)));
  const ordered = [...new Set([...addressed, ...recent, ...others])];
  const wanted = mode === "reply"
    ? (addressed.length > 0 ? Math.min(addressed.length, 2) : 1 + Math.floor(roll * 2))
    : 2 + Math.floor(roll * 2);
  return ordered.slice(0, wanted);
};
