import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { leaderboardWindow } from "./leaderboardWindow";

const entries = Array.from({ length: 300 }, (_, i) => ({ user_id: `player-${i + 1}`, rank: i + 1 }));
describe("leaderboard visible window", () => {
  test("shows only the first 100", () => {
    assert.deepEqual(leaderboardWindow(entries, null), entries.slice(0, 100));
  });
  test("appends rank 110 as card 101 without changing rank", () => {
    const result = leaderboardWindow(entries, entries[109]);
    assert.equal(result.length, 101);
    assert.equal(result[100].rank, 110);
  });
  test("does not duplicate a player inside the first 100", () => {
    assert.equal(leaderboardWindow(entries, entries[99]).length, 100);
  });
  test("supports a personal rank beyond the fetched list", () => {
    const own = { user_id: "own", rank: 1500 };
    assert.deepEqual(leaderboardWindow(entries.slice(0, 100), own)[100], own);
  });
});