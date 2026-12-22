import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { env: { VITE_API_URL: 'http://api.test' }, environment: 'jsdom', include: ['src/**/*.test.ts'] },
});
