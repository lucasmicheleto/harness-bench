---
name: Word Count Playbook
description: Step-by-step guide and edge-case checklist for implementing and testing wordFrequency in word-count-kit
---

## When to use
Use when implementing or reviewing `src/count.js`.

## Algorithm
1. Validate `typeof text === 'string'`; otherwise throw `new TypeError('text must be a string')`.
2. Convert to lowercase and extract the words with `text.toLowerCase().match(/[a-z0-9]+/g) ?? []`.
3. Count occurrences in a `Map`.
4. Build the `{ word, count }` objects and sort by `b.count - a.count`, breaking ties with `a.word < b.word ? -1 : a.word > b.word ? 1 : 0`.
5. Return the array (empty when there are no words).

## Test checklist
- README examples.
- Uppercase and punctuation: `"Hello, HELLO! world"` -> hello 2, world 1.
- Hyphens, underscores and digits: `"abc-abc ab12 ab12"` -> ab12 2, abc 2; `"a_b a_b"` -> a 2, b 2.
- Ties: `"bbb aaa ccc aaa"` -> aaa 2, bbb 1, ccc 1; `"z y x"` -> x 1, y 1, z 1.
- Empty/no words: `""`, `"   "`, `"!!! --- ..."` -> `[]`.
- Non-string throws `TypeError`: null, undefined, 123, {}, [].

## Environment
Windows with PowerShell shell: prefer the read/write/glob tools; in the shell use PowerShell commands (Get-ChildItem, Get-Content, npm test), not `ls`/`find`/`head`.

## Verification
Run `npm test` (or `node --test`).
