'use client';
import Link from 'next/link';
import { link } from '@cdk/styles';
import { searchUrl } from '@/components/session-search';
export { SessionSearch } from '@/components/session-search';

export const engineLabel = 'OpenSearch';
export const limitedHint = 'Showing a sample. Search all for more results.';

export function SearchAll({query, close}: {query: string; close: () => void}) {
  return <Link prefetch={false} href={searchUrl(query, 'all', 'keyword')} onClick={close}
    className={link + ' text-xs'}>Search all</Link>;
}
