import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // 모든 통합 테스트가 study_test 하나를 TRUNCATE하므로 파일을 직렬로 돌린다
    fileParallelism: false,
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
