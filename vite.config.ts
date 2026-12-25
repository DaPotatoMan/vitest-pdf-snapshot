import { defineConfig } from 'vite-plus'

export default defineConfig({
  staged: {
    '*': 'vp check --fix'
  },
  pack: {
    copy: ['./src/types.d.ts'],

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
    globals: true
  }
})
