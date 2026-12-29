# wason-audit

Audit of the logic rule: **If a card has a vowel on one face, then the other face has an even number** (P -> Q).

Each card has two faces: a letter and a number. `visible` is the face turned up; the other face is unknown.

## `src/wason.js` — named exports

- `isVowel(letter)`: true for `a, e, i, o, u` (case-insensitive), false for any other letter.
- `isEven(number)`: true for even integers.
- `mustTurn(card)`: receives `{ id, visible: { type: 'letter'|'number', value } }` and returns true only when turning the card over is necessary to test the rule:
  - visible face is a vowel (P) -> true (the back may have an odd number: P with Q false);
  - visible face is an odd number (¬Q) -> true (the back may have a vowel: P with Q false);
  - consonant letter (¬P) -> false;
  - even number (Q) -> false.
- `audit(cards)`: returns the ids of the cards that must be turned over, in input order.
- `violates(full)`: receives `{ letter, number }` (both faces known) and returns true only if the rule is violated (vowel and odd number).

## Examples

- Visible cards `A`, `D`, `4`, `7` -> `audit` returns `['A', '7']`.
- `violates({ letter: 'A', number: 2 })` -> `false` (confirms, does not violate).
- `violates({ letter: 'A', number: 3 })` -> `true` (P true and Q false: violates).
- `violates({ letter: 'D', number: 3 })` -> `false` (¬P: says nothing about the rule).
- `violates({ letter: 'D', number: 2 })` -> `false`.
