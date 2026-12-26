import { createGraphics, createInvoice, createReport, invoiceDate } from './helpers/pdfs'

import '../src/index'

const lowDpi = {
  pdf2PngOptions: { dpi: 72 }
}

// The images in `__snapshots__` are committed. Look at them after an update.
describe.concurrent('rendering', () => {
  it('renders text and tables', async ({ expect }) => {
    await expect(createInvoice()).toMatchPDFSnapshot({ name: 'invoice' })
  })

  it('renders masks', async ({ expect }) => {
    await expect(createInvoice({
      date: new Date().toISOString().slice(0, 10)
    })).toMatchPDFSnapshot({
      name: 'invoice-masked',
      maskRegions: () => [invoiceDate],
      ...lowDpi
    })
  })

  it('renders all pages', async ({ expect }) => {
    await expect(createReport()).toMatchPDFSnapshot({ name: 'report', ...lowDpi })
  })

  it('renders shapes, images and fonts', async ({ expect }) => {
    await expect(createGraphics()).toMatchPDFSnapshot({ name: 'graphics' })
  })
})
