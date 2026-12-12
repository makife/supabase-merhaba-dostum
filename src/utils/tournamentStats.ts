export interface TournamentStatsMatch {
  tournament_id: string | null;
  player1_id: string | null;
  player2_id: string | null;
  winner_id: string | null;
  status: string | null;
}

/** An elimination ends the player's tournament, not necessarily the whole bracket. */
export function calculateTournamentStats(userId: string, championships: number, matches: readonly TournamentStatsMatch[]) {
  const lostIds = new Set<string>();
  for (const match of matches) {
    if (match.status !== "completed" || !match.tournament_id || !match.winner_id) continue;
    if (match.player1_id !== userId && match.player2_id !== userId) continue;
    if (match.winner_id !== match.player1_id && match.winner_id !== match.player2_id) continue;
    if (match.winner_id !== userId) lostIds.add(match.tournament_id);
  }
  const won = Math.max(0, championships);
  const lost = lostIds.size;
  const played = won + lost;
  return { won, lost, played, winRate: played > 0 ? Math.round(won / played * 100) : 0 };
}