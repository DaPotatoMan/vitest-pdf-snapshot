import type { SKRSContext2D } from '@napi-rs/canvas'
import { createRequire } from 'node:module'
import path from 'node:path'
import { GlobalFonts, PDFDocument } from '@napi-rs/canvas'

type FontStyle = 'Regular' | 'Bold' | 'Italic'

interface TextOptions {
  size?: number
  style?: FontStyle
  color?: string
  align?: 'left' | 'right' | 'center'
}

export const INK = '#212633'
export const MUTED = '#737a8c'
export const LINE = '#d9dee6'
export const PALETTE = [
  '#2961d9',
  '#f28c26',
  '#26a673',
  '#cc3359'
] as const

// System fonts would make the PDFs depend on the machine, so use the ones of `pdfjs-dist`
const requireFromDiff = createRequire(createRequire(import.meta.url).resolve('pdf-visual-diff'))
const fonts = path.resolve(requireFromDiff.resolve('pdfjs-dist'), '../../standard_fonts')

for (const style of ['Regular', 'Bold', 'Italic'] satisfies FontStyle[]) {
  if (!GlobalFonts.registerFromPath(path.join(fonts, `LiberationSans-${style}.ttf`), `Test ${style}`))
    throw new Error(`Could not load the ${style} font`)
}

/** Shortcuts for drawing on a PDF page. Sizes are in points, from the top left */
export class Page {
  readonly context: SKRSContext2D

  constructor(context: SKRSContext2D) {
    this.context = context
  }

  text(text: string, x: number, y: number, options: TextOptions = {}) {
    const { size = 11, style = 'Regular', color = INK, align = 'left' } = options

    this.context.font = `${size}px "Test ${style}"`
    this.context.fillStyle = color
    this.context.textAlign = align
    this.context.fillText(text, x, y)
  }

  rect(color: string, x: number, y: number, width: number, height: number) {
    this.context.fillStyle = color
    this.context.fillRect(x, y, width, height)
  }

  circle(color: string, x: number, y: number, radius: number) {
    this.context.fillStyle = color
    this.context.beginPath()
    this.context.arc(x, y, radius, 0, Math.PI * 2)
    this.context.fill()
  }
}

/** Creates a PDF with one page for each function */
export function createPdf(width: number, height: number, pages: ((page: Page) => void)[]) {
  const document = new PDFDocument()

  for (const draw of pages) {
    // The types of the package miss that this is its own context
    draw(new Page(document.beginPage(width, height) as SKRSContext2D))
    document.endPage()
  }

  return document.close()
}
