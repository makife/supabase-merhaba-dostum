/** Schedule every wedge boundary, including several boundaries between display frames. */
export function createWheelTickPlayer(
  play: (volume: number, delayMs: number) => void,
  enabled: () => boolean,
  rotationAt: (elapsedMs: number) => number,
  segmentAngle: number,
  durationMs: number,
) {
  let boundary = Math.floor(rotationAt(0) / segmentAngle) + 1;
  let previousTime = 0;
  return (elapsedMs: number) => {
    const horizon = Math.min(durationMs, elapsedMs + 100);
    const limit = rotationAt(horizon);
    while (boundary * segmentAngle <= limit) {
      let low = previousTime;
      let high = horizon;
      for (let i = 0; i < 24; i++) {
        const mid = (low + high) / 2;
        if (rotationAt(mid) < boundary * segmentAngle) low = mid;
        else high = mid;
      }
      previousTime = high;
      if (enabled()) {
        play(0.08 + (1 - high / durationMs) * 0.25, Math.max(0, high - elapsedMs));
      }
      boundary++;
    }
  };
}

/** Decode the unchanged default tick once, not hundreds of HTML audio/bridge calls. */
export function createWheelTickAudio() {
  let context: AudioContext | null = null;
  let buffer: AudioBuffer | null = null;
  let pending: Promise<void> | null = null;
  const sources = new Set<AudioBufferSourceNode>();
  const prepare = () => {
    if (pending) return pending;
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return Promise.resolve();
    context = new AC();
    const decodingContext = context;
    pending = fetch('/carkDefaultTick.wav').then(r => r.arrayBuffer())
      .then(bytes => decodingContext.decodeAudioData(bytes)).then(decoded => {
        if (context === decodingContext) buffer = decoded;
      })
      .catch(() => {});
    return pending;
  };
  return {
    prepare,
    resume() { void prepare(); void context?.resume().catch(() => {}); },
    play(volume: number, delayMs: number) {
      if (!context || !buffer || context.state !== 'running') return;
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      gain.gain.value = volume;
      source.connect(gain); gain.connect(context.destination);
      sources.add(source);
      source.onended = () => { sources.delete(source); source.disconnect(); gain.disconnect(); };
      source.start(context.currentTime + delayMs / 1000);
    },
    stop() { sources.forEach(s => { try { s.stop(); } catch {} }); sources.clear(); },
    dispose() {
      this.stop();
      void context?.close().catch(() => {});
      context = null; buffer = null; pending = null;
    },
  };
}
