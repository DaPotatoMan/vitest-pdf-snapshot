import { defineConfig } from 'vite-plus'

export default defineConfig({
  staged: {
    '*': 'vp check --fix'
  },
  pack: {
    copy: ['./src/types.d.ts'],

    dts: {
      generator: 'tsgo'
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
