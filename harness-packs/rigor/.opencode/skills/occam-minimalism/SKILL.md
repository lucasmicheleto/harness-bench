---
name: Occam Minimalism
description: Checklist for writing the smallest correct change by deleting before adding, reusing code and stopping once the specification is met
---

# Occam Minimalism

## When to use
Before implementing any change, before adding a new file or abstraction, and during review of your own diff.

## Playbook

1. **Read first.** Read the specification and the relevant existing code. List only the requirements that must be satisfied.
2. **Delete before add.** Look for code to remove, merge or simplify before writing new code. Removing a branch or file is usually the best fix.
3. **Reuse and stdlib.** Check existing helpers, modules and Node.js built-ins first. Do not reimplement what already exists, and do not add dependencies.
4. **Can it be one function?** If a new module, class or layer can be replaced by one clear function in an existing file, do that instead.
5. **No abstraction until 3+ real uses.** Do not introduce a generic abstraction, option, interface or config until there are at least three real, current call sites that need it. Speculative generality is debt.
6. **Diff-size thinking.** Before editing, ask what the smallest diff looks like. Avoid touching unrelated code, renaming, reformatting or adding "nice to have" extras. A new file needs an explicit reason.
7. **Review for unnecessary code.** Re-read your diff and delete anything unused, unreachable, duplicated, over-defensive or not required by the specification. No dead options or unused exports.

## Stop conditions
Stop editing when:
- every requirement in the specification is met;
- the tests pass;
- no line can be deleted without breaking the specification;
- no speculative code, options, files or dependencies remain.

Do not add polish, future-proofing, extra error layers or bonus features after the specification is satisfied.

## Minimal test list
- Run the existing project tests (`npm test` or `node --test`).
- Add or run the smallest targeted check for each changed behavior.
- Cover the edge cases the specification names (empty, null, boundary, invalid input) only where relevant.
- Confirm output is deterministic and no network or external dependency is used.
- Report commands run and concise results.
