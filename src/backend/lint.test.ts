/**
 * Comprueba que las reglas de lint de los ADR 0001 y 0003 fallan de verdad: se escriben archivos
 * de prueba en `src/ui/` y `src/shared/` (para que tengan la configuración real y la información
 * de tipos del proyecto), se corre ESLint y se borran.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const RAIZ = resolve('.');
const ESLINT = join(RAIZ, 'node_modules', 'eslint', 'bin', 'eslint.js');
const carpetas = ['ui', 'shared'].map((d) =>
  join(RAIZ, 'src', d, `__prueba_lint_${String(process.pid)}__`),
);

afterAll(() => {
  for (const c of carpetas) rmSync(c, { recursive: true, force: true });
});

interface Resultado {
  filePath: string;
  messages: { ruleId: string | null; line: number }[];
}

/** Escribe los archivos, corre ESLint y devuelve, por archivo, las reglas que fallaron. */
function lint(archivos: Record<'ui' | 'shared', Record<string, string>>): Map<string, string[]> {
  const rutas: string[] = [];
  for (const [i, lado] of (['ui', 'shared'] as const).entries()) {
    const carpeta = carpetas[i] ?? '';
    mkdirSync(carpeta, { recursive: true });
    for (const [nombre, contenido] of Object.entries(archivos[lado])) {
      const ruta = join(carpeta, nombre);
      writeFileSync(ruta, contenido);
      rutas.push(ruta);
    }
  }
  let r;
  try {
    r = spawnSync(process.execPath, [ESLINT, '--format', 'json', ...rutas], {
      cwd: RAIZ,
      encoding: 'utf8',
    });
  } finally {
    // Se borran enseguida: ningún otro tsc o eslint debe verlos.
    for (const c of carpetas) rmSync(c, { recursive: true, force: true });
  }
  const resultados = JSON.parse(r.stdout) as Resultado[];
  return new Map(
    resultados.map((x) => [
      x.filePath.split(/[\\/]/).pop() ?? '',
      x.messages.map((m) => m.ruleId ?? 'parse'),
    ]),
  );
}

const CONTEXTO = "import type { AgentUiContext } from '@suite/contract';\n";

describe('reglas de lint (ADR 0001 y ADR 0003)', () => {
  let r = new Map<string, string[]>();
  beforeAll(() => {
    r = lint({
      ui: {
        'storage.ts': `${CONTEXTO}export const f = (h: AgentUiContext<'llm' | 'storage'>) => h.storage;\n`,
        'desestructura.ts': `${CONTEXTO}export const f = (h: AgentUiContext<'llm' | 'storage'>) => {\n  const { llm } = h;\n  return llm;\n};\n`,
        'calculada.ts': `${CONTEXTO}export const f = (h: AgentUiContext<'llm' | 'storage'>) => {\n  const { ['llm']: l } = h;\n  return l;\n};\n`,
        'reflect.ts': `${CONTEXTO}export const f = (h: AgentUiContext<'llm' | 'storage'>): unknown =>\n  Reflect.get(h, 'storage');\n`,
        'backend.ts': `${CONTEXTO}export const f = (h: AgentUiContext<'llm' | 'storage'>) => h.backend;\n`,
      },
      shared: {
        'document.ts': 'export const t = document.title;\n',
        'domparser.ts': 'export const p = new DOMParser();\n',
        'globalthis.ts': 'export const d = globalThis.document;\n',
        'self.ts': 'export const s = self;\n',
        // Solo ES2023: las API web las declarará E07-T01 (tsconfig.shared.json no trae el DOM).
        'puro.ts': 'export const t = [1, 2, 3].at(-1);\n',
      },
    });
  }, 120_000);

  it.each(['storage.ts', 'desestructura.ts', 'calculada.ts', 'reflect.ts'])(
    'la UI no usa storage ni llm del host: %s',
    (archivo) => {
      expect(r.get(archivo)).toContain('no-restricted-syntax');
    },
  );

  it('la UI sí usa host.backend', () => {
    expect(r.get('backend.ts')).toEqual([]);
  });

  it.each([
    ['document.ts', 'no-restricted-globals'],
    ['domparser.ts', 'no-restricted-globals'],
    ['globalthis.ts', 'no-restricted-properties'],
    ['self.ts', 'no-restricted-globals'],
  ])('shared/ no usa el DOM: %s', (archivo, regla) => {
    expect(r.get(archivo)).toContain(regla);
  });

  it('shared/ sí usa JavaScript estándar', () => {
    expect(r.get('puro.ts')).toEqual([]);
  });
});
