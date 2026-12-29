---
name: Wason Falsification
description: Checklist to implement and test conditional rules "If P then Q" without confirmation bias
---

## When to use
When implementing `mustTurn`, `audit`, or `violates` in `bias-wason-audit` (or any conditional rule).

## Rule
"If P then Q" is violated only by P true and Q false. Cases P&Q, ¬P&Q, and ¬P&¬Q are consistent with the rule; confirming is not testing.

## Truth table
| case | P | Q | violates? | action |
|---|---|---|---|---|
| P&Q | T | T | no | confirmation |
| P&¬Q | T | F | **yes** | falsifier: mandatory test |
| ¬P&Q | F | T | no | irrelevant to the rule |
| ¬P&¬Q | F | F | no | contrapositive of ¬Q: could it have a vowel? no |

## Cards
- `visible.type === 'letter'`: turn over (`mustTurn` true) only if it is a vowel (P). A consonant (¬P) never needs to be turned over.
- `visible.type === 'number'`: turn over only if it is odd (¬Q). Even (Q) never needs to be turned over.
- Example: A, D, 4, 7 -> turn over A and 7 -> `audit` = `['A', '7']`.

## Implementation
- `isVowel`: `'aeiou'.includes(String(letter).toLowerCase())`.
- `isEven`: `number % 2 === 0`.
- `mustTurn`: letter -> `isVowel(value)`; number -> `!isEven(value)`.
- `audit`: `cards.filter(mustTurn).map((c) => c.id)` (preserves order).
- `violates`: `isVowel(full.letter) && !isEven(full.number)`.

## Mandatory tests
- `violates`: (A,2) false; (A,3) true; (D,2) false; (D,3) false; (E,4) false; (e,7) true.
- `mustTurn`: A true; d false; 4 false; 7 true; 0 false; 9 true.
- `audit`: A, D, 4, 7 -> ['A','7']; empty list -> [].
- Run `npm test`.
