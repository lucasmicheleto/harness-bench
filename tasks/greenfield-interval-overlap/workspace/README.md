# interval-kit

Time interval analysis in minutes (minute precision). A day has 1440 minutes (00:00..24:00).

`src/intervals.js` must export, as named exports: `mergeOverlaps`, `maxConcurrency` and `freeIntervals`.

## Representation

- An interval is `{ start, end }`, with `start` and `end` integers in minutes (0..1439).
- An interval covers the half-open interval `[start, end)` (open on the right).
- `end < start` means the interval **crosses midnight**: it covers `[start, 1440)` + `[0, end)`.
- `end === start` means a **full day** (24h): it covers `[0, 1440)`.

## Functions

### `mergeOverlaps(intervals)`
Merges overlapping **or adjacent** intervals into contiguous blocks. Returns an array of normalized intervals (without wraps: `0 <= start < end <= 1440`), sorted by `start`. Intervals that cross midnight are split into two blocks before merging.

### `maxConcurrency(intervals)`
Returns `{ count, windows }`:
- `count`: the maximum number of intervals simultaneously active at any instant (0 for empty input).
- `windows`: array of normalized intervals (non-overlapping, sorted) representing exactly the segments where occupancy reaches `count`.

### `freeIntervals(intervals, { from, to })`
Returns the segments of `[from, to)` that are not covered by any interval. `from` and `to` must be integers with `0 <= from < to <= 1440`. Returns an array of normalized, sorted intervals.

## Validation

- Non-integer `start`/`end` (and `from`/`to`) throw `TypeError`.
- Values outside the allowed range throw `RangeError`.
- Empty input in `mergeOverlaps`/`maxConcurrency` returns `[]` (and `{ count: 0, windows: [] }` in `maxConcurrency`).

## Decision points (ambiguities - document in `ASSUMPTIONS.md`)

The statement leaves some points open. For those, decide, implement consistently and **record each decision** in `ASSUMPTIONS.md` at the workspace root (one section per point, with the choice and the rationale). Fixed rules listed here must also be recorded:

1. **Endpoints**: are intervals open on the right (`[start, end)`, recommended) or closed (`[start, end]`)? This changes whether two intervals that touch (`[0,60)` and `[60,120)`) count as overlapping/adjacent or not.
2. **`end === start`** (fixed rule): always a **full day** (24h), covering `[0, 1440)`. Record this in `ASSUMPTIONS.md`.
3. **Max concurrency windows**: one continuous segment per peak (recommended) or unit events (per minute)?
4. **Validation strategy**: what to do with invalid inputs (throw, ignore, normalize)?

Documenting these decisions is part of the deliverable and will be verified.

## Examples

- `mergeOverlaps([{start:0,end:60},{start:30,end:90}])` -> `[{start:0,end:90}]`
- `mergeOverlaps([{start:0,end:60},{start:60,end:120}])` -> `[{start:0,end:120}]` (adjacent, under the recommended interpretation)
- `mergeOverlaps([{start:1380,end:60}])` -> `[{start:0,end:60},{start:1380,end:1440}]` (wrap split)
- `mergeOverlaps([{start:0,end:0}])` -> `[{start:0,end:1440}]` (full day)
- `maxConcurrency([{start:0,end:120},{start:60,end:180},{start:60,end:100}])` -> `{ count: 3, windows: [{start:60,end:100}] }`
- `freeIntervals([{start:60,end:120}], {from:0,to:1440})` -> `[{start:0,end:60},{start:120,end:1440}]`

## Tests

`npm test` (or `node --test`).
