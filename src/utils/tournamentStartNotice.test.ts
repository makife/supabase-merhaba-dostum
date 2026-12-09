import { test } from "node:test";
import assert from "node:assert/strict";
import { tournamentNoticeRemaining } from "./tournamentStartNotice";

test("bildirim maç başlamadan gösterilmez", () => {
  assert.equal(tournamentNoticeRemaining(false, 0), 0);
});

test("maç başlangıç bildirimi iki saniye sonra sona erer", () => {
  assert.equal(tournamentNoticeRemaining(true, 0), 2000);
  assert.equal(tournamentNoticeRemaining(true, 1999), 1);
  assert.equal(tournamentNoticeRemaining(true, 2000), 0);
  assert.equal(tournamentNoticeRemaining(true, 5000), 0);
});