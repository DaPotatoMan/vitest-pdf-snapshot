import type { Worker } from 'node:worker_threads'
import { Buffer } from 'node:buffer'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import { blue, red } from './helpers'

import '../src/index'

const threads = vi.hoisted(() => ({
  options: [] as unknown[],
  comparisons: 0,
  live: 0,
  peak: 0,
  /** Terminates workers during a comparison */
  kill: false
}))

vi.mock('node:worker_threads', async (importOriginal) => {
  const original = await importOriginal<typeof import('node:worker_threads')>()

  class ObservedWorker extends original.Worker {
    constructor(...args: ConstructorParameters<typeof Worker>) {
      super(...args)
      threads.options.push(args[1])
      threads.peak = Math.max(threads.peak, ++threads.live)
      this.on('exit', () => threads.live--)
    }

    override postMessage(...args: Parameters<Worker['postMessage']>) {
      threads.comparisons++
      super.postMessage(...args)

      if (threads.kill)
        void this.terminate()
    }
  }

  return { ...original, Worker: ObservedWorker }
})

// Half of the cores are used
vi.mock('node:os', async importOriginal => ({
  ...await importOriginal<typeof import('node:os')>(),
  availableParallelism: () => 4
}))

const LIMIT = 2
const dir = path.resolve(__dirname, '__snapshots__/temp')
const file = (name: string) => path.join(dir, `${name}.png`)
const missingFile = /^ENOENT: no such file or directory, open '.*missing\.pdf'$/
const mismatch = 'Does not match with snapshot. Press u to update snapshots'
const missing = 'Snapshot is missing. Press u or run Vitest with --update to create it'

/** `new` locally, `none` in CI, `all` with `--update` */
function setUpdateState(state: 'all' | 'new' | 'none') {
  (expect.getState().snapshotState as any)._updateSnapshot = state
}

beforeAll(() => {
  fs.rmSync(dir, { recursive: true, force: true })
  fs.mkdirSync(dir, { recursive: true })
})

beforeEach(() => {
  threads.comparisons = 0
  setUpdateState('new')
})

afterAll(() => {
  fs.rmSync(dir, { recursive: true, force: true })
})

it('creates a missing snapshot under a nested name, then matches it', async () => {
  await expect(red).toMatchPDFSnapshot({ name: 'temp/invoice/default' })
  expect(fs.existsSync(file('invoice/default'))).toBe(true)

  await expect(red).toMatchPDFSnapshot({ name: 'temp/invoice/default' })
  expect(fs.existsSync(file('invoice/default.new'))).toBe(false)
  expect(threads.comparisons).toBe(2)
})

it('passes options to the worker', async () => {
  await expect(expect(red).toMatchPDFSnapshot({ name: 'temp/options', failOnMissingSnapshot: true })).rejects.toThrow(missing)
  expect(fs.existsSync(file('options'))).toBe(false)

  await expect(red).toMatchPDFSnapshot({
    name: 'temp/options',
    pdf2PngOptions: { dpi: 72 }
  })
  // The PNG header holds the width
  expect(fs.readFileSync(file('options')).readUInt32BE(16)).toBe(100)

  await expect(blue).toMatchPDFSnapshot({
    name: 'temp/options',
    pdf2PngOptions: { dpi: 72 },
    tolerance: 1
  })
})

it('fails for a missing snapshot in CI, unless told otherwise', async () => {
  setUpdateState('none')
  await expect(expect(red).toMatchPDFSnapshot({ name: 'temp/ci' })).rejects.toThrow(missing)
  expect(fs.existsSync(file('ci'))).toBe(false)

  await expect(red).toMatchPDFSnapshot({ name: 'temp/ci', failOnMissingSnapshot: false })
  await expect(red).toMatchPDFSnapshot({ name: 'temp/ci' })
  await expect(expect(blue).toMatchPDFSnapshot({ name: 'temp/ci' })).rejects.toThrow(mismatch)
})

it('creates and replaces snapshots in update mode', async () => {
  setUpdateState('all')
  await expect(red).toMatchPDFSnapshot({ name: 'temp/update', failOnMissingSnapshot: true })
  await expect(blue).toMatchPDFSnapshot({ name: 'temp/update', failOnMissingSnapshot: true })
  expect(fs.existsSync(file('update.new'))).toBe(false)
  expect(fs.existsSync(file('update.diff'))).toBe(false)

  setUpdateState('new')
  await expect(blue).toMatchPDFSnapshot({ name: 'temp/update' })
})

it('fails for a mismatch and leaves the artifacts', async () => {
  await expect(red).toMatchPDFSnapshot({ name: 'temp/mismatch' })
  const baseline = fs.readFileSync(file('mismatch'))

  await expect(expect(blue).toMatchPDFSnapshot({ name: 'temp/mismatch' })).rejects.toThrow(mismatch)
  expect(fs.existsSync(file('mismatch.new'))).toBe(true)
  expect(fs.existsSync(file('mismatch.diff'))).toBe(true)
  expect(fs.readFileSync(file('mismatch'))).toEqual(baseline)
})

it('does not detach or change the Buffer', async () => {
  const bytes = new Uint8Array(red.length + 20).fill(7)
  const input = Buffer.from(bytes.buffer, 10, red.length)
  red.copy(input)

  const before = Uint8Array.from(bytes)
  const result = expect(input).toMatchPDFSnapshot({ name: 'temp/buffer' })

  await result
  expect(bytes).toEqual(before)
  await expect(red).toMatchPDFSnapshot({ name: 'temp/buffer' })
})

it('is not affected by later changes to a queued Buffer', async () => {
  const inputs = Array.from({ length: LIMIT + 1 }, () => Buffer.from(red))
  const results = inputs.map((input, index) => expect(input).toMatchPDFSnapshot({ name: `temp/queued-${index}` }))

  inputs.forEach(input => input.fill(0))
  await Promise.all(results)
  await expect(red).toMatchPDFSnapshot({ name: `temp/queued-${LIMIT}` })
})

it('rejects options which can not be cloned, then keeps working', async () => {
  const options = {
    name: 'temp/clone',
    extra: () => {}
  }

  await expect(expect(red).toMatchPDFSnapshot(options)).rejects.toThrow('could not be cloned')
  await expect(red).toMatchPDFSnapshot({ name: 'temp/clone' })
})

it('lets the process finish its comparisons and then exit', { timeout: 15_000 }, () => {
  const compare = pathToFileURL(path.resolve(__dirname, '../src/compare/index.ts')).href
  const script = `
    import { PDFComparer } from ${JSON.stringify(compare)}
    const input = Buffer.from('${red.toString('base64')}', 'base64')
    PDFComparer.compare({ input, cwd: ${JSON.stringify(__dirname)}, name: 'temp/exit', options: {} }).then(pass => console.log(pass))
  `
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8', timeout: 10_000 })

  expect(result.stdout.trim(), result.stderr).toBe('true')
  expect(result.status).toBe(0)
})

it('applies maskRegions', async () => {
  const maskRegions = vi.fn(() => [
    {
      type: 'rectangle-mask',
      x: 0,
      y: 0,
      width: 200,
      height: 200,
      color: 'Black'
    } as const
  ])

  await expect(red).toMatchPDFSnapshot({ name: 'temp/masked', maskRegions })
  await expect(blue).toMatchPDFSnapshot({ name: 'temp/masked', maskRegions })

  expect(maskRegions).toHaveBeenCalledWith(1)
  expect(threads.comparisons).toBe(2)
})

it('accepts maskRegions without a result', async () => {
  const maskRegions = (() => undefined) as any

  await expect(red).toMatchPDFSnapshot({ name: 'temp/unmasked', maskRegions })
  await expect(red).toMatchPDFSnapshot({ name: 'temp/unmasked' })
})

it('rejects when maskRegions fails, then keeps working', async () => {
  const error = new TypeError('No regions')
  const throws = () => {
    throw error
  }

  await expect(expect(red).toMatchPDFSnapshot({ name: 'temp/mask-error', maskRegions: throws })).rejects.toBe(error)
  await expect(expect(red).toMatchPDFSnapshot({
    name: 'temp/mask-error',
    maskRegions: (async () => []) as any
  })).rejects.toThrow('could not be cloned')
  await expect(red).toMatchPDFSnapshot({ name: 'temp/mask-error' })
})

it('rejects with the original error, then keeps working', async () => {
  await expect(expect('missing.pdf').toMatchPDFSnapshot({ name: 'temp/error' })).rejects.toThrow(missingFile)
  await expect(expect(Buffer.from('nope')).toMatchPDFSnapshot({ name: 'temp/error' })).rejects.toThrow(
    'Invalid PDF structure.'
  )
  await expect(red).toMatchPDFSnapshot({ name: 'temp/error' })
})

it('rejects when a worker dies, then keeps working', async () => {
  threads.kill = true
  const pending = Array.from({ length: LIMIT + 1 }, (_, index) =>
    expect(red).toMatchPDFSnapshot({ name: `temp/killed-${index}` }))
  const results = await Promise.allSettled(pending)
  threads.kill = false

  for (const result of results) {
    expect(result).toMatchObject({
      status: 'rejected',
      reason: {
        message: expect.stringContaining('PDF comparison worker exited unexpectedly')
      }
    })
  }

  await expect(red).toMatchPDFSnapshot({ name: 'temp/recovered' })
})

it('shares a limited number of threads between concurrent comparisons', async () => {
  await Promise.all(Array.from({ length: 8 }, (_, index) =>
    expect(red).toMatchPDFSnapshot({ name: `temp/concurrent-${index}` })))

  expect(threads.comparisons).toBe(8)
  expect(threads.peak).toBe(LIMIT)
  expect(threads.options).toEqual(threads.options.map(() => ({ execArgv: [] })))
})
