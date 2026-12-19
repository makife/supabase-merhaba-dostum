import { test } from "node:test";
import assert from "node:assert/strict";
import { awardedPrizeSlots } from "../../supabase/functions/award-leaderboard-prizes/prizeSlots";
test("a bot in first place burns first prize, humans keep second and third", () => {
 assert.deepEqual(awardedPrizeSlots([null,"second","third","fourth"]),[{userId:"second",rank:2},{userId:"third",rank:3}]);
});
test("a bot in second place burns second prize without promoting fourth", () => {
 assert.deepEqual(awardedPrizeSlots(["first",null,"third","fourth"]),[{userId:"first",rank:1},{userId:"third",rank:3}]);
});
test("three bots burn all prizes", () => assert.deepEqual(awardedPrizeSlots([null,null,null,"fourth"]),[]));
