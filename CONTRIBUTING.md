# Contributing

Thanks for helping with Bachao. This page describes how changes are made. Read the [README](README.md) first and [`docs/setup.md`](docs/setup.md) to run the project.

## The flow

Every change follows the same path: **GitHub issue, branch, pull request, merge, issue closes.**

1. **Open an issue** with three headings: *Problem*, *Done when*, *Out of scope*.
2. **Branch from `origin/master`** with a short, meaningful name that starts with the kind of change: `docs/api-reference`, `feat/...`, `fix/...`, `test/...`, `chore/...`.
3. **Commit in small steps** with a prefix: `feat:`, `fix:`, `docs:`, `test:` or `chore:`, then a clear subject. One idea per commit.
4. **Open a pull request** whose description has the headings *What changed*, *How it was verified* and *What is NOT included*, and a last line `Closes #<issue number>`.
5. **Merge with a merge commit.** After the merge, check that the branch tip is an ancestor of `origin/master`.

## Signed commits

Commits are SSH-signed. In Git that means `gpg.format=ssh`, `commit.gpgsign=true` and a signing key set. Check a commit with `git cat-file commit HEAD | grep -c 'BEGIN SSH SIGNATURE'`, which should print `1`.

## Names

Use professional, meaningful names for branches, commits, files and folders. Do not put session, step or helper codes in them.

## Verification labels

Say honestly how a change was checked, using the words in `docs/STATUS.md`: *browser-checked*, *function-tested*, *mock-tested*, *type-checked only* or *read from code only*. If you did not run something, write "not run". Never state a result you did not see. How checks are done is in [`docs/testing.md`](docs/testing.md).

## Before you push

- Code changes: the app must pass `tsc --noEmit` (baseline 0 errors), and backend changes should be function-tested on a copy of the database, never the real one.
- Docs-only changes need neither, but should be written from code that was read; mark what was not read.
- Before removing a function or a file, search for its callers.
- Do not commit `.env` files, keys, tokens, database files or real phone numbers.
- Keep line endings as they are in the file (the docs use LF).
- If you find a problem you are not fixing, record it in `docs/ISSUES.md`: add an index row, a block at the end of the Open group, and update the counts. Numbers are never reused.

## Documents to keep in step

When you add a document, link it from the README documentation index. When behaviour changes, update the document that describes it (`api.md`, `architecture.md`, `sms-protocol.md`) in the same pull request.

## Licence

The repository has no root `LICENSE` file yet, so no licence is stated. `frontend/app/LICENSE` is the MIT licence of the starter kit the app workspace was built from. See I-98 in `docs/ISSUES.md`.
