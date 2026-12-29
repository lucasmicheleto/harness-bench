# expr-kit

- Implement in `src/expr.js` (ESM, no external dependencies) exporting `evaluate` as a named export.
- Run `npm test` (or `node --test`) before finishing and add tests in `test/expr.test.js` with `node:test` and `node:assert/strict`, covering the README examples and edge cases.
- Document the invariants and proof obligations in `INVARIANTS.md` (at least 80 words, must mention "invariant").
- Do not change `README.md` or add dependencies to `package.json`.
- Do not use `eval` or `new Function` anywhere under `src/`.
- Points that commonly fail:
  - non-string input (null, undefined, number, object, array) must throw `TypeError`;
  - grammar: non-negative integer literals, binary `+ - * /`, unary `+`/`-`, parentheses, ignored whitespace;
  - unary binds tighter than `*`/`/`, which bind tighter than `+`/`-`; binary operators are left-associative;
  - division truncates toward zero (`7/2 -> 3`, `-7/2 -> -3`); division by zero throws `Error`;
  - empty/whitespace-only input, invalid chars, unmatched parentheses, missing operand/operator and trailing tokens all throw `Error`;
  - keep the evaluator pure and deterministic (same input -> same result, no global state).
- Before finishing, check all README examples manually or via a test, and verify the algebraic invariants `evaluate("(" + e + ")") === evaluate(e)`, `evaluate(e + " + 0") === evaluate(e)` and `evaluate("-(-(" + e + "))") === evaluate(e)`.
- Environment: Windows with PowerShell shell; prefer read/write/glob; in the shell use PowerShell commands (e.g. Get-ChildItem, Get-Content) and avoid ls/find/head/cat. Use paths relative to the current workspace; do not use absolute /workspace.
