import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { DIAMOND_BONUS, nextDiamondDelayMs, scoreWithDiamond } from "./runnerDiamond";

describe("runner diamond", () => {
  test("gives extra points on top of the current score", () => {
    assert.ok(DIAMOND_BONUS > 10); // bir harften (10) fazla
    assert.equal(scoreWithDiamond(120), 120 + DIAMOND_BONUS);
  });
  test("appears at a random distance within the allowed window", () => {
    assert.equal(nextDiamondDelayMs(() => 0), 6000);
    assert.equal(nextDiamondDelayMs(() => 1), 14000);
    assert.equal(nextDiamondDelayMs(() => 0.5), 10000);
  });
});
