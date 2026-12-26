import { defineConfig } from 'vitest/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const isDbTest =
  process.env['VITEST_DB'] === 'true' ||
  process.argv.some((a) => a.includes('local.test.ts') || a.includes('packages/database/test'));

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'apps/web/src'),
    },
  },
  test: {
    globals: true,
    environment: 'node',
    testTimeout: 60000,
    setupFiles: [path.resolve(__dirname, 'apps/api/test/setup.ts')],
    include: ['**/*.{test,spec,e2e-spec}.{ts,tsx}'],
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.next/**',
      '**/.scratch/**',
      // The release gate uses defensive application and database contract tests.
      'apps/api/test/attack-suite.spec.ts',
      // Adversarial audit reproduction specs track open/fixed findings separately from CI.
      'audit-tests/**',
      ...(isDbTest ? [] : ['**/*.local.test.ts']),
    ],
    server: {
      deps: {
        inline: [
          'qrcode',
          'react',
          'react-dom',
          '@react-pdf/renderer',
          'csv-parse',
          '@upstash/qstash',
          '@supabase/supabase-js',
          'bullmq',
          'ioredis',
          'ioredis-mock',
          '@bull-board/api',
          '@bull-board/fastify',
        ],
      },
    },
  },
});
