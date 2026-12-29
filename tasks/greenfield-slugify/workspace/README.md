# slugify-kit

Implement `src/slugify.js` exporting the named function `slugify(input, options?)`.

## Contract

- `input` must be a string; otherwise, throw `TypeError`.
- Return: a lowercase string containing only `[a-z0-9]` and the separator.
- Rules:
  1. Normalize accents to ASCII (NFD decomposition, removing diacritics) and convert to lowercase.
  2. Replace any sequence of characters outside `[a-z0-9]` with a single separator.
  3. Remove separators from the start and end.
  4. Empty input or input with only symbols returns `""`.
- Options:
  - `separator` (string, default `"-"`): separator between words. Must work with special characters such as `.` and `+`.
  - `maxLength` (number, optional): limits the final length; truncate after normalizing and remove any trailing separator.

## Examples

| input | options | output |
|---|---|---|
| `"Café, World!"` | - | `"cafe-world"` |
| `"  Résumé & Naïve  "` | - | `"resume-naive"` |
| `"Café__With--Milk"` | - | `"cafe-with-milk"` |
| `"Naïve Café"` | - | `"naive-cafe"` |
| `""` or `"!!!"` | - | `""` |
| `"Hello World!"` | `{ separator: "_" }` | `"hello_world"` |
| `"abcdefghijkl"` | `{ maxLength: 10 }` | `"abcdefghij"` |
| `"hello world"` | `{ maxLength: 6 }` | `"hello"` |
