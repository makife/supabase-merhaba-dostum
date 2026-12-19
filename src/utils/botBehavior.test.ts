import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  BOT_OUTGOING_INVITE_GAP_MS,
  botInviteDecision,
  botInviteDelayMs,
  botLastSeenIso,
  isBotOnline,
  isLeaderboardBotId,
  shouldBotSendInvite,
} from "./botBehavior";

const NOW = Date.UTC(2026, 11, 19, 11, 0, 0);
const base = { nowMs: NOW, lastInviteAtMs: null, roll: 0.1, acceptsInvites: true, busy: false };

describe("leaderboard bot behaviour", () => {
  test("game invites are sometimes accepted and sometimes rejected", () => {
    assert.equal(botInviteDecision(0), "accept");
    assert.equal(botInviteDecision(0.64), "accept");
    assert.equal(botInviteDecision(0.65), "reject");
    assert.equal(botInviteDecision(0.99), "reject");
  });
  test("answers arrive after a short human-like wait", () => {
    assert.equal(botInviteDelayMs(0), 4000);
    assert.ok(botInviteDelayMs(1) <= 13000);
  });
  test("bots send a game invite only rarely", () => {
    assert.equal(shouldBotSendInvite(base), true);
    assert.equal(shouldBotSendInvite({ ...base, roll: 0.3 }), false);
    assert.equal(shouldBotSendInvite({ ...base, lastInviteAtMs: NOW - BOT_OUTGOING_INVITE_GAP_MS + 1 }), false);
    assert.equal(shouldBotSendInvite({ ...base, lastInviteAtMs: NOW - BOT_OUTGOING_INVITE_GAP_MS }), true);
  });
  test("no invite while the player is busy or has invites turned off", () => {
    assert.equal(shouldBotSendInvite({ ...base, busy: true }), false);
    assert.equal(shouldBotSendInvite({ ...base, acceptsInvites: false }), false);
  });
  test("only fixed leaderboard ids count as bots", () => {
    assert.equal(isLeaderboardBotId("b07b07b0-0000-4000-8000-000000000001"), true);
    assert.equal(isLeaderboardBotId("00000000-0000-0000-0000-000000000001"), false);
    assert.equal(isLeaderboardBotId(null), false);
  });
  test("online state is stable inside a window and a minority is online", () => {
    const ids = Array.from({ length: 225 }, (_, i) => `b07b07b0-0000-4000-8000-${String(i).padStart(12, "0")}`);
    const online = ids.filter((id) => isBotOnline(id, NOW)).length;
    assert.ok(online > 20 && online < 90, `online=${online}`);
    assert.equal(isBotOnline(ids[0], NOW), isBotOnline(ids[0], NOW + 60_000));
    for (const id of ids) assert.ok(Date.parse(botLastSeenIso(id, NOW)) <= NOW);
  });
});
