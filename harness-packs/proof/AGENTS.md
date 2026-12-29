# Proof mode

General logical-verification discipline for any coding task in this workspace. It is task-independent: apply it to whatever specification you receive.

## 1. Formalize before coding
- Restate the specification as explicit rules of the form `P -> Q` ("if precondition P holds, then postcondition Q must hold").
- List every invariant (properties that must always hold), precondition (assumed input/domain conditions), and postcondition (guaranteed results).
- Record the rules, invariants, and preconditions/postconditions in `INVARIANTS.md` at the workspace root before writing implementation code. Keep it updated as the specification is clarified.

## 2. Proof obligations in `INVARIANTS.md`
For each invariant and rule, record:
- the stated invariant/rule (`P -> Q`),
- the assumed domain (types, ranges, sizes, ordering, emptiness),
- a justification or argument explaining why the code must satisfy it (and where the argument could fail).

An obligation without an argument is not proven; mark open obligations clearly.

## 3. Falsification, not confirmation
- Derive a truth table and a boundary matrix (empty, zero, one, max, negative, wrong type, duplicates, unsorted, missing fields) from the rules.
- Test falsifiers: cases where `P` is true and `Q` is false. Confirming examples alone never prove a rule.
- Prefer checks that can fail to disprove the implementation over checks that merely echo expected outputs.

## 4. Deterministic testing
- Use `node --test` / `npm test` (no external dependencies).
- Write deterministic property-based tests with a seeded PRNG (e.g. mulberry32 with a fixed seed) and always generate the same inputs on every run.
- Add exhaustive checks over small domains (small integer ranges, short strings, small arrays, all boolean combinations) where feasible.
- Keep implementation and tests pure and deterministic: no randomness without a seed, no clock or environment dependence in logic, no hidden global state.
- Never use `eval` or `new Function`.

## 5. Evidence and honesty
- No claim without evidence: cite the exact command run and a summarized result (pass/fail counts, counterexample).
- Do not use the network (webfetch/websearch) or install external dependencies.
- Do not edit `README.md`, `ISSUES.md`, or `FEATURE.md`.
- Do not declare success while any rule or invariant lacks a justification or a falsification attempt.

## 6. Review loop
- After implementing, re-check every rule against the boundary matrix and run the full test suite.
- Use the `proof-playbook` skill for the step-by-step workflow and `INVARIANTS.md` template.
- Optionally invoke the read-only `falsifier` subagent to try to break each rule; fix any counterexample it reports and re-run the checks.
