import { test } from 'node:test';
import assert from 'node:assert/strict';
import { swooshSamples, toneSamples, wavDataUri } from './toneWav';

const peak = (s: Float32Array) => s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

test('tones carry their loudness in the samples, because iOS ignores the volume setting', () => {
  for (const shape of ['sine', 'square', 'sawtooth', 'triangle'] as const) {
    const loud = peak(toneSamples({ freq: 900, shape, volume: 0.3, duration: 0.1 }));
    assert.ok(loud > 0.24 && loud <= 0.3, `${shape} ${loud}`);
  }
  assert.ok(peak(swooshSamples()) > 0.01);
});

test('a generated tone is a valid 16-bit mono WAV of the requested length', () => {
  const uri = wavDataUri(toneSamples({ freq: 520, endFreq: 880, sweepS: 0.09, shape: 'triangle', volume: 0.14, duration: 0.12 }));
  const wav = Buffer.from(uri.split(',')[1], 'base64');
  assert.equal(wav.toString('latin1', 0, 4) + wav.toString('latin1', 8, 12), 'RIFFWAVE');
  assert.equal(wav.readUInt32LE(4), wav.length - 8);
  assert.equal(wav.readUInt32LE(40), wav.length - 44);
  assert.ok(Math.abs(wav.readUInt32LE(40) / 2 / wav.readUInt32LE(24) - 0.14) < 0.001);
});
