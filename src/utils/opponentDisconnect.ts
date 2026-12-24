// Rakibin maçtan gerçekten ayrıldığına karar veren tek kural.
// Canlı bağlantı kanalındaki kısa kopmalar tek başına kanıt sayılmaz; kanıt veritabanındaki
// katılımcı kaydı ve rakibin düzenli yazdığı bağlantı sinyalidir.

export const OPPONENT_HEARTBEAT_TIMEOUT_MS = 10_000;
export const NO_SIGNAL_RECHECK_MS = 12_000;

export interface OpponentEvidence {
  roomStatus: string | null;
  participantPresent: boolean;
  lastHeartbeatMs: number | null;
  serverNowMs: number;
}

export type OpponentVerdict = "gone" | "present" | "no-signal" | "unreachable";

export function opponentVerdict(evidence: OpponentEvidence | null): OpponentVerdict {
  if (!evidence) return "unreachable";
  if (evidence.roomStatus !== "active") return "present";
  if (!evidence.participantPresent) return "gone";
  if (evidence.lastHeartbeatMs == null) return "no-signal";
  return evidence.serverNowMs - evidence.lastHeartbeatMs > OPPONENT_HEARTBEAT_TIMEOUT_MS ? "gone" : "present";
}

interface ConfirmOptions {
  fetchEvidence: () => Promise<OpponentEvidence | null>;
  /** Rakip canlı bağlantı kanalında hâlâ görünmüyor mu? */
  stillAbsent: () => boolean;
  /** Kontrol başladığından beri aynı maçta mıyız? */
  stillCurrent: () => boolean;
  sleep?: (ms: number) => Promise<void>;
}

/**
 * Canlı kanaldan düşen rakibin gerçekten ayrıldığını doğrular.
 * Bağlantı sinyali tazeyse veya sunucuya ulaşılamıyorsa ayrılma sayılmaz.
 * Rakip hiç sinyal yazmadıysa (maçın ilk saniyeleri) bir süre daha beklenir.
 */
export async function confirmOpponentGone(options: ConfirmOptions): Promise<boolean> {
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const first = opponentVerdict(await options.fetchEvidence());
  if (!options.stillCurrent() || !options.stillAbsent()) return false;
  if (first === "gone") return true;
  if (first !== "no-signal") return false;

  await sleep(NO_SIGNAL_RECHECK_MS);
  if (!options.stillCurrent() || !options.stillAbsent()) return false;
  const second = opponentVerdict(await options.fetchEvidence());
  return options.stillCurrent() && options.stillAbsent() && (second === "gone" || second === "no-signal");
}
