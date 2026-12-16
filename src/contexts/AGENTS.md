# Rematch coordination

- Rematch send/accept use authenticated RPCs with the same unordered-player-pair transaction lock; requests keep IDs and converge on one room/grid, so crossed sends, concurrent accepts and retries cannot split players.
- RematchContext consumes server outcomes and rechecks pending incoming events after profile reads; retain sent-request polling across page resets because realtime can miss acceptance updates.
- Rematch RPCs intentionally use SECURITY DEFINER for an atomic consenting-pair join; validate auth.uid, current play access, request receiver and room membership, fix search_path and revoke anonymous execution because RLS alone cannot coordinate both players.
- The rematchOutcome utility translates server responses using the existing Bun/node:test convention; callers must not infer another room from stale incoming request data.
