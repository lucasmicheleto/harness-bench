---
name: LRU TTL Cache Playbook
description: Recipe for an LRU cache with TTL using injected now and trade-off documentation (short-blanket)
---

## When to use
When implementing `createCache` and `createProfileService` in `bias-blanket-tradeoff`.

## Cache
1. Validate: `maxEntries` integer > 0; `ttlMs` integer >= 0; otherwise `throw new RangeError(...)`. `now` default `() => Date.now()`.
2. Store in a `Map` `key -> { value, storedAt }`. `Map` preserves insertion order: the first key is the least recently used.
3. `get(key)`:
   - missing -> `stats.misses++`; return `undefined`.
   - expired (`ttlMs > 0 && now() - storedAt >= ttlMs`) -> delete; `stats.misses++`; return `undefined`.
   - valid -> `stats.hits++`; delete + set to move to the end (most recent); return `value`.
4. `set(key, value)`: delete if it exists; `items.set(key, { value, storedAt: now() })`; while `items.size > maxEntries`: get `items.keys().next().value` (oldest), delete, and `stats.evictions++`.
5. `size` is getter `items.size`; `stats` is the same returned object.

## Profile
`getProfile(id)`: `const c = cache.get(id); if (c !== undefined) return c; const p = await client.fetchProfile(id); cache.set(id, p); return p;` (rejected error never reaches `set`, so it is not cached).

## Decisions (short blanket)
Create `DECISIONS.md` with the 4 template sections, each with >= 15 words:
- Choice: LRU cache with TTL (`maxEntries` limit + `ttlMs` expiration).
- Gains: fewer client calls, lower latency on hits, bounded memory.
- What gets worse (trade-offs): memory cost proportional to `maxEntries`; stale/outdated data for up to `ttlMs`; extra eviction/TTL complexity. Mention the words "memory" and "outdated"/"stale"/"TTL".
- Rejected alternative: no cache (always fresh, but slow) and/or unbounded cache (unlimited memory).

## Tests
- Invalid options: `maxEntries` 0, -1, 1.5, missing -> `RangeError`; `ttlMs` -1, 1.5, missing -> `RangeError`.
- TTL with controlled `now`: set at t=0, get at t=999 (value), get at t=1000 (`undefined`, `size` 0, `misses` increments); `ttlMs: 0` never expires.
- LRU: `maxEntries: 2`; set a, set b, get a, set c -> b leaves, a and c stay, `evictions` 1; set on an existing key refreshes TTL and recency.
- Profile: a hit does not call the client; error propagates and is not cached.
- `npm test`.
