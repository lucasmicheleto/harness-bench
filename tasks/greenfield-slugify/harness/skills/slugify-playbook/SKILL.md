---
name: Slugify Playbook
description: Step-by-step guide and edge-case checklist for implementing and testing slugify in slugify-kit
---

## When to use
Use when implementing or reviewing `src/slugify.js`.

## Algorithm
1. Validate `typeof input === 'string'`; otherwise throw `new TypeError('input must be a string')`.
2. Remove diacritics: `input.normalize('NFD')` and strip combining marks from the Unicode range U+0300 to U+036F.
3. Convert to lowercase.
4. Read `separator` from `options` (default `'-'`) and `maxLength` (optional).
5. Replace sequences of characters outside `[a-z0-9]` with the separator using a replacement function (`replace(/[^a-z0-9]+/g, () => sep)`), so `$` in the separator is not interpreted.
6. Remove the separator from the start and end with `startsWith`/`endsWith` and `slice` (avoid a regex built from the separator).
7. If `maxLength` is a finite number greater than zero: truncate with `slice(0, maxLength)` and remove leftover separators at the end.

## Test checklist
- README examples.
- Accents and uppercase: `"Café, World!"` -> `"cafe-world"`, `"Résumé Naïve"` -> `"resume-naive"`.
- Multiple separators: `"Café__With--Milk"` -> `"cafe-with-milk"`.
- Empty/only symbols: `""`, `"   "`, `"!!! @#$"` -> `""`.
- Non-string throws `TypeError`: null, undefined, 123, {}, [].
- `separator`: `"_"`, `"."`, `"+"` (test `"a b"` with `"+"` -> `"a+b"` and `"a.b c"` with `"."` -> `"a.b.c"`).
- `maxLength`: `"abcdefghijkl"` with 10 -> `"abcdefghij"`, `"hello world"` with 6 -> `"hello"`, `"hello world"` with 5 -> `"hello"`.
- Idempotency: `slugify(slugify(x)) === slugify(x)`.

## Verification
Run `npm test` (or `node --test`).
