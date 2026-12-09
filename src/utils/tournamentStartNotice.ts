export const TOURNAMENT_START_NOTICE_MS = 2000;

export function tournamentNoticeRemaining(started: boolean, elapsedMs: number): number {
  return started ? Math.max(0, TOURNAMENT_START_NOTICE_MS - elapsedMs) : 0;
}