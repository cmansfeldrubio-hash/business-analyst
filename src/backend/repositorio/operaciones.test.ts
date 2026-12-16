/**
 * Tests de las operaciones especiales del repositorio (E02-T04; §12.7, §22, ADR 0007): fusión
 * (R-1), división (R-2), corrección de identificador (R-3), importación (R-5) y "borrado" (EX-2).
 *
 * Etiquetas: `[R-1]`, `[R-2]`, `[R-3]`, `[R-5]` y `[EX-2]` son los flujos de la tarea; `[ADR 0007]`
 * cubre sus decisiones (lotes puros, pendientes, sin copiar la certeza), `[§12.6-1]` que ningún
 * identificador se reutiliza y `[§12.4]` las transiciones a obsoleto y rechazado.
 *
 * Las funciones de `operaciones.ts` son puras: arman lotes. Los tests de punta a punta aplican el
 * lote con el guardián real sobre `storage` en memoria, con el reloj y los identificadores
 * inyectados. Todos los datos son ficticios (§21.2).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { validarElemento, type Elemento, type Prefijo } from '../../shared/dominio/elementos.js';
import type { RolInterno } from '../../shared/dominio/roles.js';
import type { Relacion } from '../dominio/relaciones.js';
import {
  identificadoresSecuenciales,
  relojControlado,
  type RelojControlado,
} from '../pruebas/reloj.js';
import { storageEnMemoria, type StorageEnMemoria } from '../pruebas/storage-memoria.js';
import { aprobacionDelUsuario, type AprobacionHumana } from './aprobacion.js';
import {
  crearGuardian,
  type Guardian,
  type Propuesta,
  type PropuestaCambio,
  type PropuestaElementoNuevo,
  type ResultadoAplicar,
} from './guardian.js';
import {
  claveImportada,
  etiquetaOriginal,
  pendientesDe,
  prepararBorrado,
  prepararCorreccionId,
  prepararDivision,
  prepararFusion,
  prepararImportacion,
  type Contexto,
  type LotePreparado,
  type Preparacion,
} from './operaciones.js';

const P = 'proyecto-1';
const T = '2026-01-05T09:00:00.000Z';

type Datos = Readonly<Record<string, unknown>>;
type Aceptado = Extract<ResultadoAplicar, { ok: true }>;

// ---------------------------------------------------------------------------------------------
// Datos ficticios

const base: Datos = {
  titulo: 'Registrar y aprobar solicitudes',
  descripcion: 'El ejecutivo registra la solicitud y el sistema la aprueba si cumple la regla.',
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
const rf = (extra: Datos = {}): Datos => ({ ...base, objetivo: 'OBJ-001', ...extra });
const ca = (verifica: string, extra: Datos = {}): Datos => ({
  ...base,
  titulo: 'Aprueba una solicitud chica',
  dado: 'una solicitud de 900.000',
  cuando: 'se evalúa',
  entonces: 'se aprueba sola',
  verifica,
  ...extra,
});
const sc = (afectados: readonly string[], extra: Datos = {}): Datos => ({
  ...base,
  titulo: 'Corregir el requisito',
  tipoCambio: 'requisito',
  motivo: 'correccion',
  estadoSolicitud: 'propuesta',
  afectados,
  ...extra,
});
const CONFIRMADO: Datos = {
  estado: 'confirmado',
  confirmadoPor: 'Usuario',
  fechaConfirmacion: T,
};
const RECHAZADO: Datos = { estado: 'rechazado', motivoEstado: 'No corresponde al alcance' };
const OBSOLETO: Datos = { estado: 'obsoleto' };

/** Un elemento ya guardado (con lo que fija el guardián), para los tests de funciones puras. */
function el(tipo: Prefijo, id: string, datos: Datos, version = 1): Elemento {
  const r = validarElemento({
    ...datos,
    id,
    tipo,
    version,
    creado: T,
    actualizado: T,
    propuestoPor: 'entrevistador',
  });
  if (!r.ok) throw new Error(`Elemento de prueba mal armado: ${JSON.stringify(r.errores)}`);
  return r.elemento;
}

// ---------------------------------------------------------------------------------------------
// Resultados de las funciones puras

function lotesDe(p: Preparacion): readonly LotePreparado[] {
  if (!p.ok) throw new Error(`Se esperaba ok y vino: ${p.motivo}`);
  return p.lotes;
}

function unLote(p: Preparacion): LotePreparado {
  const lotes = lotesDe(p);
  expect(lotes).toHaveLength(1);
  const [l] = lotes;
  if (l === undefined) throw new Error('Sin lote');
  return l;
}

function motivoDe(p: Preparacion): string {
  if (p.ok) throw new Error('Se esperaba que la operación no se armara (ok: false).');
  expect(p.motivo.trim()).not.toBe('');
  return p.motivo;
}

function nuevaEn(l: LotePreparado, i: number): PropuestaElementoNuevo {
  const p = l.propuestas[i];
  if (p?.tipo !== 'elemento-nuevo') throw new Error(`La propuesta ${String(i)} no es nueva.`);
  return p;
}

// ---------------------------------------------------------------------------------------------
// El guardián real, para los de punta a punta

let storage: StorageEnMemoria;
let reloj: RelojControlado;
let guardian: Guardian;

beforeEach(async () => {
  storage = storageEnMemoria();
  reloj = relojControlado();
  guardian = crearGuardian({ storage, reloj, ids: identificadoresSecuenciales('e') });
  exito(
    await guardian.aplicar(P, [
      { tipo: 'proyecto', rol: 'orquestador', nombre: 'Proyecto ficticio' },
    ]),
  );
  // OBJ-001: el objetivo que citan los requisitos
  expect(await crear('OBJ', obj())).toBe('OBJ-001');
});

afterEach(() => {
  storage.cerrar();
});

function exito(r: ResultadoAplicar): Aceptado {
  if (!r.ok) throw new Error(`Se esperaba aceptado y se rechazó: ${JSON.stringify(r.rechazos)}`);
  return r;
}

function nuevo(rol: RolInterno, prefijo: Prefijo, clave: string, datos: Datos): Propuesta {
  return { tipo: 'elemento-nuevo', rol, clave, prefijo, datos };
}

function cambio(rol: RolInterno, id: string, version: number, cambios: Datos): PropuestaCambio {
  return { tipo: 'elemento-cambio', rol, id, version, cambios };
}

async function crear(
  prefijo: Prefijo,
  datos: Datos,
  rol: RolInterno = 'entrevistador',
): Promise<string> {
  const r = exito(await guardian.aplicar(P, [nuevo(rol, prefijo, '#x', datos)]));
  const id = r.ids['#x'];
  if (id === undefined) throw new Error('Sin identificador');
  return id;
}

async function actual(id: string): Promise<Elemento> {
  const e = await guardian.lectura.elemento(P, id);
  if (e === undefined) throw new Error(`No existe ${id}.`);
  return e;
}

function decision(
  id: string,
  version: number,
  d: 'aprobar' | 'rechazar' | 'obsoletar' = 'aprobar',
): AprobacionHumana {
  return aprobacionDelUsuario({
    proyectoId: P,
    fecha: reloj.ahora(),
    elementos: [{ id, version, decision: d }],
  });
}

/** El usuario confirma la versión actual de `id`. */
async function confirmar(id: string): Promise<void> {
  const e = await actual(id);
  exito(
    await guardian.aplicar(
      P,
      [cambio('orquestador', id, e.version, { estado: 'confirmado' })],
      decision(id, e.version),
    ),
  );
}

/** El usuario aprueba la SC `id` (la UI manda la acción; el orquestador la transmite). */
async function aprobarSc(id: string): Promise<void> {
  const s = await actual(id);
  exito(
    await guardian.aplicar(
      P,
      [cambio('orquestador', id, s.version, { estadoSolicitud: 'aprobada' })],
      decision(id, s.version),
    ),
  );
}

/** Una SC del analista de impacto, aprobada por el usuario. */
async function scAprobada(afectados: readonly string[], tipoCambio = 'requisito'): Promise<string> {
  const id = await crear('SC', sc(afectados, { tipoCambio }), 'analista-impacto');
  await aprobarSc(id);
  return id;
}

/** Aplica el lote tal como lo arma la operación; si pide aprobación, el usuario la da. */
async function aplicarLote(lote: LotePreparado): Promise<ResultadoAplicar> {
  const elementos = lote.requiere.aprobacion;
  const ap =
    elementos === undefined
      ? undefined
      : aprobacionDelUsuario({ proyectoId: P, fecha: reloj.ahora(), elementos });
  return guardian.aplicar(P, lote.propuestas, ap);
}

async function contexto(): Promise<Contexto> {
  return {
    elementos: await guardian.lectura.elementos(P),
    relaciones: await guardian.lectura.relaciones(P),
  };
}

const entradas = async () => (await guardian.lectura.entradas(P)).length;

// =============================================================================================

describe('pendientesDe: lo que apunta a un elemento (ADR 0007)', () => {
  const objetivo = el('OBJ', 'OBJ-001', obj());
  const rf1 = el('RF', 'RF-001', rf());
  const rf2Obsoleto = el('RF', 'RF-002', rf(OBSOLETO));
  const ca1 = el('CA', 'CA-001', ca('RF-001'));
  const ca2Rechazado = el('CA', 'CA-002', ca('RF-001', RECHAZADO));
  const relaciones: readonly Relacion[] = [
    { origen: 'RF-003', tipo: 'refina', destino: 'RF-001' },
    { origen: 'RF-001', tipo: 'refina', destino: 'RF-004' },
    { origen: 'RF-005', tipo: 'refina', destino: 'RF-006' },
  ];
  const ctx: Contexto = {
    elementos: [objetivo, rf1, rf2Obsoleto, ca1, ca2Rechazado],
    relaciones,
  };

  it('[ADR 0007] nombra cada elemento vigente que referencia al id, con su atributo', () => {
    // Cuando se pregunta qué apunta a OBJ-001
    const r = pendientesDe('OBJ-001', ctx);
    // Entonces solo RF-001 (RF-002 está obsoleto), por su objetivo
    expect(r).toHaveLength(1);
    expect(r[0]).toContain('RF-001');
    expect(r[0]).toContain('objetivo');
    expect(r.join(' ')).not.toContain('RF-002');
  });

  it('[ADR 0007] incluye las relaciones registradas en cualquier sentido, sin obsoletos ni rechazados', () => {
    const r = pendientesDe('RF-001', ctx);
    // CA-001 lo verifica; RF-003 lo refina; RF-001 refina a RF-004
    expect(r).toHaveLength(3);
    expect(r.some((x) => x.includes('CA-001') && x.includes('verifica'))).toBe(true);
    expect(r.some((x) => x.includes('RF-003'))).toBe(true);
    expect(r.some((x) => x.includes('RF-004'))).toBe(true);
    // CA-002 está rechazado; la relación RF-005 → RF-006 no toca a RF-001
    const todo = r.join(' ');
    expect(todo).not.toContain('CA-002');
    expect(todo).not.toContain('RF-005');
    expect(todo).not.toContain('RF-006');
  });

  it('[ADR 0007] el orden es estable y nada apunta a un elemento sin referencias', () => {
    expect(pendientesDe('RF-001', ctx)).toEqual(pendientesDe('RF-001', ctx));
    expect(pendientesDe('CA-001', ctx)).toEqual([]);
  });
});

// =============================================================================================

describe('R-1 · fusión de duplicados', () => {
  const conservado = el('RF', 'RF-001', rf());
  const duplicado = el('RF', 'RF-002', rf(), 2);
  const motivo = 'RF-002 dice lo mismo que RF-001';

  it('[R-1] arma un lote del orquestador que deja el duplicado obsoleto y sustituido', () => {
    const l = unLote(prepararFusion({ conservado, duplicados: [duplicado], motivo }));
    expect(l.rol).toBe('orquestador');
    expect(l.propuestas).toEqual([
      {
        tipo: 'elemento-cambio',
        rol: 'orquestador',
        id: 'RF-002',
        version: 2,
        cambios: { estado: 'obsoleto', sustituidoPor: 'RF-001' },
        motivo,
      },
    ]);
    // El usuario decide: aprobar la versión que vio
    expect(l.requiere).toEqual({
      aprobacion: [{ id: 'RF-002', version: 2, decision: 'obsoletar', sustituidoPor: 'RF-001' }],
    });
    expect(l.explicacion).toMatch(/historial/i);
    expect(l.explicacion).toContain('RF-001');
    expect(l.pendientes).toEqual([]);
  });

  it('[R-1] no se arma sin duplicados, con el conservado como duplicado o con otro tipo', () => {
    motivoDe(prepararFusion({ conservado, duplicados: [], motivo }));
    motivoDe(prepararFusion({ conservado, duplicados: [conservado], motivo }));
    const rnf = el('RNF', 'RNF-001', rf({ categoria: 'rendimiento' }));
    motivoDe(prepararFusion({ conservado, duplicados: [rnf], motivo }));
  });

  it('[R-1] no se arma si el conservado o un duplicado ya está obsoleto o rechazado', () => {
    const obsoleto = el('RF', 'RF-003', rf(OBSOLETO));
    const rechazado = el('RF', 'RF-004', rf(RECHAZADO));
    motivoDe(prepararFusion({ conservado, duplicados: [obsoleto], motivo }));
    motivoDe(prepararFusion({ conservado, duplicados: [rechazado], motivo }));
    motivoDe(prepararFusion({ conservado: rechazado, duplicados: [duplicado], motivo }));
    motivoDe(prepararFusion({ conservado: obsoleto, duplicados: [duplicado], motivo }));
  });

  it('[R-1] un duplicado confirmado exige una SC aprobada que lo liste', () => {
    const confirmado = el('RF', 'RF-002', rf(CONFIRMADO), 2);
    // Sin SC
    motivoDe(prepararFusion({ conservado, duplicados: [confirmado], motivo }));
    // Con una SC sin aprobar
    const propuesta = el('SC', 'SC-001', sc(['RF-002']));
    motivoDe(
      prepararFusion({ conservado, duplicados: [confirmado], motivo, solicitud: propuesta }),
    );
    // Con una SC aprobada que no lo lista
    const otra = el('SC', 'SC-002', sc(['RF-009'], { estadoSolicitud: 'aprobada' }));
    motivoDe(prepararFusion({ conservado, duplicados: [confirmado], motivo, solicitud: otra }));
  });

  it('[EX-2] sin motivo no se arma: lo que sale queda con su motivo', () => {
    const duplicado = el('RF', 'RF-002', rf(), 1);
    expect(
      motivoDe(prepararFusion({ conservado, duplicados: [duplicado], motivo: '  ' })),
    ).toContain('motivo');
    expect(motivoDe(prepararBorrado({ elemento: duplicado, motivo: '' }))).toContain('motivo');
    expect(
      motivoDe(prepararCorreccionId({ elemento: duplicado, prefijo: 'RNF', motivo: '' })),
    ).toContain('motivo');
  });

  it('[R-1] una SC aprobada para otra cosa no deja obsoleto a un confirmado', () => {
    // El usuario aprobó cambiar un parámetro, no eliminar RF-002
    const confirmado = el('RF', 'RF-002', rf(CONFIRMADO), 2);
    const deParametro = el(
      'SC',
      'SC-001',
      sc(['RF-002'], { estadoSolicitud: 'aprobada', tipoCambio: 'parametro' }),
    );
    const m = motivoDe(
      prepararFusion({ conservado, duplicados: [confirmado], motivo, solicitud: deParametro }),
    );
    expect(m).toContain('parametro');
    const b = motivoDe(prepararBorrado({ elemento: confirmado, motivo, solicitud: deParametro }));
    expect(b).toContain('eliminacion');
  });

  it('[R-1] con un confirmado y su SC aprobada, aplica la SC primero y marca modificadoPor', () => {
    const confirmado = el('RF', 'RF-002', rf(CONFIRMADO), 2);
    const noConfirmado = el('RF', 'RF-003', rf(), 1);
    const solicitud = el(
      'SC',
      'SC-001',
      sc(['RF-002'], { estadoSolicitud: 'aprobada-parcialmente', tipoCambio: 'eliminacion' }),
      3,
    );
    const l = unLote(
      prepararFusion({ conservado, duplicados: [confirmado, noConfirmado], motivo, solicitud }),
    );
    expect(l.rol).toBe('orquestador');
    expect(l.propuestas).toEqual([
      {
        tipo: 'elemento-cambio',
        rol: 'orquestador',
        id: 'SC-001',
        version: 3,
        cambios: { estadoSolicitud: 'aplicada' },
      },
      {
        tipo: 'elemento-cambio',
        rol: 'orquestador',
        id: 'RF-002',
        version: 2,
        cambios: { estado: 'obsoleto', sustituidoPor: 'RF-001', modificadoPor: 'SC-001' },
        motivo,
      },
      {
        tipo: 'elemento-cambio',
        rol: 'orquestador',
        id: 'RF-003',
        version: 1,
        cambios: { estado: 'obsoleto', sustituidoPor: 'RF-001' },
        motivo,
      },
    ]);
    // Solo el no confirmado pide la decisión del usuario; el confirmado va por la SC
    expect(l.requiere).toEqual({
      aprobacion: [{ id: 'RF-003', version: 1, decision: 'obsoletar', sustituidoPor: 'RF-001' }],
      solicitud: 'SC-001',
    });
  });

  it('[ADR 0007] si todos los duplicados están confirmados, no pide aprobación sino la SC', () => {
    const confirmado = el('RF', 'RF-002', rf(CONFIRMADO), 2);
    const solicitud = el(
      'SC',
      'SC-001',
      sc(['RF-002'], { estadoSolicitud: 'aprobada', tipoCambio: 'eliminacion' }),
    );
    const l = unLote(prepararFusion({ conservado, duplicados: [confirmado], motivo, solicitud }));
    expect(l.requiere.aprobacion).toBeUndefined();
    expect(l.requiere.solicitud).toBe('SC-001');
  });

  it('[ADR 0007] devuelve como pendiente lo que apunta al duplicado, sin redirigirlo', () => {
    const ctx: Contexto = {
      elementos: [conservado, duplicado, el('CA', 'CA-001', ca('RF-002'))],
      relaciones: [],
    };
    const l = unLote(
      prepararFusion({ conservado, duplicados: [duplicado], motivo, contexto: ctx }),
    );
    expect(l.pendientes).toEqual(pendientesDe('RF-002', ctx));
    expect(l.pendientes.some((x) => x.includes('CA-001'))).toBe(true);
    // El lote no toca a CA-001
    expect(l.propuestas.some((p) => p.tipo === 'elemento-cambio' && p.id === 'CA-001')).toBe(false);
  });

  it('[R-1] punta a punta: el duplicado queda obsoleto, sustituido, con motivo y en una entrada', async () => {
    // Dados RF-001 y RF-002 por validar, que dicen lo mismo
    const id1 = await crear('RF', rf());
    const id2 = await crear('RF', rf());
    expect([id1, id2]).toEqual(['RF-001', 'RF-002']);
    const antes1 = await actual('RF-001');
    const n = await entradas();
    // Cuando el usuario aprueba la fusión
    const l = unLote(
      prepararFusion({
        conservado: antes1,
        duplicados: [await actual('RF-002')],
        motivo,
        contexto: await contexto(),
      }),
    );
    exito(await aplicarLote(l));
    // Entonces RF-002 queda obsoleto, sustituido por RF-001, con el motivo
    expect(await actual('RF-002')).toMatchObject({
      estado: 'obsoleto',
      sustituidoPor: 'RF-001',
      motivoEstado: motivo,
      version: 2,
    });
    // RF-001 no cambia y hay una sola entrada nueva
    expect(await actual('RF-001')).toEqual(antes1);
    expect(await entradas()).toBe(n + 1);
    // Nada se borra: RF-002 conserva su historial
    expect(await guardian.lectura.versiones(P, 'RF-002')).toHaveLength(2);
  });

  it('[R-1] punta a punta: sin la aprobación del usuario, el guardián lo rechaza', async () => {
    await crear('RF', rf());
    await crear('RF', rf());
    const l = unLote(
      prepararFusion({
        conservado: await actual('RF-001'),
        duplicados: [await actual('RF-002')],
        motivo,
      }),
    );
    const n = await entradas();
    const r = await guardian.aplicar(P, l.propuestas);
    expect(r.ok).toBe(false);
    expect(await actual('RF-002')).toMatchObject({ estado: 'por-validar', version: 1 });
    expect(await entradas()).toBe(n);
  });

  it('[R-1] punta a punta: dos duplicados van en una sola entrada', async () => {
    await crear('RF', rf());
    await crear('RF', rf());
    await crear('RF', rf());
    const n = await entradas();
    const l = unLote(
      prepararFusion({
        conservado: await actual('RF-001'),
        duplicados: [await actual('RF-002'), await actual('RF-003')],
        motivo,
      }),
    );
    exito(await aplicarLote(l));
    expect(await entradas()).toBe(n + 1);
    for (const id of ['RF-002', 'RF-003'])
      expect(await actual(id)).toMatchObject({ estado: 'obsoleto', sustituidoPor: 'RF-001' });
  });

  it('[R-1] punta a punta: un duplicado confirmado se fusiona con su SC aprobada', async () => {
    await crear('RF', rf());
    await crear('RF', rf());
    await confirmar('RF-002');
    const scId = await scAprobada(['RF-002'], 'eliminacion');
    const l = unLote(
      prepararFusion({
        conservado: await actual('RF-001'),
        duplicados: [await actual('RF-002')],
        motivo,
        solicitud: await actual(scId),
      }),
    );
    exito(await aplicarLote(l));
    expect(await actual('RF-002')).toMatchObject({
      estado: 'obsoleto',
      sustituidoPor: 'RF-001',
      modificadoPor: scId,
      motivoEstado: motivo,
    });
    expect(await actual(scId)).toMatchObject({ estadoSolicitud: 'aplicada' });
  });

  it('[§12.4] un no confirmado pasa a obsoleto solo si el usuario decidió "obsoletar"', async () => {
    await crear('RF', rf());
    await crear('RF', rf());
    const dup = await actual('RF-002');
    const l = unLote(
      prepararFusion({ conservado: await actual('RF-001'), duplicados: [dup], motivo }),
    );
    // Ni "rechazar" ni "aprobar" (que es confirmar) sobre la misma versión sirven
    for (const d of ['rechazar', 'aprobar'] as const) {
      const r = await guardian.aplicar(P, l.propuestas, decision('RF-002', dup.version, d));
      expect(r.ok).toBe(false);
    }
    expect((await actual('RF-002')).estado).toBe('por-validar');
  });
});

// =============================================================================================

describe('R-2 · división de un elemento compuesto', () => {
  const original = el('RF', 'RF-001', rf());
  const partes: readonly Datos[] = [
    rf({ titulo: 'Registrar solicitudes' }),
    rf({ titulo: 'Aprobar solicitudes' }),
  ];

  it('[R-2] arma un elemento nuevo por parte, del mismo tipo, que refina al original', () => {
    const l = unLote(prepararDivision({ original, rol: 'entrevistador', partes }));
    expect(l.rol).toBe('entrevistador');
    expect(l.propuestas).toHaveLength(4);
    expect(l.propuestas).toEqual(
      expect.arrayContaining([
        {
          tipo: 'elemento-nuevo',
          rol: 'entrevistador',
          clave: '#parte-1',
          prefijo: 'RF',
          datos: partes[0],
        },
        {
          tipo: 'elemento-nuevo',
          rol: 'entrevistador',
          clave: '#parte-2',
          prefijo: 'RF',
          datos: partes[1],
        },
        {
          tipo: 'relacion-abrir',
          rol: 'entrevistador',
          relacion: { origen: '#parte-1', tipo: 'refina', destino: 'RF-001' },
        },
        {
          tipo: 'relacion-abrir',
          rol: 'entrevistador',
          relacion: { origen: '#parte-2', tipo: 'refina', destino: 'RF-001' },
        },
      ]),
    );
    // No pide aprobación: solo crea elementos nuevos (ADR 0007)
    expect(l.requiere).toEqual({});
    expect(l.pendientes).toEqual([]);
    // El original no se toca
    expect(l.propuestas.some((p) => p.tipo === 'elemento-cambio')).toBe(false);
  });

  it('[R-2] lo arma también el analista de fuentes', () => {
    expect(unLote(prepararDivision({ original, rol: 'analista-fuentes', partes })).rol).toBe(
      'analista-fuentes',
    );
  });

  it('[R-2] no se arma con menos de dos partes, sobre un final o con otro rol', () => {
    motivoDe(prepararDivision({ original, rol: 'entrevistador', partes: [] }));
    motivoDe(prepararDivision({ original, rol: 'entrevistador', partes: partes.slice(0, 1) }));
    for (const estado of [OBSOLETO, RECHAZADO])
      motivoDe(
        prepararDivision({
          original: el('RF', 'RF-009', rf(estado)),
          rol: 'entrevistador',
          partes,
        }),
      );
    for (const rol of ['orquestador', 'revisor-calidad', 'analista-impacto'] as const)
      motivoDe(prepararDivision({ original, rol, partes }));
  });

  it('[R-2] punta a punta: las partes reciben el siguiente número y refinan al original', async () => {
    // Dado RF-001, que mezcla dos cosas
    await crear('RF', rf());
    const antes = await actual('RF-001');
    // Cuando se divide en dos
    const l = unLote(prepararDivision({ original: antes, rol: 'entrevistador', partes }));
    const r = exito(await aplicarLote(l));
    // Entonces nacen RF-002 y RF-003, no "RF-001.1"
    expect(r.ids).toEqual({ '#parte-1': 'RF-002', '#parte-2': 'RF-003' });
    expect(await actual('RF-002')).toMatchObject({
      titulo: 'Registrar solicitudes',
      estado: 'por-validar',
    });
    expect(await actual('RF-003')).toMatchObject({ titulo: 'Aprobar solicitudes' });
    const rels = await guardian.lectura.relaciones(P);
    expect(rels).toContainEqual({ origen: 'RF-002', tipo: 'refina', destino: 'RF-001' });
    expect(rels).toContainEqual({ origen: 'RF-003', tipo: 'refina', destino: 'RF-001' });
    // Y RF-001 queda como estaba
    expect(await actual('RF-001')).toEqual(antes);
  });

  it('[R-2] punta a punta: también divide un confirmado, que no cambia', async () => {
    await crear('RF', rf());
    await confirmar('RF-001');
    const antes = await actual('RF-001');
    const l = unLote(prepararDivision({ original: antes, rol: 'entrevistador', partes }));
    exito(await aplicarLote(l));
    const rels = await guardian.lectura.relaciones(P);
    expect(rels).toContainEqual({ origen: 'RF-002', tipo: 'refina', destino: 'RF-001' });
    expect(rels).toContainEqual({ origen: 'RF-003', tipo: 'refina', destino: 'RF-001' });
    expect(await actual('RF-001')).toEqual(antes);
  });
});

// =============================================================================================

describe('R-3 · corrección de un identificador mal asignado', () => {
  const motivo = 'Es un requisito no funcional: se registró como funcional';
  const cambios: Datos = { objetivo: 'OBJ-001', categoria: 'rendimiento', prioridad: null };

  it('[R-3] arma una sola propuesta elemento-corregir-id del orquestador', () => {
    const e = el('RF', 'RF-001', rf({ prioridad: 'must' }), 3);
    const l = unLote(prepararCorreccionId({ elemento: e, prefijo: 'RNF', cambios, motivo }));
    expect(l.rol).toBe('orquestador');
    expect(l.propuestas).toEqual([
      {
        tipo: 'elemento-corregir-id',
        rol: 'orquestador',
        id: 'RF-001',
        version: 3,
        clave: '#correcto',
        prefijo: 'RNF',
        cambios,
        motivo,
      },
    ]);
    expect(l.requiere).toEqual({
      aprobacion: [{ id: 'RF-001', version: 3, decision: 'obsoletar', corregidoComo: 'RNF' }],
    });
    expect(l.pendientes).toEqual([]);
  });

  it('[R-3] pasa el identificador propuesto y devuelve lo que apunta al anterior', () => {
    const e = el('RF', 'RF-001', rf());
    const ctx: Contexto = { elementos: [e, el('CA', 'CA-001', ca('RF-001'))], relaciones: [] };
    const l = unLote(
      prepararCorreccionId({
        elemento: e,
        prefijo: 'RNF',
        idPropuesto: 'RNF-010',
        cambios,
        motivo,
        contexto: ctx,
      }),
    );
    expect(l.propuestas[0]).toMatchObject({ tipo: 'elemento-corregir-id', idPropuesto: 'RNF-010' });
    expect(l.pendientes).toEqual(pendientesDe('RF-001', ctx));
    expect(l.pendientes.some((x) => x.includes('CA-001'))).toBe(true);
  });

  it('[R-3] no se arma sobre un obsoleto, un rechazado ni un confirmado sin SC', () => {
    for (const estado of [OBSOLETO, RECHAZADO, CONFIRMADO])
      motivoDe(
        prepararCorreccionId({
          elemento: el('RF', 'RF-001', rf(estado)),
          prefijo: 'RNF',
          cambios,
          motivo,
        }),
      );
  });

  it('[R-3] un confirmado con SC aprobada: aplica la SC primero y pasa la solicitud', () => {
    const e = el('RF', 'RF-001', rf(CONFIRMADO), 2);
    const solicitud = el(
      'SC',
      'SC-001',
      sc(['RF-001'], { estadoSolicitud: 'aprobada', tipoCambio: 'aclaracion' }),
      2,
    );
    const l = unLote(
      prepararCorreccionId({ elemento: e, prefijo: 'RNF', cambios, motivo, solicitud }),
    );
    expect(l.propuestas).toEqual([
      {
        tipo: 'elemento-cambio',
        rol: 'orquestador',
        id: 'SC-001',
        version: 2,
        cambios: { estadoSolicitud: 'aplicada' },
      },
      {
        tipo: 'elemento-corregir-id',
        rol: 'orquestador',
        id: 'RF-001',
        version: 2,
        clave: '#correcto',
        prefijo: 'RNF',
        cambios,
        solicitud: 'SC-001',
        motivo,
      },
    ]);
    expect(l.requiere).toEqual({ solicitud: 'SC-001' });
  });

  it('[R-3] punta a punta: nace RNF-001 con el contenido y RF-001 queda obsoleto con su historial', async () => {
    // Dado RF-001, que en realidad es un requisito no funcional
    await crear('RF', rf({ prioridad: 'must' }));
    const anterior = await actual('RF-001');
    const n = await entradas();
    // Cuando el usuario aprueba la corrección
    const l = unLote(
      prepararCorreccionId({
        elemento: anterior,
        prefijo: 'RNF',
        cambios,
        motivo,
        contexto: await contexto(),
      }),
    );
    const r = exito(await aplicarLote(l));
    // Entonces hay un RNF-001 por validar con el mismo contenido
    expect(r.ids).toEqual({ '#correcto': 'RNF-001' });
    const correcto = await actual('RNF-001');
    expect(correcto).toMatchObject({
      tipo: 'RNF',
      estado: 'por-validar',
      titulo: anterior.titulo,
      descripcion: anterior.descripcion,
      objetivo: 'OBJ-001',
      categoria: 'rendimiento',
      version: 1,
    });
    expect(correcto).not.toHaveProperty('prioridad');
    // Y RF-001 sigue existiendo, obsoleto y sustituido por RNF-001, con el motivo
    expect(await actual('RF-001')).toMatchObject({
      estado: 'obsoleto',
      sustituidoPor: 'RNF-001',
      motivoEstado: motivo,
      version: 2,
    });
    const versiones = await guardian.lectura.versiones(P, 'RF-001');
    expect(versiones.map((v) => v.estado)).toEqual(['por-validar', 'obsoleto']);
    // En una sola entrada
    expect(await entradas()).toBe(n + 1);
  });

  it('[§12.6-1] el número del identificador corregido no se reutiliza', async () => {
    await crear('RF', rf());
    const l = unLote(
      prepararCorreccionId({ elemento: await actual('RF-001'), prefijo: 'RNF', cambios, motivo }),
    );
    exito(await aplicarLote(l));
    // El siguiente RF es RF-002: RF-001 sigue ocupado aunque esté obsoleto
    expect(await crear('RF', rf())).toBe('RF-002');
    expect((await actual('RF-001')).estado).toBe('obsoleto');
  });

  it('[§12.6-1] un identificador propuesto ya usado se rechaza con la regla 1', async () => {
    await crear('RF', rf());
    expect(await crear('RNF', rf({ categoria: 'seguridad' }))).toBe('RNF-001');
    const anterior = await actual('RF-001');
    const l = unLote(
      prepararCorreccionId({
        elemento: anterior,
        prefijo: 'RNF',
        idPropuesto: 'RNF-001',
        cambios,
        motivo,
      }),
    );
    const n = await entradas();
    const r = await aplicarLote(l);
    if (r.ok) throw new Error('Se esperaba un rechazo');
    expect(r.rechazos.map((x) => x.regla)).toContainEqual({ tipo: 'integridad', numero: 1 });
    expect(await actual('RF-001')).toEqual(anterior);
    expect(await entradas()).toBe(n);
  });

  it('[R-3] punta a punta: con un identificador propuesto libre, lo usa', async () => {
    await crear('RF', rf());
    const l = unLote(
      prepararCorreccionId({
        elemento: await actual('RF-001'),
        prefijo: 'RNF',
        idPropuesto: 'RNF-010',
        cambios,
        motivo,
      }),
    );
    const r = exito(await aplicarLote(l));
    expect(r.ids).toEqual({ '#correcto': 'RNF-010' });
    expect((await actual('RF-001')).sustituidoPor).toBe('RNF-010');
  });

  it('[ADR 0007] punta a punta: un confirmado se corrige con su SC y el correcto vuelve a por validar', async () => {
    await crear('RF', rf());
    await confirmar('RF-001');
    const scId = await scAprobada(['RF-001'], 'aclaracion');
    const l = unLote(
      prepararCorreccionId({
        elemento: await actual('RF-001'),
        prefijo: 'RNF',
        cambios,
        motivo,
        solicitud: await actual(scId),
      }),
    );
    expect(l.requiere.aprobacion).toBeUndefined();
    exito(await aplicarLote(l));
    // La certeza no se copia: el usuario confirma el correcto después
    const correcto = await actual('RNF-001');
    expect(correcto.estado).toBe('por-validar');
    expect(correcto.confirmadoPor).toBeUndefined();
    expect(correcto.fechaConfirmacion).toBeUndefined();
    expect(await actual('RF-001')).toMatchObject({
      estado: 'obsoleto',
      sustituidoPor: 'RNF-001',
      modificadoPor: scId,
      motivoEstado: motivo,
    });
    expect(await actual(scId)).toMatchObject({ estadoSolicitud: 'aplicada' });
  });
});

// =============================================================================================

describe('R-5 · importación desde otra herramienta', () => {
  const comunes: Datos = { modoOrigen: 'A', confidencialidad: 'interno' };

  it('[R-5] la etiqueta conserva el identificador original', () => {
    expect(etiquetaOriginal('REQ-12')).toBe('id-original:REQ-12');
  });

  it('[R-5] la clave importada es local, sin espacios, estable y distinta por id', () => {
    const a = claveImportada('REQ 12');
    expect(a).toMatch(/^#\S+$/);
    expect(claveImportada('REQ 12')).toBe(a);
    expect(claveImportada('REQ-12')).toMatch(/^#\S+$/);
    expect(claveImportada('REQ-13')).not.toBe(claveImportada('REQ-12'));
    // Ni siquiera dos que solo difieren en el espacio comparten clave
    expect(claveImportada('REQ-12')).not.toBe(a);
  });

  it('[R-5] todo entra por validar, con origen, etiqueta y sin datos de confirmación', () => {
    const l = unLote(
      prepararImportacion({
        herramienta: 'Jira (ficticio)',
        origen: 'sistema',
        comunes: { ...comunes, objetivo: 'OBJ-001' },
        elementos: [
          {
            idOriginal: 'REQ 7',
            prefijo: 'RF',
            datos: {
              titulo: 'Exportar solicitudes',
              descripcion: 'El sistema exporta las solicitudes del mes.',
              estado: 'confirmado',
              confirmadoPor: 'Aprobador en la otra herramienta',
              fechaConfirmacion: T,
              etiquetas: ['pagos'],
            },
          },
        ],
      }),
    );
    expect(l.rol).toBe('analista-fuentes');
    expect(l.requiere).toEqual({});
    expect(l.propuestas).toEqual([
      {
        tipo: 'elemento-nuevo',
        rol: 'analista-fuentes',
        clave: claveImportada('REQ 7'),
        prefijo: 'RF',
        datos: {
          modoOrigen: 'A',
          confidencialidad: 'interno',
          objetivo: 'OBJ-001',
          titulo: 'Exportar solicitudes',
          descripcion: 'El sistema exporta las solicitudes del mes.',
          estado: 'por-validar',
          origen: { tipo: 'sistema', nombre: 'Jira (ficticio)' },
          etiquetas: ['pagos', 'id-original:REQ 7'],
        },
      },
    ]);
  });

  it('[R-5] une las etiquetas comunes y quita lo que asigna el guardián', () => {
    const l = unLote(
      prepararImportacion({
        herramienta: 'Jira (ficticio)',
        origen: 'sistema',
        comunes: { ...comunes, objetivo: 'OBJ-001', etiquetas: ['creditos'] },
        locales: ['OBJ-001'],
        elementos: [
          {
            idOriginal: 'REQ-1',
            prefijo: 'RF',
            datos: {
              ...rf(),
              id: 'REQ-1',
              creado: '2020-01-01T00:00:00.000Z',
              motivoEstado: 'De allá',
              etiquetas: ['canal-web'],
            },
          },
        ],
      }),
    );
    const [p] = l.propuestas;
    if (p?.tipo !== 'elemento-nuevo') throw new Error('Se esperaba un elemento nuevo');
    expect(p.datos.etiquetas).toEqual(['creditos', 'canal-web', 'id-original:REQ-1']);
    for (const k of ['id', 'creado', 'motivoEstado']) expect(p.datos).not.toHaveProperty(k);
  });

  it('[R-5] una referencia con un identificador de la otra herramienta no se importa a ciegas', () => {
    // REQ-1 dice cubrir "OBJ-007" de la otra herramienta: aquí no existe o sería otro objetivo
    const m = motivoDe(
      prepararImportacion({
        herramienta: 'Jira (ficticio)',
        origen: 'sistema',
        comunes,
        elementos: [{ idOriginal: 'REQ-1', prefijo: 'RF', datos: rf({ objetivo: 'OBJ-007' }) }],
      }),
    );
    expect(m).toContain('REQ-1');
    expect(m).toContain('OBJ-007');
  });

  it('[R-5] solicitudes de cambio y hallazgos no se importan', () => {
    const m = motivoDe(
      prepararImportacion({
        herramienta: 'Jira (ficticio)',
        origen: 'sistema',
        comunes,
        elementos: [{ idOriginal: 'CHG-1', prefijo: 'SC', datos: {} }],
      }),
    );
    expect(m).toContain('CHG-1');
  });

  it('[R-5] no se arma vacía ni con un identificador original repetido', () => {
    const dato = { titulo: 'Un objetivo', descripcion: 'Un objetivo importado.' };
    motivoDe(
      prepararImportacion({
        herramienta: 'Jira (ficticio)',
        origen: 'sistema',
        comunes,
        elementos: [],
      }),
    );
    const motivo = motivoDe(
      prepararImportacion({
        herramienta: 'Jira (ficticio)',
        origen: 'sistema',
        comunes,
        elementos: [
          { idOriginal: 'OBJ-A', prefijo: 'OBJ', datos: dato },
          { idOriginal: 'OBJ-A', prefijo: 'OBJ', datos: dato },
        ],
      }),
    );
    expect(motivo).toContain('OBJ-A');
  });

  it('[R-5] lo obligatorio que falta no se inventa: dice a qué requisitos y reglas les falta el objetivo', () => {
    const motivo = motivoDe(
      prepararImportacion({
        herramienta: 'Planilla (ficticia)',
        origen: 'documento',
        comunes,
        elementos: [
          {
            idOriginal: 'OBJ-A',
            prefijo: 'OBJ',
            datos: { titulo: 'Un objetivo', descripcion: 'Un objetivo importado.' },
          },
          {
            idOriginal: 'REQ-2',
            prefijo: 'RF',
            datos: { titulo: 'Sin objetivo', descripcion: 'Un requisito sin objetivo.' },
          },
          {
            idOriginal: 'NFR-3',
            prefijo: 'RNF',
            datos: {
              titulo: 'Rápido',
              descripcion: 'Responde rápido.',
              categoria: 'rendimiento',
            },
          },
          {
            idOriginal: 'BR-9',
            prefijo: 'RN',
            datos: {
              titulo: 'Monto máximo',
              descripcion: 'Una regla sin objetivo.',
              condicion: 'monto menor al máximo',
              accion: 'aprobar',
            },
          },
          {
            idOriginal: 'REQ-4',
            prefijo: 'RF',
            datos: {
              titulo: 'Con objetivo',
              descripcion: 'Un requisito con objetivo.',
              objetivo: claveImportada('OBJ-A'),
            },
          },
        ],
      }),
    );
    expect(motivo).toContain('REQ-2');
    expect(motivo).toContain('NFR-3');
    expect(motivo).toContain('BR-9');
    expect(motivo).not.toContain('REQ-4');
  });

  it('[R-5] punta a punta: entra todo por validar, numerado por el guardián y con sus referencias', async () => {
    const l = unLote(
      prepararImportacion({
        herramienta: 'Jira (ficticio)',
        origen: 'sistema',
        comunes,
        elementos: [
          {
            idOriginal: 'PROJ-1',
            prefijo: 'OBJ',
            datos: { titulo: 'Cobrar más rápido', descripcion: 'Reducir los días de cobro.' },
          },
          {
            idOriginal: 'PROJ-2',
            prefijo: 'RF',
            datos: {
              titulo: 'Emitir factura',
              descripcion: 'El sistema emite la factura al aprobar.',
              objetivo: claveImportada('PROJ-1'),
              estado: 'confirmado',
            },
          },
          {
            idOriginal: 'PROJ-3',
            prefijo: 'RF',
            datos: {
              titulo: 'Avisar el cobro',
              descripcion: 'El sistema avisa cuando se cobra.',
              objetivo: claveImportada('PROJ-1'),
            },
          },
        ],
      }),
    );
    const r = exito(await aplicarLote(l));
    // El guardián asigna los identificadores: OBJ-001 ya existía
    const idObj = r.ids[claveImportada('PROJ-1')];
    const idRf2 = r.ids[claveImportada('PROJ-2')];
    const idRf3 = r.ids[claveImportada('PROJ-3')];
    expect([idObj, idRf2, idRf3]).toEqual(['OBJ-002', 'RF-001', 'RF-002']);
    for (const [id, original] of [
      ['OBJ-002', 'PROJ-1'],
      ['RF-001', 'PROJ-2'],
      ['RF-002', 'PROJ-3'],
    ] as const) {
      const e = await actual(id);
      expect(e).toMatchObject({
        estado: 'por-validar',
        origen: { tipo: 'sistema', nombre: 'Jira (ficticio)' },
        propuestoPor: 'analista-fuentes',
      });
      expect(e.etiquetas).toContain(`id-original:${original}`);
      expect(e.confirmadoPor).toBeUndefined();
    }
    // Las referencias entre importados quedaron resueltas
    expect(await actual('RF-001')).toMatchObject({ objetivo: 'OBJ-002' });
    expect(await actual('RF-002')).toMatchObject({ objetivo: 'OBJ-002' });
  });
});

// =============================================================================================

describe('EX-2 · "borrar" es pasar a rechazado u obsoleto', () => {
  const motivo = 'Quedó fuera del alcance acordado';

  it('[EX-2] un no confirmado: lote del orquestador que lo rechaza, con la decisión "rechazar"', () => {
    const e = el('RF', 'RF-001', rf(), 2);
    const l = unLote(prepararBorrado({ elemento: e, motivo }));
    expect(l.rol).toBe('orquestador');
    expect(l.propuestas).toEqual([
      {
        tipo: 'elemento-cambio',
        rol: 'orquestador',
        id: 'RF-001',
        version: 2,
        cambios: { estado: 'rechazado' },
        motivo,
      },
    ]);
    expect(l.requiere).toEqual({
      aprobacion: [{ id: 'RF-001', version: 2, decision: 'rechazar' }],
    });
    expect(l.explicacion).toMatch(/historial/i);
  });

  it('[EX-2] un confirmado sin SC: el analista de impacto propone una SC de eliminación', () => {
    const e = el('RF', 'RF-001', rf({ ...CONFIRMADO, confidencialidad: 'restringido' }), 2);
    const l = unLote(prepararBorrado({ elemento: e, motivo }));
    expect(l.rol).toBe('analista-impacto');
    expect(l.requiere).toEqual({});
    expect(l.explicacion).toMatch(/historial/i);
    expect(l.propuestas).toHaveLength(1);
    const p = nuevaEn(l, 0);
    expect(p.rol).toBe('analista-impacto');
    expect(p.prefijo).toBe('SC');
    expect(p.clave).toMatch(/^#\S+$/);
    expect(p.datos).toMatchObject({
      tipoCambio: 'eliminacion',
      afectados: ['RF-001'],
      estadoSolicitud: 'propuesta',
      motivo: 'correccion',
      estado: 'por-validar',
      origen: { tipo: 'persona', nombre: 'Usuario' },
      modoOrigen: e.modoOrigen,
      confidencialidad: 'restringido',
    });
    const { titulo, descripcion } = p.datos;
    if (typeof titulo !== 'string' || typeof descripcion !== 'string')
      throw new Error('La SC necesita título y descripción.');
    const texto = `${titulo} ${descripcion}`;
    expect(texto).toContain('RF-001');
    expect(texto).toContain(motivo);
    // Ningún rol deja la SC aprobada ni toca el confirmado
    expect(l.propuestas.some((x) => x.tipo === 'elemento-cambio')).toBe(false);
  });

  it('[EX-2] un confirmado con la SC aprobada: lote del orquestador que la aplica y lo deja obsoleto', () => {
    const e = el('RF', 'RF-001', rf(CONFIRMADO), 2);
    const solicitud = el(
      'SC',
      'SC-001',
      sc(['RF-001'], { tipoCambio: 'eliminacion', estadoSolicitud: 'aprobada' }),
      2,
    );
    const l = unLote(prepararBorrado({ elemento: e, motivo, solicitud }));
    expect(l.rol).toBe('orquestador');
    expect(l.propuestas).toEqual([
      {
        tipo: 'elemento-cambio',
        rol: 'orquestador',
        id: 'SC-001',
        version: 2,
        cambios: { estadoSolicitud: 'aplicada' },
      },
      {
        tipo: 'elemento-cambio',
        rol: 'orquestador',
        id: 'RF-001',
        version: 2,
        cambios: { estado: 'obsoleto', modificadoPor: 'SC-001' },
        motivo,
      },
    ]);
    expect(l.requiere).toEqual({ solicitud: 'SC-001' });
    expect(l.explicacion).toMatch(/historial/i);
  });

  it('[EX-2] lo obsoleto o rechazado ya no cambia: el motivo lo explica y nombra el historial', () => {
    for (const estado of [OBSOLETO, RECHAZADO]) {
      const m = motivoDe(prepararBorrado({ elemento: el('RF', 'RF-001', rf(estado)), motivo }));
      expect(m).toMatch(/historial/i);
    }
  });

  it('[EX-2] punta a punta: un no confirmado queda rechazado con motivo y no desaparece', async () => {
    await crear('RF', rf());
    const l = unLote(prepararBorrado({ elemento: await actual('RF-001'), motivo }));
    exito(await aplicarLote(l));
    expect(await actual('RF-001')).toMatchObject({
      estado: 'rechazado',
      motivoEstado: motivo,
      version: 2,
    });
    expect(await guardian.lectura.versiones(P, 'RF-001')).toHaveLength(2);
    expect((await guardian.lectura.elementos(P)).map((e) => e.id)).toContain('RF-001');
  });

  it('[EX-2] punta a punta: un confirmado pasa por la SC de eliminación y queda obsoleto', async () => {
    // Dado RF-001 confirmado
    await crear('RF', rf());
    await confirmar('RF-001');
    // Lote 1: la SC de eliminación
    const l1 = unLote(prepararBorrado({ elemento: await actual('RF-001'), motivo }));
    const r1 = exito(await aplicarLote(l1));
    const scId = r1.ids[nuevaEn(l1, 0).clave];
    if (scId === undefined) throw new Error('Sin SC');
    expect(await actual(scId)).toMatchObject({
      tipo: 'SC',
      tipoCambio: 'eliminacion',
      estadoSolicitud: 'propuesta',
    });
    // RF-001 sigue confirmado hasta que el usuario apruebe
    expect((await actual('RF-001')).estado).toBe('confirmado');
    // El usuario aprueba la SC
    await aprobarSc(scId);
    // Lote 2: se aplica
    const l2 = unLote(
      prepararBorrado({
        elemento: await actual('RF-001'),
        motivo,
        solicitud: await actual(scId),
      }),
    );
    exito(await aplicarLote(l2));
    expect(await actual('RF-001')).toMatchObject({
      estado: 'obsoleto',
      modificadoPor: scId,
      motivoEstado: motivo,
    });
    expect(await actual(scId)).toMatchObject({ estadoSolicitud: 'aplicada' });
    // Nada se borra: por validar, confirmado y obsoleto
    const versiones = await guardian.lectura.versiones(P, 'RF-001');
    expect(versiones.map((v) => v.estado)).toEqual(['por-validar', 'confirmado', 'obsoleto']);
  });

  it('[§12.4] rechazar un no confirmado exige la decisión "rechazar", no "aprobar"', async () => {
    await crear('RF', rf());
    const e = await actual('RF-001');
    const l = unLote(prepararBorrado({ elemento: e, motivo }));
    const r = await guardian.aplicar(P, l.propuestas, decision('RF-001', e.version, 'aprobar'));
    expect(r.ok).toBe(false);
    expect(await actual('RF-001')).toEqual(e);
  });
});

// =============================================================================================

describe('las operaciones no escriben (ADR 0007)', () => {
  it('[ADR 0007] preparar un lote no toca el repositorio: solo el guardián escribe', async () => {
    await crear('RF', rf());
    await crear('RF', rf());
    const n = await entradas();
    const antes = await guardian.lectura.elementos(P);
    const [rf1, rf2] = [await actual('RF-001'), await actual('RF-002')];
    prepararFusion({ conservado: rf1, duplicados: [rf2], motivo: 'Duplicado' });
    prepararDivision({ original: rf1, rol: 'entrevistador', partes: [rf(), rf()] });
    prepararCorreccionId({
      elemento: rf1,
      prefijo: 'RNF',
      cambios: { categoria: 'seguridad' },
      motivo: 'Tipo mal asignado',
    });
    prepararBorrado({ elemento: rf2, motivo: 'Fuera de alcance' });
    expect(await entradas()).toBe(n);
    expect(await guardian.lectura.elementos(P)).toEqual(antes);
  });
});
