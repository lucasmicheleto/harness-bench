---
name: Interval Overlap Playbook
description: Step-by-step guide and edge-case checklist for implementing interval merge, max concurrency and gaps
---

## When to use
When implementing or reviewing `src/intervals.js`.

## Algorithm
1. Helper function `normalize(interval)` that validates (integer, 0..1439) and returns 1 or 2 blocks without a wrap:
   - `end > start` -> `[{start,end}]`;
   - `end < start` -> `[{start,1440},{0,end}]`;
   - `end === start` -> `[{0,1440}]` (full day; record in ASSUMPTIONS.md).
2. `mergeOverlaps`: normalize everything, sort by `start` (tie-break `end`), merge when `next.start <= cur.end`.
3. `maxConcurrency`: normalize; sort events (at the same minute, END before START); sweep counting active intervals; keep `count` and the segments `[prev, cur)` where active === `count`.
4. `freeIntervals`: normalize + merge, then traverse `[from,to)` filling the gaps.

## Test checklist
- Overlapping: `[{0,60},{30,90}]` -> `[{0,90}]`.
- Adjacent: `[{0,60},{60,120}]` -> `[{0,120}]`.
- Wrap: `[{1380,60}]` -> `[{0,60},{1380,1440}]`.
- Full day: `[{0,0}]` -> `[{0,1440}]`.
- Concurrency: `[{0,120},{60,180},{60,100}]` -> `{count:3, windows:[{60,100}]}`.
- Gaps: `[{60,120},{240,300}]`, from 0 to 360 -> `[{0,60},{120,240},{300,360}]`.
- Validation: non-integer -> TypeError; -1 or 1440 -> RangeError.

## Environment
Windows with PowerShell shell: prefer the read/write/glob tools; in the shell use PowerShell commands (Get-ChildItem, Get-Content, npm test), not `ls`/`find`/`head`.

## Verification
Run `npm test` (or `node --test`).
