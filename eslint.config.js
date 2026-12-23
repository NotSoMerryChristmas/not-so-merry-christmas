import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import dynamicImportBoundaries from './tooling/package-boundaries.js';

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
    files: ['**/*.{ts,tsx,mts,cts}'],
    extends: tseslint.configs.recommended,
  },
  {
    files: ['packages/**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}'],
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: {
      workspace: {
        rules: { 'dynamic-import-boundaries': dynamicImportBoundaries },
      },
    },
    rules: { 'workspace/dynamic-import-boundaries': 'error' },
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
