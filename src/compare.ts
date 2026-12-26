import type { CompareTask } from './worker.ts'
import { ComparePool } from './pool.ts'

const pool = new ComparePool()

export async function comparePdf(task: CompareTask) {
  const { logs, error, pass } = await pool.run(task)

  // Keeps Vitest's `silent` and `onConsoleLog` working
  for (const { level, text } of logs)
    console[level](text)

  if (error)
    throw Object.assign(new Error(error.message), error)

  return pass
}
