// @ts-check
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Las mismas reglas estrictas que el monorepo de la suite.
export default defineConfig(
  globalIgnores(['**/node_modules/', 'dist/', 'out/', '.suite-dev/']),

  js.configs.recommended,

  // TypeScript con información de tipos.
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-import-type-side-effects': 'error',
    },
  },

  // Archivos de configuración en JS/CJS: sin información de tipos.
  {
    files: ['**/*.{js,cjs,mjs}'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs' },
  },

  // UI del agente: React, en su vista aislada del dashboard (navegador).
  {
    files: ['src/ui/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat['recommended-latest'], reactRefresh.configs.vite],
    languageOptions: { globals: { ...globals.browser } },
  },

  // La UI solo habla con el backend (ADR 0001): nunca usa storage ni llm del host directamente.
  {
    files: ['src/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'MemberExpression[property.name=/^(storage|llm)$/], MemberExpression[property.value=/^(storage|llm)$/]',
          message: 'La UI solo usa host.backend; storage y llm pasan por el backend (ADR 0001).',
        },
        {
          selector:
            "CallExpression[callee.object.name='Reflect'] > Literal[value=/^(storage|llm)$/]",
          message: 'La UI solo usa host.backend; storage y llm pasan por el backend (ADR 0001).',
        },
        {
          selector:
            'ObjectPattern > Property[key.name=/^(storage|llm)$/], ObjectPattern > Property[key.value=/^(storage|llm)$/]',
          message: 'La UI solo usa host.backend; storage y llm pasan por el backend (ADR 0001).',
        },
      ],
    },
  },

  // shared/ corre en el backend, la UI y los tests (Node sin DOM): sin API del DOM (ADR 0003).
  {
    files: ['src/shared/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-globals': [
        'error',
        ...[
          'DOMParser',
          'XMLSerializer',
          'document',
          'window',
          'self',
          'navigator',
          'localStorage',
        ].map((name) => ({
          name,
          message: 'shared/ no usa el DOM: corre también en el backend (ADR 0003).',
        })),
      ],
      'no-restricted-properties': [
        'error',
        ...['globalThis', 'self'].flatMap((object) =>
          ['document', 'window', 'DOMParser', 'XMLSerializer', 'navigator'].map((property) => ({
            object,
            property,
            message: 'shared/ no usa el DOM: corre también en el backend (ADR 0003).',
          })),
        ),
      ],
    },
  },

  prettier,
);
