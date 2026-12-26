import { Buffer } from 'node:buffer'
import fs from 'node:fs'
import { createEncrypted, createInvoice, createSwatch } from './helpers/pdfs'
import { MISMATCH, MISSING, useTempSnapshots } from './helpers/snapshots'

import '../src/index'

const missingFile = /^ENOENT: no such file or directory, open '.*missing\.pdf'$/
const snapshots = useTempSnapshots()
const red = createSwatch('red')
const blue = createSwatch('blue')

describe('names', () => {
  it('uses The Test / File: Name', async () => {
    const pdf = snapshots.path('Sample.File.pdf')
    fs.writeFileSync(pdf, red)

    await expect(pdf).toMatchPDFSnapshot()
    expect(fs.readdirSync(snapshots.path('__snapshots__'))).toEqual([
      'names - uses the test - file- name - sample.file.png'
    ])
  })

  it('accepts a name with folders', async () => {
    await expect(red).toMatchPDFSnapshot({ name: 'invoices/2026/april' })
    expect(snapshots.exists('invoices/2026/april')).toBe(true)
  })

  it('needs a name for a Buffer', async () => {
    await expect(expect(red).toMatchPDFSnapshot()).rejects.toThrow('options.name must be provided for Buffer inputs')
  })
})

describe('snapshots', () => {
  it('creates a missing snapshot, then matches it', async () => {
    await expect(red).toMatchPDFSnapshot({ name: 'pdf' })
    const baseline = snapshots.read('pdf')

    await expect(red).toMatchPDFSnapshot({ name: 'pdf' })
    expect(snapshots.read('pdf')).toEqual(baseline)
    expect(snapshots.exists('pdf.new')).toBe(false)
  })

  it('keeps the snapshot and saves the new image and a diff for a mismatch', async () => {
    await expect(red).toMatchPDFSnapshot({ name: 'pdf' })
    const baseline = snapshots.read('pdf')

    await expect(expect(blue).toMatchPDFSnapshot({ name: 'pdf' })).rejects.toThrow(MISMATCH)
    expect(snapshots.read('pdf')).toEqual(baseline)
    expect(snapshots.exists('pdf.new')).toBe(true)
    expect(snapshots.exists('pdf.diff')).toBe(true)

    // Both are removed by the next match
    await expect(red).toMatchPDFSnapshot({ name: 'pdf' })
    expect(snapshots.exists('pdf.new')).toBe(false)
    expect(snapshots.exists('pdf.diff')).toBe(false)
  })

  it('detects a small change in a large page', async () => {
    await expect(createInvoice()).toMatchPDFSnapshot({ name: 'invoice' })
    await expect(expect(createInvoice({ discount: 1 })).toMatchPDFSnapshot({ name: 'invoice' })).rejects.toThrow(MISMATCH)
  })

  it('fails for a missing snapshot in CI, unless told otherwise', async () => {
    snapshots.setMode('none')
    await expect(expect(red).toMatchPDFSnapshot({ name: 'pdf' })).rejects.toThrow(MISSING)
    expect(snapshots.exists('pdf')).toBe(false)

    await expect(red).toMatchPDFSnapshot({ name: 'pdf', failOnMissingSnapshot: false })
    await expect(red).toMatchPDFSnapshot({ name: 'pdf' })
  })

  it('creates and replaces snapshots with --update', async () => {
    snapshots.setMode('all')
    await expect(red).toMatchPDFSnapshot({ name: 'pdf', failOnMissingSnapshot: true })
    await expect(blue).toMatchPDFSnapshot({ name: 'pdf', failOnMissingSnapshot: true })
    expect(snapshots.exists('pdf.new')).toBe(false)
    expect(snapshots.exists('pdf.diff')).toBe(false)

    snapshots.setMode('none')
    await expect(blue).toMatchPDFSnapshot({ name: 'pdf' })
  })
})

describe('options', () => {
  it('fails for a missing snapshot with failOnMissingSnapshot', async () => {
    await expect(expect(red).toMatchPDFSnapshot({ name: 'pdf', failOnMissingSnapshot: true })).rejects.toThrow(MISSING)
  })

  it('renders with the given DPI', async () => {
    await expect(red).toMatchPDFSnapshot({ name: 'default' })
    await expect(red).toMatchPDFSnapshot({
      name: 'low',
      pdf2PngOptions: { dpi: 72 }
    })

    expect(snapshots.size('low')).toEqual([100, 100])
    // `pdf-visual-diff` rounds the size to millimeters
    expect(snapshots.size('default')).toEqual([198, 198])
  })

  it('ignores differences within the tolerance', async () => {
    await expect(red).toMatchPDFSnapshot({ name: 'pdf' })
    await expect(blue).toMatchPDFSnapshot({ name: 'pdf', tolerance: 1 })
  })
})

describe('errors', () => {
  it('does not support .not', async () => {
    await expect(expect(red).not.toMatchPDFSnapshot({ name: 'pdf' })).rejects.toThrow('`.not` cannot be used')
  })

  it.for([
    ['an unsupported input', 123, 'Unsupported input was provided'],
    ['a missing file', 'missing.pdf', missingFile]
  ] as const)('rejects %s', async ([, input, message]) => {
    await expect(expect(input as string).toMatchPDFSnapshot()).rejects.toThrow(message)
  })

  it.for([
    [
      'an invalid PDF',
      () => Buffer.from('nope'),
      'Invalid PDF structure.'
    ],
    [
      'an empty Buffer',
      () => Buffer.alloc(0),
      'The PDF file is empty'
    ],
    ['a password-protected PDF', createEncrypted, 'No password given']
  ] as const)('rejects %s without creating a snapshot', async ([, create, message]) => {
    await expect(expect(create()).toMatchPDFSnapshot({ name: 'pdf' })).rejects.toThrow(message)
    expect(snapshots.exists('pdf')).toBe(false)
  })
})
