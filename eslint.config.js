import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const forbid = (...patterns) => [
  'error',
  {
    patterns: patterns.map((group) => ({
      group,
      message:
        'Use the shared package boundary; do not import another application.',
    })),
  },
];

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', '**/coverage/**'] },
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    extends: tseslint.configs.recommended,
  },
  {
    files: ['packages/client/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': forbid([
        '@nsmc/server',
        '@nsmc/server/**',
        '**/server/**',
      ]),
    },
  },
  {
    files: ['packages/server/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': forbid([
        '@nsmc/client',
        '@nsmc/client/**',
        '**/client/**',
      ]),
    },
  },
  {
    files: ['packages/shared/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': forbid([
        '@nsmc/client',
        '@nsmc/client/**',
        '**/client/**',
        '@nsmc/server',
        '@nsmc/server/**',
        '**/server/**',
      ]),
    },
  },
);
