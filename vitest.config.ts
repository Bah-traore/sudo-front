import { defineConfig } from 'vitest/config'

export default defineConfig({
  cacheDir: '/tmp/gest-sup-vitest-cache',
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    environment: 'node',
    clearMocks: true,
    restoreMocks: true,
  },
})
