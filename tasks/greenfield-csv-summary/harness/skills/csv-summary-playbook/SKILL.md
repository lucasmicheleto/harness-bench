---
name: Csv Summary Playbook
description: Recipe for parseCsv and summarizeSales with cents arithmetic and CSV edge cases
---

## Parse CSV
Use a simple state machine over the characters:
1. If the text starts with `\uFEFF`, remove the first character.
2. Keep `rows`, `row`, `field`, `inQuotes` and `i`.
3. Inside quotes: `""` becomes `"`; a lone `"` closes the quotes; any other character (including `\n` and `,`) goes into the field.
4. Outside quotes: `"` only opens quotes if the field is empty (or treat quotes in the middle as literal); `,` closes the field; `\n` closes the field and row; `\r\n` does the same (ignore `\r` before `\n`); other characters go into the field.
5. At the end: if `inQuotes` is true throw `Error('unclosed quote')`; if there is a pending field/row append it; remove fully empty rows from the end.

## Cents without floats
- Clean `amount`: `trim`, remove the `R$` prefix and spaces.
- If it contains a comma: validate the integer part (digits with thousands dots in groups of 3) and the decimal part with 1 or 2 digits; remove the dots from the integer part.
- If it does not contain a comma: validate `^\d+(\.\d{1,2})?$`; split the integer and decimal parts.
- `cents = Number(integer) * 100 + Number(decimal.padEnd(2, '0'))`; an empty integer becomes 0; do not use `parseFloat`.
- Negative values, letters, more than 2 decimal places or misplaced separators -> `Error('invalid amount: ...')`.

## Summary
- Normalize the header (`trim().toLowerCase()`), find the indices of `region` and `amount`; if either is missing -> `Error('missing column: ...')`.
- For each data row: if `row.length <= max(idxRegion, idxAmount)` -> `Error('invalid row')`; read `amountRaw`; if empty ignore the row; validate/normalize `region` (empty -> `Error('invalid region')`); add to `totalCents` and `byRegion`.
- Return `{ rows, totalCents, byRegion }`.

## Tests worth writing
BOM+CRLF+blank lines; quotes with comma, line break and `""`; unclosed quotes; header out of order/with spaces; `R$ 45,90`; `1.234,56`; `12.5`; `100`; empty amount; invalid values (`abc`, `12,34,5`, `-5`, `1.2.3`); empty region; missing column; incomplete row; extra columns.
