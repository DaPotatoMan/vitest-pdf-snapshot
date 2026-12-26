import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const MISMATCH = 'Does not match with snapshot. Press u to update snapshots'
export const MISSING = 'Snapshot is missing. Press u or run Vitest with --update to create it'

/** Gives every test an empty snapshot folder outside of the repository */
export function useTempSnapshots() {
  let root: string

  const file = (name: string) => path.join(root, '__snapshots__', `${name}.png`)

  const setMode = (mode: 'all' | 'new' | 'none') => {
    (expect.getState().snapshotState as any)._updateSnapshot = mode
  }

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'vitest-pdf-snapshot-'))
    // Snapshots are stored beside the test file
    expect.setState({
      testPath: path.join(root, 'temp.test.ts')
    })
    setMode('new')
  })

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

  return {
    /** `new` locally, `none` in CI, `all` with `--update` */
    setMode,
    /** Path for a file that is not a snapshot */
    path: (name: string) => path.join(root, name),
    exists: (name: string) => fs.existsSync(file(name)),
    read: (name: string) => fs.readFileSync(file(name)),
    /** Read from the PNG header */
    size: (name: string) => {
      const png = fs.readFileSync(file(name))
      return [
        png.readUInt32BE(16),
        png.readUInt32BE(20)
      ]
    }
  }
}
