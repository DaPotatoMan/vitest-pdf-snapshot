import type { CompareOptions } from 'pdf-visual-diff'
import { Buffer } from 'node:buffer'
import { format } from 'node:util'
import { parentPort } from 'node:worker_threads'
import { comparePdfToSnapshot } from 'pdf-visual-diff'

const LEVELS = [
  'debug',
  'error',
  'info',
  'log',
  'warn'
] as const

export interface CompareTask {
  input: string | Buffer
  cwd: string
  name: string
  options: CompareOptions
}

export interface CompareResult {
  pass: boolean
  logs: { level: typeof LEVELS[number], text: string }[]
  error?: { message: string, name?: string, stack?: string, code?: string }
}

let logs: CompareResult['logs'] = []

for (const level of LEVELS) {
  console[level] = (...args: unknown[]) => logs.push({
    level,
    text: format(...args)
  })
}

async function compare({ input, cwd, name, options }: CompareTask): Promise<CompareResult> {
  logs = []

  try {
    // Buffers arrive as Uint8Array, which `pdf-visual-diff` treats as a path
    const pdf = typeof input === 'string'
      ? input
      : Buffer.from(input)
    return { pass: await comparePdfToSnapshot(pdf, cwd, name, options), logs }
  }
  catch (error: any) {
    // Cloning an error drops `code`, and fails for some `pdfjs-dist` errors
    const { message = String(error), name, stack, code } = error ?? {}

    return {
      pass: false,
      logs,
      error: {
        message,
        name,
        stack,
        ...(code && { code })
      }
    }
  }
}

parentPort?.on('message', async (task: CompareTask) => {
  return parentPort!.postMessage(await compare(task))
})
