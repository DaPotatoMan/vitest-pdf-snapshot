import { defineConfig } from 'vite-plus'

export default defineConfig({
  staged: {
    '*': 'vp check --fix'
  },
  pack: {
    entry: {
      index: './src/index.ts',
      worker: './src/compare/worker.ts'
    },

    dts: {
      generator: 'tsgo',
      // `typescript` stays on v6, because typescript-eslint can't use v7 yet
      tsgo: {
        moduleUrl: import.meta.resolve('typescript-next')
      }
    }
  },
  lint: {
    options: {
      typeAware: true,
      typeCheck: true
    }
  },
  fmt: {
    singleQuote: true
  },

  test: {
    dir: './tests',
    globals: true,
    // Rendering is slow on machines with few cores
    testTimeout: 20_000
  }
})
