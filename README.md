# vitest-pdf-snapshot

Visual snapshot testing for PDFs in Vitest. It renders a PDF to an image, compares it with a PNG snapshot, and shows you what changed.

**[Read the docs](https://docs.page/dapotatoman/vitest-pdf-snapshot)**

## Install

```bash
pnpm add -D vitest-pdf-snapshot
```

Requires Node 22.13+ and Vitest 3, 4 or 5.

## Usage

Import the package in a Vitest [setup file](https://vitest.dev/config/#setupfiles):

```ts
import 'vitest-pdf-snapshot'
```

Then pass a file path or a `Buffer`:

```ts
it('renders the invoice', async () => {
  await expect('fixtures/invoice.pdf').toMatchPDFSnapshot()
  await expect(buffer).toMatchPDFSnapshot({ name: 'invoice' })
})
```

## Fast

PDFs are compared in worker threads. Comparing 100 invoices at once takes 6.9 s, instead of 49.6 s with `pdf-visual-diff` alone. See the [benchmark](https://docs.page/dapotatoman/vitest-pdf-snapshot/guides/performance#benchmark).

## License

MIT
