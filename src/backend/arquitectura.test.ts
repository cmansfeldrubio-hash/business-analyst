/**
 * Comprueba que las reglas de dependencias del ADR 0001 fallan de verdad: se arma un repo mínimo
 * en una carpeta temporal con importaciones prohibidas y se corre dependency-cruiser con la
 * configuración real del repo.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

const RAIZ = resolve('.');
const CONFIG = join(RAIZ, '.dependency-cruiser.cjs');
const DEPCRUISE = join(RAIZ, 'node_modules', 'dependency-cruiser', 'bin', 'dependency-cruiser.mjs');

const temporales: string[] = [];
afterAll(() => {
  for (const dir of temporales) rmSync(dir, { recursive: true, force: true });
});

/** Crea un repo mínimo con `archivos` y devuelve los nombres de las reglas violadas. */
function violaciones(archivos: Record<string, string>): string[] {
  const dir = mkdtempSync(join(tmpdir(), 'arq-'));
  temporales.push(dir);
  const todos: Record<string, string> = {
    'tsconfig.json': JSON.stringify({
      compilerOptions: { module: 'nodenext', moduleResolution: 'nodenext', strict: true },
      include: ['src'],
    }),
    'package.json': JSON.stringify({ type: 'module' }),
    ...archivos,
  };
  for (const [ruta, contenido] of Object.entries(todos)) {
    mkdirSync(dirname(join(dir, ruta)), { recursive: true });
    writeFileSync(join(dir, ruta), contenido);
  }
  const r = spawnSync(
    process.execPath,
    [DEPCRUISE, 'src', '--config', CONFIG, '--output-type', 'json'],
    {
      cwd: dir,
      encoding: 'utf8',
    },
  );
  const salida = JSON.parse(r.stdout) as {
    summary: { violations: { rule: { name: string } }[] };
  };
  return salida.summary.violations.map((v) => v.rule.name);
}

describe('reglas de dependencias (ADR 0001)', () => {
  it('backend-sin-node: el código del agente no importa módulos de Node', () => {
    const reglas = violaciones({
      'src/backend/malo.ts':
        "import { readFileSync } from 'node:fs';\nexport const x = readFileSync;\n",
    });
    expect(reglas).toContain('backend-sin-node');
  });

  it('backend-sin-node: los tests y los dobles de prueba sí pueden', () => {
    const reglas = violaciones({
      'src/backend/algo.test.ts':
        "import { readFileSync } from 'node:fs';\nexport const x = readFileSync;\n",
      'src/backend/pruebas/doble.ts':
        "import { tmpdir } from 'node:os';\nexport const y = tmpdir;\n",
    });
    expect(reglas).not.toContain('backend-sin-node');
  });

  it('pruebas-solo-en-tests: el código del agente no importa los dobles de prueba', () => {
    const reglas = violaciones({
      'src/backend/pruebas/doble.ts': 'export const doble = 1;\n',
      'src/backend/malo.ts':
        "import { doble } from './pruebas/doble.js';\nexport const x = doble;\n",
    });
    expect(reglas).toContain('pruebas-solo-en-tests');
  });

  it('pruebas-solo-en-tests: los tests sí importan los dobles de prueba', () => {
    const reglas = violaciones({
      'src/backend/pruebas/doble.ts': 'export const doble = 1;\n',
      'src/backend/algo.test.ts':
        "import { doble } from './pruebas/doble.js';\nexport const x = doble;\n",
    });
    expect(reglas).not.toContain('pruebas-solo-en-tests');
  });
});
