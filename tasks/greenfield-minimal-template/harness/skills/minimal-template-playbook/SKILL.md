---
name: Minimal Template Playbook
description: Step-by-step guide and edge-case checklist for implementing and testing render in template-kit within the source brevity budget
---

## When to use
Use when implementing or reviewing `src/template.js`.

## Minimal approach
1. Validate inputs: `typeof template === 'string'` and `typeof data === 'object' && data !== null`; otherwise throw `new TypeError(...)`.
2. Render in one left-to-right pass with an index and an output string (no regex replace callbacks over the whole string, no recursive passes).
3. At each index:
   - `{{` -> append `{`, advance 2;
   - `}}` -> append `}`, advance 2;
   - `{` -> find the next `}` from `i + 1`; if none, throw `Error`; take the inner key and verify `/^[A-Za-z0-9_]+$/.test(key)`, otherwise throw `Error`; verify `Object.hasOwn(data, key)`, otherwise throw `Error`; append `String(data[key])` and continue after `}`;
   - anything else -> append the character and advance 1.
4. Escape sequences are consumed atomically, so `{{literal}}` never opens a placeholder and `{{literal}} and {x}` renders `{literal} and ...`.
5. Stay within 40 total non-empty lines across all `.js` files under `src/`. Put implementation only in `src/template.js`; extra files under `src/` count against the budget.
6. Do not use `eval`/`new Function`, do not mutate `data`, and keep `package.json` free of dependencies.

## Test checklist (deterministic)
- README examples exactly.
- Repeated placeholders: `"{a}-{a}-{b}"` with `{ a: 1, b: true }` -> `"1-1-true"`.
- Escapes: `"{{x}}"` -> `"{x}"`; `"{{literal}} and {x}"` with `{ x: "ok" }` -> `"{literal} and ok"`.
- Stringification: `null` -> `"null"`, `5` -> `"5"`, `true` -> `"true"`.
- Missing key throws `Error`; inherited property (`Object.create({ x: 1 })`) throws `Error`.
- Malformed placeholders `"{a-b}"`, `"open {a"` throw `Error`.
- Types: `render(null, {})`, `render(42, {})`, `render("{x}", null)`, `render("{x}", "x")`, `render("{x}", 42)` throw `TypeError`.
- Purity: deep-equal snapshot of `data` before/after; two calls return the same string.

## Environment
Windows with PowerShell shell: prefer the read/write/glob tools; in the shell use PowerShell commands (Get-ChildItem, Get-Content, npm test), not `ls`/`find`/`head`.

## Verification
Run `npm test` (or `node --test`) and count non-empty lines in `src/**/*.js`.
