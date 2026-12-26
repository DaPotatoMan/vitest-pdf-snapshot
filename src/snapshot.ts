import type { SnapshotContext } from './context.ts'
import type { PDFInput } from './index.ts'
import { Buffer } from 'node:buffer'
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { comparePdf } from './compare.ts'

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

    const pass = await comparePdf({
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
