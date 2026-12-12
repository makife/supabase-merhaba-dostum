import { test } from "node:test";
import assert from "node:assert/strict";
import { matchWarningPhase, MATCH_WARNING_TOTAL_MS } from "./matchTimeWarning";

test("son 30 saniye uyarısı merkezde tam üç saniye bekler", () => {
  assert.equal(matchWarningPhase(399), "entering");
  assert.equal(matchWarningPhase(400), "holding");
  assert.equal(matchWarningPhase(3399), "holding");
  assert.equal(matchWarningPhase(3400), "leaving");
});

test("sayaç yalnız uyarının çıkışından sonra geri görünür", () => {
  assert.equal(MATCH_WARNING_TOTAL_MS, 3800);
  assert.equal(matchWarningPhase(3799), "leaving");
  assert.equal(matchWarningPhase(3800), "complete");
});