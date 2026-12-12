import { test } from "node:test";
import assert from "node:assert/strict";
import { calculateTournamentStats, type TournamentStatsMatch } from "./tournamentStats";

const match = (tournament_id: string, round: number, winner_id: string | null, status = "completed") =>
  ({ tournament_id, round, player1_id: "player", player2_id: "opponent", winner_id, status });

test("quarter-final elimination immediately counts as one lost tournament without a final", () => {
  assert.deepEqual(calculateTournamentStats("player", 0, [match("quarter", 1, "opponent")]),
    { won: 0, lost: 1, played: 1, winRate: 0 });
});

test("semi-final elimination counts once after winning the quarter-final", () => {
  assert.deepEqual(calculateTournamentStats("player", 0, [match("semi", 1, "player"), match("semi", 2, "opponent")]),
    { won: 0, lost: 1, played: 1, winRate: 0 });
});

test("final elimination counts for either player position", () => {
  assert.equal(calculateTournamentStats("opponent", 0, [match("final", 3, "player")]).lost, 1);
});

test("winning an early round while still competing is not a lost tournament", () => {
  assert.deepEqual(calculateTournamentStats("player", 0, [match("active", 1, "player"), match("active", 2, null, "in_progress")]),
    { won: 0, lost: 0, played: 0, winRate: 0 });
});

test("championship totals remain authoritative and each eliminated tournament counts once", () => {
  const loss = match("loss", 1, "opponent");
  assert.deepEqual(calculateTournamentStats("player", 2, [loss, loss, match("champion", 3, "player")]),
    { won: 2, lost: 1, played: 3, winRate: 67 });
});

test("unfinished, unknown-winner and other players' matches cannot create losses", () => {
  const matches: TournamentStatsMatch[] = [match("unfinished", 1, "opponent", "in_progress"),
    match("unknown", 1, null), match("invalid", 1, "stranger"),
    { ...match("other", 1, "opponent"), player1_id: "other" }];
  assert.equal(calculateTournamentStats("player", 0, matches).lost, 0);
});