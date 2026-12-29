# Static checks

After every edit to a JavaScript file (`.js`, `.cjs`, `.mjs`), run a syntax check with `node --check <file>` before continuing. Do not report an edit as complete while `node --check` fails.

Then verify the module still loads. For an ESM file run an import smoke test:

```sh
node -e "import('./src/x.js').then(m => console.log(Object.keys(m)))"
```

Adjust the path to the edited module. Fix any syntax or import/export error you introduced before moving on.

Avoid forbidden constructs in source files: `eval(`, `new Function(`, `debugger`, and leftover `TODO` / `FIXME` markers. Write legitimate code instead of stubbing it out with these patterns. Keep behavior deterministic: no random values, time-based output, or hidden global state in logic that is expected to be repeatable.

Run the project test suite after meaningful changes, using `npm test` when a test script exists, otherwise `node --test`. Do not install dependencies or access the network; this pack is zero-dependency and works offline.

An opt-in `execute.after` plugin (`harness-bench.static-check`) can report syntax errors and forbidden-pattern matches automatically after edit tools complete. Its diagnostics are appended to the tool result; treat every reported issue as a blocker and fix it before finishing. The plugin never replaces the manual checks above.

Keep changes small and reviewable, and remove scratch files before finishing.
