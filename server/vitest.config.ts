import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    env: {
      DATABASE_URL: 'postgres://postgres@localhost:5432/study_test',
      ANTHROPIC_API_KEY: 'test-key',
      CORS_ORIGINS: 'http://localhost:5173',
      COOKIE_SECURE: 'false',
    },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts', 'scripts/**/*.ts'],
      exclude: ['**/*.test.ts', 'src/server.ts', 'src/index.ts'],
    },
  },
});
