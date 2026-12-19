# src/utils

- Leaderboard bots have no auth/profile rows: screens that show another player read them through `fetchProfileRow`/`fetchBotSummaries` (src/utils/leaderboardBots.ts), and every accept/reject/online/invite-frequency rule lives in src/utils/botBehavior.ts; a direct `profiles` read silently drops bots and scattered odds cannot be tuned.
