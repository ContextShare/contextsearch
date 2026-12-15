import assert from 'node:assert/strict';
import test from 'node:test';
import { exactUnionCount, fuseSessionRanks } from '../src/index.mjs';

const exact = value => ({ value, relation: 'eq' });

test('an ID in both lists wins, then ties follow first encounter', () => {
  const keyword = Object.freeze(['z', 'both']);
  const related = Object.freeze(['a', 'both']);
  assert.deepEqual(fuseSessionRanks(keyword, related), ['both', 'z', 'a']);
  assert.deepEqual(fuseSessionRanks(keyword, related), ['both', 'z', 'a']);
  assert.deepEqual(fuseSessionRanks(['z', 'a'], ['a', 'z']), ['z', 'a']);
});

test('reciprocal rank with offset 60 rewards balanced positions', () => {
  const keyword = ['early', 'k2', 'balanced'];
  const related = ['r1', 'r2', 'r3', 'r4', 'balanced', 'r6', 'r7', 'early'];
  // Ranks (3, 5) beat (1, 8) even though the latter has a first-place hit.
  assert.deepEqual(fuseSessionRanks(keyword, related), [
    'balanced', 'early', 'r1', 'k2', 'r2', 'r3', 'r4', 'r6', 'r7',
  ]);
});

test('empty sources and opaque IDs retain their exact identity', () => {
  const ids = ['__proto__', '2', '01', 'Ab', 'ab', 'ab ', '会話'];
  assert.deepEqual(fuseSessionRanks([], []), []);
  assert.deepEqual(fuseSessionRanks(ids, []), ids);
  assert.deepEqual(fuseSessionRanks([], ids), ids);
});

test('repeated positions contribute to rank but output and counts are distinct', () => {
  const relatedIds = ['a', 'b', 'b'];
  assert.deepEqual(fuseSessionRanks([], relatedIds), ['b', 'a']);
  assert.equal(exactUnionCount({ keywordTotal: exact(0), relatedIds, overlap: 0 }), 2);
});

test('returns the full bounded union without applying the UI page limit', () => {
  const keyword = Array.from({ length: 30 }, (_, i) => 'k' + i);
  const related = Array.from({ length: 30 }, (_, i) => 'r' + i);
  const result = fuseSessionRanks(keyword, related);
  assert.equal(result.length, 60);
  assert.deepEqual(result.slice(-4), ['k28', 'r28', 'k29', 'r29']);
  assert.deepEqual(fuseSessionRanks(['x'.repeat(256)], []), ['x'.repeat(256)]);
});

test('both operations reject malformed, sparse and oversized lists', () => {
  for (const ids of [null, 'id', [{}], [1], Array(1)]) {
    assert.throws(() => fuseSessionRanks(ids, []), TypeError);
    assert.throws(() => fuseSessionRanks([], ids), TypeError);
    assert.throws(() => exactUnionCount({ relatedIds: ids }), TypeError);
  }
  for (const ids of [[''], ['  '], ['x'.repeat(257)], Array(31).fill('id')]) {
    assert.throws(() => fuseSessionRanks(ids, []), RangeError);
    assert.throws(() => exactUnionCount({ relatedIds: ids }), RangeError);
  }
});

test('full-set overlap can include keywords beyond the ranking page', () => {
  const relatedIds = Object.freeze(['on-page', 'off-page', 'extra', 'extra']);
  const inputs = Object.freeze({ keywordTotal: exact(10123), relatedIds, overlap: 2 });
  assert.equal(exactUnionCount(inputs), 10124);
  assert.equal(exactUnionCount({ keywordTotal: exact(0), relatedIds: [] }), 0);
  assert.equal(exactUnionCount({ keywordTotal: exact(42), relatedIds: [] }), 42);
});

test('unknown, lower-bound and incomplete inputs never become exact counts', () => {
  const inputs = { keywordTotal: exact(4), relatedIds: ['x'], overlap: 1 };
  for (const change of [
    { keywordTotal: null }, { keywordTotal: undefined },
    { keywordTotal: { relation: 'gte', value: 0 } },
    { partial: true }, { overlap: null }, { overlap: undefined },
  ]) {
    assert.equal(exactUnionCount({ ...inputs, ...change }), null);
  }
  assert.equal(exactUnionCount({ relatedIds: [] }), null);
});

test('malformed or impossible counts fail explicitly', () => {
  const inputs = { keywordTotal: exact(1), relatedIds: ['x', 'x'], overlap: 1 };
  for (const change of [
    { keywordTotal: 1 }, { keywordTotal: {} }, { keywordTotal: exact('1') },
    { keywordTotal: { relation: 'approx', value: 1 } }, { partial: 0 }, { overlap: '1' },
  ]) {
    assert.throws(() => exactUnionCount({ ...inputs, ...change }), TypeError);
  }
  assert.throws(() => exactUnionCount(null), TypeError);
  for (const value of [-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => exactUnionCount({ ...inputs, keywordTotal: exact(value) }), RangeError);
    assert.throws(() => exactUnionCount({ ...inputs, overlap: value }), RangeError);
  }
  assert.throws(() => exactUnionCount({ ...inputs, overlap: 2 }), RangeError);
  assert.throws(() => exactUnionCount({ ...inputs, keywordTotal: exact(0) }), RangeError);
});

test('count arithmetic preserves safe integers and rejects overflow', () => {
  const max = Number.MAX_SAFE_INTEGER;
  const inputs = { keywordTotal: exact(max), relatedIds: ['a', 'b'] };
  assert.equal(exactUnionCount({ ...inputs, overlap: 2 }), max);
  assert.throws(() => exactUnionCount({ ...inputs, overlap: 1 }), RangeError);
});
