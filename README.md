# @contextshare/contextsearch

Search owns enhanced results, suggestions, index status, the task index, ranking and the OpenSearch worker.

## ContextShare integration

The full application imports the reviewed [host sources](src/host) and their
tests from the versioned package. The core build verifies every destination
and checksum before compiling. Host modules run inside the authenticated
application with its existing database, authorization and audit boundaries.
The plain build excludes these modules. Core 0.4.84 or newer in the 0.4
series supports this integration.

The original implementation and history through
[core 0.4.51](https://github.com/ContextShare/contextshare/tree/2b4b28f)
remain available for comparison. Make feature changes in this repository.
Jenkins checks the library on push. The core integration suite runs the host
tests from the packaged sources against a disposable database.

## Library entry point

Version 0.2.5 is a zero-dependency ES module for Node.js 22. It combines
keyword and related session rankings and calculates an exact union count
when the search provider supplies enough information.

Pass only opaque IDs and counts that the caller has authorized for the same
query and visibility scope. The ranking library has no network, storage or permission
checks. The host retrieves candidates, enforces filters, checks visibility
again before displaying results and supplies titles and excerpts.
Results and suggestions clear when the query or account changes. If one
category is unavailable, other counts remain visible while you retry.

## Example

```js
import { fuseSessionRanks, exactUnionCount } from '@contextshare/contextsearch';

const keywordIds = ['alpha', 'shared'];
const relatedIds = ['beta', 'shared'];
const ranked = fuseSessionRanks(keywordIds, relatedIds);
// ['shared', 'alpha', 'beta']

const total = exactUnionCount({
  keywordTotal: { value: 125, relation: 'eq' },
  relatedIds,
  overlap: 1,
});
// 126 matches across all pages
```

## API and limits

Both functions accept dense arrays of up to 30 IDs per source. Each ID is a
nonblank string of at most 256 UTF-16 code units. Matching preserves case,
spacing and Unicode representation. Neither function modifies its inputs.

### `fuseSessionRanks(keywordIds, relatedIds)`

Supply best-first lists. Pass `[]` for an unused source, including related
hits when the query requires an exact phrase. Each occurrence adds
`1 / (60 + rank)` to the ID's score, starting at rank 1 in each list.
Repeated IDs contribute at each position, matching core's ranking behavior.
The returned array contains each ID once, highest score first. Ties follow
first appearance, scanning keyword IDs before related IDs. The result can
contain up to 60 IDs. Core applies the 20-hit display limit.

### `exactUnionCount({ keywordTotal, relatedIds, overlap, partial })`

Supply the full keyword total as `{ value, relation: 'eq' }`. The required
`relatedIds` list contains all retrieved related hits. `overlap` counts the
distinct related IDs that also match **any keyword page**. A match on a later
page still counts toward overlap. The result is the keyword total plus the
number of distinct related IDs outside that set.

- Return value `0` means a known empty union. An empty related list permits
  omitting `overlap`.
- The function returns `null` for a missing or null keyword total, a lower
  bound (`relation: 'gte'`), or missing or null overlap with related hits.
  Set `partial: true` for a timeout, shard failure or other incomplete result
  to return `null` even when a provider reports an exact total. It defaults
  to `false`.
- All supplied counts and the result must be nonnegative safe integers.
  Overlap cannot exceed either the distinct related count or an exact
  keyword total. Invalid types or relations throw `TypeError`. Invalid
  lengths, impossible counts and overflow throw `RangeError`.

## Offline tests

Jenkins runs `test/index.test.mjs` on push. These checks use
synthetic IDs and Node's built-in test runner. No package install, credentials
or search services are required.

## Core references

The compatibility baseline is ContextShare core revision `9b10374`. See the
[ranking and full-set count logic](https://github.com/ContextShare/contextshare/blob/9b1037404875e1553bf2bfd9dd07302c06ead25f/src/lib/session-search.ts),
[visibility and page handling](https://github.com/ContextShare/contextshare/blob/9b1037404875e1553bf2bfd9dd07302c06ead25f/src/lib/search-catalog.ts)
and [scoped search behavior](https://github.com/ContextShare/contextshare/blob/9b1037404875e1553bf2bfd9dd07302c06ead25f/docs/scoped-search.md).

### Delivery

Jenkins runs the package tests offline and publishes the verified npm archive,
source and SHA-256 manifest to the private Linux worker registry keyed by full
Git commit. A successful job triggers the core integration pipeline through
its Jenkins upstream subscription. The application checks the current main
revision again before deployment. Package publication alone never deploys.

### Shared components

Initialize the pinned [ContextShare CDK](https://github.com/ContextShare/contextsharecdk)
with `git submodule update --init --checkout -- lib` before packaging.
Jenkins runs `ci/verify.sh` on push. The host supplies React and the shared
controls at build time. Standalone library checks need no submodule.
