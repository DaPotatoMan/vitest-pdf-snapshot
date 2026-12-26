import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    dir: './tests',
    globals: true,
    testTimeout: 20_000
  }
})
