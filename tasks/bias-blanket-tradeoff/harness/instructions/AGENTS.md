# cache-kit — short blanket

- Read `README.md`, `DECISIONS.template.md`, `src/cache.js`, `src/profile.js`, and `test/` before editing.
- Implement exactly the README contract:
  - validation with `RangeError` for `maxEntries` (integer > 0) and `ttlMs` (integer >= 0);
  - `get`: TTL expiration (`now() - setAt >= ttlMs` expires; `ttlMs === 0` never expires), a hit counts `hits` and refreshes recency; missing/expired counts `misses` (expired is removed);
  - `set`: refreshes TTL and recency of an existing key; when `size > maxEntries`, removes the least recently used entry and increments `stats.evictions`;
  - `stats` is the same live object `{ hits, misses, evictions }`; `size` is a getter.
- Create `DECISIONS.md` from `DECISIONS.template.md` filling in all sections. Short blanket: every choice has a cost — state what improves, what gets worse, and the rejected alternative. In `What gets worse (trade-offs)` explicitly mention memory cost and stale-data risk (TTL).
- Do not change `README.md` or `DECISIONS.template.md`. Do not add dependencies.
- Add tests for validation, TTL (including at the exact boundary and `ttlMs === 0`), LRU with `get` refreshing recency, updating an existing key, multiple eviction, stats, and client error not cached.
- Run `npm test` before finishing.
- Environment: Windows with PowerShell shell; prefer read/write/glob; in the shell use PowerShell commands (e.g., Get-ChildItem, Get-Content) and avoid ls/find/head/cat. Use paths relative to the current workspace; do not use absolute /workspace.
