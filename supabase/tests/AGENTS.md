# Isolated rematch tests

- Run `python3 supabase/tests/test_rematch_concurrency.py` for PostgreSQL race/security tests; load the latest rematch migration into an ephemeral local cluster, never production, to exercise actual functions without altering real accounts or matches.
- Model only required table shapes and capacity/readiness triggers; test paired sends in both modes, crossed accepts, retries, stale/rejected requests, caller authorization and play access because each can affect room convergence.

- Leaderboard bots remain outside auth/profiles; `competitive_leaderboard` ranks real stats and deterministic server-time bot events for both live lists and closed-period prizes, preserving NULL bot prize slots rather than promoting humans.
- Run `python3 supabase/tests/test_leaderboard_bots.py` to exercise actual migrations in isolated PostgreSQL; production data must never be changed for tests.
- Bot period totals, lifetime totals (levels/profile) and personal rank all apply `leaderboard_bot_activity(seed)`; changing bot strength in one place only makes list, profile and level disagree.
