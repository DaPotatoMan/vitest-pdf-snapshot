# vitest-pdf-snapshot

A Vitest matcher for visual regression testing PDFs. It renders a PDF to an image and compares it with a PNG snapshot stored beside the test.

## Install

```bash
pnpm add -D vitest-pdf-snapshot
```

Requires Node 22.13+ and Vitest 3, 4 or 5.

## Setup

Import the package from a Vitest [setup file](https://vitest.dev/config/#setupfiles):

```ts
// test/setup.ts
import 'vitest-pdf-snapshot'
```

```ts
// vite.config.ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    setupFiles: ['./test/setup.ts']
  }
})
```

## Usage

Pass a file path or a `Buffer`:

```ts
import { readFile } from 'node:fs/promises'
import { expect, it } from 'vitest'

it('renders the invoice', async () => {
  await expect('fixtures/invoice.pdf').toMatchPDFSnapshot()
})

it('renders an in-memory PDF', async () => {
  const pdf = await readFile('fixtures/invoice.pdf')

  await expect(pdf).toMatchPDFSnapshot({
    name: 'invoices/april' // __snapshots__/invoices/april.png
  })
})
```

Snapshots are named after the test and the PDF file. A `Buffer` has no filename, so it needs a `name`.

`.not.toMatchPDFSnapshot()` is not supported.

## Snapshots

A missing snapshot is created on the first run, but fails the test in CI. Commit your snapshots, or change this with `failOnMissingSnapshot`.

When a PDF differs, the new image and a diff are saved next to the snapshot:

```text
__snapshots__/
├── renders the invoice - invoice.png
├── renders the invoice - invoice.new.png
└── renders the invoice - invoice.diff.png
```

To accept the changes, run `vitest --update` or press `u` in watch mode.

## Options

| Option | Description |
| --- | --- |
| `name` | Snapshot name without extension. Can include folders. |
| `tolerance` | Allowed color difference per pixel, from `0` (default) to `1`. |
| `failOnMissingSnapshot` | Fail instead of creating a missing snapshot. Defaults to `true` in CI. |
| `pdf2PngOptions` | Rendering options, such as `{ dpi: 72 }`. |
| `maskRegions` | Function returning the areas to cover on each page. |

See [`pdf-visual-diff`](https://www.npmjs.com/package/pdf-visual-diff) for details.

## Parallel comparisons

PDFs are compared in worker threads, so concurrent tests in one file run in parallel:

```ts
describe.concurrent('invoices', () => {
  it('renders the first invoice', async ({ expect }) => {
    await expect('fixtures/first.pdf').toMatchPDFSnapshot()
  })

  it('renders the second invoice', async ({ expect }) => {
    await expect('fixtures/second.pdf').toMatchPDFSnapshot()
  })
})
```

- Each Vitest worker uses up to half of the CPU cores, with a maximum of 8 threads.
- Vitest runs 5 concurrent tests at once by default. Raise [`maxConcurrency`](https://vitest.dev/config/#maxconcurrency) to use more threads.
- Waiting for a free thread counts towards the test's timeout.
- Comparisons with `maskRegions` run on the main thread, one after another.

## License

MIT
