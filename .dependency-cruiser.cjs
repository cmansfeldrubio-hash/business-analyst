// @ts-check
/**
 * Reglas de dependencia del agente, equivalentes a las del monorepo de la suite: el agente solo
 * usa el SDK publicado, el backend y la UI no se importan entre sí y `shared/` es código puro.
 * Se verifican con `pnpm arch:check`.
 * @type {import('dependency-cruiser').IConfiguration}
 */

/** Paquetes que puede usar el código del agente (resueltos por su ruta en node_modules). */
const SDK =
  'node_modules/(@cmansfeldrubio-hash/suite-(contract|agent-runtime|ui-kit)|react|react-dom)/';

module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Sin dependencias circulares.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-unresolvable',
      severity: 'error',
      comment: 'Todo import debe resolverse (dependencia declarada e instalada).',
      from: {},
      to: { couldNotResolve: true },
    },
    {
      name: 'solo-sdk',
      severity: 'error',
      comment:
        'El agente solo depende de @suite/contract, @suite/agent-runtime, @suite/ui-kit y React. ' +
        'Lo demás va compilado dentro del paquete o pide una capacidad a la suite.',
      // Los tests y los dobles de prueba tienen su regla; los .d.ts solo declaran tipos
      // (p. ej. `vite/client`).
      from: {
        path: '^src/',
        pathNot: ['\\.test\\.tsx?$', '\\.d\\.ts$', '^src/backend/pruebas/'],
      },
      to: { path: 'node_modules/', pathNot: SDK },
    },
    {
      name: 'tests-solo-sdk-y-vitest',
      severity: 'error',
      comment: 'Los tests usan el SDK y Vitest.',
      from: { path: '\\.test\\.tsx?$' },
      to: { path: 'node_modules/', pathNot: [SDK, 'node_modules/(vitest|@vitest)/'] },
    },
    {
      name: 'pruebas-solo-sdk-y-vitest',
      severity: 'error',
      comment: 'Los dobles de prueba (src/backend/pruebas/) usan el SDK y Vitest.',
      from: { path: '^src/backend/pruebas/' },
      to: { path: 'node_modules/', pathNot: [SDK, 'node_modules/(vitest|@vitest)/'] },
    },
    {
      name: 'backend-sin-ui',
      severity: 'error',
      comment: 'El backend no importa la UI: se hablan por mensajes (src/shared/protocol.ts).',
      from: { path: '^src/backend/' },
      to: { path: '^src/ui/' },
    },
    {
      name: 'ui-sin-backend',
      severity: 'error',
      comment: 'La UI no importa el backend: se hablan por mensajes (src/shared/protocol.ts).',
      from: { path: '^src/ui/' },
      to: { path: '^src/backend/' },
    },
    {
      name: 'shared-puro',
      severity: 'error',
      comment: 'shared/ lo usan el backend y la UI: no depende de ninguno de los dos.',
      from: { path: '^src/shared/' },
      to: { path: '^src/(backend|ui)/' },
    },
    {
      name: 'shared-sin-node',
      severity: 'error',
      comment: 'shared/ corre también en la UI: sin módulos de Node.',
      from: { path: '^src/shared/' },
      to: { dependencyTypes: ['core'] },
    },
    {
      name: 'backend-sin-node',
      severity: 'error',
      comment:
        'El código del agente usa solo los servicios de sus capacidades, no módulos de Node ' +
        '(ADR 0001). Los tests y los dobles de prueba (src/backend/pruebas/) sí pueden.',
      from: { path: '^src/backend/', pathNot: ['^src/backend/pruebas/', '\\.test\\.tsx?$'] },
      to: { dependencyTypes: ['core'] },
    },
    {
      name: 'pruebas-solo-en-tests',
      severity: 'error',
      comment:
        'Los dobles de prueba (src/backend/pruebas/) solo los importan los tests (ADR 0001).',
      from: { path: '^src/', pathNot: ['^src/backend/pruebas/', '\\.test\\.tsx?$'] },
      to: { path: '^src/backend/pruebas/' },
    },
    {
      name: 'ui-sin-node',
      severity: 'error',
      comment: 'La UI corre en una vista aislada del dashboard: sin módulos de Node.',
      from: { path: '^src/ui/' },
      to: { dependencyTypes: ['core'] },
    },
    {
      name: 'almacen-solo-actividad',
      severity: 'error',
      comment:
        'Solo el registro de actividad escribe en el repositorio: el resto importa del almacén ' +
        'solo tipos (LecturaAlmacen) (ADR 0004, ADR 0006).',
      from: {
        path: '^src/',
        pathNot: ['^src/backend/repositorio/actividad\\.ts$', '\\.test\\.tsx?$'],
      },
      to: {
        path: '^src/backend/repositorio/almacen\\.ts$',
        dependencyTypesNot: ['type-only'],
      },
    },
    {
      name: 'actividad-solo-guardian',
      severity: 'error',
      comment:
        'Al registro de actividad le escribe solo el guardián, después de validar (ADR 0006). El ' +
        'resto importa de él solo tipos.',
      from: {
        path: '^src/',
        pathNot: ['^src/backend/repositorio/guardian\\.ts$', '\\.test\\.tsx?$'],
      },
      to: {
        path: '^src/backend/repositorio/actividad\\.ts$',
        dependencyTypesNot: ['type-only'],
      },
    },
    {
      name: 'aprobacion-solo-orquestador',
      severity: 'error',
      comment:
        'La aprobación humana nace de una acción de la UI: solo la crean el orquestador y las ' +
        'aprobaciones; el resto importa solo su tipo (ADR 0001, ADR 0005).',
      from: {
        path: '^src/',
        pathNot: [
          '^src/backend/orquestador\\.ts$',
          '^src/backend/aprobaciones/',
          '\\.test\\.tsx?$',
        ],
      },
      to: {
        path: '^src/backend/repositorio/aprobacion\\.ts$',
        dependencyTypesNot: ['type-only'],
      },
    },
  ],
  options: {
    doNotFollow: { path: ['node_modules'] },
    // Solo las carpetas de salida del repo: con `(^|/)` también se ocultarían los imports a
    // paquetes de node_modules que publican en `dist/` (como vite) y las reglas no los verían.
    exclude: { path: ['^(dist|out|\\.suite-dev)/'] },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'types', 'default'],
      extensions: ['.ts', '.tsx', '.js', '.cjs', '.mjs', '.json'],
      mainFields: ['module', 'main', 'types', 'typings'],
    },
  },
};
