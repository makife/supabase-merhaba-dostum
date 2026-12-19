export const LEADERBOARD_VISIBLE_LIMIT = 100;

export function leaderboardWindow<T extends { user_id: string; rank: number }>(
  leaders: T[], ownEntry: T | null | undefined,
): T[] {
  const top = leaders.filter(entry => entry.rank > 0 && entry.rank <= LEADERBOARD_VISIBLE_LIMIT)
    .sort((a, b) => a.rank - b.rank);
  if (ownEntry && ownEntry.rank > LEADERBOARD_VISIBLE_LIMIT && !top.some(entry => entry.user_id === ownEntry.user_id)) {
    return [...top, ownEntry];
  }
  return top;
}