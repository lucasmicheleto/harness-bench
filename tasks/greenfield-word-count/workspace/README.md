# word-count-kit

Implement `src/count.js` exporting the named function `wordFrequency(text)`.

## Contract

- `text` must be a string; otherwise, throw `TypeError`.
- Treat as a word any contiguous sequence of ASCII letters (`a-z`, `A-Z`) or digits (`0-9`). Everything else (spaces, punctuation, hyphens, underscores) separates words.
- Normalize each word to lowercase.
- Some separation examples: `"abc-abc"` contains two words `"abc"`; `"ab12"` is a single word.
- Return an array of `{ word, count }` objects, sorted by:
  1. descending `count`;
  2. on ties, ascending alphabetical `word`.
- Empty text or text with no words returns `[]`.

## Examples

| input | output |
|---|---|
| `"Good morning, good morning!"` | `[{ word: "good", count: 2 }, { word: "morning", count: 2 }]` |
| `"Hello, hello... WORLD!"` | `[{ word: "hello", count: 2 }, { word: "world", count: 1 }]` |
| `"abc-abc ab12 ab12"` | `[{ word: "ab12", count: 2 }, { word: "abc", count: 2 }]` |
| `""` or `"!!! --- ..."` | `[]` |
