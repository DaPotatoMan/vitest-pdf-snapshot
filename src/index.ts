import type { Buffer } from 'node:buffer'
import type { CompareOptions } from 'pdf-visual-diff'
import { expect } from 'vitest'
import { SnapshotContext } from './context.ts'
import { PDFSnapshot } from './snapshot.ts'

export type PDFInput = string | Buffer

export interface PDFSnapshotOptions extends CompareOptions {
  /**
   * Snapshot name without extension, required for a Buffer. Can include folders.
   *
   * @example `images/artifact` -> `__snapshots__/images/artifact.png`
   */
  name?: string
}

// Augment Chai because the type parameters of Vitest's `Matchers` differ between versions.
declare global {
  namespace Chai {
    interface Assertion {
      toMatchPDFSnapshot: (options?: PDFSnapshotOptions) => Promise<void>
    }
  }
}

expect.extend({
  async toMatchPDFSnapshot(input: PDFInput, options: PDFSnapshotOptions = {}) {
    if (this.isNot)
      throw new Error('`.not` cannot be used with `.toMatchPDFSnapshot()`')

    const context = new SnapshotContext(this, input, options)
    const snapshot = new PDFSnapshot(context)

    return {
      pass: await snapshot.match(input),
      message: () => snapshot.exists()
        ? 'Does not match with snapshot. Press u to update snapshots'
        : 'Snapshot is missing. Press u or run Vitest with --update to create it'
    }
  }
})
