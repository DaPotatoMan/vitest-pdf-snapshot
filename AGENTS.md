# vitest-pdf-snapshot

A Vitest matcher that compares PDFs with PNG snapshots in worker threads.

## Commands

- `pnpm test`: run all tests. `tests/package.test.ts` builds and installs the package, so it is slower than the others.
- `pnpm check`: lint with ESLint, which also formats, and check types.
- `pnpm build`: build `dist` with tsdown.
- `pnpm bench`: compare the speed with calling `pdf-visual-diff` directly.
- `npx @docs.page/cli preview`: preview the docs, which are in `docs` and `docs.json`. Use `check` instead of `preview` to find broken links.

Run `pnpm check` and `pnpm test` after a change.
