import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: {
    index: './src/index.ts',
    worker: './src/compare/worker.ts'
  },

  dts: {
    // `typescript` stays on v6, because typescript-eslint can't use v7 yet
    tsgo: {
      moduleUrl: import.meta.resolve('typescript-next')
    },

    generator: 'tsgo'
  }
})
