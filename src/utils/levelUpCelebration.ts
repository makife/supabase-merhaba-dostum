export type CelebrationPhase = "opening" | "playing" | "ready" | "closing";
export type CelebrationDismissSource = "close-button" | "outside" | "escape";

export const canDismissLevelUp = (phase: CelebrationPhase, source: CelebrationDismissSource) =>
  phase === "ready" && source === "close-button";