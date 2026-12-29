---
name: Expression Evaluator Playbook
description: Step-by-step guide for implementing, proving and testing evaluate(expr) in expr-kit
---

## When to use
Use when implementing or reviewing `src/expr.js` and `INVARIANTS.md`.

## Algorithm: tokenizer + recursive-descent parser
1. Validate `typeof expr === 'string'`; otherwise throw `new TypeError('expr must be a string')`.
2. Tokenize into `number`, `op` (`+ - * /`), `lparen`, `rparen` tokens; skip whitespace. Reject any unknown character with an `Error`.
3. Parse with recursive descent matching the grammar:
   - `parseExpr`: `left = parseTerm()`; while next token is `+`/`-`, consume and apply to `parseTerm()`.
   - `parseTerm`: `left = parseUnary()`; while next token is `*`/`/`, consume; for `/`, if the divisor evaluates to `0`, throw `Error`; otherwise apply.
   - `parseUnary`: if next token is unary `+`/`-`, consume and recurse into `parseUnary`; else `parsePrimary`.
   - `parsePrimary`: number token -> its integer value; `(` -> `parseExpr()` then require `)`; otherwise throw `Error` for missing operand.
4. After parsing, require all tokens consumed; any trailing token throws `Error`.
5. Use `Math.trunc(a / b)` for division so it truncates toward zero (`-7 / 2 -> -3`).

## Error handling checklist
- Non-string -> `TypeError` (null, undefined, 123, {}, []).
- Empty/whitespace-only -> `Error`.
- Invalid characters (`abc`, `1 $ 2`) -> `Error`.
- Unmatched parentheses (`(1+2`, `1+2)`) -> `Error`.
- Missing operand/operator (`1 +`, `1 2`, `1 + * 2`) -> `Error`.
- Trailing tokens and division by zero (`3/0`) -> `Error`.

## INVARIANTS.md template
State at least 80 words and include the word "invariant":
- Grammar/precedence invariant: parse tree structure and left-associativity.
- Error contract: `TypeError` for non-strings; `Error` for malformed input and division by zero.
- Algebraic invariants: `evaluate("(" + e + ")") === evaluate(e)`, `evaluate(e + " + 0") === evaluate(e)`, `evaluate("-(-(" + e + "))") === evaluate(e)`.
- Purity/determinism and no `eval`/`new Function`.
- Test strategy: README examples plus seeded property tests against a reference oracle and exhaustive enumeration of small expression trees.

## Deterministic seeded tests
Use a fixed-seed PRNG (for example `mulberry32`) to generate expression trees (depth <= 3, leaves 0..9, ops `+ - * /` with division guarded by checking the divisor value is non-zero), serialize with random whitespace, and compare `evaluate(expr)` with a reference evaluator. Finish by running `npm test` (or `node --test`).

## Environment
Windows with PowerShell shell: prefer the read/write/glob tools; in the shell use PowerShell commands (Get-ChildItem, Get-Content, npm test), not `ls`/`find`/`head`.
