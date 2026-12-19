import { test } from "node:test";
import assert from "node:assert/strict";
import { leaderboardBotMovement } from "./leaderboardMovement";
const id = "b07b07b0-0000-0000-0000-000000000001";
test("rise from 12 to 8 is +4", () => {
  assert.equal(leaderboardBotMovement([{ user_id: id, rank: 8 }], new Map([[id, 12]]))[0].change, 4);
});
test("fall from 8 to 12 is -4", () => {
  assert.equal(leaderboardBotMovement([{ user_id: id, rank: 12 }], new Map([[id, 8]]))[0].change, -4);
});
test("unchanged rank is zero", () => {
  assert.equal(leaderboardBotMovement([{ user_id: id, rank: 8 }], new Map([[id, 8]]))[0].change, 0);
});
test("first observation preserves server change and sets baseline", () => {
  const baseline = new Map<string, number>();
  assert.equal(leaderboardBotMovement([{ user_id: id, rank: 8, change: 3 }], baseline)[0].change, 3);
  assert.equal(baseline.get(id), 8);
});
test("human change is untouched", () => {
  assert.equal(leaderboardBotMovement([{ user_id: "human", rank: 8, change: -2 }], new Map([["human", 12]]))[0].change, -2);
});