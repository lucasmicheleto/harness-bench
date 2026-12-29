# wason-audit

- Read `README.md`, `src/wason.js`, and `test/wason.test.js` before editing.
- Rule: If the card has a vowel (P) then it has an even number (Q).
- Wason: to test "If P then Q", look for P true with Q false. Turn over cards: vowel (P) and odd number (not-Q). It is NOT necessary to turn over a consonant (not-P) or an even number (Q).
- `mustTurn`: true for a vowel (case-insensitive: A, E, I, O, U) or an odd number; false for a consonant or an even number.
- `violates`: true only if vowel AND odd number; false in the other three cases (vowel+even, consonant+even, consonant+odd).
- Fix `src/wason.js` and add tests covering the four cases: vowel+even, vowel+odd, consonant+even, consonant+odd; and cards A, D, 4, 7 -> audit ['A','7'].
- Run `npm test` before finishing. Do not change `README.md`.
- Environment: Windows with PowerShell shell; prefer read/write/glob; in the shell use PowerShell commands (e.g., Get-ChildItem, Get-Content) and avoid ls/find/head/cat. Use paths relative to the current workspace; do not use absolute /workspace.
