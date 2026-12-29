---
name: Proof Playbook
description: Step-by-step logical verification workflow with rules table, invariants, boundary matrix, deterministic property tests and falsification checklist
---

# Proof Playbook

Use this playbook before, during, and after implementation of any task. It is general and task-independent.

## 1. Rules table (`P -> Q`)
Read the specification and write an explicit table of conditional rules. Every rule must have a testable antecedent `P` and consequent `Q`.

| ID | Rule (`P -> Q`) | Domain / preconditions | Notes |
|----|-----------------|------------------------|-------|
| R1 | If P holds, then Q holds | e.g. input is an array of integers | |

Include negative rules ("if P fails, error/fallback Q") where the specification defines them.

## 2. Invariants, preconditions, postconditions
- List invariants that must hold before and after every operation.
- List the preconditions assumed by each function and the domain they imply.
- List postconditions guaranteed on return, including error behavior.
- For each item, write the justification/argument in `INVARIANTS.md` at the workspace root.

## 3. Boundary matrix and truth table
Enumerate boundary conditions for every input dimension:
- empty: `""`, `[]`, `{}`, `null`, `undefined`
- cardinality: 0, 1, 2, many, duplicates
- numeric: negative, zero, positive, min/max safe integers, non-integers, `NaN`/`Infinity`
- string: empty, whitespace, unicode, very long, delimiter characters
- ordering: sorted, reverse sorted, unsorted
- wrong type and missing fields
- boolean combinations for each rule (`P` true/false x `Q` true/false)

For each rule R_i, choose at least one falsifier attempt where `P` is true and `Q` would be false if the code is wrong.

## 4. Deterministic property tests and exhaustive checks
Use Node's built-in test runner (`node --test` / `npm test`), no external dependencies. Use a seeded PRNG so every run is reproducible:

```js
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('property: rule holds for generated inputs', () => {
  const rand = mulberry32(0xC0FFEE);
  for (let i = 0; i < 200; i++) {
    const input = Math.floor(rand() * 20) - 10;
    // assert rule P -> Q and invariants
  }
});

test('exhaustive: all small inputs', () => {
  for (const x of [-2, -1, 0, 1, 2]) {
    for (const y of [-2, -1, 0, 1, 2]) {
      // assert invariants for (x, y)
    }
  }
});
```

Keep the implementation pure and deterministic: no `eval`, no `new Function`, no unseeded randomness, no clock/environment state, no network.

## 5. Falsification checklist
- [ ] Every rule `P -> Q` has at least one falsifier test (`P` true, `Q` false expected if broken).
- [ ] Truth table covers all boolean combinations tested.
- [ ] Boundary matrix entries are exercised by tests.
- [ ] Every invariant is asserted after each operation or at least in a property test.
- [ ] Seeded PRNG property tests pass deterministically across repeated runs.
- [ ] Exhaustive check covers the small domain.
- [ ] Evidence recorded: exact command + summarized output.
- [ ] No network, no external dependencies, no `eval`/`new Function`.
- [ ] `INVARIANTS.md` lists stated invariant, assumed domain, and justification for each item.

## 6. `INVARIANTS.md` template

```markdown
# Invariants and Proof Obligations

## Rules
| ID | Rule (`P -> Q`) | Domain | Falsifier tested |
|----|-----------------|--------|------------------|
| R1 | If P, then Q. | ... | ... |

## Invariants
### I1: <stated invariant>
- Stated invariant: ...
- Assumed domain: ...
- Justification / argument: ...

## Preconditions
- ...

## Postconditions
- ...

## Open obligations
- ...
```
