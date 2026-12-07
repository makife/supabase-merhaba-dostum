export type MatchResultKind = "win" | "lose" | "draw";

export const RESULT_VARIANT_COUNTS = { win: 6, lose: 6, draw: 1 } as const;

/** Pick once per mounted result, never again on score/ad/rematch updates. */
export function selectResultVariant(kind: MatchResultKind, random = Math.random()): number {
  return Math.min(RESULT_VARIANT_COUNTS[kind] - 1, Math.max(0, Math.floor(random * RESULT_VARIANT_COUNTS[kind])));
}

// Source-pixel bounds measured on the 896 × 1200 artwork (including the button rims).
export const RESULT_BUTTON_BOUNDS = {
  win: [[188, 897, 165, 117], [363, 887, 205, 135], [575, 898, 141, 116]],
  lose: [[188, 897, 165, 117], [363, 887, 205, 135], [575, 898, 141, 116]],
  draw: [[188, 897, 165, 117], [363, 887, 205, 135], [575, 898, 141, 116]],
} as const;

export function resultButtonStyle(bounds: readonly [number, number, number, number]) {
  const [x, y, width, height] = bounds;
  return { left: `${x / 896 * 100}%`, top: `${y / 1200 * 100}%`, width: `${width / 896 * 100}%`, height: `${height / 1200 * 100}%` };
}