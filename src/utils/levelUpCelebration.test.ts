import { test } from "node:test";
import assert from "node:assert/strict";
import { canDismissLevelUp } from "./levelUpCelebration";

test("kutlama sırasında herhangi bir dokunma kutlamayı kapatamaz", () => {
  for (const phase of ["opening", "playing"] as const) {
    assert.equal(canDismissLevelUp(phase, "outside"), false);
    assert.equal(canDismissLevelUp(phase, "close-button"), false);
  }
});

test("tamamlanan kutlama yalnızca kapatma düğmesiyle kapanır", () => {
  assert.equal(canDismissLevelUp("ready", "close-button"), true);
  assert.equal(canDismissLevelUp("ready", "outside"), false);
  assert.equal(canDismissLevelUp("ready", "escape"), false);
});

test("kapanış sürerken ikinci bir kapatma başlatılamaz", () => {
  assert.equal(canDismissLevelUp("closing", "close-button"), false);
});