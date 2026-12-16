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

describe('reglas de dependencias del guardián (ADR 0004, ADR 0005, ADR 0006)', () => {
  const ALMACEN =
    'export interface LecturaAlmacen { readonly x: number }\nexport function crearAlmacen(): number { return 1; }\n';
  const APROBACION =
    'export interface AprobacionHumana { readonly fecha: string }\nexport function aprobacionDelUsuario(): AprobacionHumana { return { fecha: "" }; }\n';

  const ACTIVIDAD =
    'export interface Actividad { readonly x: number }\nexport function crearActividad(): Actividad { return { x: 1 }; }\n';

  it('[ADR 0006] almacen-solo-actividad: otro módulo del backend no importa crearAlmacen', () => {
    const reglas = violaciones({
      'src/backend/repositorio/almacen.ts': ALMACEN,
      'src/backend/malo.ts':
        "import { crearAlmacen } from './repositorio/almacen.js';\nexport const x = crearAlmacen;\n",
    });
    expect(reglas).toContain('almacen-solo-actividad');
  });

  it('[ADR 0006] almacen-solo-actividad: el guardián tampoco importa crearAlmacen', () => {
    const reglas = violaciones({
      'src/backend/repositorio/almacen.ts': ALMACEN,
      'src/backend/repositorio/guardian.ts':
        "import { crearAlmacen } from './almacen.js';\nexport const x = crearAlmacen;\n",
    });
    expect(reglas).toContain('almacen-solo-actividad');
  });

  it('[ADR 0006] almacen-solo-actividad: el registro de actividad, los tests y los tipos sí', () => {
    const valor = "import { crearAlmacen } from './almacen.js';\nexport const x = crearAlmacen;\n";
    const tipo =
      "import type { LecturaAlmacen } from './almacen.js';\nexport const f = (l: LecturaAlmacen) => l.x;\n";
    const reglas = violaciones({
      'src/backend/repositorio/almacen.ts': ALMACEN,
      'src/backend/repositorio/actividad.ts': valor,
      'src/backend/repositorio/almacen.test.ts': valor,
      'src/backend/repositorio/actividad.test.ts': valor,
      'src/backend/repositorio/guardian.ts': tipo,
      'src/backend/lector.ts':
        "import type { LecturaAlmacen } from './repositorio/almacen.js';\nexport const f = (l: LecturaAlmacen) => l.x;\n",
    });
    expect(reglas).not.toContain('almacen-solo-actividad');
  });

  it('[ADR 0006] actividad-solo-guardian: otro módulo del backend no importa crearActividad', () => {
    const reglas = violaciones({
      'src/backend/repositorio/actividad.ts': ACTIVIDAD,
      'src/backend/orquestador.ts':
        "import { crearActividad } from './repositorio/actividad.js';\nexport const x = crearActividad;\n",
    });
    expect(reglas).toContain('actividad-solo-guardian');
  });

  it('[ADR 0006] actividad-solo-guardian: el guardián, los tests y los tipos sí', () => {
    const valor =
      "import { crearActividad } from './actividad.js';\nexport const x = crearActividad;\n";
    const reglas = violaciones({
      'src/backend/repositorio/actividad.ts': ACTIVIDAD,
      'src/backend/repositorio/guardian.ts': valor,
      'src/backend/repositorio/actividad.test.ts': valor,
      'src/backend/repositorio/guardian.test.ts': valor,
      'src/backend/historial.ts':
        "import type { Actividad } from './repositorio/actividad.js';\nexport const f = (a: Actividad) => a.x;\n",
    });
    expect(reglas).not.toContain('actividad-solo-guardian');
  });

  it('[ADR 0005] aprobacion-solo-orquestador: un rol interno no crea una aprobación', () => {
    const reglas = violaciones({
      'src/backend/repositorio/aprobacion.ts': APROBACION,
      'src/backend/roles/entrevistador.ts':
        "import { aprobacionDelUsuario } from '../repositorio/aprobacion.js';\nexport const x = aprobacionDelUsuario;\n",
    });
    expect(reglas).toContain('aprobacion-solo-orquestador');
  });

  it('[ADR 0005] aprobacion-solo-orquestador: el orquestador, las aprobaciones, los tests y los tipos sí', () => {
    const reglas = violaciones({
      'src/backend/repositorio/aprobacion.ts': APROBACION,
      'src/backend/orquestador.ts':
        "import { aprobacionDelUsuario } from './repositorio/aprobacion.js';\nexport const x = aprobacionDelUsuario;\n",
      'src/backend/aprobaciones/desde-ui.ts':
        "import { aprobacionDelUsuario } from '../repositorio/aprobacion.js';\nexport const x = aprobacionDelUsuario;\n",
      'src/backend/repositorio/guardian.test.ts':
        "import { aprobacionDelUsuario } from './aprobacion.js';\nexport const x = aprobacionDelUsuario;\n",
      'src/backend/repositorio/guardian.ts':
        "import type { AprobacionHumana } from './aprobacion.js';\nexport const f = (a: AprobacionHumana) => a.fecha;\n",
    });
    expect(reglas).not.toContain('aprobacion-solo-orquestador');
  });
});
