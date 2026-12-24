import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { confirmOpponentGone, opponentVerdict, type OpponentEvidence } from "./opponentDisconnect";

const now = 1_000_000;
const evidence = (over: Partial<OpponentEvidence> = {}): OpponentEvidence => ({
  roomStatus: "active",
  participantPresent: true,
  lastHeartbeatMs: now - 2_000,
  serverNowMs: now,
  ...over,
});
const noSleep = async () => {};

describe("rakip ayrıldı kararı", () => {
  it("kısa bağlantı dalgalanmasında (sinyal taze) rakip ayrılmış sayılmaz", () => {
    assert.equal(opponentVerdict(evidence({ lastHeartbeatMs: now - 9_000 })), "present");
  });

  it("rakibin sinyali 10 saniyeden eskiyse ayrılmış sayılır", () => {
    assert.equal(opponentVerdict(evidence({ lastHeartbeatMs: now - 10_001 })), "gone");
  });

  it("rakip maçtan çıktıysa (katılımcı kaydı yok) ayrılmış sayılır", () => {
    assert.equal(opponentVerdict(evidence({ participantPresent: false })), "gone");
  });

  it("sunucuya ulaşılamıyorsa veya maç zaten bittiyse sonuç kartı açılmaz", () => {
    assert.equal(opponentVerdict(null), "unreachable");
    assert.equal(opponentVerdict(evidence({ roomStatus: "finished", participantPresent: false })), "present");
  });

  it("kendi bağlantımız koptuğunda rakip ayrılmış sayılmaz", async () => {
    const gone = await confirmOpponentGone({
      fetchEvidence: async () => null,
      stillAbsent: () => true,
      stillCurrent: () => true,
      sleep: noSleep,
    });
    assert.equal(gone, false);
  });

  it("rakip hiç sinyal yazmadıysa beklenir; geri dönerse ayrılma sayılmaz", async () => {
    const waits: number[] = [];
    const base = {
      fetchEvidence: async () => evidence({ lastHeartbeatMs: null }),
      stillCurrent: () => true,
      sleep: async (ms: number) => { waits.push(ms); },
    };
    let absent = true;
    assert.equal(await confirmOpponentGone({
      ...base,
      stillAbsent: () => absent,
      sleep: async (ms: number) => { waits.push(ms); absent = false; },
    }), false);
    assert.equal(await confirmOpponentGone({ ...base, stillAbsent: () => true }), true);
    assert.deepEqual(waits, [12_000, 12_000]);
  });

  it("beklerken yeni maça geçildiyse eski maç için sonuç kartı açılmaz", async () => {
    const gone = await confirmOpponentGone({
      fetchEvidence: async () => evidence({ lastHeartbeatMs: null }),
      stillAbsent: () => true,
      stillCurrent: () => false,
      sleep: noSleep,
    });
    assert.equal(gone, false);
  });

  it("doğrulama tamamlandığında oda değişmişse ayrılma sonucu kullanılmaz", async () => {
    assert.equal(await confirmOpponentGone({
      fetchEvidence: async () => evidence({ participantPresent: false }),
      stillAbsent: () => true,
      stillCurrent: () => false,
      sleep: noSleep,
    }), false);
  });

  it("ikinci okumada sunucu hatası varsa eksik sinyal ayrılma sayılmaz", async () => {
    let reads = 0;
    assert.equal(await confirmOpponentGone({
      fetchEvidence: async () => ++reads === 1 ? evidence({ lastHeartbeatMs: null }) : null,
      stillAbsent: () => true,
      stillCurrent: () => true,
      sleep: noSleep,
    }), false);
    assert.equal(reads, 2);
  });

});
