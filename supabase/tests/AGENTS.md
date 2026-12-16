# Isolated rematch tests

- Run `python3 supabase/tests/test_rematch_concurrency.py` for PostgreSQL race/security tests; load the latest rematch migration into an ephemeral local cluster, never production, to exercise actual functions without altering real accounts or matches.
- Model only required table shapes and capacity/readiness triggers; test paired sends in both modes, crossed accepts, retries, stale/rejected requests, caller authorization and play access because each can affect room convergence.
