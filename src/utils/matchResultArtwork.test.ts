import { test } from "node:test";
import assert from "node:assert/strict";
import { selectResultVariant } from "./matchResultArtwork";

test("wins select each of the six kazandin artworks", () => {
  assert.deepEqual(Array.from({ length: 6 }, (_, i) => selectResultVariant("win", (i + .5) / 6)), [0, 1, 2, 3, 4, 5]);
});

test("losses select each of the six kaybettin artworks", () => {
  assert.deepEqual(Array.from({ length: 6 }, (_, i) => selectResultVariant("lose", (i + .5) / 6)), [0, 1, 2, 3, 4, 5]);
});

test("draws always select berabere1", () => {
  for (const random of [0, .2, .5, .999999]) assert.equal(selectResultVariant("draw", random), 0);
});