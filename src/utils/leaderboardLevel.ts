/** Same cumulative thresholds as ProfilePage, using lifetime profile score. */
export const leaderboardLevel = (totalScore: number | null | undefined): number | null => {
  if (totalScore == null || !Number.isFinite(totalScore)) return null;
  const score = Math.max(0, totalScore);
  return Math.floor((1 + Math.sqrt(1 + (8 * score) / 1000)) / 2);
};