import type { MatcherState } from 'vitest'
import type { PDFInput, PDFSnapshotOptions } from './index.ts'
import { Buffer } from 'node:buffer'
import path from 'node:path'
import sanitizePath from 'sanitize-filename'

export class SnapshotContext {
  readonly cwd: string
  readonly name: string
  readonly options: PDFSnapshotOptions
  readonly isUpdating: boolean

  constructor(state: MatcherState, input: PDFInput, options: PDFSnapshotOptions) {
    if (!state.testPath)
      throw new Error('testPath not found')

    // `all` with `--update`, `none` in CI, otherwise `new`
    const mode = state.snapshotState.snapshotUpdateState
      || (state.snapshotState as any)._updateSnapshot

    this.cwd = path.dirname(state.testPath)
    this.name = options.name || this.createName(state, input)
    this.isUpdating = mode === 'all'
    this.options = {
      ...options,
      // Same as Vitest's own snapshots
      failOnMissingSnapshot: !this.isUpdating && (options.failOnMissingSnapshot ?? mode === 'none')
    }
  }

  private createName({ currentTestName }: MatcherState, input: PDFInput) {
    if (Buffer.isBuffer(input))
      throw new TypeError('options.name must be provided for Buffer inputs')

    if (typeof input !== 'string')
      throw new TypeError('Unsupported input was provided')

    return sanitizePath(`${currentTestName} : ${path.parse(input).name}`, { replacement: '-' }).toLowerCase()
  }
}
