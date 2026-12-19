export function awardedPrizeSlots(winners: readonly (string | null)[]) {
  return winners.slice(0, 3).flatMap((userId, index) => userId ? [{ userId, rank: index + 1 }] : []);
}
