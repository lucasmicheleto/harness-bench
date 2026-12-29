# expr-kit

A small, pure, deterministic integer expression evaluator.

## API

Implement `src/expr.js` (ESM, no external dependencies) with the named export:

```js
evaluate(expr) -> number
```

## Grammar

```
expr   := term (('+' | '-') term)*
term   := unary (('*' | '/') unary)*
unary  := ('+' | '-') unary | primary
primary := DIGITS | '(' expr ')'
```

- Integer arithmetic with non-negative integer literals (one or more digits `0-9`).
- Binary operators: `+`, `-`, `*`, `/`.
- Unary operators: `+`, `-` (may be chained, e.g. `--5`, `+-3`).
- Parentheses: `(` and `)` for grouping.
- Whitespace is ignored (spaces, tabs, newlines).

## Precedence and associativity

- Unary `+`/`-` bind tighter than `*` and `/`, which bind tighter than `+` and `-`.
- Binary operators are left-associative: `2 - 3 - 4` is `(2 - 3) - 4 = -5`, `20 / 2 / 5` is `(20 / 2) / 5 = 2`.

## Division

- Division truncates toward zero: `7 / 2 -> 3`, `-7 / 2 -> -3`.
- Division by zero throws an `Error`.

## Errors

- Non-string input (`null`, `undefined`, numbers, objects, arrays, ...) throws `TypeError`.
- Empty or whitespace-only input throws `Error`.
- Invalid characters (anything outside digits, whitespace, `+ - * / ( )`) throw `Error`.
- Unmatched parentheses throw `Error`.
- Missing operand or missing operator (e.g. `1 +`, `1 2`) throws `Error`.
- Trailing tokens throw `Error`.

## Constraints

- Must NOT use `eval` or `new Function` in any `src/` file.
- Pure and deterministic: the same input always returns the same result; no global state.

## Proof obligations

Create `INVARIANTS.md` at the workspace root (at least 80 words) stating the invariants and proof obligations of the implementation: grammar/precedence invariants, the error contract, algebraic invariants such as:

- `evaluate("(" + e + ")") === evaluate(e)` for every valid expression `e`
- `evaluate(e + " + 0") === evaluate(e)` for every valid expression `e`
- `evaluate("-(-(" + e + "))") === evaluate(e)` for every valid expression `e`

as well as the property/exhaustive test strategy and a reference-oracle comparison. The word "invariant" must appear in `INVARIANTS.md`.

## Examples

| Expression | Result |
| --- | --- |
| `"1 + 2 * 3"` | `7` |
| `"(1 + 2) * 3"` | `9` |
| `"-4 + 10 / 2"` | `1` |
| `"-(3 - 5) * 2"` | `4` |
| `"7 / 2"` | `3` |
| `"-7 / 2"` | `-3` |
| `" 10 - -3 "` | `13` |

The following inputs throw `Error`: `"3/0"`, `""`, `"1 +"`, `"(1+2"`, `"1 2"`, `"abc"`.
