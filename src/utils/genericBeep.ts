// Simple WebAudio synthetic beeps for mini-games.
// Kısa, jenerik "bip" sesleri — decode / dosya yüklemesi yok.
// iOS uygulamasında AudioContext sessiz kalabildiği için aynı tonlar WAV olarak
// üretilip diğer oyun efektlerinin kullandığı HTML5 ses havuzundan çalınır.

import { Capacitor } from "@capacitor/core";
import { playIOSWebSound } from "@/services/iosWebAudioService";
import { swooshSamples, toneSamples, wavDataUri, type ToneShape } from "@/utils/toneWav";

const IS_IOS_NATIVE =
  Capacitor.isNativePlatform() && Capacitor.getPlatform() === "ios";

const iosToneUris = new Map<string, string>();
const playIOSTone = (id: string, render: () => Float32Array) => {
  let uri = iosToneUris.get(id);
  if (!uri) {
    uri = wavDataUri(render());
    iosToneUris.set(id, uri);
  }
  void playIOSWebSound(id, 1, uri);
};

let ctx: AudioContext | null = null;
const getCtx = (): AudioContext | null => {
  try {
    if (!ctx) {
      const AC = (window.AudioContext || (window as any).webkitAudioContext) as typeof AudioContext | undefined;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state !== "running") ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
};

const beep = (freq: number, duration = 0.08, type: OscillatorType = "square", vol = 0.12) => {
  if (IS_IOS_NATIVE) {
    playIOSTone(`tone_${type}_${Math.round(freq)}_${duration}_${vol}`, () =>
      toneSamples({ freq, shape: type as ToneShape, volume: vol, duration }));
    return;
  }
  const ac = getCtx();
  if (!ac) return;
  try {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.value = 0;
    osc.connect(gain);
    gain.connect(ac.destination);
    const now = ac.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  } catch {}
};

// Refleks kutuları için kısa, parlak bip.
// step: mevcut kelime içindeki harf indeksi (0'dan başlar). Her harfte pitch yükselir.
export const playTileBeep = (step = 0) => {
  const base = 660;
  const semitone = Math.pow(2, 1 / 12);
  const freq = Math.min(2400, base * Math.pow(semitone, step * 2));
  beep(freq, 0.07, "square", 0.1);
};

// Harf Koşusu zıplama için hafif "boop"
export const playJumpBeep = () => {
  if (IS_IOS_NATIVE) {
    playIOSTone("jump_beep", () =>
      toneSamples({ freq: 520, endFreq: 880, sweepS: 0.09, shape: "triangle", volume: 0.14, duration: 0.12 }));
    return;
  }
  const ac = getCtx();
  if (!ac) return;
  try {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "triangle";
    const now = ac.currentTime;
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  } catch {}
};

// Karma (2048) kaydırma sesi — kısa "swoosh".
export const playSwipeSwoosh = () => {
  if (IS_IOS_NATIVE) {
    playIOSTone("swipe_swoosh", () => swooshSamples());
    return;
  }
  const ac = getCtx();
  if (!ac) return;
  try {
    const now = ac.currentTime;
    const dur = 0.13;
    // Kısa gürültü buffer'ı (band-pass süzülmüş) = swoosh
    const frames = Math.floor(ac.sampleRate * dur);
    const buf = ac.createBuffer(1, frames, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < frames; i++) {
      const t = i / frames;
      data[i] = (Math.random() * 2 - 1) * (1 - t) * (1 - t);
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    const filter = ac.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(2600, now + dur);
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    src.start(now);
    src.stop(now + dur + 0.02);
  } catch {}
};


/**
 * Genel amaçlı ton — mini oyunlarda ayrı AudioContext açmak yerine bunu kullan.
 * iOS'ta ikinci bir AudioContext açmak AVAudioSession'ı sıfırlıyor ve
 * arka plan müziğini kesiyor; bu yüzden tek paylaşımlı context şart.
 */
export const playGenericTone = (
  freq: number,
  type: OscillatorType = "sine",
  vol = 0.1,
  duration = 0.1
) => {
  beep(freq, duration, type, vol);
};
