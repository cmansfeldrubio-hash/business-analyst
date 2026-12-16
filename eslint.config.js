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

  // Reloj y azar inyectados (ADR 0001, E00-T04): solo backend/index.ts los lee.
  {
    files: ['src/backend/**/*.ts'],
    ignores: ['src/backend/index.ts', 'src/backend/pruebas/**', 'src/**/*.test.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...[
          "CallExpression[callee.object.name='Date'][callee.property.name='now']",
          "NewExpression[callee.name='Date'][arguments.length=0]",
          "CallExpression[callee.name='Date']",
          "CallExpression[callee.object.name='Math'][callee.property.name='random']",
          "MemberExpression[property.name='randomUUID']",
          "MemberExpression[property.name='getRandomValues']",
          "CallExpression[callee.object.name='performance'][callee.property.name='now']",
          "MemberExpression[object.name='globalThis'][property.name=/^(Date|Math|crypto|performance|process)$/]",
        ].map((selector) => ({
          selector,
          message:
            'La hora y el azar se inyectan (Reloj, Identificadores): solo backend/index.ts los lee (ADR 0001).',
        })),
      ],
      // Atrapa también la referencia sin llamar y la desestructuración (`const { now } = Date`).
      'no-restricted-properties': [
        'error',
        ...[
          ['Date', 'now'],
          ['Math', 'random'],
          ['performance', 'now'],
          ['performance', 'timeOrigin'],
          ['process', 'hrtime'],
          ['crypto', 'randomUUID'],
          ['crypto', 'getRandomValues'],
        ].map(([object, property]) => ({
          object,
          property,
          message:
            'La hora y el azar se inyectan (Reloj, Identificadores): solo backend/index.ts los lee (ADR 0001).',
        })),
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
