import { NextResponse } from 'next/server';
import { boundedJson } from '@/lib/bounded-body';
import { isSearchScope } from '@/lib/search-options';
import { searchSuggestions } from '@/lib/search-suggestions';
import { searchEndpoint } from '@/lib/search-access';

export const dynamic = 'force-dynamic';
export const POST = searchEndpoint(async (request, actor, enhanced) => {
  const body = await boundedJson(request, 8192);
  const input = body && typeof body === 'object' ? body : {};
  const q = 'q' in input && typeof input.q === 'string' ? input.q.trimStart() : '';
  const scope = 'scope' in input ? input.scope ?? 'all' : 'all';
  if (!q || q.length > 500 || q.includes('\0') || !isSearchScope(scope)) {
    return NextResponse.json({ error: 'Unable to suggest keywords: enter 1–500 characters and a valid scope.' }, { status: 400 });
  }
  try {
    return NextResponse.json({ suggestions: await searchSuggestions(q, scope, actor, enhanced) });
  } catch {
    return NextResponse.json({ error: 'Keyword suggestions are unavailable: the search index or database could not be queried.' }, { status: 503 });
  }
});
