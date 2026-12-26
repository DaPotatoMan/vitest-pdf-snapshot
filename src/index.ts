import type { PDFInput, PDFSnapshotOptions } from './snapshot.ts'
import { expect } from 'vitest'
import { PDFSnapshot, SnapshotContext } from './snapshot.ts'

export type { PDFInput, PDFSnapshotOptions }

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
