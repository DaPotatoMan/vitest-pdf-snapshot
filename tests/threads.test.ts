import type { Worker } from 'node:worker_threads'
import { Buffer } from 'node:buffer'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import { createSwatch } from './helpers/pdfs'
import { useTempSnapshots } from './helpers/snapshots'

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
const snapshots = useTempSnapshots()
const red = createSwatch('red')

beforeEach(() => {
  threads.comparisons = 0
})

it('shares a limited number of threads between concurrent comparisons', async () => {
  await Promise.all(Array.from({ length: 8 }, (_, index) =>
    expect(red).toMatchPDFSnapshot({ name: `pdf-${index}` })))

  expect(threads.comparisons).toBe(8)
  expect(threads.peak).toBe(LIMIT)
  expect(threads.options).toEqual(Array.from({ length: LIMIT }, () => ({ execArgv: [] })))
})

it('does not detach or change the Buffer', async () => {
  const bytes = new Uint8Array(red.length + 20).fill(7)
  const input = Buffer.from(bytes.buffer, 10, red.length)
  red.copy(input)

  const before = Uint8Array.from(bytes)
  await expect(input).toMatchPDFSnapshot({ name: 'pdf' })

  expect(bytes).toEqual(before)
  await expect(red).toMatchPDFSnapshot({ name: 'pdf' })
})

it('is not affected by later changes to a queued Buffer', async () => {
  const inputs = Array.from({ length: LIMIT + 1 }, () => Buffer.from(red))
  const results = inputs.map((input, index) => expect(input).toMatchPDFSnapshot({ name: `pdf-${index}` }))

  inputs.forEach(input => input.fill(0))
  await Promise.all(results)
  await expect(red).toMatchPDFSnapshot({ name: `pdf-${LIMIT}` })
})

it('rejects options which can not be cloned, then keeps working', async () => {
  const options = {
    name: 'pdf',
    extra: () => {}
  }

  await expect(expect(red).toMatchPDFSnapshot(options)).rejects.toThrow('could not be cloned')
  await expect(red).toMatchPDFSnapshot({ name: 'pdf' })
})

it('rejects when a worker dies, then keeps working', async () => {
  threads.kill = true
  const results = await Promise.allSettled(Array.from({ length: LIMIT + 1 }, (_, index) =>
    expect(red).toMatchPDFSnapshot({ name: `killed-${index}` })))
  threads.kill = false

  for (const result of results) {
    expect(result).toMatchObject({
      status: 'rejected',
      reason: {
        message: expect.stringContaining('PDF comparison worker exited unexpectedly')
      }
    })
  }

  await expect(red).toMatchPDFSnapshot({ name: 'pdf' })
})

it('lets the process finish its comparisons and then exit', { timeout: 15_000 }, () => {
  const compare = pathToFileURL(path.resolve(__dirname, '../src/compare/index.ts')).href
  const script = `
    import { PDFComparer } from ${JSON.stringify(compare)}
    const input = Buffer.from('${red.toString('base64')}', 'base64')
    PDFComparer.compare({ input, cwd: ${JSON.stringify(snapshots.path(''))}, name: 'pdf', options: {} }).then(pass => console.log(pass))
  `
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8', timeout: 10_000 })

  expect(result.stdout.trim(), result.stderr).toBe('true')
  expect(result.status).toBe(0)
  expect(snapshots.exists('pdf')).toBe(true)
})
