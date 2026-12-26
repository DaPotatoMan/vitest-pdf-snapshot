import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import { version as installedVitest } from 'vitest/package.json'
import { createInvoice, invoiceDate } from './helpers/pdfs'
import { MISMATCH, MISSING } from './helpers/snapshots'

const root = path.resolve(__dirname, '..')
// Set VITEST_VERSION to test the package with another version of Vitest
const vitestVersion = process.env.VITEST_VERSION || installedVitest

let project: string

function run(command: string, cwd: string, env: NodeJS.ProcessEnv = {}) {
  const result = spawnSync(command, {
    cwd,
    env: {
      ...process.env,
      ...env
    },
    encoding: 'utf8',
    shell: true
  })
  return { status: result.status, output: result.stdout + result.stderr }
}

function setup(command: string, cwd: string) {
  const { status, output } = run(command, cwd)

  if (status !== 0)
    throw new Error(`"${command}" failed:\n${output}`)
}

/** The invoices only differ in their date */
function runTests(pdf: 'january' | 'february', flags = '', env: NodeJS.ProcessEnv = {}) {
  return run(`node node_modules/vitest/vitest.mjs run ${flags}`, project, { PDF: `${pdf}.pdf`, ...env })
}

function expectPass(...args: Parameters<typeof runTests>) {
  const { status, output } = runTests(...args)
  expect(status, output).toBe(0)
}

const snapshot = (name: string) => path.join(project, 'tests/__snapshots__', `${name}.png`)

beforeAll(() => {
  project = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'vitest-pdf-snapshot-')))

  // Use a copy to leave `dist` alone and skip the `prepare` script
  const staged = path.join(project, 'staged')
  fs.mkdirSync(staged)
  for (const file of ['package.json', 'pnpm-workspace.yaml', 'README.md'])
    fs.copyFileSync(path.join(root, file), path.join(staged, file))

  setup(`pnpm exec vp pack --out-dir "${path.join(staged, 'dist')}"`, root)
  setup(`pnpm pack --config.ignore-scripts=true --out "${path.join(project, 'package.tgz')}"`, staged)
  fs.rmSync(staged, { recursive: true })

  const files = {
    'package.json': JSON.stringify({
      private: true,
      type: 'module',
      devDependencies: { 'vitest': vitestVersion, 'vitest-pdf-snapshot': 'file:./package.tgz' }
    }),
    'vitest.config.js': `export default { test: { setupFiles: ['./setup.js'], testTimeout: 30_000 } }`,
    'setup.js': `import 'vitest-pdf-snapshot'`,
    'january.pdf': createInvoice({ date: '2026-01-15' }),
    'february.pdf': createInvoice({ date: '2026-02-15' }),
    'tests/invoice.test.js': `
      import { readFileSync } from 'node:fs'
      import { describe, it } from 'vitest'

      const pdf = process.env.PDF

      describe.concurrent('', () => {
        it('renders a path', ({ expect }) => expect(pdf).toMatchPDFSnapshot())
        it('renders a Buffer', ({ expect }) => expect(readFileSync(pdf)).toMatchPDFSnapshot({ name: 'invoice/default' }))
        it('applies masks', ({ expect }) => expect(pdf).toMatchPDFSnapshot({
          name: 'masked',
          pdf2PngOptions: { dpi: 72 },
          maskRegions: () => [${JSON.stringify(invoiceDate)}]
        }))
      })
    `
  }

  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(project, name)), { recursive: true })
    fs.writeFileSync(path.join(project, name), content)
  }

  setup('pnpm install --ignore-workspace --ignore-scripts', project)
}, 300_000)

afterAll(() => {
  fs.rmSync(project, { recursive: true, force: true, maxRetries: 5 })
})

it('works when installed from the packed tarball', { timeout: 120_000 }, () => {
  expect(fs.existsSync(path.join(project, 'node_modules/vitest-pdf-snapshot/dist/worker.mjs'))).toBe(true)

  expect(runTests('january', '', { CI: 'true' }).output).toContain(MISSING)
  expect(fs.existsSync(snapshot('invoice/default'))).toBe(false)

  const created = runTests('january', '-u')
  expect(created.output).toContain(`v${vitestVersion}`)
  expect(created.status, created.output).toBe(0)
  expect(fs.existsSync(snapshot('invoice/default'))).toBe(true)
  expectPass('january')

  const baseline = fs.readFileSync(snapshot('invoice/default'))
  const mismatch = runTests('february')
  expect(mismatch.status).toBe(1)
  expect(fs.existsSync(snapshot('masked'))).toBe(true)
  expect(fs.existsSync(snapshot('masked.new'))).toBe(false)
  expect(mismatch.output).toContain(MISMATCH)
  expect(fs.readFileSync(snapshot('invoice/default'))).toEqual(baseline)

  const candidate = fs.readFileSync(snapshot('invoice/default.new'))
  expectPass('february', '-u')
  expect(fs.readFileSync(snapshot('invoice/default'))).toEqual(candidate)
  expect(fs.existsSync(snapshot('invoice/default.new'))).toBe(false)
  expect(fs.existsSync(snapshot('invoice/default.diff'))).toBe(false)
  expectPass('february')
})
