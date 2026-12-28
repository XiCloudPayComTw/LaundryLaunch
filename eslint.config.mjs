import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/dist-release/**', '**/coverage/**', '**/node_modules/**'] },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['apps/public-estimator/src/**/*.{ts,tsx}', 'packages/estimate-core/src/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          { group: ['**/offline-manager/**', '@laundrylaunch/offline-manager', '@laundrylaunch/offline-manager/*'],
            message: 'Do not import the offline manager into the public app or shared core.' },
          { group: ['**/tests/**', '**/fixtures/**', '**/config/private/**'],
            message: 'Do not import internal tests, fixtures or private settings into an app bundle.' },
        ],
      }],
    },
  },
  {
    files: ['**/*.mjs'],
    languageOptions: { globals: { process: 'readonly', console: 'readonly' } },
  },
);
