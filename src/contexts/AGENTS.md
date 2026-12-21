# Rematch coordination

- Rematch send/accept use authenticated RPCs with the same unordered-player-pair transaction lock; requests keep IDs and converge on one room/grid, so crossed sends, concurrent accepts and retries cannot split players.
- RematchContext consumes server outcomes and rechecks pending incoming events after profile reads; retain sent-request polling across page resets because realtime can miss acceptance updates.
- Every rematch entry hydrates GameContext through joinRoom before navigation; accepted rooms populate both player IDs before readiness, and GamePage rejects countdowns for finished or non-target rooms so old results cannot end the new match.
- Rematch RPCs intentionally use SECURITY DEFINER for an atomic consenting-pair join; validate auth.uid, current play access, request receiver and room membership, fix search_path and revoke anonymous execution because RLS alone cannot coordinate both players.
- The rematchOutcome utility translates server responses using the existing Bun/node:test convention; callers must not infer another room from stale incoming request data.

# Match audio

- GameCountdown never fades radio on match entry; MusicContext skips automatic completion/exit resume while radio is active, so matches retain the live stream without restarting it or mixing background music. Explicit music-only selection and app-background stopping keep their existing behavior.

- Offline bot pushes use server-owned daily claims and single-use scheduler tickets; NotificationContext only displays/accepts stored bot invites, preventing public scheduler spoofing and duplicate daily sends.
