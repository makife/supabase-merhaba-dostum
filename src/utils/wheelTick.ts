/** The restored default tick lasts 60ms; boundaries drive its cadence, not a sound loop. */
export const WHEEL_TICK_INTERVAL_MS = 60;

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