import type { CompareOptions } from 'pdf-visual-diff'
import type { MatcherState } from 'vitest'
import { Buffer } from 'node:buffer'
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import sanitizePath from 'sanitize-filename'
import { PDFComparer } from './compare/index.ts'

export type PDFInput = string | Buffer

export interface PDFSnapshotOptions extends CompareOptions {
  /**
   * Snapshot name without extension, required for a Buffer. Can include folders.
   *
   * @example `images/artifact` -> `__snapshots__/images/artifact.png`
   */
  name?: string
}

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

export class PDFSnapshot {
  constructor(private context: SnapshotContext) {}

  exists() {
    return existsSync(this.file('.png'))
  }

  async match(pdf: PDFInput) {
    const { cwd, name, options, isUpdating } = this.context
    // The caller could change the Buffer before it is compared
    const input = Buffer.isBuffer(pdf)
      ? Buffer.from(pdf)
      : pdf

    await fs.mkdir(path.dirname(this.file('.png')), { recursive: true })

    const pass = await PDFComparer.compare({
      input,
      cwd,
      name,
      options
    })

    return pass || (isUpdating && this.approve())
  }

  /** Promotes the image of the last mismatch, if there is one */
  private async approve() {
    const candidate = this.file('.new.png')

    try {
      await fs.copyFile(candidate, this.file('.png'))
    }
    catch (error: any) {
      if (error.code === 'ENOENT')
        return false

      throw error
    }

    await Promise.all([
      fs.rm(candidate, { force: true }),
      fs.rm(this.file('.diff.png'), { force: true })
    ])

    return true
  }

  private file(extension: string) {
    return path.join(this.context.cwd, '__snapshots__', this.context.name + extension)
  }
}
