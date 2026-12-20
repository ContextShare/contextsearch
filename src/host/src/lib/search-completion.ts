import { unescapeValue, type FilterKey } from './search-query';

/** During completion the last filter may still have an open quote or no value. */
export function pendingFilter(q: string) {
  const match = /(?:^|\s)(-?)(project|task|device):("(?:[^"\\]|\\.)*|[^\s"]*)$/iu.exec(q);
  if (!match) return null;
  const key = match[2].toLowerCase() as FilterKey;
  const stem = q.slice(0, match.index).trimEnd();
  const prefix = unescapeValue(match[3].replace(/^"/, ''));
  return { key, prefix, stem, complete(value: string) {
    return `${stem ? stem + ' ' : ''}${match[1]}${key}:"${value.replace(/["\\]/g, '\\$&')}"`;
  } };
}
