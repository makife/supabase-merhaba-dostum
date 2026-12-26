import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { isLongestGridWord, longestGridWordLength, longestGridWord, longestWordHintPositions, longestWordReward } from './longestGridWord';
const entries = ['AT', 'ÇITA', 'ÇATI', 'ÇITAA', 'KİTAP', 'ÇATI!'].map(word => {
  const counts: Record<string, number> = {};
  for (const letter of word) counts[letter] = (counts[letter] || 0) + 1;
  return { word, counts };
});
const grid = [['Ç', 'I', 'T', 'A'], ['K', 'İ', 'P', 'O']];
describe('longest word in the current grid', () => {
  test('longest word adds a flat reward once per player and grid, never for invalid or shorter words', () => {
    assert.equal(longestWordReward('kitap', grid, 5, true, false), 50);
    assert.equal(longestWordReward('KİTAP', grid, 5, true, true), 0);
    assert.equal(longestWordReward('KİTAP', grid, 5, false, false), 0);
    assert.equal(longestWordReward('ÇITA', grid, 5, true, false), 0);
    // Opponent has an independent claim; a new grid restores the allowance.
    assert.equal(longestWordReward('KİTAP', grid, 5, true, false), 50);
    assert.equal(longestWordReward('ÇATI', [['Ç', 'I', 'T', 'A']], 4, true, false), 50);
  });
  test('hint identifies the first three letters of an actually formable longest word in order', () => {
    const word = longestGridWord(grid, entries);
    assert.equal(word, 'KİTAP');
    assert.deepEqual(longestWordHintPositions(word, grid), [
      { letter: 'K', row: 1, col: 0 }, { letter: 'İ', row: 1, col: 1 }, { letter: 'T', row: 0, col: 2 },
    ]);
    assert.equal(longestGridWord([['Z', 'Z', 'Z']], entries), '');
    assert.deepEqual(longestWordHintPositions('', grid), []);
  });
  test('repeated hint letters use distinct tiles and replacement updates the hint word', () => {
    const double = [['A', 'A', 'K', 'B']];
    assert.deepEqual(longestWordHintPositions('AAK', double), [
      { letter: 'A', row: 0, col: 0 }, { letter: 'A', row: 0, col: 1 }, { letter: 'K', row: 0, col: 2 },
    ]);
    assert.deepEqual(longestWordHintPositions('AAAK', double), []);
    assert.equal(longestGridWord([['Ç', 'I', 'T', 'A']], entries), 'ÇITA');
  });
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

test('progressive hints use the first 3, 4 and 5 letters without inventing tiles for shorter words', () => {
  const all = longestWordHintPositions('KİTAP', grid, 5);
  assert.equal(all.map(p => p.letter).join(''), 'KİTAP');
  assert.deepEqual(longestWordHintPositions('KİTAP', grid, 3), all.slice(0, 3));
  assert.deepEqual(longestWordHintPositions('KİTAP', grid, 4), all.slice(0, 4));
  assert.equal(longestWordHintPositions('ÇITA', grid, 5).length, 4);
});
