import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { leaderboardLevel } from "./leaderboardLevel";

describe("leaderboard uses lifetime profile level thresholds", () => {
  test("matches profile progression at cumulative boundaries", () => {
    assert.deepEqual([0, 999, 1000, 2999, 3000, 6000].map(leaderboardLevel), [1, 1, 2, 2, 3, 4]);
  });
  test("does not invent a level when profile score is unavailable", () => {
    assert.equal(leaderboardLevel(undefined), null);
    assert.equal(leaderboardLevel(null), null);
  });
});