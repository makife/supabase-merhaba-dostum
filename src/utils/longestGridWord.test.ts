import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { isLongestGridWord, longestGridWordLength } from './longestGridWord';
const entries = ['AT', 'ÇITA', 'ÇATI', 'ÇITAA', 'KİTAP', 'ÇATI!'].map(word => {
  const counts: Record<string, number> = {};
  for (const letter of word) counts[letter] = (counts[letter] || 0) + 1;
  return { word, counts };
});
const grid = [['Ç', 'I', 'T', 'A'], ['K', 'İ', 'P', 'O']];
describe('longest word in the current grid', () => {
  test('uses the full dictionary and actual letter multiplicities, not a fixed word threshold', () => {
    assert.equal(longestGridWordLength(grid, entries), 5);
    assert.equal(longestGridWordLength([['Ç', 'I', 'T', 'A']], entries), 4);
    assert.equal(longestGridWordLength([['Ç', 'I', 'T', 'A', 'A']], entries), 5);
  });
  test('any tied longest word qualifies, independent of adjacency and Turkish case', () => {
    const small = [['Ç', 'I'], ['T', 'A']];
    assert.equal(isLongestGridWord('çıta', small, 4, true), true);
    assert.equal(isLongestGridWord('çatı', small, 4, true), true);
  });
  test('invalid, repeated, shorter and unformable submissions cannot celebrate', () => {
    assert.equal(isLongestGridWord('KİTAP', grid, 5, false), false);
    assert.equal(isLongestGridWord('ÇITA', grid, 5, true), false);
    assert.equal(isLongestGridWord('ÇITAA', grid, 5, true), false);
  });
  test('replacement recalculates maximum; placeholder and no possible word do not qualify', () => {
    assert.equal(longestGridWordLength([['Ç', 'I', 'T', 'A'], ['K', 'O', 'P', 'O']], entries), 4);
    assert.equal(longestGridWordLength([['', 'A']], entries), 0);
    assert.equal(longestGridWordLength([['Z', 'Z', 'Z']], entries), 0);
    assert.equal(isLongestGridWord('', [], 0, true), false);
  });
});
