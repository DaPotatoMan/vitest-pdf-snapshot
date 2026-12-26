import { Buffer } from 'node:buffer'
import { createCanvas } from '@napi-rs/canvas'
import { createPdf, INK, LINE, MUTED, Page, PALETTE } from './page'

/** The smallest useful PDF: one 100x100 page in a single color */
export function createSwatch(color: string) {
  return createPdf(100, 100, [
    page => page.rect(color, 10, 10, 80, 80)
  ])
}

/** Covers the date of `createInvoice` at 72 DPI */
export const invoiceDate = {
  type: 'rectangle-mask',
  x: 440,
  y: 74,
  width: 110,
  height: 20,
  color: 'Gray'
} as const

/** One page with text and a table. The date is what usually changes between runs */
export function createInvoice({ date = '2026-01-15', discount = 0 } = {}) {
  const items = [
    ['Website design', 1, 1200],
    ['Hosting, 12 months', 12, 15],
    ['Support hours', 6, 80],
    ['Domain name', 2, 14.5]
  ] as const
  const total = items.reduce((sum, [, quantity, price]) => sum + quantity * price, -discount)

  return createPdf(595, 842, [
    (page) => {
      page.rect(PALETTE[0], 50, 51, 36, 36)
      page.circle('white', 68, 69, 10)
      page.text('Northwind Studio', 98, 76, { size: 18, style: 'Bold' })
      page.text('INVOICE #1042', 545, 67, { size: 12, style: 'Bold', align: 'right' })
      page.text(`Issued ${date}`, 545, 87, { color: MUTED, align: 'right' })

      const address = ['Billed to', 'Example Company', '1 Sample Street']
      address.forEach((text, index) => page.text(text, 50, 132 + index * 16, { color: MUTED }))

      const header = { size: 10, style: 'Bold', color: 'white' } as const
      page.rect(INK, 50, 196, 495, 26)
      page.text('Item', 60, 213, header)
      page.text('Quantity', 390, 213, { ...header, align: 'right' })
      page.text('Amount', 535, 213, { ...header, align: 'right' })

      items.forEach(([name, quantity, price], index) => {
        const y = 244 + index * 30

        page.text(name, 60, y)
        page.text(String(quantity), 390, y, { align: 'right' })
        page.text(`$${(quantity * price).toFixed(2)}`, 535, y, { align: 'right' })
        page.rect(LINE, 50, y + 11, 495, 1)
      })

      page.text(`Total $${total.toFixed(2)}`, 535, 387, { size: 15, style: 'Bold', align: 'right' })
    }
  ])
}

/** Covers the footer of `createReport` at 72 DPI */
export const reportFooter = {
  type: 'rectangle-mask',
  x: 40,
  y: 545,
  width: 200,
  height: 30,
  color: 'Black'
} as const

/** Many landscape pages, each with a bar chart and a footer */
export function createReport({ pages = 3, footer = 'Annual report' } = {}) {
  return createPdf(842, 595, Array.from({ length: pages }, (_, index) => (page: Page) => {
    const number = index + 1

    page.text(`Region ${number}`, 50, 70, { size: 24, style: 'Bold' })

    for (let tick = 0; tick <= 4; tick++) {
      page.rect(LINE, 80, 495 - tick * 90, 712, 1)
      page.text(String(tick * 25), 70, 499 - tick * 90, { size: 10, color: MUTED, align: 'right' })
    }

    for (let month = 0; month < 12; month++) {
      const height = 60 + (month * 73 + number * 53) % 290

      page.rect(PALETTE[number % PALETTE.length]!, 95 + month * 58, 495 - height, 38, height)
      page.text(`M${month + 1}`, 114 + month * 58, 513, { size: 10, color: MUTED, align: 'center' })
    }

    page.text(`${footer}, page ${number} of ${pages}`, 50, 565, { size: 10, color: MUTED })
  }))
}

/** One page for each thing that renderers often get wrong */
export function createGraphics() {
  return createPdf(400, 300, [drawShapes, drawImages, drawLabels])
}

/** Transparency, dashes and curves */
function drawShapes(page: Page) {
  const { context } = page

  context.globalAlpha = 0.5
  PALETTE.forEach((color, index) => page.circle(color, 110 + index * 60, 110, 60))
  context.globalAlpha = 1

  context.strokeStyle = INK
  context.lineWidth = 4
  context.setLineDash([16, 8])
  context.beginPath()
  context.moveTo(40, 210)
  context.lineTo(360, 210)
  context.stroke()

  context.strokeStyle = PALETTE[3]
  context.setLineDash([])
  context.beginPath()
  context.moveTo(40, 250)
  context.bezierCurveTo(120, 190, 200, 310, 360, 250)
  context.stroke()
}

/** Images with an alpha channel over a background, one of them rotated */
function drawImages(page: Page) {
  const { context } = page

  const image = createCanvas(128, 128)
  const pixels = new Page(image.getContext('2d'))

  for (let x = 0; x < 128; x += 8) {
    for (let y = 0; y < 128; y += 8)
      pixels.rect(`rgba(${255 - y}, ${x * 2}, ${128 + y}, ${1 - x / 128})`, x, y, 8, 8)
  }

  page.rect(INK, 0, 150, 400, 150)
  context.drawImage(image, 30, 60, 180, 180)
  context.translate(250, 130)
  context.rotate(-Math.PI / 6)
  context.drawImage(image, 0, 0, 90, 90)
}

/** Font styles, accents and rotated text */
function drawLabels(page: Page) {
  const { context } = page

  const styles = ['Regular', 'Bold', 'Italic'] as const

  styles.forEach((style, index) => page.text('Déjà vu, 100% £5 Ωλ', 30, 50 + index * 35, { size: 20, style }))
  context.translate(120, 270)
  context.rotate(-Math.PI / 5)
  page.text('Tilted', 0, 0, { size: 56, color: PALETTE[2] })
}

/** Asks for a password. Canvas can't encrypt, but the dictionary is enough to get there */
export function createEncrypted() {
  const key = '00'.repeat(32)

  return Buffer.from(`%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [] /Count 0 >> endobj
3 0 obj << /Filter /Standard /V 1 /R 2 /P -4 /O <${key}> /U <${key}> >> endobj
trailer << /Root 1 0 R /Encrypt 3 0 R /ID [<00> <00>] >>
%%EOF`)
}
