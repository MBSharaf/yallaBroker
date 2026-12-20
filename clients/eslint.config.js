import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores(['**/dist', '**/playwright-report', '**/test-results', '**/.expo']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.strict, reactHooks.configs.flat.recommended],
    rules: {
      'no-console': 'error',
      // Development-only screens load through `require`, so release builds drop them.
      '@typescript-eslint/no-require-imports': ['error', { allow: ['/preview/'] }],
    },
  },
]);
