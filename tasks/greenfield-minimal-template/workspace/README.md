# template-kit

A tiny, dependency-free template renderer.

## API

Create `src/template.js` (ESM) with the named export `render(template, data)`.

- `template` must be a string; otherwise throw a `TypeError`.
- `data` must be a non-null object; otherwise throw a `TypeError`.
- Replace every `{key}` placeholder, where `key` matches `[A-Za-z0-9_]+`, with `String(data[key])`.
- `key` must be an own property of `data` (`Object.hasOwn`); otherwise throw an `Error`.
- Escapes: `{{` produces a literal `{` and `}}` produces a literal `}`. Processing is left-to-right, and escaped braces never open or close placeholders.
- A `{` that is not part of `{{` opens a placeholder. The text up to the next `}` must match `[A-Za-z0-9_]+`; otherwise throw an `Error` (for example `{a-b}` or `open {a`).
- Repeated placeholders are all replaced.
- `render` must be pure: do not mutate `data`, and repeated calls return the same result.
- Do not use `eval` or `new Function`.
- `package.json` must not declare `dependencies` or `devDependencies`.
- Source brevity budget: the total number of non-empty lines across all `.js` files under `src/` must be at most 40.

## Examples

```js
render("Hello, {name}!", { name: "Ada" }); // "Hello, Ada!"
render("{a}-{a}-{b}", { a: 1, b: true }); // "1-1-true"
render("{{literal}} and {x}", { x: "ok" }); // "{literal} and ok"
render("{x}", { x: null }); // "null"
render("{x}", { x: 5 }); // "5"
render("{missing}", {}); // throws Error
render("{x}", null); // throws TypeError
render(42, {}); // throws TypeError
```
