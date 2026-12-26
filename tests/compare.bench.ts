/* eslint antfu/reasonable-newline: off -- one line per case is easier to compare */
import type { CompareOptions } from 'pdf-visual-diff'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { comparePdfToSnapshot } from 'pdf-visual-diff'
import { PDFComparer } from '../src/compare/index.ts'
import { createInvoice, createReport, createSwatch, invoiceDate, reportFooter } from './helpers/pdfs'

const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'vitest-pdf-snapshot-bench-'))
const pdf2PngOptions = { dpi: 72 }
const maskInvoice = () => [invoiceDate]
const maskReport = () => [reportFooter]

afterAll(() => fs.rmSync(cwd, { recursive: true, force: true }))

it.for([
  { name: '1 swatch', input: createSwatch('red'), count: 1 },
  { name: '1 invoice', input: createInvoice(), count: 1 },
  { name: '1 invoice, masked', input: createInvoice(), count: 1, maskRegions: maskInvoice },
  { name: '1 report with 10 pages', input: createReport({ pages: 10 }), count: 1 },
  { name: '1 report with 10 pages, masked', input: createReport({ pages: 10 }), count: 1, maskRegions: maskReport },
  { name: '12 invoices', input: createInvoice(), count: 12 },
  { name: '12 invoices, masked', input: createInvoice(), count: 12, maskRegions: maskInvoice },
  { name: '100 invoices', input: createInvoice(), count: 100, iterations: 3 }
])('$name', { timeout: 120_000 }, async ({ name, input, count, maskRegions, iterations = 5 }, { bench }) => {
  const options: CompareOptions = { pdf2PngOptions, maskRegions }
  const direct = () => comparePdfToSnapshot(input, cwd, name, options)
  const threaded = () => PDFComparer.compare({ input, cwd, name, options })

  /** Starts all comparisons at once, like concurrent tests do */
  const run = (compare: () => Promise<boolean>) => async () => {
    const results = await Promise.all(Array.from({ length: count }, compare))

    if (results.includes(false))
      throw new Error('A PDF does not match its snapshot')
  }

  // Creates the snapshot, then starts the threads
  await direct()
  await run(threaded)()

  await bench.compare(
    bench('pdf-visual-diff', run(direct)),
    bench('vitest-pdf-snapshot', run(threaded)),
    { iterations, time: 0, warmupIterations: 1, warmupTime: 0 }
  )
})
