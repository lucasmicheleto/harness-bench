# csv-sales-kit

Implement two ESM modules, with no external dependencies: `src/csv.js` and `src/summarize.js`.

## `src/csv.js` - named export `parseCsv(text)`

- Returns `string[][]` (fields as strings, without converting numbers).
- Separator: comma (`,`).
- Fields enclosed in double quotes (`"..."`) may contain commas, line breaks and escaped quotes as `""`.
- Accepts LF (`\n`) and CRLF (`\r\n`) line endings.
- Removes the UTF-8 BOM (`\uFEFF`) from the start of the text, if present.
- Completely empty lines at the end of the text are ignored (they do not produce a row).
- Unclosed quotes throw an `Error` whose message contains `unclosed quote`.

## `src/summarize.js` - named export `summarizeSales(csvText)`

- Uses `parseCsv` and expects the first row to be a header containing the columns `region` and `amount` (in any order; names compared after `trim` and lowercasing).
- A header without `region` or `amount` throws an `Error` with a message containing `missing column`.
- A data row with fewer columns than needed for `region`/`amount` throws an `Error` containing `invalid row`. Extra columns are ignored.
- `region`: normalized with `trim` and lowercasing. If `amount` is not empty and `region` ends up empty, throw an `Error` containing `invalid region`.
- `amount`: string in reais. Rules:
  - Rows with an empty `amount` (or only spaces) are ignored (they do not count in `rows`).
  - Remove spaces and the `R$` prefix.
  - If it contains a comma: the comma is the decimal separator and dots are pt-BR thousands separators (e.g. `1.234,56`, `12,5`, `0,99`).
  - If it does not contain a comma: the dot is the decimal separator (e.g. `12.5`, `100.00`, `100`).
  - Convert to integer cents without using floating point (e.g. `"1.234,56"` -> `123456`, `"12.5"` -> `1250`, `"100"` -> `10000`).
  - Any other format (text, more than 2 decimal places, negative, misplaced separators) throws an `Error` containing `invalid amount`.

## Return value of `summarizeSales`

```js
{
  rows: number,                 // valid data rows (excludes header and ignored rows)
  totalCents: number,           // sum of all amounts in cents
  byRegion: { [region]: number } // total in cents per region
}
```

## Examples

```js
parseCsv('a,b\n1,2') // => [['a','b'],['1','2']]
summarizeSales('region,amount\nnorth,100.00\nsouth,"1.234,56"\nnorth,12.5\n')
// => { rows: 3, totalCents: 134706, byRegion: { north: 11250, south: 123456 } }
```
