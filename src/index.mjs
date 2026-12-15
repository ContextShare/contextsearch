const MAX_HITS = 30;
const MAX_ID_LENGTH = 256;
const RANK_OFFSET = 60;

function checkedIds(ids) {
  if (!Array.isArray(ids)) throw new TypeError('Expected an array of session IDs');
  if (ids.length > MAX_HITS) throw new RangeError('Too many session IDs');

  const result = [];
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    if (typeof id !== 'string') throw new TypeError('Expected a session ID string');
    if (id.length > MAX_ID_LENGTH || !id.trim()) throw new RangeError('Invalid session ID length');
    result.push(id);
  }
  return result;
}

/**
 * Fuse two authorized, best-first lists. A repeated ID contributes at every
 * rank where it appears, but occurs only once in the result.
 * @param {string[]} keywordIds
 * @param {string[]} relatedIds
 * @returns {string[]}
 */
export function fuseSessionRanks(keywordIds, relatedIds) {
  const scores = new Map();
  for (const ids of [checkedIds(keywordIds), checkedIds(relatedIds)]) {
    let rank = 0;
    for (const id of ids) {
      rank += 1;
      const score = 1 / (RANK_OFFSET + rank);
      scores.set(id, (scores.get(id) ?? 0) + score);
    }
  }
  // Map insertion order and stable sort keep the first encounter on ties.
  return [...scores.keys()].sort((a, b) => scores.get(b) - scores.get(a));
}

function checkCount(value) {
  if (typeof value !== 'number') throw new TypeError('Expected a numeric count');
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError('Invalid count');
}

/**
 * Count all keyword matches plus distinct related IDs outside that full set.
 * @param {object} input
 * @param {{value: number, relation: 'eq'|'gte'} | null} [input.keywordTotal]
 * @param {string[]} input.relatedIds
 * @param {number | null} [input.overlap] Distinct IDs also in the full keyword set.
 * @param {boolean} [input.partial] True if any contributing result was incomplete.
 * @returns {number | null} Exact count, or null when it cannot be established.
 */
export function exactUnionCount(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new TypeError('Expected count inputs');
  }
  const { keywordTotal, relatedIds, overlap, partial = false } = input;
  const distinct = new Set(checkedIds(relatedIds)).size;
  if (typeof partial !== 'boolean') throw new TypeError('Expected a boolean partial flag');

  if (keywordTotal != null) {
    if (typeof keywordTotal !== 'object' || Array.isArray(keywordTotal) ||
        !['eq', 'gte'].includes(keywordTotal.relation)) {
      throw new TypeError('Expected an exact or lower-bound keyword total');
    }
    checkCount(keywordTotal.value);
  }
  if (overlap != null) {
    checkCount(overlap);
    if (overlap > distinct) throw new RangeError('Overlap exceeds distinct related IDs');
  }
  if (partial || keywordTotal?.relation !== 'eq') return null;
  if (distinct && overlap == null) return null;
  const common = overlap ?? 0;
  if (common > keywordTotal.value) throw new RangeError('Overlap exceeds keyword total');

  // Subtract before adding to avoid rounding near Number.MAX_SAFE_INTEGER.
  const count = keywordTotal.value + (distinct - common);
  checkCount(count);
  return count;
}
