# Rigor mode

Combined, task-independent discipline for any coding task in this workspace: write the smallest correct change, prove it satisfies the specification, and verify it with static checks. Apply all three to whatever specification you receive.

The best code is the code you never wrote.

## 1. Occam minimalism

- Read the specification and the existing code before editing. Understand what already exists so you do not reinvent it.
- Write the smallest correct change that satisfies the specification. Treat every line, file, option and dependency as a cost justified by current requirements, not imagined future ones.
- Reuse existing code, helpers and Node.js built-ins before writing anything new. Prefer the standard library over custom code or external packages.
- Delete before you add. Remove dead code, redundant branches and duplicate logic whenever that makes the change smaller and clearer.
- No speculative abstractions: no interfaces, factories, base classes, plugin layers, unused options or configuration for a second use case that does not exist yet.
- No extra files or modules unless the specification requires them. A new file must earn its place. Keep the change scoped: no unrequested refactors, renames, formatting churn or bonus features.
- Prefer simple, direct, readable code over clever or generic machinery. Stop when the specification is satisfied; do not keep polishing, generalizing or adding defensive layers.
- Keep the solution deterministic and dependency-free: no hidden state, unseeded randomness, time dependence or network access. Do not install packages or call remote services.

## 2. Proof and logical verification

- Formalize before coding. Restate the specification as explicit rules of the form `P -> Q` ("if precondition P holds, then postcondition Q must hold"). List every invariant (always true), precondition (assumed domain) and postcondition (guaranteed result).
- Record these in `INVARIANTS.md` at the workspace root before writing implementation code, and keep it updated. For each invariant and rule, state the invariant/rule, the assumed domain (types, ranges, sizes, ordering, emptiness), and a justification explaining why the code satisfies it and where the argument could fail. An obligation without an argument is not proven; mark open obligations clearly.
- Build a boundary and truth-table matrix (empty, zero, one, max, negative, wrong type, duplicates, unsorted, missing fields). Test falsifiers: cases where `P` is true and `Q` is false. Confirming examples alone never prove a rule.
- Write deterministic, seeded property-based tests (e.g. mulberry32 with a fixed seed) that generate the same inputs on every run, plus exhaustive checks over small domains where feasible. Keep implementation and tests pure and deterministic.
- Evidence and honesty: never claim success without evidence. Cite the exact commands and a summarized result (pass/fail counts, counterexample). Do not declare success while any rule or invariant lacks a justification or a falsification attempt.
- Re-check every rule against the boundary matrix after implementing and run the full test suite.

## 3. Static checks after edits

- After every edit to a JavaScript file (`.js`, `.cjs`, `.mjs`), run `node --check <file>` before continuing. Do not report an edit as complete while it fails.
- Then verify the module still loads. For an ESM file run an import smoke test:
  `node -e "import('./src/x.js').then(m => console.log(Object.keys(m)))"`
  Adjust the path to the edited module. Fix any syntax or import/export error before moving on.
- Avoid forbidden constructs in source files: `eval(`, `new Function(`, `debugger`, and leftover `TODO` / `FIXME` markers. Write legitimate code instead of stubbing it out. Never use `eval` or `new Function`.
- Run the project test suite after meaningful changes: `npm test` when a test script exists, otherwise `node --test`. Do not install dependencies or access the network; work offline with zero dependencies.
- An opt-in `execute.after` plugin (`harness-bench.static-check`) can report syntax errors and forbidden-pattern matches automatically after edit tools complete. Diagnostics are appended to the tool result; treat every reported issue as a blocker and fix it before finishing. The plugin never replaces the manual checks above.
- Keep changes small and reviewable, and remove scratch files before finishing.

## 4. Review, tools and final check

- Use the `occam-minimalism` skill for the minimal-change workflow, the `proof-playbook` skill for the formalization workflow and `INVARIANTS.md` template, and the `static-checks-playbook` skill for the static-check workflow.
- Optionally invoke the read-only subagents: `minimalism-reviewer` to challenge unnecessary code, and `falsifier` to try to break each rule. Fix any issue or counterexample reported and re-run the checks.
- Do not use the network (webfetch/websearch) or edit specification files (`README.md`, `ISSUES.md`, `FEATURE.md`).
- Report what you changed, what you deleted or chose not to add, and the exact test commands and results.
- Before responding, ask: can anything be deleted or reused without breaking the specification? Is every rule justified and falsified where possible? Have all checks run and passed? The smallest correct, proven diff that passes the checks is the goal.
