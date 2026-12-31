import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrangeDizWords, DIZ_HOLD_MS, DIZ_INK_PRICE, canUseDizJoker } from './dizJoker';
const entries = (words: string[]) => words.map(word => ({ word, counts: {} }));
test('Diz builds separate words from existing tiles only, starting top left', () => {
  const grid = [['M', 'A', 'K', 'L'], ['E', 'R', 'A', 'T'], ['O', 'P', 'İ', 'S'], ['N', 'U', 'Ç', 'B']];
  const result = arrangeDizWords(grid, entries(['KRAL', 'TOP', 'KAL', 'ALEM', 'ÇİT', 'İŞ', 'AAA', 'BAD!']), new Set(), () => 0.3)!;
  assert.ok(result.words.length >= 2);
  assert.equal(result.tiles.length, 16);
  assert.equal(new Set(result.tiles.map(tile => tile.source)).size, 16);
  assert.deepEqual(result.tiles.map(tile => tile.target), Array.from({ length: 16 }, (_, i) => i));
  result.words.forEach((word, group) => assert.equal(result.tiles.filter(tile => tile.group === group).map(tile => tile.letter).join(''), word));
  assert.deepEqual(grid, [['M', 'A', 'K', 'L'], ['E', 'R', 'A', 'T'], ['O', 'P', 'İ', 'S'], ['N', 'U', 'Ç', 'B']]);
});
test('random choice does not force the longest word', () => {
  const grid = [['K', 'A', 'L', 'E']];
  assert.equal(arrangeDizWords(grid, entries(['KALE', 'LAKE']), new Set(), () => 0)!.words[0], 'LAKE');
  assert.equal(arrangeDizWords(grid, entries(['KALE', 'LAKE']), new Set(), () => 0.99)!.words[0], 'KALE');
  assert.equal(arrangeDizWords([['K', 'A', 'L', 'E', 'M']], entries(['KALEM', 'KAL']), new Set(), () => 0)!.words[0], 'KAL');
  assert.equal(arrangeDizWords([['K', 'A', 'L', 'E', 'M', 'T', 'O', 'P']], entries(['KALEM', 'KAL', 'TOP']), new Set(), () => 0)!.words[0], 'KAL');
});
test('used words, unavailable duplicate letters and placeholder grids are excluded', () => {
  assert.equal(arrangeDizWords([['K', 'A', 'L', 'E']], entries(['KALE', 'KAL']), new Set(['KALE', 'KAL'])), null);
  assert.equal(arrangeDizWords([['K', 'A', 'L', 'E']], entries(['KALL', 'İLK'])), null);
  assert.equal(arrangeDizWords([['', 'A', 'L', 'E']], entries(['ALE'])), null);
});
test('the arranged display holds for exactly two seconds', () => assert.equal(DIZ_HOLD_MS, 2000));
test('Diz costs 25 ink per joker', () => assert.equal(DIZ_INK_PRICE, 25));
test('only one use per match, with inventory and active gameplay; rapid taps are blocked', () => {
  const state = { quantity: 2, used: false, busy: false, jokerActive: false, started: true, ended: false, countdown: false, preparing: false };
  assert.equal(canUseDizJoker(state), true);
  for (const change of [{ quantity: 0 }, { used: true }, { busy: true }, { jokerActive: true }, { started: false }, { ended: true }, { countdown: true }, { preparing: true }]) {
    assert.equal(canUseDizJoker({ ...state, ...change }), false);
  }
  assert.equal(canUseDizJoker({ ...state, used: false }), true);
});