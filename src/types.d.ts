import type { Buffer } from 'node:buffer'
import type { CompareOptions } from 'pdf-visual-diff'
import 'vitest/node'

export type PDFInput = string | Buffer

export interface PDFSnapshotOptions extends CompareOptions {
  /**
   * Custom name for output snapshot (without extension)
   *
   * Can be used to place files under a different folder.
   *
   * @required when input is a Buffer
   *
   * @example
   * - `artifact` -> `__snapshots__/artifact.png`
   * - `images/artifact` -> `__snapshots__/images/artifact.png`
   */

  name?: string
}

// Vitest's own `Matchers` has other type parameters in v5 than in v3 and v4, and every
// declaration must repeat them. All versions copy the members of `Chai.Assertion`.
declare global {
  namespace Chai {
    interface Assertion {
      toMatchPDFSnapshot: (options?: PDFSnapshotOptions) => Promise<void>
    }
  }
}
