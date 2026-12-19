import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  BOT_OUTGOING_INVITE_GAP_MS,
  botInviteDecision,
  planBotInvite,
  chatOnlineCount,
  botInviteDelayMs,
  botLastSeenIso,
  isBotOnline,
  botPresence,
  canInviteBot,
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

    for (const id of ids) assert.ok(Date.parse(botLastSeenIso(id, NOW)) <= NOW);
  });
});

test("bot states vary over time and include playing, online and offline", () => {
  const states = new Set(Array.from({ length: 120 }, (_, i) => botPresence("b07b07b0-0000-4000-8000-000000000001", NOW + i * 180000)));
  assert.deepEqual([...states].sort(), ["offline", "online", "playing"]);
});
test("a blue-dot bot cannot receive an invite, other states can", () => {
  for (let i = 0; i < 120; i++) {
    const now = NOW + i * 180000;
    const id = "b07b07b0-0000-4000-8000-000000000001";
    assert.equal(canInviteBot(id, now), botPresence(id, now) !== "playing");
  }
});

test("offline bots respond to exactly 20 percent of rolls; 80 percent stay silent", () => {
  const plans = Array.from({length:100}, (_,i) => planBotInvite(true, i/100, 0, 0));
  assert.equal(plans.filter(p=>p.decision !== "no-response").length,20);
  assert.equal(plans.filter(p=>p.decision === "no-response").length,80);
  assert.equal(planBotInvite(true,0.2,0,0).decision,"no-response");
});
test("offline responses take 30 to 90 seconds and can accept or reject", () => {
  assert.equal(planBotInvite(true,0,0,0).delayMs,30000);
  assert.equal(planBotInvite(true,0,0,1).delayMs,90000);
  assert.equal(planBotInvite(true,0,0,0).decision,"accept");
  assert.equal(planBotInvite(true,0,0.99,0).decision,"reject");
});
test("online bots retain their existing response rules", () => {
  assert.equal(planBotInvite(false,0.99,0,0).decision,"accept");
  assert.equal(planBotInvite(false,0.99,0.99,1).decision,"reject");
  assert.equal(planBotInvite(false,0,0,0).delayMs,4000);
  assert.equal(planBotInvite(false,0,0,1).delayMs,13000);
});

test("chat count combines real players and only active bots without duplicates", () => {
  const ids=Array.from({length:225},(_,i)=>`b07b07b0-0000-4000-8000-${String(i).padStart(12,"0")}`);
  const active=ids.filter(id=>isBotOnline(id,NOW));
  assert.equal(chatOnlineCount(["real-player","real-player",...ids], [...ids,...ids], NOW), 1+active.length);
  assert.equal(chatOnlineCount(["real-player"], ids, NOW+180000), 1+ids.filter(id=>isBotOnline(id,NOW+180000)).length);
});
