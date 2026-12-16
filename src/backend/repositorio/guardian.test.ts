/**
 * Tests del guardián (E02-T02 · Guardián: reglas de integridad y permisos; §12.6, §5.2, §12.4,
 * §18.3, C6, R-6, ADR 0005).
 *
 * Etiquetas: `[C6]` y `[R-6]` son el criterio y el flujo de la tarea; `[§12.6-N]` cubre cada regla
 * de integridad, `[§5.2]` cada fila de la tabla de permisos, `[§12.4]` las transiciones, `[§18.3]`
 * la validez de la aprobación y `[ADR 0005]` las decisiones del guardián (numeración, interesados,
 * forma del lote, orden estable).
 *
 * Todos los datos son ficticios (§21.2). El reloj y los identificadores se inyectan.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Elemento, Prefijo } from '../../shared/dominio/elementos.js';
import { buscarInteresado, type Interesado } from '../../shared/dominio/personas.js';
import type { Relacion } from '../dominio/relaciones.js';
import {
  identificadoresSecuenciales,
  relojControlado,
  type RelojControlado,
} from '../pruebas/reloj.js';
import { storageEnMemoria, type StorageEnMemoria } from '../pruebas/storage-memoria.js';
import { crearAlmacen, type Json } from './almacen.js';
import { aprobacionDelUsuario, type AprobacionHumana, type VersionAprobada } from './aprobacion.js';
import {
  crearGuardian,
  explicarRechazo,
  type Guardian,
  type Propuesta,
  type PropuestaCambio,
  type PropuestaCorreccionId,
  type PropuestaElementoNuevo,
  type PropuestaRelacion,
  type Rechazo,
  type ReglaIncumplida,
  type ResultadoAplicar,
  type RolInterno,
} from './guardian.js';

const P = 'proyecto-1';

type Datos = Readonly<Record<string, unknown>>;
type Aceptado = Extract<ResultadoAplicar, { ok: true }>;

let storages: StorageEnMemoria[];
let storage: StorageEnMemoria;
let reloj: RelojControlado;
let guardian: Guardian;

function armar(): { storage: StorageEnMemoria; reloj: RelojControlado; guardian: Guardian } {
  const s = storageEnMemoria();
  storages.push(s);
  const r = relojControlado();
  return {
    storage: s,
    reloj: r,
    guardian: crearGuardian({ storage: s, reloj: r, ids: identificadoresSecuenciales('e') }),
  };
}

beforeEach(async () => {
  storages = [];
  ({ storage, reloj, guardian } = armar());
  exito(
    await guardian.aplicar(P, [
      { tipo: 'proyecto', rol: 'orquestador', nombre: 'Proyecto ficticio' },
    ]),
  );
});

afterEach(() => {
  for (const s of storages) s.cerrar();
});

// ---------------------------------------------------------------------------------------------
// Datos ficticios: atributos de cada tipo sin los que fija el guardián (id, tipo, version, creado,
// actualizado, propuestoPor).

const base: Datos = {
  titulo: 'Aprobación automática',
  descripcion: 'El sistema aprueba solo las solicitudes que cumplen la regla.',
  estado: 'por-validar',
  origen: { tipo: 'persona', nombre: 'Gerente comercial (ficticio)' },
  modoOrigen: 'A',
  confidencialidad: 'interno',
};

const obj = (extra: Datos = {}): Datos => ({
  ...base,
  titulo: 'Reducir el tiempo de aprobación',
  ...extra,
});
const act = (extra: Datos = {}): Datos => ({ ...base, titulo: 'Ejecutivo de créditos', ...extra });
const rf = (extra: Datos = {}): Datos => ({ ...base, objetivo: 'OBJ-001', ...extra });
const sup = (extra: Datos = {}): Datos => ({
  ...base,
  estado: 'supuesto',
  titulo: 'Hay un solo canal',
  ...extra,
});
const rn = (extra: Datos = {}): Datos => ({
  ...base,
  titulo: 'Monto máximo de aprobación automática',
  objetivo: 'OBJ-001',
  condicion: 'monto menor o igual al máximo',
  accion: 'aprobar automáticamente',
  ...extra,
});
const ca = (verifica: string, extra: Datos = {}): Datos => ({
  ...base,
  titulo: 'Aprueba una solicitud chica',
  dado: 'una solicitud de 900.000',
  cuando: 'se evalúa',
  entonces: 'se aprueba sola',
  verifica,
  ...extra,
});
const pa = (extra: Datos = {}): Datos => ({
  ...base,
  pregunta: '¿Aplica a solicitudes en curso?',
  ...extra,
});
const sc = (afectados: readonly string[], extra: Datos = {}): Datos => ({
  ...base,
  titulo: 'Subir el monto máximo',
  tipoCambio: 'parametro',
  motivo: 'decision-comercial',
  estadoSolicitud: 'propuesta',
  afectados,
  ...extra,
});
const hal = (extra: Datos = {}): Datos => ({
  ...base,
  titulo: 'Requisito sin criterio de aceptación',
  severidad: 'importante',
  chequeo: 'requisito-sin-criterio',
  afectado: 'RF-001',
  estadoHallazgo: 'abierto',
  ...extra,
});

// Interesados ficticios.
const ana: Interesado = { nombre: 'Ana Rojas', area: 'Riesgo' };

// ---------------------------------------------------------------------------------------------
// Propuestas.

function nuevo(
  rol: RolInterno,
  prefijo: Prefijo,
  clave: string,
  datos: Datos,
  idPropuesto?: string,
): PropuestaElementoNuevo {
  const p: PropuestaElementoNuevo = { tipo: 'elemento-nuevo', rol, clave, prefijo, datos };
  return idPropuesto === undefined ? p : { ...p, idPropuesto };
}

function cambio(
  rol: RolInterno,
  id: string,
  version: number,
  cambios: Datos,
  motivo?: string,
): PropuestaCambio {
  const p: PropuestaCambio = { tipo: 'elemento-cambio', rol, id, version, cambios };
  return motivo === undefined ? p : { ...p, motivo };
}

function abrir(rol: RolInterno, relacion: Relacion): PropuestaRelacion {
  return { tipo: 'relacion-abrir', rol, relacion };
}

function cerrar(rol: RolInterno, relacion: Relacion): PropuestaRelacion {
  return { tipo: 'relacion-cerrar', rol, relacion };
}

type Aprobada = Omit<VersionAprobada, 'decision'> & Partial<Pick<VersionAprobada, 'decision'>>;

/** La aprobación del usuario sobre esas versiones; sin decisión, aprueba. */
function aprobacion(...elementos: readonly Aprobada[]): AprobacionHumana {
  return aprobacionDelUsuario({
    proyectoId: P,
    fecha: reloj.ahora(),
    elementos: elementos.map((e) => ({ ...e, decision: e.decision ?? 'aprobar' })),
  });
}

// ---------------------------------------------------------------------------------------------
// Resultados.

function exito(r: ResultadoAplicar): Aceptado {
  if (!r.ok) throw new Error(`Se esperaba aceptado y se rechazó: ${JSON.stringify(r.rechazos)}`);
  return r;
}

function rechazosDe(r: ResultadoAplicar): readonly Rechazo[] {
  if (r.ok) throw new Error('Se esperaba un rechazo y el guardián aceptó el lote.');
  expect(r.rechazos.length).toBeGreaterThan(0);
  return r.rechazos;
}

function idDe(r: Aceptado, clave: string): string {
  const id = r.ids[clave];
  if (id === undefined) throw new Error(`No se asignó identificador a ${clave}.`);
  return id;
}

const reglas = (rs: readonly Rechazo[]): readonly ReglaIncumplida[] => rs.map((r) => r.regla);
const integridad = (numero: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9): ReglaIncumplida => ({
  tipo: 'integridad',
  numero,
});
const PERMISO: ReglaIncumplida = { tipo: 'permiso' };
const FORMA: ReglaIncumplida = { tipo: 'forma' };
const VERSION: ReglaIncumplida = { tipo: 'version' };
const TRANSICION: ReglaIncumplida = { tipo: 'transicion' };
const APROBACION: ReglaIncumplida = { tipo: 'aprobacion' };

/** `true` si alguno de los rechazos es por alguna de esas reglas. */
function algunaDe(rs: readonly Rechazo[], ...posibles: readonly ReglaIncumplida[]): boolean {
  return rs.some((r) => posibles.some((p) => JSON.stringify(p) === JSON.stringify(r.regla)));
}

/** Todo lo que se puede leer del proyecto, para comprobar que un rechazo no escribió nada. */
async function foto() {
  const l = guardian.lectura;
  return {
    secuencia: await l.ultimaSecuencia(P),
    entradas: await l.entradas(P),
    proyeccion: await l.proyeccionHasta(P),
    elementos: await l.elementos(P),
    relaciones: await l.relaciones(P),
    interesados: await l.interesados(P),
    ficha: await l.ficha(P),
  };
}

/** Aplica el lote, comprueba que se rechazó y que no se escribió nada (§12.6-9, R-6). */
async function rechazado(
  propuestas: readonly Propuesta[],
  ap?: AprobacionHumana,
): Promise<readonly Rechazo[]> {
  const antes = await foto();
  const r = await guardian.aplicar(P, propuestas, ap);
  const rs = rechazosDe(r);
  expect(await foto()).toEqual(antes);
  return rs;
}

async function actual(id: string): Promise<Elemento> {
  const e = await guardian.lectura.elemento(P, id);
  if (e === undefined) throw new Error(`No existe ${id}.`);
  return e;
}

// ---------------------------------------------------------------------------------------------
// Escenarios.

/** OBJ-001 y ACT-001, por el entrevistador. */
async function sembrar(): Promise<void> {
  const r = exito(
    await guardian.aplicar(P, [
      nuevo('entrevistador', 'OBJ', '#obj', obj()),
      nuevo('entrevistador', 'ACT', '#act', act()),
    ]),
  );
  expect(r.ids).toEqual({ '#obj': 'OBJ-001', '#act': 'ACT-001' });
}

async function crear(
  prefijo: Prefijo,
  datos: Datos,
  rol: RolInterno = 'entrevistador',
): Promise<string> {
  return idDe(exito(await guardian.aplicar(P, [nuevo(rol, prefijo, '#x', datos)])), '#x');
}

/** El usuario confirma la versión actual de `id`; el orquestador transmite la aprobación. */
async function confirmar(id: string): Promise<void> {
  const e = await actual(id);
  exito(
    await guardian.aplicar(
      P,
      [cambio('orquestador', id, e.version, { estado: 'confirmado' })],
      aprobacion({ id, version: e.version }),
    ),
  );
}

/** El usuario rechaza la versión actual de `id`, con motivo. */
async function rechazar(id: string): Promise<void> {
  const e = await actual(id);
  exito(
    await guardian.aplicar(
      P,
      [cambio('orquestador', id, e.version, { estado: 'rechazado' }, 'No corresponde al alcance')],
      aprobacion({ id, version: e.version, decision: 'rechazar' }),
    ),
  );
}

/** Una SC propuesta por el analista de impacto y aprobada por el usuario. */
async function scAprobada(afectados: readonly string[]): Promise<string> {
  const id = await crear('SC', sc(afectados), 'analista-impacto');
  const s = await actual(id);
  exito(
    await guardian.aplicar(
      P,
      [cambio('orquestador', id, s.version, { estadoSolicitud: 'aprobada' })],
      aprobacion({ id, version: s.version }),
    ),
  );
  return id;
}

/** Confirma `id` y lo deja obsoleto con una SC aprobada y aplicada. */
async function obsoletar(id: string): Promise<void> {
  await confirmar(id);
  const s = await actual(await scAprobada([id]));
  const e = await actual(id);
  exito(
    await guardian.aplicar(P, [
      cambio('analista-impacto', s.id, s.version, { estadoSolicitud: 'aplicada' }),
      cambio('analista-impacto', id, e.version, { estado: 'obsoleto', modificadoPor: s.id }),
    ]),
  );
  expect((await actual(id)).estado).toBe('obsoleto');
}

// =============================================================================================

describe('un lote aceptado (§12.6-9, ADR 0005)', () => {
  it('[§12.6-9] deja exactamente una entrada con el rol del lote y el elemento numerado', async () => {
    // Dado un proyecto con su entrada de creación
    const antes = await guardian.lectura.entradas(P);
    reloj.avanzar({ minutos: 5 });
    // Cuando el entrevistador propone un objetivo y un requisito que lo cubre
    const r = exito(
      await guardian.aplicar(P, [
        nuevo('entrevistador', 'OBJ', '#obj', obj()),
        nuevo('entrevistador', 'RF', '#rf', rf({ objetivo: '#obj' })),
      ]),
    );
    // Entonces hay una sola entrada nueva, con el rol del lote
    const despues = await guardian.lectura.entradas(P);
    expect(despues).toHaveLength(antes.length + 1);
    expect(despues.at(-1)).toEqual(r.entrada);
    expect(r.entrada.rol).toBe('entrevistador');
    expect(r.entrada.secuencia).toBe(await guardian.lectura.ultimaSecuencia(P));
    // Y el guardián numeró y fijó los atributos que le tocan
    expect(r.ids).toEqual({ '#obj': 'OBJ-001', '#rf': 'RF-001' });
    expect(r.elementos.map((e) => e.id)).toEqual(['OBJ-001', 'RF-001']);
    const e = await actual('RF-001');
    expect(e).toMatchObject({
      id: 'RF-001',
      tipo: 'RF',
      version: 1,
      estado: 'por-validar',
      objetivo: 'OBJ-001',
      propuestoPor: 'entrevistador',
      creado: reloj.ahora(),
      actualizado: reloj.ahora(),
    });
    expect(e.confirmadoPor).toBeUndefined();
  });

  it('[§12.6-9] las proyecciones quedan al día hasta la entrada escrita', async () => {
    await sembrar();
    const r = exito(await guardian.aplicar(P, [nuevo('entrevistador', 'RF', '#rf', rf())]));
    expect(await guardian.lectura.proyeccionHasta(P)).toBe(r.entrada.secuencia);
  });

  it('[§12.6-9] un lote rechazado no escribe nada ni deja entrada', async () => {
    await sembrar();
    const rs = await rechazado([nuevo('entrevistador', 'RF', '#rf', rf({ objetivo: 'OBJ-999' }))]);
    expect(reglas(rs)).toContainEqual(integridad(3));
  });

  it('[§12.6-9] atomicidad: si una propuesta del lote falla, no se escribe ninguna', async () => {
    // Dado un lote con un objetivo válido y un requisito con un objetivo inexistente
    await rechazado([
      nuevo('entrevistador', 'OBJ', '#obj', obj()),
      nuevo('entrevistador', 'RF', '#rf', rf({ objetivo: 'OBJ-999' })),
    ]);
    // Entonces tampoco quedó el objetivo
    expect(await guardian.lectura.elemento(P, 'OBJ-001')).toBeUndefined();
  });

  it('[ADR 0005] devuelve todos los rechazos del lote, en orden', async () => {
    await sembrar();
    const rs = await rechazado([
      nuevo('entrevistador', 'RF', '#a', rf({ objetivo: 'OBJ-999' })),
      nuevo('entrevistador', 'RF', '#b', { ...base }),
    ]);
    expect(rs.map((r) => r.propuesta)).toEqual([0, 1]);
    expect(rs[0]?.regla).toEqual(integridad(3));
    expect(rs[1]?.regla).toEqual(integridad(2));
    expect(rs.every((r) => r.rol === 'entrevistador')).toBe(true);
  });

  it('[ADR 0005] un lote vacío es un error de forma', async () => {
    const rs = await rechazado([]);
    expect(reglas(rs)).toContainEqual(FORMA);
  });

  it('[R-6] un rol que no existe no se atribuye a otro', async () => {
    const desconocido = {
      ...nuevo('entrevistador', 'SUP', '#s', sup()),
      rol: 'modelo',
    } as unknown as Propuesta;
    const rs = await rechazado([desconocido]);
    expect(reglas(rs)).toEqual([FORMA]);
    expect(rs[0]?.rol).toBeUndefined();
    expect(explicarRechazo(rs[0] ?? { regla: FORMA, motivo: '' })).toContain('rol desconocido');
  });

  it('[ADR 0005] un lote con propuestas de varios roles es un error de forma', async () => {
    await sembrar();
    const rs = await rechazado([
      nuevo('entrevistador', 'RF', '#rf', rf()),
      nuevo('analista-fuentes', 'SUP', '#sup', sup()),
    ]);
    expect(reglas(rs)).toContainEqual(FORMA);
  });
});

describe('numeración (§12.6-1, ADR 0005)', () => {
  beforeEach(sembrar);

  it('[§12.6-1] numera los nuevos en el orden del lote', async () => {
    const r = exito(
      await guardian.aplicar(P, [
        nuevo('entrevistador', 'RF', '#a', rf({ titulo: 'Primero' })),
        nuevo('entrevistador', 'RF', '#b', rf({ titulo: 'Segundo' })),
      ]),
    );
    expect(r.ids).toEqual({ '#a': 'RF-001', '#b': 'RF-002' });
    expect((await actual('RF-001')).titulo).toBe('Primero');
    expect((await actual('RF-002')).titulo).toBe('Segundo');
  });

  it('[§12.6-1] un identificador de un obsoleto no se reutiliza', async () => {
    // Dado RF-001 obsoleto
    await crear('RF', rf());
    await obsoletar('RF-001');
    // Cuando se propone otro requisito
    const id = await crear('RF', rf({ titulo: 'Otro' }));
    // Entonces es RF-002 y RF-001 sigue obsoleto
    expect(id).toBe('RF-002');
    expect((await actual('RF-001')).estado).toBe('obsoleto');
  });

  it('[§12.6-1] un identificador de un rechazado tampoco se reutiliza', async () => {
    await crear('RF', rf());
    await rechazar('RF-001');
    expect(await crear('RF', rf({ titulo: 'Otro' }))).toBe('RF-002');
  });

  it('[§12.6-1] un identificador propuesto que nunca se usó se acepta y la cuenta sigue desde él', async () => {
    const r = exito(
      await guardian.aplicar(P, [nuevo('analista-fuentes', 'RF', '#imp', rf(), 'RF-010')]),
    );
    expect(r.ids).toEqual({ '#imp': 'RF-010' });
    expect((await actual('RF-010')).version).toBe(1);
    expect(await crear('RF', rf({ titulo: 'Siguiente' }))).toBe('RF-011');
  });

  it('[ADR 0005] un identificador propuesto de otro tipo es un error de forma', async () => {
    const rs = await rechazado([nuevo('analista-fuentes', 'RF', '#imp', rf(), 'RN-010')]);
    expect(reglas(rs)).toEqual([FORMA]);
  });

  it('[§12.6-1] un identificador propuesto ya usado se rechaza', async () => {
    await crear('RF', rf());
    const rs = await rechazado([nuevo('analista-fuentes', 'RF', '#imp', rf(), 'RF-001')]);
    expect(reglas(rs)).toContainEqual(integridad(1));
    expect(rs[0]?.propuesta).toBe(0);
  });

  it('[ADR 0005] las referencias entre nuevos del mismo lote usan la clave local', async () => {
    const r = exito(
      await guardian.aplicar(P, [
        nuevo('entrevistador', 'RF', '#rf', rf()),
        nuevo('entrevistador', 'CA', '#ca', ca('#rf')),
      ]),
    );
    expect(r.ids).toEqual({ '#rf': 'RF-001', '#ca': 'CA-001' });
    expect(await actual('CA-001')).toMatchObject({ verifica: 'RF-001' });
  });

  it('[ADR 0005] una clave que no empieza con # es un error de forma', async () => {
    const rs = await rechazado([nuevo('entrevistador', 'RF', 'rf', rf())]);
    expect(reglas(rs)).toContainEqual(FORMA);
  });

  it('[ADR 0005] una clave repetida en el lote es un error de forma', async () => {
    const rs = await rechazado([
      nuevo('entrevistador', 'RF', '#rf', rf()),
      nuevo('entrevistador', 'RF', '#rf', rf({ titulo: 'Otro' })),
    ]);
    expect(reglas(rs)).toContainEqual(FORMA);
  });
});

describe('atributos que fija el guardián (ADR 0005)', () => {
  beforeEach(sembrar);

  it.each([
    ['id', 'RF-005'],
    ['tipo', 'RF'],
    ['version', 1],
    ['creado', '2026-01-05T09:00:00.000Z'],
    ['actualizado', '2026-01-05T09:00:00.000Z'],
    ['propuestoPor', 'entrevistador'],
  ])('[ADR 0005] un elemento nuevo que trae "%s" es un error de forma', async (atributo, valor) => {
    const rs = await rechazado([nuevo('entrevistador', 'RF', '#rf', rf({ [atributo]: valor }))]);
    expect(reglas(rs)).toContainEqual(FORMA);
  });

  it.each([
    ['id', 'RF-005'],
    ['version', 2],
    ['actualizado', '2026-01-05T10:00:00.000Z'],
    ['propuestoPor', 'orquestador'],
  ])('[ADR 0005] un cambio que trae "%s" es un error de forma', async (atributo, valor) => {
    await crear('RF', rf());
    const rs = await rechazado([cambio('entrevistador', 'RF-001', 1, { [atributo]: valor })]);
    expect(reglas(rs)).toContainEqual(FORMA);
  });
});

describe('regla 2: atributos obligatorios (§12.6-2)', () => {
  beforeEach(sembrar);

  it('[§12.6-2] un requisito sin objetivo se rechaza con el atributo que falta', async () => {
    const sinObjetivo = Object.fromEntries(Object.entries(rf()).filter(([k]) => k !== 'objetivo'));
    const rs = await rechazado([nuevo('entrevistador', 'RF', '#rf', sinObjetivo)]);
    const r = rs.find((x) => JSON.stringify(x.regla) === JSON.stringify(integridad(2)));
    expect(r?.errores?.map((e) => e.atributo)).toContain('objetivo');
    expect(r?.elemento).toBe('#rf');
  });

  it('[§12.6-2] un cambio que quita un obligatorio se rechaza', async () => {
    await crear('RF', rf());
    const rs = await rechazado([cambio('entrevistador', 'RF-001', 1, { objetivo: null })]);
    expect(reglas(rs)).toContainEqual(integridad(2));
    expect((await actual('RF-001')).version).toBe(1);
  });
});

describe('regla 3: las referencias apuntan a elementos que existen (§12.6-3)', () => {
  beforeEach(sembrar);

  it('[§12.6-3] un requisito con un objetivo inexistente se rechaza', async () => {
    const rs = await rechazado([nuevo('entrevistador', 'RF', '#rf', rf({ objetivo: 'OBJ-999' }))]);
    expect(reglas(rs)).toContainEqual(integridad(3));
  });

  it('[§12.6-3] un requisito con un actor inexistente se rechaza', async () => {
    const rs = await rechazado([nuevo('entrevistador', 'RF', '#rf', rf({ actor: 'ACT-999' }))]);
    expect(reglas(rs)).toContainEqual(integridad(3));
  });

  it('[§12.6-3] un requisito que referencia una regla inexistente se rechaza', async () => {
    const rs = await rechazado([nuevo('entrevistador', 'RF', '#rf', rf({ reglas: ['RN-999'] }))]);
    expect(reglas(rs)).toContainEqual(integridad(3));
  });

  it('[§12.6-3] una relación hacia un elemento inexistente se rechaza', async () => {
    await crear('RF', rf());
    const rs = await rechazado([
      abrir('entrevistador', { origen: 'RF-001', tipo: 'depende-de', destino: 'RF-999' }),
    ]);
    expect(reglas(rs)).toContainEqual(integridad(3));
  });

  it('[§12.6-3] una referencia a un elemento rechazado u obsoleto cuenta como existente', async () => {
    // Dado un actor rechazado y un requisito obsoleto
    const actor = await crear('ACT', act({ titulo: 'Actor descartado' }));
    await rechazar(actor);
    await crear('RF', rf());
    await obsoletar('RF-001');
    // Cuando se propone un requisito con ese actor y un criterio que verifica el obsoleto
    const r = exito(
      await guardian.aplicar(P, [
        nuevo('entrevistador', 'RF', '#rf', rf({ actor })),
        nuevo('entrevistador', 'CA', '#ca', ca('RF-001')),
      ]),
    );
    // Entonces se acepta
    expect(await actual(idDe(r, '#rf'))).toMatchObject({ actor });
    expect(await actual(idDe(r, '#ca'))).toMatchObject({ verifica: 'RF-001' });
  });
});

describe('regla 4: ningún rol interno confirma (§12.6-4, C6)', () => {
  beforeEach(sembrar);

  it('[C6] un elemento nuevo en estado confirmado se rechaza', async () => {
    const rs = await rechazado([nuevo('entrevistador', 'RF', '#rf', rf({ estado: 'confirmado' }))]);
    expect(reglas(rs)).toContainEqual(integridad(4));
    expect(rs[0]?.rol).toBe('entrevistador');
  });

  it('[C6] pasar de por validar a confirmado sin aprobación del usuario se rechaza', async () => {
    await crear('RF', rf());
    for (const rol of ['orquestador', 'entrevistador', 'analista-fuentes'] as const) {
      const rs = await rechazado([cambio(rol, 'RF-001', 1, { estado: 'confirmado' })]);
      expect(reglas(rs)).toContainEqual(integridad(4));
    }
    expect(await actual('RF-001')).toMatchObject({ estado: 'por-validar', version: 1 });
  });

  it('[C6] traer confirmadoPor o fechaConfirmacion cuenta como intento de confirmar', async () => {
    const rs1 = await rechazado([
      nuevo(
        'entrevistador',
        'RF',
        '#rf',
        rf({ estado: 'confirmado', confirmadoPor: 'Usuario', fechaConfirmacion: reloj.ahora() }),
      ),
    ]);
    expect(reglas(rs1)).toContainEqual(integridad(4));
    await crear('RF', rf());
    const rs2 = await rechazado([
      cambio('entrevistador', 'RF-001', 1, { confirmadoPor: 'Usuario' }),
    ]);
    expect(reglas(rs2)).toContainEqual(integridad(4));
    const rs3 = await rechazado([
      cambio('entrevistador', 'RF-001', 1, { fechaConfirmacion: reloj.ahora() }),
    ]);
    expect(reglas(rs3)).toContainEqual(integridad(4));
  });

  it('[§12.6-4] con la aprobación del usuario, el orquestador confirma y el guardián pone quién y cuándo', async () => {
    // Dado RF-001 por validar y una aprobación del usuario sobre su versión 1, anterior a ahora
    await crear('RF', rf());
    const fecha = '2026-01-05T10:30:00.000Z';
    reloj.avanzar({ horas: 2 });
    const ap = aprobacionDelUsuario({
      proyectoId: P,
      fecha,
      elementos: [{ id: 'RF-001', version: 1, decision: 'aprobar' }],
    });
    // Cuando el orquestador la transmite
    const r = exito(
      await guardian.aplicar(P, [cambio('orquestador', 'RF-001', 1, { estado: 'confirmado' })], ap),
    );
    // Entonces queda confirmado en la versión 2, por el usuario y en la fecha de la aprobación
    expect(await actual('RF-001')).toMatchObject({
      version: 2,
      estado: 'confirmado',
      confirmadoPor: 'Usuario',
      fechaConfirmacion: fecha,
      actualizado: reloj.ahora(),
      titulo: base.titulo,
    });
    expect(r.entrada.aprobacion).toBeDefined();
    expect((await guardian.lectura.versiones(P, 'RF-001')).map((e) => e.estado)).toEqual([
      'por-validar',
      'confirmado',
    ]);
  });

  it('[§12.6-4] con aprobación, confirmar y cambiar el contenido a la vez se rechaza', async () => {
    await crear('RF', rf());
    const rs = await rechazado(
      [cambio('orquestador', 'RF-001', 1, { estado: 'confirmado', titulo: 'Otro título' })],
      aprobacion({ id: 'RF-001', version: 1 }),
    );
    expect(reglas(rs)).toEqual([PERMISO]);
  });
});

describe('lo que se aplica es lo que decidió el usuario (§18.2, ADR 0005)', () => {
  beforeEach(sembrar);

  it('[§18.3] con una aprobación para aprobar, el orquestador no puede rechazar', async () => {
    await crear('RF', rf());
    const rs = await rechazado(
      [cambio('orquestador', 'RF-001', 1, { estado: 'rechazado' }, 'Fuera de alcance')],
      aprobacion({ id: 'RF-001', version: 1, decision: 'aprobar' }),
    );
    expect(reglas(rs)).toEqual([APROBACION]);
  });

  it('[§18.3] con una decisión de rechazar, el orquestador no puede confirmar', async () => {
    await crear('RF', rf());
    const rs = await rechazado(
      [cambio('orquestador', 'RF-001', 1, { estado: 'confirmado' })],
      aprobacion({ id: 'RF-001', version: 1, decision: 'rechazar' }),
    );
    expect(reglas(rs)).toEqual([APROBACION]);
  });

  it('[§18.3] la decisión sobre una SC también se respeta', async () => {
    const id = await crear('SC', sc([]), 'analista-impacto');
    const rs = await rechazado(
      [cambio('orquestador', id, 1, { estadoSolicitud: 'rechazada' })],
      aprobacion({ id, version: 1, decision: 'aprobar' }),
    );
    expect(reglas(rs)).toEqual([APROBACION]);
    exito(
      await guardian.aplicar(
        P,
        [cambio('orquestador', id, 1, { estadoSolicitud: 'rechazada' })],
        aprobacion({ id, version: 1, decision: 'rechazar' }),
      ),
    );
    expect(await actual(id)).toMatchObject({ estadoSolicitud: 'rechazada' });
  });

  it('[§5.2] puede aprobar: nada. Un rol que no es el orquestador no transmite la aprobación', async () => {
    await crear('RF', rf());
    for (const rol of ['entrevistador', 'analista-fuentes', 'revisor-calidad'] as const) {
      const rs = await rechazado(
        [cambio(rol, 'RF-001', 1, { estado: 'confirmado' })],
        aprobacion({ id: 'RF-001', version: 1 }),
      );
      expect(reglas(rs)).toEqual([PERMISO]);
    }
  });
});

describe('validez de la aprobación (§18.3)', () => {
  beforeEach(sembrar);

  it('[§18.3] una aprobación sobre una versión que ya no es la actual se rechaza', async () => {
    // Dado RF-001 que cambió a la versión 2 después de pedir la aprobación
    await crear('RF', rf());
    const ap = aprobacion({ id: 'RF-001', version: 1 });
    exito(
      await guardian.aplicar(P, [
        cambio('entrevistador', 'RF-001', 1, { titulo: 'Aprobación automática (corregido)' }),
      ]),
    );
    // Cuando el orquestador transmite la aprobación vieja sobre la versión actual
    const rs = await rechazado([cambio('orquestador', 'RF-001', 2, { estado: 'confirmado' })], ap);
    // Entonces se rechaza por la aprobación y no se confirma nada
    expect(reglas(rs)).toContainEqual(APROBACION);
    expect((await actual('RF-001')).estado).toBe('por-validar');
  });

  it('[§18.3] una aprobación de otro proyecto no confirma nada en este', async () => {
    // Dado RF-001 en dos proyectos y una aprobación del usuario sobre el del otro
    await crear('RF', rf());
    const OTRO = 'proyecto-2';
    exito(
      await guardian.aplicar(OTRO, [
        nuevo('entrevistador', 'OBJ', '#obj', obj()),
        nuevo('entrevistador', 'RF', '#rf', rf()),
      ]),
    );
    const delOtro = aprobacionDelUsuario({
      proyectoId: OTRO,
      fecha: reloj.ahora(),
      elementos: [{ id: 'RF-001', version: 1, decision: 'aprobar' }],
    });
    // Cuando se usa en este proyecto
    const rs = await rechazado(
      [cambio('orquestador', 'RF-001', 1, { estado: 'confirmado' })],
      delOtro,
    );
    // Entonces se rechaza por la aprobación
    expect(reglas(rs)).toEqual([APROBACION]);
  });

  it('[§18.3] una aprobación que no cubre el elemento no confirma', async () => {
    await crear('RF', rf({ titulo: 'Uno' }));
    await crear('RF', rf({ titulo: 'Dos' }));
    const rs = await rechazado(
      [cambio('orquestador', 'RF-001', 1, { estado: 'confirmado' })],
      aprobacion({ id: 'RF-002', version: 1 }),
    );
    expect(reglas(rs)).toEqual([integridad(4)]);
    expect((await actual('RF-001')).estado).toBe('por-validar');
  });
});

describe('versión leída (ADR 0005)', () => {
  it('[ADR 0005] un cambio sobre una versión que ya no es la actual se rechaza', async () => {
    await sembrar();
    await crear('RF', rf());
    exito(
      await guardian.aplicar(P, [cambio('entrevistador', 'RF-001', 1, { titulo: 'Versión 2' })]),
    );
    const rs = await rechazado([
      cambio('entrevistador', 'RF-001', 1, { titulo: 'Desde la versión 1' }),
    ]);
    expect(reglas(rs)).toContainEqual(VERSION);
    expect(await actual('RF-001')).toMatchObject({ version: 2, titulo: 'Versión 2' });
  });

  it('[ADR 0005] un cambio sobre un elemento que no existe se rechaza', async () => {
    const rs = await rechazado([cambio('entrevistador', 'RF-404', 1, { titulo: 'Nada' })]);
    expect(rs[0]?.elemento).toBe('RF-404');
  });
});

describe('transiciones de estado (§12.4)', () => {
  beforeEach(sembrar);

  it('[§12.4] un cambio de contenido de un no confirmado es una versión nueva en el mismo estado', async () => {
    await crear('RF', rf());
    reloj.avanzar({ minutos: 10 });
    const r = exito(
      await guardian.aplicar(P, [
        cambio('analista-fuentes', 'RF-001', 1, { titulo: 'Más preciso' }),
      ]),
    );
    expect(r.elementos).toHaveLength(1);
    expect(await actual('RF-001')).toMatchObject({
      version: 2,
      estado: 'por-validar',
      titulo: 'Más preciso',
      creado: '2026-01-05T09:00:00.000Z',
      actualizado: reloj.ahora(),
    });
    expect(await guardian.lectura.versiones(P, 'RF-001')).toHaveLength(2);
  });

  it('[§12.4] solo el orquestador pasa un supuesto a por validar', async () => {
    const id = await crear('SUP', sup());
    const rs = await rechazado([cambio('entrevistador', id, 1, { estado: 'por-validar' })]);
    expect(reglas(rs)).toContainEqual(TRANSICION);
    exito(await guardian.aplicar(P, [cambio('orquestador', id, 1, { estado: 'por-validar' })]));
    expect(await actual(id)).toMatchObject({ estado: 'por-validar', version: 2 });
  });

  it('[§12.4] volver de por validar a supuesto no está permitido', async () => {
    await crear('RF', rf());
    const rs = await rechazado([cambio('entrevistador', 'RF-001', 1, { estado: 'supuesto' })]);
    expect(reglas(rs)).toContainEqual(TRANSICION);
  });

  it('[§12.4] rechazar exige aprobación del usuario y motivo', async () => {
    await crear('RF', rf());
    const sinMotivo = await rechazado(
      [cambio('orquestador', 'RF-001', 1, { estado: 'rechazado' })],
      aprobacion({ id: 'RF-001', version: 1, decision: 'rechazar' }),
    );
    expect(reglas(sinMotivo)).toContainEqual(TRANSICION);
    const sinAprobacion = await rechazado([
      cambio('orquestador', 'RF-001', 1, { estado: 'rechazado' }, 'Fuera de alcance'),
    ]);
    expect(algunaDe(sinAprobacion, TRANSICION, PERMISO)).toBe(true);
    await rechazar('RF-001');
    expect(await actual('RF-001')).toMatchObject({ estado: 'rechazado', version: 2 });
  });
});

describe('regla 5: un confirmado cambia solo con una SC aprobada (§12.6-5)', () => {
  beforeEach(async () => {
    await sembrar();
    await crear('RF', rf());
    await confirmar('RF-001');
  });

  it('[§12.6-5] cambiar el contenido de un confirmado sin SC se rechaza', async () => {
    for (const rol of ['entrevistador', 'analista-impacto'] as const) {
      const rs = await rechazado([cambio(rol, 'RF-001', 2, { titulo: 'Nuevo' })]);
      expect(reglas(rs)).toContainEqual(integridad(5));
    }
    expect(await actual('RF-001')).toMatchObject({
      estado: 'confirmado',
      version: 2,
      titulo: base.titulo,
    });
  });

  it('[§12.6-5] con una SC aprobada que se aplica en el mismo lote, el confirmado cambia', async () => {
    // Dado SC-001 aprobada por el usuario que lista RF-001
    const id = await scAprobada(['RF-001']);
    expect(id).toBe('SC-001');
    const s = await actual(id);
    expect(s).toMatchObject({ estadoSolicitud: 'aprobada' });
    // Cuando el analista de impacto la aplica y cambia el requisito con ella
    exito(
      await guardian.aplicar(P, [
        cambio('analista-impacto', 'SC-001', s.version, { estadoSolicitud: 'aplicada' }),
        cambio('analista-impacto', 'RF-001', 2, { titulo: 'Nuevo', modificadoPor: 'SC-001' }),
      ]),
    );
    // Entonces el requisito sigue confirmado en la versión siguiente y la SC queda aplicada
    expect(await actual('RF-001')).toMatchObject({
      estado: 'confirmado',
      version: 3,
      titulo: 'Nuevo',
      modificadoPor: 'SC-001',
    });
    expect(await actual('SC-001')).toMatchObject({ estadoSolicitud: 'aplicada' });
  });

  it('[§12.6-5] pasar una SC a aprobada sin aprobación del usuario se rechaza', async () => {
    const id = await crear('SC', sc(['RF-001']), 'analista-impacto');
    for (const rol of ['orquestador', 'analista-impacto'] as const) {
      await rechazado([cambio(rol, id, 1, { estadoSolicitud: 'aprobada' })]);
    }
    expect(await actual(id)).toMatchObject({ estadoSolicitud: 'propuesta', version: 1 });
  });

  it('[§12.6-5] pasar a aplicada una SC que no está aprobada se rechaza', async () => {
    const id = await crear('SC', sc(['RF-001']), 'analista-impacto');
    await rechazado([
      cambio('analista-impacto', id, 1, { estadoSolicitud: 'aplicada' }),
      cambio('analista-impacto', 'RF-001', 2, { titulo: 'Nuevo', modificadoPor: id }),
    ]);
    expect(await actual('RF-001')).toMatchObject({ version: 2, titulo: base.titulo });
  });

  it('[§12.6-5] una SC aprobada que no se aplica en el mismo lote no basta', async () => {
    const id = await scAprobada(['RF-001']);
    const rs = await rechazado([
      cambio('analista-impacto', 'RF-001', 2, { titulo: 'Nuevo', modificadoPor: id }),
    ]);
    expect(reglas(rs)).toContainEqual(integridad(5));
  });

  it('[C6] una SC no nace aprobada: sin el usuario no cambia un confirmado', async () => {
    for (const estadoSolicitud of ['aprobada', 'aprobada-parcialmente', 'rechazada', 'aplicada']) {
      const rs = await rechazado([
        nuevo('analista-impacto', 'SC', '#s', sc(['RF-001'], { estadoSolicitud })),
      ]);
      expect(reglas(rs)).toEqual([integridad(5)]);
    }
  });

  it('[§12.6-5] una SC aprobada no se edita: sus afectados son los que aprobó el usuario', async () => {
    // Dado RF-002 confirmado y SC-001 aprobada solo sobre RF-001
    await crear('RF', rf({ titulo: 'Otro' }));
    await confirmar('RF-002');
    const s = await actual(await scAprobada(['RF-001']));
    // Cuando se le agrega RF-002 al aplicarla, para cambiarlo en el mismo lote
    const rs1 = await rechazado([
      cambio('analista-impacto', s.id, s.version, {
        estadoSolicitud: 'aplicada',
        afectados: ['RF-001', 'RF-002'],
      }),
      cambio('analista-impacto', 'RF-002', 2, { titulo: 'Cambiado', modificadoPor: s.id }),
    ]);
    expect(reglas(rs1)).toContainEqual(integridad(5));
    // Ni se edita sin aplicarla
    const rs2 = await rechazado([
      cambio('analista-impacto', s.id, s.version, { afectados: ['RF-001', 'RF-002'] }),
    ]);
    expect(reglas(rs2)).toEqual([integridad(5)]);
    expect(await actual(s.id)).toMatchObject({
      afectados: ['RF-001'],
      estadoSolicitud: 'aprobada',
    });
  });

  it('[§12.6-5] una SC que no lista el elemento entre sus afectados no lo puede cambiar', async () => {
    // Dado RF-002 confirmado y SC-001 aprobada que solo lista RF-001
    await crear('RF', rf({ titulo: 'Otro' }));
    await confirmar('RF-002');
    const s = await actual(await scAprobada(['RF-001']));
    // Cuando se usa SC-001 para cambiar RF-002
    const rs = await rechazado([
      cambio('analista-impacto', s.id, s.version, { estadoSolicitud: 'aplicada' }),
      cambio('analista-impacto', 'RF-002', 2, { titulo: 'Cambiado', modificadoPor: s.id }),
    ]);
    // Entonces se rechaza por la regla 5
    expect(reglas(rs)).toContainEqual(integridad(5));
  });
});

describe('regla 6: nada se borra (§12.6-6)', () => {
  beforeEach(sembrar);

  it('[§12.6-6] un obsoleto ya no cambia', async () => {
    await crear('RF', rf());
    await obsoletar('RF-001');
    const e = await actual('RF-001');
    const rs = await rechazado([
      cambio('entrevistador', 'RF-001', e.version, { titulo: 'Revivir' }),
    ]);
    expect(algunaDe(rs, TRANSICION, integridad(6), integridad(5))).toBe(true);
    const rs2 = await rechazado(
      [cambio('orquestador', 'RF-001', e.version, { estado: 'confirmado' })],
      aprobacion({ id: 'RF-001', version: e.version }),
    );
    expect(algunaDe(rs2, TRANSICION, integridad(6))).toBe(true);
  });

  it('[§12.6-6] un rechazado ya no cambia y conserva su historial', async () => {
    await crear('RF', rf());
    await rechazar('RF-001');
    const rs = await rechazado([cambio('entrevistador', 'RF-001', 2, { estado: 'por-validar' })]);
    expect(algunaDe(rs, TRANSICION, integridad(6))).toBe(true);
    expect(await guardian.lectura.versiones(P, 'RF-001')).toHaveLength(2);
  });

  it('[§12.6-6] una propuesta de borrar se rechaza', async () => {
    await crear('RF', rf());
    const borrar: Propuesta = {
      // @ts-expect-error no hay propuesta de borrado (§12.6-6)
      tipo: 'borrar',
      rol: 'orquestador',
      id: 'RF-001',
    };
    const rs = await rechazado([borrar]);
    expect(reglas(rs)).toContainEqual(integridad(6));
    expect(await actual('RF-001')).toMatchObject({ version: 1 });
  });

  it('[§12.6-6] el guardián no ofrece ninguna operación de borrado', () => {
    const nombres = [...Object.keys(guardian), ...Object.keys(guardian.lectura)];
    expect(nombres.filter((n) => /borr|elimin|delete|remove|quitar/i.test(n))).toEqual([]);
  });
});

describe('regla 7: los requisitos referencian reglas (§12.6-7)', () => {
  beforeEach(sembrar);

  it('[§12.6-7] un requisito con la condición de una regla se rechaza', async () => {
    const rs = await rechazado([
      nuevo('entrevistador', 'RF', '#rf', rf({ condicion: 'monto menor a 1.000.000' })),
    ]);
    expect(reglas(rs)).toContainEqual(integridad(7));
  });

  it('[§12.6-7] un requisito con los parámetros de una regla se rechaza', async () => {
    const rs = await rechazado([
      nuevo(
        'entrevistador',
        'RF',
        '#rf',
        rf({ parametros: [{ nombre: 'monto máximo', valor: '1.000.000' }] }),
      ),
    ]);
    expect(reglas(rs)).toContainEqual(integridad(7));
  });

  it('[§12.6-7] un cambio que agrega la acción de una regla a un requisito se rechaza', async () => {
    await crear('RF', rf());
    const rs = await rechazado([
      cambio('entrevistador', 'RF-001', 1, { accion: 'aprobar automáticamente' }),
    ]);
    expect(reglas(rs)).toContainEqual(integridad(7));
  });

  it('[§12.6-7] un requisito que referencia una regla existente se acepta', async () => {
    const regla = await crear('RN', rn());
    const id = await crear('RF', rf({ reglas: [regla] }));
    expect(await actual(id)).toMatchObject({ reglas: ['RN-001'] });
  });
});

describe('regla 8: dos versiones de una regla no rigen en las mismas fechas (§12.6-8)', () => {
  beforeEach(async () => {
    await sembrar();
    await crear('RN', rn({ vigenteDesde: '2026-01-01', vigenteHasta: '2026-06-30' }));
  });

  it('[§12.6-8] una regla que reemplaza a otra con vigencias superpuestas se rechaza', async () => {
    const rs = await rechazado([
      nuevo('entrevistador', 'RN', '#rn2', rn({ reemplaza: 'RN-001', vigenteDesde: '2026-06-01' })),
      cambio('entrevistador', 'RN-001', 1, { reemplazadoPor: '#rn2' }),
    ]);
    expect(reglas(rs)).toContainEqual(integridad(8));
  });

  it('[§12.6-8] sin superposición, el reemplazo se acepta', async () => {
    const r = exito(
      await guardian.aplicar(P, [
        nuevo(
          'entrevistador',
          'RN',
          '#rn2',
          rn({ reemplaza: 'RN-001', vigenteDesde: '2026-07-01' }),
        ),
        cambio('entrevistador', 'RN-001', 1, { reemplazadoPor: '#rn2' }),
      ]),
    );
    expect(idDe(r, '#rn2')).toBe('RN-002');
    expect(await actual('RN-002')).toMatchObject({
      reemplaza: 'RN-001',
      vigenteDesde: '2026-07-01',
    });
    expect(await actual('RN-001')).toMatchObject({ reemplazadoPor: 'RN-002', version: 2 });
  });

  it('[§12.6-8] un reemplazo que la regla vieja no indica se rechaza', async () => {
    await rechazado([
      nuevo('entrevistador', 'RN', '#rn2', rn({ reemplaza: 'RN-001', vigenteDesde: '2026-07-01' })),
    ]);
  });
});

describe('relaciones registradas (§12.5, §12.6-3, §12.6-5, ADR 0005)', () => {
  const DEPENDE: Relacion = { origen: 'RF-002', tipo: 'depende-de', destino: 'RF-001' };

  beforeEach(async () => {
    await sembrar();
    await crear('RF', rf({ titulo: 'Uno' }));
    await crear('RF', rf({ titulo: 'Dos' }));
  });

  it('[§12.6-3] abrir una relación entre elementos existentes la deja vigente', async () => {
    exito(await guardian.aplicar(P, [abrir('entrevistador', DEPENDE)]));
    expect(await guardian.lectura.relaciones(P)).toContainEqual(DEPENDE);
  });

  it('[ADR 0005] una relación puede citar por su clave a un elemento nuevo del lote', async () => {
    exito(
      await guardian.aplicar(P, [
        nuevo('entrevistador', 'RF', '#rf', rf({ titulo: 'Tres' })),
        abrir('entrevistador', { origen: '#rf', tipo: 'depende-de', destino: 'RF-001' }),
      ]),
    );
    expect(await guardian.lectura.relaciones(P)).toContainEqual({
      origen: 'RF-003',
      tipo: 'depende-de',
      destino: 'RF-001',
    });
  });

  it('[ADR 0005] abrir una relación que ya rige se rechaza', async () => {
    exito(await guardian.aplicar(P, [abrir('entrevistador', DEPENDE)]));
    await rechazado([abrir('entrevistador', DEPENDE)]);
  });

  it('[ADR 0005] abrir y cerrar la misma relación en un lote es un error de forma', async () => {
    const rs = await rechazado([abrir('entrevistador', DEPENDE), cerrar('entrevistador', DEPENDE)]);
    expect(reglas(rs)).toContainEqual(FORMA);
  });

  it('[ADR 0005] cerrar una relación que no rige es un error de forma', async () => {
    const rs = await rechazado([cerrar('entrevistador', DEPENDE)]);
    expect(reglas(rs)).toContainEqual(FORMA);
  });

  it('[ADR 0005] cerrar una relación vigente la deja fuera de las que rigen', async () => {
    exito(await guardian.aplicar(P, [abrir('entrevistador', DEPENDE)]));
    exito(await guardian.aplicar(P, [cerrar('entrevistador', DEPENDE)]));
    expect(await guardian.lectura.relaciones(P)).not.toContainEqual(DEPENDE);
  });

  it('[§12.6-5] cerrar una relación cuyo origen está confirmado, sin SC, se rechaza', async () => {
    exito(await guardian.aplicar(P, [abrir('entrevistador', DEPENDE)]));
    await confirmar('RF-002');
    const rs = await rechazado([cerrar('entrevistador', DEPENDE)]);
    expect(reglas(rs)).toContainEqual(integridad(5));
    expect(await guardian.lectura.relaciones(P)).toContainEqual(DEPENDE);
  });

  it('[§12.6-5] un atributo que le agrega una relación a un confirmado, sin SC, se rechaza', async () => {
    // Un criterio nuevo que verifica RF-001 le agrega "se verifica con" al requisito confirmado
    await confirmar('RF-001');
    const rs = await rechazado([nuevo('entrevistador', 'CA', '#ca', ca('RF-001'))]);
    expect(reglas(rs)).toEqual([integridad(5)]);
  });

  it('[§12.5] una relación que sale de un atributo pasa por las mismas reglas', async () => {
    // Un requisito no reemplaza a una regla: "reemplaza" relaciona elementos del mismo tipo
    await crear('RN', rn());
    const rs = await rechazado([
      nuevo('entrevistador', 'RF', '#rf', rf({ reemplaza: 'RN-001' })),
      cambio('entrevistador', 'RN-001', 1, { reemplazadoPor: '#rf' }),
    ]);
    expect(reglas(rs)).toContainEqual(FORMA);
  });

  it('[§5.2] el analista de impacto no registra relaciones fuera de una SC', async () => {
    const rs = await rechazado([abrir('analista-impacto', DEPENDE)]);
    expect(reglas(rs)).toEqual([PERMISO]);
  });

  it('[§12.6-5] abrir una relación desde un confirmado, sin SC, se rechaza', async () => {
    await confirmar('RF-002');
    const rs = await rechazado([abrir('entrevistador', DEPENDE)]);
    expect(reglas(rs)).toEqual([integridad(5)]);
  });

  it('[ADR 0005] un conflicto con un confirmado se registra sin SC: la contradicción se muestra', async () => {
    await confirmar('RF-001');
    const conflicto: Relacion = { origen: 'RF-001', tipo: 'conflicto', destino: 'RF-002' };
    exito(await guardian.aplicar(P, [abrir('analista-fuentes', conflicto)]));
    expect(await guardian.lectura.relaciones(P)).toContainEqual(conflicto);
  });

  it('[ADR 0005] el analista de fuentes registra una discrepancia como relación de conflicto', async () => {
    const conflicto: Relacion = { origen: 'RF-001', tipo: 'conflicto', destino: 'RF-002' };
    exito(await guardian.aplicar(P, [abrir('analista-fuentes', conflicto)]));
    expect(await guardian.lectura.relaciones(P)).toContainEqual(conflicto);
  });

  it('[ADR 0005] una relación que agregarRelacion no admite se rechaza', async () => {
    // "aplica la regla" apunta a una regla, y RF-001 no lo es
    await rechazado([
      abrir('entrevistador', { origen: 'RF-002', tipo: 'aplica-regla', destino: 'RF-001' }),
    ]);
  });
});

describe('permisos por rol (§5.2)', () => {
  beforeEach(sembrar);

  it('[§5.2] orquestador: propone preguntas abiertas y la ficha, no elementos ni contenido', async () => {
    // Puede: pregunta abierta y ficha
    expect(await crear('PA', pa(), 'orquestador')).toBe('PA-001');
    exito(
      await guardian.aplicar(P, [
        { tipo: 'ficha', rol: 'orquestador', version: 0, datos: { nombre: 'Proyecto ficticio' } },
      ]),
    );
    // Puede: pasar un supuesto a por validar sin tocar su contenido
    const s = await crear('SUP', sup());
    exito(await guardian.aplicar(P, [cambio('orquestador', s, 1, { estado: 'por-validar' })]));
    // No puede: un requisito nuevo
    const rs1 = await rechazado([nuevo('orquestador', 'RF', '#rf', rf())]);
    expect(reglas(rs1)).toContainEqual(PERMISO);
    // No puede: cambiar el contenido de un requisito
    const id = await crear('RF', rf());
    const rs2 = await rechazado([
      cambio('orquestador', id, 1, { titulo: 'Redactado por el orquestador' }),
    ]);
    expect(reglas(rs2)).toContainEqual(PERMISO);
    // No puede: cambiar el contenido del supuesto al pasarlo de estado
    const s2 = await crear('SUP', sup({ titulo: 'Otro supuesto' }));
    const rs3 = await rechazado([
      cambio('orquestador', s2, 1, { estado: 'por-validar', titulo: 'Reescrito' }),
    ]);
    expect(reglas(rs3)).toContainEqual(PERMISO);
  });

  it('[§5.2] entrevistador: propone elementos nuevos, no hallazgos, solicitudes de cambio ni la ficha', async () => {
    expect(await crear('RF', rf(), 'entrevistador')).toBe('RF-001');
    expect(await crear('SUP', sup(), 'entrevistador')).toBe('SUP-001');
    expect(reglas(await rechazado([nuevo('entrevistador', 'HAL', '#h', hal())]))).toContainEqual(
      PERMISO,
    );
    expect(
      reglas(await rechazado([nuevo('entrevistador', 'SC', '#sc', sc(['RF-001']))])),
    ).toContainEqual(PERMISO);
    expect(
      reglas(
        await rechazado([
          { tipo: 'ficha', rol: 'entrevistador', version: 0, datos: { nombre: 'Otro' } },
        ]),
      ),
    ).toContainEqual(PERMISO);
  });

  it('[§5.2] analista de fuentes: propone elementos nuevos, no hallazgos', async () => {
    expect(await crear('RF', rf(), 'analista-fuentes')).toBe('RF-001');
    expect((await actual('RF-001')).propuestoPor).toBe('analista-fuentes');
    expect(reglas(await rechazado([nuevo('analista-fuentes', 'HAL', '#h', hal())]))).toContainEqual(
      PERMISO,
    );
    expect(
      reglas(await rechazado([nuevo('analista-fuentes', 'SC', '#sc', sc([]))])),
    ).toContainEqual(PERMISO);
  });

  it('[§5.2] analista de impacto: propone solicitudes de cambio, no requisitos sueltos', async () => {
    expect(await crear('SC', sc([]), 'analista-impacto')).toBe('SC-001');
    expect(reglas(await rechazado([nuevo('analista-impacto', 'RF', '#rf', rf())]))).toContainEqual(
      PERMISO,
    );
  });

  it('[§5.2] modelador: nunca propone elementos ni relaciones', async () => {
    await crear('RF', rf({ titulo: 'Uno' }));
    await crear('RF', rf({ titulo: 'Dos' }));
    expect(reglas(await rechazado([nuevo('modelador', 'RF', '#rf', rf())]))).toContainEqual(
      PERMISO,
    );
    expect(
      reglas(await rechazado([cambio('modelador', 'RF-001', 1, { titulo: 'X' })])),
    ).toContainEqual(PERMISO);
    expect(
      reglas(
        await rechazado([
          abrir('modelador', { origen: 'RF-002', tipo: 'depende-de', destino: 'RF-001' }),
        ]),
      ),
    ).toContainEqual(PERMISO);
  });

  it('[§5.2] redactor: no propone nada', async () => {
    await crear('RF', rf({ titulo: 'Uno' }));
    await crear('RF', rf({ titulo: 'Dos' }));
    expect(reglas(await rechazado([nuevo('redactor', 'SUP', '#s', sup())]))).toContainEqual(
      PERMISO,
    );
    expect(
      reglas(await rechazado([cambio('redactor', 'RF-001', 1, { titulo: 'X' })])),
    ).toContainEqual(PERMISO);
    expect(
      reglas(
        await rechazado([
          abrir('redactor', { origen: 'RF-002', tipo: 'depende-de', destino: 'RF-001' }),
        ]),
      ),
    ).toContainEqual(PERMISO);
    expect(
      reglas(await rechazado([{ tipo: 'interesado-registrar', rol: 'redactor', interesado: ana }])),
    ).toContainEqual(PERMISO);
  });

  it('[§5.2] revisor de calidad: solo propone hallazgos', async () => {
    expect(await crear('HAL', hal(), 'revisor-calidad')).toBe('HAL-001');
    expect((await actual('HAL-001')).propuestoPor).toBe('revisor-calidad');
    expect(reglas(await rechazado([nuevo('revisor-calidad', 'RF', '#rf', rf())]))).toContainEqual(
      PERMISO,
    );
    expect(reglas(await rechazado([nuevo('revisor-calidad', 'PA', '#pa', pa())]))).toContainEqual(
      PERMISO,
    );
    await crear('RF', rf({ titulo: 'Uno' }));
    await crear('RF', rf({ titulo: 'Dos' }));
    expect(
      reglas(
        await rechazado([
          abrir('revisor-calidad', { origen: 'RF-002', tipo: 'depende-de', destino: 'RF-001' }),
        ]),
      ),
    ).toContainEqual(PERMISO);
  });

  it('[§5.2] los interesados los registra solo el orquestador', async () => {
    const rs = await rechazado([
      { tipo: 'interesado-registrar', rol: 'entrevistador', interesado: ana },
    ]);
    expect(reglas(rs)).toContainEqual(PERMISO);
    exito(
      await guardian.aplicar(P, [
        { tipo: 'interesado-registrar', rol: 'orquestador', interesado: ana },
      ]),
    );
    expect(await guardian.lectura.interesados(P)).toEqual([ana]);
  });
});

describe('interesados (§3.1, ADR 0005)', () => {
  const registrar = (interesado: Interesado): Propuesta => ({
    tipo: 'interesado-registrar',
    rol: 'orquestador',
    interesado,
  });

  it('[ADR 0005] registrar un nombre que ya existe, aunque esté escrito distinto, se rechaza', async () => {
    exito(await guardian.aplicar(P, [registrar(ana)]));
    await rechazado([registrar({ nombre: '  ana   rojas ', area: 'Comercial' })]);
    expect(await guardian.lectura.interesados(P)).toEqual([ana]);
  });

  it('[ADR 0005] actualizar un interesado que no existe se rechaza; uno que existe, se actualiza', async () => {
    await rechazado([{ tipo: 'interesado-actualizar', rol: 'orquestador', interesado: ana }]);
    exito(await guardian.aplicar(P, [registrar(ana)]));
    const nueva: Interesado = { ...ana, area: 'Riesgo y cumplimiento' };
    exito(
      await guardian.aplicar(P, [
        { tipo: 'interesado-actualizar', rol: 'orquestador', interesado: nueva },
      ]),
    );
    expect(await guardian.lectura.interesados(P)).toEqual([nueva]);
  });

  it('[ADR 0005] un interesado con atributos de permisos se rechaza', async () => {
    const conRoles: Interesado = {
      ...ana,
      // @ts-expect-error un interesado no tiene roles (ADR 0002)
      roles: ['autoridad'],
    };
    await rechazado([registrar(conRoles)]);
  });

  it('[ADR 0005] corregir un nombre mal escrito deja las dos filas y la búsqueda sigue la corrección', async () => {
    // Dado "Ana Rojs" registrada con el nombre mal escrito
    exito(await guardian.aplicar(P, [registrar({ nombre: 'Ana Rojs', area: 'Riesgo' })]));
    // Cuando el orquestador lo corrige
    exito(
      await guardian.aplicar(P, [
        {
          tipo: 'interesado-corregir',
          rol: 'orquestador',
          nombre: 'Ana Rojs',
          corregidoA: 'Ana Rojas',
        },
      ]),
    );
    // Entonces están las dos filas: la vieja con la marca y la buena
    const lista = await guardian.lectura.interesados(P);
    expect(lista.map((i) => i.nombre).sort()).toEqual(['Ana Rojas', 'Ana Rojs']);
    expect(lista.find((i) => i.nombre === 'Ana Rojs')?.corregidoA).toBe('Ana Rojas');
    expect(lista.find((i) => i.nombre === 'Ana Rojas')?.corregidoA).toBeUndefined();
    expect(buscarInteresado('Ana Rojs', lista)?.nombre).toBe('Ana Rojas');
  });

  it('[ADR 0005] corregir un nombre que no está registrado se rechaza', async () => {
    await rechazado([
      { tipo: 'interesado-corregir', rol: 'orquestador', nombre: 'Nadie', corregidoA: 'Alguien' },
    ]);
  });

  it('[ADR 0005] actualizar el registro de un nombre corregido se rechaza y la corrección sigue', async () => {
    exito(await guardian.aplicar(P, [registrar({ nombre: 'Ana Rojs', area: 'Riesgo' })]));
    exito(
      await guardian.aplicar(P, [
        {
          tipo: 'interesado-corregir',
          rol: 'orquestador',
          nombre: 'Ana Rojs',
          corregidoA: 'Ana Rojas',
        },
      ]),
    );
    await rechazado([
      {
        tipo: 'interesado-actualizar',
        rol: 'orquestador',
        interesado: { nombre: 'Ana Rojs', area: 'Comercial' },
      },
    ]);
    const lista = await guardian.lectura.interesados(P);
    expect(buscarInteresado('Ana Rojs', lista)?.nombre).toBe('Ana Rojas');
  });
});

describe('ficha del proyecto (ADR 0005)', () => {
  it('[ADR 0005] la ficha sube de versión con cada cambio y una lectura vieja se rechaza', async () => {
    exito(
      await guardian.aplicar(P, [
        { tipo: 'ficha', rol: 'orquestador', version: 0, datos: { nombre: 'Uno' } },
      ]),
    );
    expect(await guardian.lectura.ficha(P)).toMatchObject({ version: 1, datos: { nombre: 'Uno' } });
    exito(
      await guardian.aplicar(P, [
        { tipo: 'ficha', rol: 'orquestador', version: 1, datos: { nombre: 'Dos' } },
      ]),
    );
    expect(await guardian.lectura.ficha(P)).toMatchObject({ version: 2, datos: { nombre: 'Dos' } });
    const rs = await rechazado([
      { tipo: 'ficha', rol: 'orquestador', version: 1, datos: { nombre: 'Viejo' } },
    ]);
    expect(reglas(rs)).toContainEqual(VERSION);
  });
});

describe('el proyecto (ADR 0005)', () => {
  it('[§5.2] el orquestador crea el proyecto', async () => {
    expect(await guardian.lectura.proyecto(P)).toMatchObject({
      proyectoId: P,
      nombre: 'Proyecto ficticio',
    });
  });
});

describe('determinismo y puesta al día (ADR 0001, ADR 0005)', () => {
  it('[ADR 0005] un segundo guardián sobre el mismo storage ve lo escrito y sigue la numeración', async () => {
    await sembrar();
    await crear('RF', rf());
    const otro = crearGuardian({ storage, reloj, ids: identificadoresSecuenciales('f') });
    expect(await otro.lectura.elemento(P, 'RF-001')).toEqual(await actual('RF-001'));
    const r = exito(
      await otro.aplicar(P, [nuevo('entrevistador', 'RF', '#rf', rf({ titulo: 'Desde el otro' }))]),
    );
    expect(idDe(r, '#rf')).toBe('RF-002');
    expect(await guardian.lectura.proyeccionHasta(P)).toBe(r.entrada.secuencia);
  });

  it('[ADR 0005] antes de validar, proyecta las entradas del registro que faltaban', async () => {
    // Dada una versión 2 de RF-001 que quedó en el registro sin proyectar
    await sembrar();
    await crear('RF', rf());
    const v1 = await actual('RF-001');
    const v2 = { ...v1, titulo: 'Escrita sin proyectar', version: 2 };
    const almacen = crearAlmacen(storage);
    const pendiente = await almacen.agregarEntrada({
      proyectoId: P,
      entradaId: 'pendiente-1',
      fecha: reloj.ahora(),
      rol: 'entrevistador',
      tipo: 'lote',
      carga: JSON.parse(JSON.stringify({ operaciones: [{ op: 'version', elemento: v2 }] })) as Json,
    });
    expect(await guardian.lectura.proyeccionHasta(P)).toBe(pendiente.secuencia - 1);
    // Cuando se propone un cambio sobre la versión 2
    const r = exito(
      await guardian.aplicar(P, [cambio('entrevistador', 'RF-001', 2, { titulo: 'Versión 3' })]),
    );
    // Entonces el guardián la proyectó antes de validar
    expect((await guardian.lectura.versiones(P, 'RF-001')).map((e) => e.titulo)).toEqual([
      base.titulo,
      'Escrita sin proyectar',
      'Versión 3',
    ]);
    expect(await guardian.lectura.proyeccionHasta(P)).toBe(r.entrada.secuencia);
  });

  it('[ADR 0005] el mismo lote sobre dos bases iguales deja la misma entrada y los mismos elementos', async () => {
    // Dado dos bases nuevas con el mismo reloj y los mismos identificadores
    const resultados: { entrada: unknown; json: string; ids: unknown }[] = [];
    for (let i = 0; i < 2; i++) {
      const nueva = armar();
      exito(
        await nueva.guardian.aplicar(P, [
          { tipo: 'proyecto', rol: 'orquestador', nombre: 'Proyecto ficticio' },
        ]),
      );
      // El orden de las claves de los datos cambia entre una base y otra
      const objetivo = i === 0 ? obj() : Object.fromEntries(Object.entries(obj()).reverse());
      const r = exito(
        await nueva.guardian.aplicar(P, [
          nuevo('entrevistador', 'OBJ', '#obj', objetivo),
          nuevo('entrevistador', 'RF', '#rf', rf({ objetivo: '#obj' })),
        ]),
      );
      const guardado = await nueva.guardian.lectura.elemento(P, 'OBJ-001');
      resultados.push({ entrada: r.entrada, json: JSON.stringify(guardado), ids: r.ids });
    }
    // Entonces la carga, la entrada y el JSON guardado son idénticos
    const [a, b] = resultados;
    expect(b).toEqual(a);
    expect(b?.json).toBe(a?.json);
  });

  it('[ADR 0005] la misma propuesta rechazada da la misma respuesta', async () => {
    await sembrar();
    const lote = [nuevo('entrevistador', 'RF', '#rf', rf({ objetivo: 'OBJ-999', condicion: 'x' }))];
    const a = await rechazado(lote);
    const b = await rechazado(lote);
    expect(b).toEqual(a);
  });
});

describe('el rechazo nombra la regla y el rol (R-6)', () => {
  beforeEach(sembrar);

  it('[R-6] el rechazo dice la regla, el rol, la propuesta y el elemento', async () => {
    const rs = await rechazado([
      nuevo('entrevistador', 'OBJ', '#obj', obj({ titulo: 'Otro objetivo' })),
      nuevo('entrevistador', 'RF', '#rf', rf({ objetivo: 'OBJ-999' })),
    ]);
    expect(rs).toHaveLength(1);
    const [r] = rs;
    expect(r).toMatchObject({
      regla: integridad(3),
      rol: 'entrevistador',
      propuesta: 1,
      elemento: '#rf',
    });
    expect(r?.motivo).toContain('OBJ-999');
  });

  it('[R-6] explicarRechazo nombra la regla de integridad y el rol para que el orquestador lo plantee', async () => {
    const [r] = await rechazado([nuevo('entrevistador', 'RF', '#rf', rf({ objetivo: 'OBJ-999' }))]);
    if (r === undefined) throw new Error('Sin rechazo');
    const texto = explicarRechazo(r);
    expect(texto).toMatch(/§12\.6/);
    expect(texto).toMatch(/\b3\b/);
    expect(texto.toLowerCase()).toContain('entrevistador');
  });

  it('[R-6] explicarRechazo nombra el permiso y el rol legible', async () => {
    const [r] = await rechazado([nuevo('revisor-calidad', 'RF', '#rf', rf())]);
    if (r === undefined) throw new Error('Sin rechazo');
    expect(r.regla).toEqual(PERMISO);
    expect(r.rol).toBe('revisor-calidad');
    const texto = explicarRechazo(r);
    expect(texto).toMatch(/§5\.2/);
    expect(texto.toLowerCase()).toContain('permiso');
    expect(texto.toLowerCase()).toContain('revisor de calidad');
  });

  it('[R-6] explicarRechazo es determinista e incluye el motivo', () => {
    const r: Rechazo = {
      regla: integridad(4),
      rol: 'analista-fuentes',
      propuesta: 0,
      elemento: 'RF-001',
      motivo: 'Ningún rol interno puede dejar un elemento como confirmado.',
    };
    const texto = explicarRechazo(r);
    expect(explicarRechazo(r)).toBe(texto);
    expect(texto).toMatch(/§12\.6/);
    expect(texto).toMatch(/\b4\b/);
    expect(texto.toLowerCase()).toContain('analista de fuentes');
    expect(texto).toContain('RF-001');
    expect(texto).toContain(r.motivo);
  });
});

describe('corrección de identificador y motivo del estado (ADR 0007, E02-T04)', () => {
  const MOTIVO = 'Identificador mal asignado';

  function corregirId(
    rol: RolInterno,
    id: string,
    version: number,
    extra: Partial<PropuestaCorreccionId> = {},
  ): PropuestaCorreccionId {
    return {
      tipo: 'elemento-corregir-id',
      rol,
      id,
      version,
      clave: '#correcto',
      prefijo: 'RF',
      motivo: MOTIVO,
      ...extra,
    };
  }

  it('[ADR 0007] elemento-corregir-id lo transmite solo el orquestador', async () => {
    await sembrar();
    const id = await crear('RF', rf());
    const rs = await rechazado(
      [corregirId('entrevistador', id, 1)],
      aprobacion({ id, version: 1, decision: 'obsoletar', corregidoComo: 'RF' }),
    );
    expect(reglas(rs)).toContainEqual(PERMISO);
    expect(await guardian.lectura.elemento(P, 'RF-002')).toBeUndefined();
  });

  it('[ADR 0007] con la aprobación, el correcto nace y el anterior queda obsoleto en una entrada', async () => {
    await sembrar();
    const id = await crear('RF', rf());
    const n = (await guardian.lectura.entradas(P)).length;
    const r = exito(
      await guardian.aplicar(
        P,
        [corregirId('orquestador', id, 1)],
        aprobacion({ id, version: 1, decision: 'obsoletar', corregidoComo: 'RF' }),
      ),
    );
    expect(r.ids).toEqual({ '#correcto': 'RF-002' });
    expect(r.elementos.map((e) => e.id)).toEqual(['RF-002', 'RF-001']);
    expect(await guardian.lectura.entradas(P)).toHaveLength(n + 1);
    expect(await actual('RF-002')).toMatchObject({
      estado: 'por-validar',
      titulo: base.titulo,
      propuestoPor: 'orquestador',
      version: 1,
    });
    expect(await actual('RF-001')).toMatchObject({
      estado: 'obsoleto',
      sustituidoPor: 'RF-002',
      motivoEstado: MOTIVO,
      version: 2,
    });
  });

  it('[ADR 0007] la corrección no cambia contenido común ni crea una SC o un hallazgo', async () => {
    await sembrar();
    const id = await crear('RF', rf());
    const ap = aprobacion({ id, version: 1, decision: 'obsoletar', corregidoComo: 'RF' });
    const rs1 = await rechazado(
      [corregirId('orquestador', id, 1, { cambios: { titulo: 'Reescrito por el orquestador' } })],
      ap,
    );
    expect(reglas(rs1)).toEqual([PERMISO]);
    const rs2 = await rechazado(
      [corregirId('orquestador', id, 1, { prefijo: 'HAL' })],
      aprobacion({ id, version: 1, decision: 'obsoletar', corregidoComo: 'HAL' }),
    );
    expect(reglas(rs2)).toEqual([PERMISO]);
  });

  it('[ADR 0007] la corrección es la que eligió el usuario: otro tipo o número se rechaza', async () => {
    await sembrar();
    const id = await crear('RF', rf());
    const rs = await rechazado(
      [corregirId('orquestador', id, 1, { idPropuesto: 'RF-050' })],
      aprobacion({ id, version: 1, decision: 'obsoletar', corregidoComo: 'RF-040' }),
    );
    expect(reglas(rs)).toEqual([APROBACION]);
  });

  it('[ADR 0007] una decisión de corregir no sirve para fusionar en otro elemento', async () => {
    await sembrar();
    const a = await crear('RF', rf({ titulo: 'Uno' }));
    const b = await crear('RF', rf({ titulo: 'Dos' }));
    const rs = await rechazado(
      [cambio('orquestador', b, 1, { estado: 'obsoleto', sustituidoPor: a }, 'Duplicado')],
      aprobacion({ id: b, version: 1, decision: 'obsoletar', corregidoComo: 'RNF' }),
    );
    expect(reglas(rs)).toEqual([APROBACION]);
  });

  it('[ADR 0007] la fusión va al elemento que eligió el usuario, que sigue vigente', async () => {
    await sembrar();
    const a = await crear('RF', rf({ titulo: 'Uno' }));
    const b = await crear('RF', rf({ titulo: 'Dos' }));
    const c = await crear('RF', rf({ titulo: 'Tres' }));
    // El usuario decidió fusionar RF-003 en RF-001, no en RF-002
    const rs1 = await rechazado(
      [cambio('orquestador', c, 1, { estado: 'obsoleto', sustituidoPor: b }, 'Duplicado')],
      aprobacion({ id: c, version: 1, decision: 'obsoletar', sustituidoPor: a }),
    );
    expect(reglas(rs1)).toEqual([APROBACION]);
    // Y no se fusiona en uno rechazado
    await rechazar(a);
    const rs2 = await rechazado(
      [cambio('orquestador', c, 1, { estado: 'obsoleto', sustituidoPor: a }, 'Duplicado')],
      aprobacion({ id: c, version: 1, decision: 'obsoletar', sustituidoPor: a }),
    );
    expect(reglas(rs2)).toEqual([TRANSICION]);
  });

  it('[§12.4] sin la aprobación del usuario se rechaza y no escribe nada', async () => {
    await sembrar();
    const id = await crear('RF', rf());
    const rs = await rechazado([corregirId('orquestador', id, 1)]);
    expect(algunaDe(rs, TRANSICION, APROBACION)).toBe(true);
    expect(await guardian.lectura.elemento(P, 'RF-002')).toBeUndefined();
  });

  it('[ADR 0007] con la decisión "rechazar" no se corrige: no es lo que decidió el usuario', async () => {
    await sembrar();
    const id = await crear('RF', rf());
    const rs = await rechazado(
      [corregirId('orquestador', id, 1)],
      aprobacion({ id, version: 1, decision: 'rechazar' }),
    );
    expect(reglas(rs)).toContainEqual(APROBACION);
  });

  it('[§12.6-5] un confirmado no se corrige sin una SC aprobada que se aplique en el lote', async () => {
    await sembrar();
    const id = await crear('RF', rf());
    await confirmar(id);
    const e = await actual(id);
    const rs = await rechazado([corregirId('orquestador', id, e.version)]);
    expect(reglas(rs)).toContainEqual(integridad(5));
  });

  it('[ADR 0007] un confirmado se corrige con su SC aplicada en el mismo lote', async () => {
    await sembrar();
    const id = await crear('RF', rf());
    await confirmar(id);
    const s = await actual(await scAprobada([id]));
    const e = await actual(id);
    exito(
      await guardian.aplicar(P, [
        cambio('orquestador', s.id, s.version, { estadoSolicitud: 'aplicada' }),
        corregirId('orquestador', id, e.version, { solicitud: s.id }),
      ]),
    );
    const correcto = await actual('RF-002');
    expect(correcto.estado).toBe('por-validar');
    expect(correcto.confirmadoPor).toBeUndefined();
    expect(await actual(id)).toMatchObject({
      estado: 'obsoleto',
      sustituidoPor: 'RF-002',
      modificadoPor: s.id,
      motivoEstado: MOTIVO,
    });
    expect(await actual(s.id)).toMatchObject({ estadoSolicitud: 'aplicada' });
  });

  it('[ADR 0007] motivoEstado lo pone el guardián: en los cambios es una propuesta mal armada', async () => {
    await sembrar();
    const id = await crear('RF', rf());
    const rs = await rechazado(
      [
        cambio(
          'orquestador',
          id,
          1,
          { estado: 'rechazado', motivoEstado: 'Otro motivo' },
          'No corresponde',
        ),
      ],
      aprobacion({ id, version: 1, decision: 'rechazar' }),
    );
    expect(reglas(rs)).toContainEqual(FORMA);
    // Tampoco en los ajustes de una corrección
    const rs2 = await rechazado(
      [corregirId('orquestador', id, 1, { cambios: { motivoEstado: 'Otro motivo' } })],
      aprobacion({ id, version: 1 }),
    );
    expect(reglas(rs2)).toContainEqual(FORMA);
  });

  it('[ADR 0007] rechazar con motivo deja el motivo en el elemento', async () => {
    await sembrar();
    const id = await crear('RF', rf());
    await rechazar(id);
    expect(await actual(id)).toMatchObject({
      estado: 'rechazado',
      motivoEstado: 'No corresponde al alcance',
    });
  });

  it('[§12.4] una aprobación para confirmar no sirve para dejar obsoleto', async () => {
    await sembrar();
    const a = await crear('RF', rf());
    const b = await crear('RF', rf());
    const rs = await rechazado(
      [cambio('orquestador', b, 1, { estado: 'obsoleto', sustituidoPor: a }, 'Duplicado')],
      aprobacion({ id: b, version: 1, decision: 'aprobar' }),
    );
    expect(reglas(rs)).toEqual([APROBACION]);
  });

  it('[§12.4] un no confirmado no queda obsoleto si no lo sustituye otro: se rechaza', async () => {
    await sembrar();
    const b = await crear('RF', rf());
    const rs = await rechazado(
      [cambio('orquestador', b, 1, { estado: 'obsoleto' }, 'Ya no aplica')],
      aprobacion({ id: b, version: 1, decision: 'obsoletar' }),
    );
    expect(reglas(rs)).toEqual([TRANSICION]);
  });

  it('[§12.4] un no confirmado pasa a obsoleto con "obsoletar" y un sustituidoPor que existe', async () => {
    await sembrar();
    const a = await crear('RF', rf());
    const b = await crear('RF', rf());
    exito(
      await guardian.aplicar(
        P,
        [
          cambio(
            'orquestador',
            b,
            1,
            { estado: 'obsoleto', sustituidoPor: a },
            'Duplicado de RF-001',
          ),
        ],
        aprobacion({ id: b, version: 1, decision: 'obsoletar', sustituidoPor: a }),
      ),
    );
    expect(await actual(b)).toMatchObject({
      estado: 'obsoleto',
      sustituidoPor: a,
      motivoEstado: 'Duplicado de RF-001',
      version: 2,
    });
  });

  it('[§12.6-3] sustituidoPor hacia un elemento que no existe se rechaza con la regla 3', async () => {
    await sembrar();
    const b = await crear('RF', rf());
    const rs = await rechazado(
      [cambio('orquestador', b, 1, { estado: 'obsoleto', sustituidoPor: 'RF-099' }, 'Duplicado')],
      aprobacion({ id: b, version: 1, decision: 'obsoletar', sustituidoPor: 'RF-099' }),
    );
    expect(reglas(rs)).toContainEqual(integridad(3));
    expect((await actual(b)).estado).toBe('por-validar');
  });
});
