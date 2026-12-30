import { describe, expect, it, vi, afterEach } from 'vitest';
import { searchSessions, mergeRanks, lexicalSessionQuery } from '../src/lib/session-search';
import { parseSearch } from '../src/lib/search-query';
import { pendingFilter } from '../src/lib/search-completion';
import { loadSearch } from '../src/components/search-workspace';
import { passages } from '../search/indexer';

afterEach(() => vi.unstubAllGlobals());
describe('search results', () => {
  const query = { q: 'alpha', scope: 'sessions', mode: 'hybrid' } as const;
  const partial = { counts: { all: null, projects: 2, sessions: null }, categoryErrors: { sessions: 'Unavailable' } };
  it('keeps sibling counts and the retry reason on a failed category', async () => {
    const fetch = vi.fn(async () => Response.json(partial, {status: 503}));
    vi.stubGlobal('fetch', fetch);
    const signal = new AbortController().signal;
    await expect(loadSearch(query, signal, {})).resolves.toEqual(partial);
    expect(fetch).toHaveBeenCalledWith('/api/v1/search', expect.objectContaining({
      method: 'POST', cache: 'no-store', redirect: 'error', signal, body: JSON.stringify(query),
    }));
  });
  it('does not render results from unrelated errors or incomplete replies', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(Response.json({...partial, error:'Server failed'}, {status: 500}))
      .mockResolvedValueOnce(Response.json({error:'Index unavailable'}, {status: 503}));
    vi.stubGlobal('fetch', fetch);
    const signal = new AbortController().signal;
    await expect(loadSearch(query, signal, {})).resolves.toBe('Server failed');
    await expect(loadSearch(query, signal, {})).resolves.toBe('Index unavailable');
  });
});

describe('search completions', () => {
  it('round-trips quoted completions while preserving the rest of the query', () => {
    const pending = pendingFilter('note project:pcp -task:"Fix lo')!;
    expect(pending.prefix).toBe('Fix lo');
    const query = parseSearch(pending.complete('Fix login "flow"'));
    expect(query.keywords).toBe('note');
    expect(query.filters[1]).toMatchObject({ key: 'task', exclude: true, value: 'Fix login "flow"' });
  });
  it('does not let vector-only matches bypass required phrases', async () => {
    const fetch = vi.fn(async () => Response.json({ hits: { hits: [], total: { value: 0, relation: 'eq' } } }));
    vi.stubGlobal('fetch', fetch);
    await searchSessions('help', ['a'], 'hybrid', true, ['login failed']);
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/_search$/), expect.objectContaining({
      body: expect.stringContaining('"query":"login failed","type":"phrase"'),
    }));
  });
});

describe('private session search', () => {
  it('includes late transcript content and empty sessions', () => {
    const parts = passages({title:'Example',summary:'',messages:[{content:'字'.repeat(9000)+'TAIL'}]});
    expect(parts.at(-1)).toContain('TAIL');
    expect(passages({title:'Empty',summary:'',messages:[]})).toEqual(['title: Empty | text: Empty']);
  });
  it('deduplicates hits and rewards agreement between lexical and semantic ranking', () => {
    const hit = (_id: string) => ({_id});
    expect(mergeRanks([[hit('a'),hit('b')],[hit('c'),hit('b')]])).toEqual(['b','a','c']);
  });
  it('skips upstream requests for an empty visibility set', async () => {
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
    expect((await searchSessions('example', [])).ids).toEqual([]); expect(fetch).not.toHaveBeenCalled();
  });
  it('shares a keyword predicate with count-only callers, including an empty ACL', () => {
    expect(lexicalSessionQuery('example', [])).toEqual({ match_none: {} });
    expect(lexicalSessionQuery('example', ['mine'])).toEqual({ bool: { filter: [{terms:{sid:['mine']}}],
      must: [{multi_match:{query:'example',fields:['title^4','summary^2','messages.content']}}] } });
  });
  it('filters both branches and counts related hits only when absent from the full lexical set', async () => {
    const allowed = ['mine', 'related', 'keyword-on-another-page'];
    const fetch = vi.fn(async (url: string, init: RequestInit) => {
      const request = JSON.parse(String(init.body));
      if (url.endsWith('/api/embed')) return Response.json({embeddings:[Array(768).fill(0.1)]});
      if (request.query.nested) {
        expect(request.query.nested.query.knn['passages.vector'].filter).toEqual({terms:{sid:allowed}});
        return Response.json({hits:{hits:[{_id:'related'},{_id:'keyword-on-another-page'},{_id:'forbidden'}]}});
      }
      expect(request.query).toEqual(lexicalSessionQuery('example', allowed));
      expect(request.track_total_hits).toBe(true);
      expect(request.aggs.overlap.filter.terms.sid).toEqual(['related','keyword-on-another-page']);
      return Response.json({hits:{total:{value:2,relation:'eq'},hits:[{_id:'mine'}]}, aggregations:{overlap:{doc_count:1}}});
    });
    vi.stubGlobal('fetch', fetch);
    expect(await searchSessions('example', allowed)).toEqual({ids:['mine','related','keyword-on-another-page'],total:3,semantic:true});
  });
  it('rejects an unsafe combined count before exposing ranked hits', async () => {
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      if (url.endsWith('/api/embed')) return Response.json({embeddings:[Array(768).fill(0.1)]});
      if (JSON.parse(String(init.body)).query.nested) return Response.json({hits:{hits:[{_id:'related'}]}});
      return Response.json({hits:{total:{value:Number.MAX_SAFE_INTEGER,relation:'eq'},hits:[]},
        aggregations:{overlap:{doc_count:0}}});
    });
    await expect(searchSessions('example', ['related'])).rejects.toThrow(RangeError);
  });
  it('keeps the full exact keyword total when inference fails', async () => {
    vi.stubGlobal('fetch', async (url: string) => url.endsWith('/api/embed') ? new Response('',{status:503})
      : Response.json({hits:{hits:[{_id:'a'}],total:{value:10123,relation:'eq'}}}));
    expect(await searchSessions('hello')).toEqual({ids:['a'],total:10123,semantic:false});
  });
  it.each([
    { hits: { total: { relation: 'gte', value: 10000 }, hits: [] } },
    { hits: { hits: [] } },
    { hits: { total: { relation: 'eq', value: 0 }, hits: [] }, timed_out: true },
    { hits: { total: { relation: 'eq', value: 0 }, hits: [] }, _shards: { failed: 1 } },
  ])('never reports a partial or missing total as exact', async body => {
    vi.stubGlobal('fetch', async () => Response.json(body));
    await expect(searchSessions('hello', undefined, 'keyword')).rejects.toThrow();
  });
});
