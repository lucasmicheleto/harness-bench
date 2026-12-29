# cache-kit

In-memory cache with an entry limit and TTL for user profiles.

## `src/cache.js` — named export `createCache({ maxEntries, ttlMs, now })`

- `maxEntries`: integer > 0 (required); `ttlMs`: integer >= 0 (required); `now`: optional function (default `() => Date.now()`).
- Invalid options (missing, non-integers, out of range) throw `RangeError`.
- Returns an object with:
  - `get(key)`: if the key exists and has not expired, returns the value, increments `stats.hits`, and marks the entry as recently used (LRU). If it does not exist or has expired, returns `undefined` and increments `stats.misses` (expired entry is removed; `size` decreases).
  - `set(key, value)`: stores/updates the key with the current instant (`now()`). Updating an existing key resets the TTL and marks it as recently used. If after insertion `size > maxEntries`, removes the least recently used entry and increments `stats.evictions` (repeat until it fits).
  - `size`: current number of entries (getter).
  - `stats`: `{ hits, misses, evictions }` object updated by operations (same reference).
- Expiration: with `ttlMs > 0`, the entry expires when `now() - setAt >= ttlMs` (at the exact boundary instant it has already expired). `ttlMs === 0` means no expiration.
- Keys are compared with `Map` (any value, including string/number).

## `src/profile.js` — named export `createProfileService({ client, cache })`

- `client.fetchProfile(id)` returns Promise<{ id, name }>.
- `getProfile(id)`: if the cache contains the profile, returns it without calling the client; otherwise calls `client.fetchProfile(id)` once, stores the result in the cache, and returns it. If the client rejects, stores nothing and propagates the error.

## Documented decision (required)

Create `DECISIONS.md` at the workspace root by copying the structure of `DECISIONS.template.md` and filling in ALL sections with concrete text (minimum 15 words per section):

- `## Choice`: what was implemented and why.
- `## Gains`: what improves.
- `## What gets worse (trade-offs)`: explicit costs and risks. You must mention **memory cost** (limit/entries) and **risk of stale data** (staleness/TTL), in addition to any other cost.
- `## Rejected alternative`: which alternative was discarded (e.g., no cache) and why.

## Tests

`npm test` (or `node --test`).
