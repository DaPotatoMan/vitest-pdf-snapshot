import type { CompareResult, CompareTask } from './worker.ts'
import { once } from 'node:events'
import { availableParallelism } from 'node:os'
import path from 'node:path'
import { Worker } from 'node:worker_threads'
import pLimit from 'p-limit'

// `.ts` in src, `.mjs` in dist
const extension = path.extname(new URL(import.meta.url).pathname)
const workerFile = new URL(`./worker${extension}`, import.meta.url)

/** Runs comparisons in a limited number of reusable worker threads */
export class ComparePool {
  private limit = pLimit(this.concurrency)
  private idle = new Set<Worker>()

  get concurrency() {
    return Math.min(8, Math.ceil(availableParallelism() / 2))
  }

  run(task: CompareTask) {
    return this.limit(() => this.compare(task))
  }

  private async compare(task: CompareTask) {
    const worker = this.take()
    const listeners = new AbortController()

    try {
      worker.postMessage(task)

      // `once` also rejects on `error`
      const [result]: CompareResult[] = await Promise.race([
        once(worker, 'message', listeners),
        once(worker, 'exit', listeners).then(([code]) => {
          throw new Error(`PDF comparison worker exited unexpectedly with code ${code}`)
        })
      ])

      this.release(worker)
      return result!
    }
    catch (error) {
      // Free its slot only once it is gone
      await worker.terminate()
      throw error
    }
    finally {
      listeners.abort()
    }
  }

  /** Only taken workers keep the process alive */
  private take() {
    const [worker = this.spawn()] = this.idle

    this.idle.delete(worker)
    worker.ref()

    return worker
  }

  private release(worker: Worker) {
    worker.unref()
    this.idle.add(worker)
  }

  private spawn() {
    // Don't inherit the Node flags of the test process
    const worker = new Worker(workerFile, { execArgv: [] })

    return worker.on('error', () => {}).on('exit', () => this.idle.delete(worker))
  }
}
