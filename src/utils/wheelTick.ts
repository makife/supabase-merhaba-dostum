/** A 400ms tick sample fits the iOS three-channel pool at this cadence. */
export const WHEEL_TICK_INTERVAL_MS = 150;

export function createWheelTickPlayer(
  play: (volume: number) => void,
  enabled: () => boolean,
) {
  let lastPlayedAt = -Infinity;
  return (volume: number, now: number) => {
    if (!enabled() || now - lastPlayedAt < WHEEL_TICK_INTERVAL_MS) return;
    lastPlayedAt = now;
    play(volume);
  };
}