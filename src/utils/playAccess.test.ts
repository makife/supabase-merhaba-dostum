import { test } from "node:test";
import assert from "node:assert/strict";
import { hasPlayAccess } from "./playAccess";

const NOW = Date.parse("2026-11-30T18:00:00Z");
const future = "2026-12-01T00:00:00Z";
const past = "2026-11-29T00:00:00Z";

test("hak bitmişse rematch kabul edilemez", () => {
  assert.equal(hasPlayAccess({ game_credits: 0, bonus_credits: 0 }, NOW), false);
  assert.equal(hasPlayAccess({ game_credits: 0, bonus_credits: 0, unlimited_lives_until: past, premium_until: past }, NOW), false);
});

test("satın alınan tek hak (oyun ya da bonus) rematch kabulüne yeter", () => {
  assert.equal(hasPlayAccess({ game_credits: 1, bonus_credits: 0 }, NOW), true);
  assert.equal(hasPlayAccess({ game_credits: 0, bonus_credits: 1 }, NOW), true);
});

test("hak 0 olsa da aktif sınırsız hak veya VIP rematch kabulüne yeter", () => {
  assert.equal(hasPlayAccess({ game_credits: 0, bonus_credits: 0, unlimited_lives_until: future }, NOW), true);
  assert.equal(hasPlayAccess({ game_credits: 0, bonus_credits: 0, premium_until: future }, NOW), true);
});
