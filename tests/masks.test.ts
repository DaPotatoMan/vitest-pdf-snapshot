import type { PDFSnapshotOptions } from '../src/index'
import { createInvoice, createReport, createSwatch, invoiceDate, reportFooter } from './helpers/pdfs'
import { MISMATCH, useTempSnapshots } from './helpers/snapshots'

import '../src/index'

type MaskRegions = PDFSnapshotOptions['maskRegions']

const snapshots = useTempSnapshots()
const red = createSwatch('red')

/** Masks are in pixels, which are the same as points at 72 DPI */
function masked(name: string, maskRegions: MaskRegions) {
  return {
    name,
    maskRegions,
    pdf2PngOptions: { dpi: 72 }
  }
}

it('hides changes inside a mask, but not outside of it', async () => {
  const options = masked('invoice', () => [invoiceDate])

  await expect(createInvoice({ date: '2026-01-15' })).toMatchPDFSnapshot(options)
  await expect(createInvoice({ date: '2027-12-31' })).toMatchPDFSnapshot(options)
  await expect(expect(createInvoice({ discount: 1 })).toMatchPDFSnapshot(options)).rejects.toThrow(MISMATCH)
})

it('calls maskRegions once for each page, in order', async () => {
  const maskRegions = vi.fn(() => [])

  await expect(createReport({ pages: 4 })).toMatchPDFSnapshot(masked('report', maskRegions))
  expect(maskRegions.mock.calls).toEqual([
    [1],
    [2],
    [3],
    [4]
  ])
})

it('applies the masks of each page to that page', async () => {
  const before = createReport({ pages: 2, footer: 'Draft' })
  const after = createReport({ pages: 2, footer: 'Final' })
  const all = masked('all', () => [reportFooter])
  const firstPage = masked('first-page', page => page === 1
    ? [reportFooter]
    : undefined)

  await expect(before).toMatchPDFSnapshot(all)
  await expect(after).toMatchPDFSnapshot(all)

  await expect(before).toMatchPDFSnapshot(firstPage)
  await expect(expect(after).toMatchPDFSnapshot(firstPage)).rejects.toThrow(MISMATCH)
})

it('keeps the masks of concurrent comparisons apart', async () => {
  const colors = [
    'Red',
    'Green',
    'Blue',
    'Black',
    'Yellow',
    'Cyan'
  ] as const
  const compare = (color: typeof colors[number], name: string) => expect(red).toMatchPDFSnapshot(
    masked(name, () => [
      {
        type: 'rectangle-mask',
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        color
      }
    ])
  )

  await Promise.all(colors.map(color => compare(color, `concurrent-${color}`)))

  for (const color of colors) {
    await compare(color, `alone-${color}`)
    expect(snapshots.read(`concurrent-${color}`)).toEqual(snapshots.read(`alone-${color}`))
  }
})

it.for([
  [
    'throws',
    () => {
      throw new TypeError('No regions')
    },
    'No regions'
  ],
  [
    'returns a promise',
    async () => [],
    'could not be cloned'
  ]
] as const)('rejects when maskRegions %s, then keeps working', async ([, maskRegions, message]) => {
  await expect(expect(red).toMatchPDFSnapshot(masked('pdf', maskRegions as any))).rejects.toThrow(message)
  expect(snapshots.exists('pdf')).toBe(false)

  await expect(red).toMatchPDFSnapshot(masked('pdf', () => []))
})
