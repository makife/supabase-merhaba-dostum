/**
 * Kısa mini oyun tonlarını WAV olarak üretir (AudioContext gerektirmez).
 * iOS'ta HTML5 ses seviyesi ayarı yok sayıldığı için seviye örneklere işlenir.
 */
const SAMPLE_RATE = 44_100;
const ATTACK_S = 0.005;
const SILENCE = 0.0001;

export type ToneShape = "sine" | "square" | "sawtooth" | "triangle";

const wave = (shape: ToneShape, cycles: number): number => {
  const p = cycles - Math.floor(cycles);
  if (shape === "square") return p < 0.5 ? 1 : -1;
  if (shape === "sawtooth") return 2 * p - 1;
  if (shape === "triangle") return 1 - 4 * Math.abs(p - 0.5);
  return Math.sin(2 * Math.PI * p);
};

const envelope = (t: number, duration: number, volume: number, attack: number): number => {
  if (t < attack) return volume * (t / attack);
  if (t >= duration) return 0;
  return volume * Math.pow(SILENCE / volume, (t - attack) / (duration - attack));
};

/** endFreq verilirse perde sweepS boyunca üstel olarak oraya kayar. */
export const toneSamples = (o: {
  freq: number;
  shape: ToneShape;
  volume: number;
  duration: number;
  endFreq?: number;
  sweepS?: number;
}): Float32Array => {
  const out = new Float32Array(Math.ceil((o.duration + 0.02) * SAMPLE_RATE));
  const endFreq = o.endFreq ?? o.freq;
  const sweep = o.sweepS ?? o.duration;
  let cycles = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    out[i] = wave(o.shape, cycles) * envelope(t, o.duration, o.volume, ATTACK_S);
    cycles += (o.freq * Math.pow(endFreq / o.freq, Math.min(1, t / sweep))) / SAMPLE_RATE;
  }
  return out;
};

/** Bant geçiren süzgeçten geçmiş kısa gürültü: kaydırma sesi. */
export const swooshSamples = (volume = 0.09, duration = 0.13): Float32Array => {
  const out = new Float32Array(Math.floor(duration * SAMPLE_RATE));
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < out.length; i++) {
    const k = i / out.length;
    const w = (2 * Math.PI * 900 * Math.pow(2600 / 900, k)) / SAMPLE_RATE;
    const alpha = Math.sin(w) / (2 * Math.pow(10, 1.1 / 20));
    const x = (Math.random() * 2 - 1) * (1 - k) * (1 - k);
    const y = (alpha * (x - x2) + 2 * Math.cos(w) * y1 - (1 - alpha) * y2) / (1 + alpha);
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    out[i] = y * envelope(i / SAMPLE_RATE, duration, volume, 0.012);
  }
  return out;
};

export const wavDataUri = (samples: Float32Array): string => {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const text = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) bytes[at + i] = s.charCodeAt(i);
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
  let binary = "";
  bytes.forEach((b) => { binary += String.fromCharCode(b); });
  return `data:audio/wav;base64,${btoa(binary)}`;
};
