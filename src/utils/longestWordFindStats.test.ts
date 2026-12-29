import { test } from 'node:test';
import assert from 'node:assert/strict';
import { persistLongestWordFind, type LongestWordFindPayload } from './longestWordFindStats';

const payload: LongestWordFindPayload = {
  p_match_key: 'local:00000000-0000-4000-8000-000000000001',
  p_grid_letters: 'KİTAPAAAAAAAAAAA'.split(''), p_word: 'KİTAP',
};

test('a successful find is saved once without changing word or grid', async () => {
  const calls: LongestWordFindPayload[] = [];
  await persistLongestWordFind(payload, async p => { calls.push(p); return { error: null }; });
  assert.deepEqual(calls, [payload]);
});

test('a lost response retries the identical event, not a new achievement', async () => {
  const calls: LongestWordFindPayload[] = [];
  const unique = new Set<string>();
  await persistLongestWordFind(payload, async p => {
    calls.push(p);
    unique.add(`${p.p_match_key}:${p.p_grid_letters.join('|')}`);
    return { error: calls.length === 1 ? new Error('response lost') : null };
  });
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0], calls[1]);
  assert.equal(unique.size, 1);
});

test('persistent failures are reported after two attempts instead of showing a fake successful count', async () => {
  let calls = 0;
  await assert.rejects(persistLongestWordFind(payload, async () => {
    calls++; throw new Error('offline');
  }), /offline/);
  assert.equal(calls, 2);
});