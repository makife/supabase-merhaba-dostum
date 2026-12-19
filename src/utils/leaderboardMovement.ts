import { isLeaderboardBotId } from "./botBehavior";

/** Compare real ranks against this session's first observation. */
export function leaderboardBotMovement<T extends { user_id: string; rank: number; change?: number }>(entries: T[], baseline: Map<string, number>): (T & { change?: number })[] {
  return entries.map(entry => {
    if (!isLeaderboardBotId(entry.user_id)) return entry;
    const previous = baseline.get(entry.user_id);
    if (previous === undefined) baseline.set(entry.user_id, entry.rank);
    return { ...entry, change: previous === undefined ? (entry.change || 0) : previous - entry.rank };
  });
}