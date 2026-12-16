/**
 * Tests del registro de actividad (E02-T03 · Registro de actividad; §5.5, §12.6-9, §18.3,
 * ADR 0001, ADR 0006).
 *
 * La tarea no tiene códigos de flujo ni de criterio: cada test se etiqueta con su sección.
 * - `[§5.5]`: qué guarda cada entrada (rol, aprobación, cuándo, por qué) y que el registro no se
 *   edita ni se borra.
 * - `[§12.6-9]`: cada cambio queda en el registro; el guardián no aplica nada sin su entrada.
 * - `[§18.3]`: la aprobación registrada (quién, cuándo y qué decidió).
 * - `[ADR 0006]`: vocabulario de `tipo`, el motivo deducido del lote y la puesta al día.
 *
 * Las operaciones se arman a mano: `crearActividad` no valida, eso lo hace el guardián. Los tests de
 * punta a punta usan `crearGuardian`. Todos los datos son ficticios (§21.2); el reloj y los
 * identificadores se inyectan.
 */
import { readdirSync, readFileSync } from 'node:fs';
import type { AgentStorageService } from '@suite/contract';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Elemento, ElementoDe, Prefijo } from '../../shared/dominio/elementos.js';
import { USUARIO, type Interesado } from '../../shared/dominio/personas.js';
import type { RolInterno } from '../../shared/dominio/roles.js';
import type { Relacion } from '../dominio/relaciones.js';
import {
  identificadoresSecuenciales,
  relojControlado,
  type RelojControlado,
} from '../pruebas/reloj.js';
import { storageEnMemoria, type StorageEnMemoria } from '../pruebas/storage-memoria.js';
import {
  crearActividad,
  type Actividad,
  type EntradaActividad,
  type LoteValidado,
  type Operacion,
  type TipoEntrada,
} from './actividad.js';
import { crearAlmacen, type Json } from './almacen.js';
import { aprobacionDelUsuario, type AprobacionHumana, type VersionAprobada } from './aprobacion.js';
import {
  crearGuardian,
  type Propuesta,
  type PropuestaCambio,
  type PropuestaElementoNuevo,
} from './guardian.js';

const P = 'proyecto-1';
const P2 = 'proyecto-2';
const INICIO = '2026-01-05T09:00:00.000Z';
const SIN_MOTIVO = { solicitudes: [], decisiones: [] };

let storages: StorageEnMemoria[] = [];
let storage: StorageEnMemoria;
let reloj: RelojControlado;
let actividad: Actividad;

function nuevoStorage(): StorageEnMemoria {
  const s = storageEnMemoria();
  storages.push(s);
  return s;
}

/** Un registro de actividad sobre una base vacía, con identificadores `e-0001`, `e-0002`… */
function armar(): void {
  storage = nuevoStorage();
  reloj = relojControlado(INICIO);
  actividad = crearActividad({ storage, reloj, ids: identificadoresSecuenciales('e') });
}

afterEach(() => {
  for (const s of storages) s.cerrar();
  storages = [];
});

// ---------------------------------------------------------------------------------------------
// Elementos completos y válidos (con los atributos que fija el guardián), como en almacen.test.ts.

const comunes = {
  titulo: 'Reducir el tiempo de aprobación',
  descripcion: 'Las solicitudes simples se aprueban el mismo día.',
  estado: 'por-validar',
  origen: { tipo: 'persona', nombre: 'Gerente comercial (ficticio)' },
  modoOrigen: 'A',
  creado: INICIO,
  actualizado: INICIO,
  propuestoPor: 'entrevistador',
  confidencialidad: 'interno',
} as const;

type EstadoSolicitud = ElementoDe<'SC'>['estadoSolicitud'];

const objetivo = (id: string, version = 1, titulo: string = comunes.titulo): Elemento => ({
  ...comunes,
  id,
  tipo: 'OBJ',
  version,
  titulo,
});

const requisito = (id: string, version = 1, titulo = 'Aprobación automática'): Elemento => ({
  ...comunes,
  id,
  tipo: 'RF',
  version,
  titulo,
  objetivo: 'OBJ-001',
});

const solicitud = (
  id: string,
  version: number,
  estadoSolicitud: EstadoSolicitud,
  titulo = 'Subir el monto máximo',
): Elemento => ({
  ...comunes,
  id,
  tipo: 'SC',
  version,
  titulo,
  propuestoPor: 'analista-impacto',
  tipoCambio: 'parametro',
  motivo: 'decision-comercial',
  afectados: ['RF-001'],
  estadoSolicitud,
});

const decision = (
  id: string,
  version: number,
  confirmada = false,
  texto = 'Primero el canal web',
): Elemento =>
  confirmada
    ? {
        ...comunes,
        id,
        tipo: 'DEC',
        version,
        decision: texto,
        estado: 'confirmado',
        confirmadoPor: USUARIO.nombre,
        fechaConfirmacion: INICIO,
      }
    : { ...comunes, id, tipo: 'DEC', version, decision: texto };

/** La versión siguiente de un elemento, confirmada por el usuario. */
const confirmado = (e: Elemento): Elemento => ({
  ...e,
  version: e.version + 1,
  estado: 'confirmado',
  confirmadoPor: USUARIO.nombre,
  fechaConfirmacion: INICIO,
});

const ana: Interesado = { nombre: 'Ana Rojas', area: 'Riesgo' };
const luis: Interesado = { nombre: 'Luis Pérez', area: 'Operaciones' };
const DEPENDE: Relacion = { origen: 'RF-002', tipo: 'depende-de', destino: 'RF-001' };

// ---------------------------------------------------------------------------------------------
// Operaciones y lotes.

const version = (elemento: Elemento): Operacion => ({ op: 'version', elemento });
const abrir = (relacion: Relacion): Operacion => ({ op: 'abrir', relacion });
const cerrar = (relacion: Relacion): Operacion => ({ op: 'cerrar', relacion });
const interesado = (i: Interesado): Operacion => ({ op: 'interesado', interesado: i });
const ficha = (n: number, nombre = 'Proyecto ficticio'): Operacion => ({
  op: 'ficha',
  ficha: { datos: { nombre }, version: n, actualizado: INICIO },
});
const proyecto = (nombre = 'Proyecto ficticio', proyectoId = P): Operacion => ({
  op: 'proyecto',
  proyecto: { proyectoId, nombre, creado: INICIO },
});

interface Extra {
  readonly rol?: RolInterno;
  readonly aprobacion?: AprobacionHumana;
  readonly proyectoId?: string;
}

function lote(operaciones: readonly Operacion[], extra: Extra = {}): LoteValidado {
  return {
    proyectoId: extra.proyectoId ?? P,
    rol: extra.rol ?? 'entrevistador',
    operaciones,
    ...(extra.aprobacion === undefined ? {} : { aprobacion: extra.aprobacion }),
  };
}

type Aprobada = Omit<VersionAprobada, 'decision'> & Partial<Pick<VersionAprobada, 'decision'>>;

/** La aprobación del usuario sobre esas versiones; sin decisión, aprueba. */
function aprobar(...elementos: readonly Aprobada[]): AprobacionHumana {
  return aprobacionDelUsuario({
    proyectoId: P,
    fecha: reloj.ahora(),
    elementos: elementos.map((e) => ({ ...e, decision: e.decision ?? 'aprobar' })),
  });
}

const registrar = (l: LoteValidado): Promise<EntradaActividad> => actividad.registrar(l);

/** El proyecto `P`, creado por el orquestador. */
async function sembrar(): Promise<EntradaActividad> {
  return registrar(lote([proyecto()], { rol: 'orquestador' }));
}

/** `id` en versión 1 propuesta y versión 2 aprobada por el usuario. */
async function scAprobada(id: string): Promise<void> {
  await registrar(lote([version(solicitud(id, 1, 'propuesta'))], { rol: 'analista-impacto' }));
  await registrar(
    lote([version(solicitud(id, 2, 'aprobada'))], {
      rol: 'orquestador',
      aprobacion: aprobar({ id, version: 1 }),
    }),
  );
}

/** Un valor como JSON, tal como lo guarda el almacén. */
const aJson = (v: unknown): Json => JSON.parse(JSON.stringify(v)) as Json;

function primera<T>(xs: readonly T[]): T {
  const x = xs[0];
  if (x === undefined) throw new Error('Se esperaba al menos un elemento.');
  return x;
}

/** Todo lo que se lee del proyecto, para comparar antes y después. */
async function foto(a: Actividad, p = P) {
  return {
    entradas: await a.registro.entradas(p),
    ultima: await a.registro.ultimaSecuencia(p),
    proyeccion: await a.lectura.proyeccionHasta(p),
    proyecto: await a.lectura.proyecto(p),
    ficha: await a.lectura.ficha(p),
    interesados: await a.lectura.interesados(p),
    elementos: await a.lectura.elementos(p),
    relaciones: await a.lectura.relaciones(p),
  };
}

// =============================================================================================

describe('registrar: una entrada por lote (§5.5, §12.6-9)', () => {
  beforeEach(armar);

  it('[§5.5] devuelve la entrada numerada con la fecha del reloj, su id, el rol y la carga', async () => {
    // Dado un registro vacío
    expect(await actividad.registro.ultimaSecuencia(P)).toBe(0);
    // Cuando se registran dos lotes, con cinco minutos entre ellos
    const e1 = await sembrar();
    reloj.avanzar({ minutos: 5 });
    const e2 = await registrar(lote([version(objetivo('OBJ-001'))]));
    // Entonces cada uno tiene su secuencia, su fecha, su identificador y lo que se aplicó
    expect(e1).toEqual({
      proyectoId: P,
      secuencia: 1,
      entradaId: 'e-0001',
      fecha: INICIO,
      rol: 'orquestador',
      tipo: 'proyecto',
      carga: { operaciones: [proyecto()], motivo: SIN_MOTIVO },
    });
    expect(e2).toEqual({
      proyectoId: P,
      secuencia: 2,
      entradaId: 'e-0002',
      fecha: '2026-01-05T09:05:00.000Z',
      rol: 'entrevistador',
      tipo: 'elementos',
      carga: { operaciones: [version(objetivo('OBJ-001'))], motivo: SIN_MOTIVO },
    });
    // Y sin aprobación ni motivo, esos campos no están
    expect(e2).not.toHaveProperty('aprobacion');
    expect(e2).not.toHaveProperty('solicitud');
    expect(e2).not.toHaveProperty('decision');
    expect(await actividad.registro.ultimaSecuencia(P)).toBe(2);
  });

  it('[§12.6-9] proyecta las operaciones de la entrada y deja la proyección al día', async () => {
    // Dado el proyecto creado
    await sembrar();
    // Cuando se registra un lote con ficha, interesado, elementos y una relación
    const e = await registrar(
      lote([
        ficha(1),
        interesado(ana),
        version(objetivo('OBJ-001')),
        version(requisito('RF-001')),
        version(requisito('RF-002', 1, 'Aviso al cliente')),
        abrir(DEPENDE),
      ]),
    );
    // Entonces la lectura refleja cada operación
    const l = actividad.lectura;
    expect(await l.proyecto(P)).toEqual({
      proyectoId: P,
      nombre: 'Proyecto ficticio',
      creado: INICIO,
    });
    expect(await l.ficha(P)).toEqual({
      datos: { nombre: 'Proyecto ficticio' },
      version: 1,
      actualizado: INICIO,
    });
    expect(await l.interesados(P)).toEqual([ana]);
    expect(await l.elemento(P, 'RF-001')).toEqual(requisito('RF-001'));
    expect((await l.elementos(P)).map((x) => x.id)).toEqual(['OBJ-001', 'RF-001', 'RF-002']);
    expect(await l.relaciones(P)).toEqual([DEPENDE]);
    expect(await l.proyeccionHasta(P)).toBe(e.secuencia);

    // Cuando se cierra la relación y se agrega una versión
    const e3 = await registrar(
      lote([cerrar(DEPENDE), version(requisito('RF-001', 2, 'Más preciso'))]),
    );
    // Entonces la relación deja de regir y queda la versión nueva, sin perder la anterior
    expect(await l.relaciones(P)).toEqual([]);
    expect(await l.elemento(P, 'RF-001')).toEqual(requisito('RF-001', 2, 'Más preciso'));
    expect((await l.versiones(P, 'RF-001')).map((x) => x.version)).toEqual([1, 2]);
    expect(await l.proyeccionHasta(P)).toBe(e3.secuencia);
    expect(e3.secuencia).toBe(3);
  });
});

describe('tipo de la entrada (ADR 0006)', () => {
  beforeEach(armar);

  it('[ADR 0006] proyecto: si hay una operación de proyecto, aunque haya aprobación o una SC aplicada', async () => {
    await sembrar();
    await scAprobada('SC-001');
    const e = await registrar(
      lote(
        [
          proyecto('Proyecto renombrado'),
          version(solicitud('SC-001', 3, 'aplicada')),
          version(objetivo('OBJ-001')),
        ],
        { rol: 'orquestador', aprobacion: aprobar({ id: 'OBJ-001', version: 1 }) },
      ),
    );
    expect(e.tipo).toBe('proyecto');
  });

  it('[ADR 0006] aplicacion-sc: alguna SC pasa a aplicada respecto de su versión anterior', async () => {
    await sembrar();
    await scAprobada('SC-001');
    const e = await registrar(
      lote(
        [
          version(solicitud('SC-001', 3, 'aplicada')),
          version(confirmado(requisito('RF-001', 1, 'Nuevo'))),
        ],
        { rol: 'analista-impacto' },
      ),
    );
    expect(e.tipo).toBe('aplicacion-sc');
  });

  it('[ADR 0006] aplicacion-sc va antes que aprobacion', async () => {
    await sembrar();
    await scAprobada('SC-001');
    const e = await registrar(
      lote([version(solicitud('SC-001', 3, 'aplicada'))], {
        rol: 'orquestador',
        aprobacion: aprobar({ id: 'SC-001', version: 2 }),
      }),
    );
    expect(e.tipo).toBe('aplicacion-sc');
  });

  it('[ADR 0006] una SC que ya estaba aplicada y solo cambia de contenido no es aplicacion-sc', async () => {
    await sembrar();
    await scAprobada('SC-001');
    await registrar(
      lote([version(solicitud('SC-001', 3, 'aplicada'))], { rol: 'analista-impacto' }),
    );
    const e = await registrar(
      lote([version(solicitud('SC-001', 4, 'aplicada', 'Subir el monto máximo (aclarado)'))], {
        rol: 'analista-impacto',
      }),
    );
    expect(e.tipo).toBe('elementos');
  });

  it('[ADR 0006] aprobacion: el lote trae la aprobación del usuario', async () => {
    await sembrar();
    await registrar(lote([version(objetivo('OBJ-001'))]));
    const e = await registrar(
      lote([version(confirmado(objetivo('OBJ-001')))], {
        rol: 'orquestador',
        aprobacion: aprobar({ id: 'OBJ-001', version: 1 }),
      }),
    );
    expect(e.tipo).toBe('aprobacion');
  });

  it('[ADR 0006] aprobacion va antes que ficha', async () => {
    await sembrar();
    const e = await registrar(
      lote([ficha(1)], { rol: 'orquestador', aprobacion: aprobar({ id: 'OBJ-001', version: 1 }) }),
    );
    expect(e.tipo).toBe('aprobacion');
  });

  it('[ADR 0006] ficha: todas las operaciones son de la ficha', async () => {
    await sembrar();
    const e = await registrar(lote([ficha(1), ficha(2, 'Otro nombre')], { rol: 'orquestador' }));
    expect(e.tipo).toBe('ficha');
  });

  it('[ADR 0006] interesados: todas las operaciones son de interesados', async () => {
    await sembrar();
    const e = await registrar(lote([interesado(ana), interesado(luis)]));
    expect(e.tipo).toBe('interesados');
  });

  it('[ADR 0006] elementos: versiones, relaciones o una mezcla', async () => {
    await sembrar();
    const conVersiones = await registrar(
      lote([version(objetivo('OBJ-001')), version(requisito('RF-001'))]),
    );
    const conRelaciones = await registrar(lote([abrir(DEPENDE)]));
    const mezcla = await registrar(lote([interesado(ana), version(requisito('RF-002'))]));
    const fichaYVersion = await registrar(
      lote([ficha(1), version(requisito('RF-003'))], { rol: 'orquestador' }),
    );
    const tipos: TipoEntrada[] = [conVersiones, conRelaciones, mezcla, fichaYVersion].map(
      (e) => e.tipo,
    );
    expect(tipos).toEqual(['elementos', 'elementos', 'elementos', 'elementos']);
  });
});

describe('motivo: solicitudes y decisiones del lote (§5.5, ADR 0006)', () => {
  beforeEach(armar);

  it('[ADR 0006] solicitudes: todas las SC que el lote aprueba, aprueba en parte, rechaza o aplica, por id', async () => {
    // Dado SC-001…SC-004 propuestas, SC-005 recibida y SC-006 aprobada
    await sembrar();
    await registrar(
      lote(
        [
          version(solicitud('SC-001', 1, 'propuesta')),
          version(solicitud('SC-002', 1, 'propuesta')),
          version(solicitud('SC-003', 1, 'propuesta')),
          version(solicitud('SC-004', 1, 'propuesta')),
          version(solicitud('SC-005', 1, 'recibida')),
        ],
        { rol: 'analista-impacto' },
      ),
    );
    await scAprobada('SC-006');
    // Cuando un lote, en desorden, decide sobre varias, cambia otras sin decidir y crea una nueva
    const e = await registrar(
      lote(
        [
          version(solicitud('SC-003', 2, 'aprobada')),
          version(solicitud('SC-001', 2, 'rechazada')),
          version(solicitud('SC-006', 3, 'aplicada')),
          version(solicitud('SC-002', 2, 'aprobada-parcialmente')),
          version(solicitud('SC-004', 2, 'propuesta', 'Subir el monto máximo (aclarado)')),
          version(solicitud('SC-005', 2, 'analizada')),
          version(solicitud('SC-007', 1, 'propuesta')),
        ],
        {
          rol: 'orquestador',
          aprobacion: aprobar(
            { id: 'SC-001', version: 1, decision: 'rechazar' },
            { id: 'SC-002', version: 1 },
            { id: 'SC-003', version: 1 },
          ),
        },
      ),
    );
    // Entonces el motivo trae las cuatro decididas o aplicadas, ordenadas, y la columna la primera
    expect(e.carga.motivo).toEqual({
      solicitudes: ['SC-001', 'SC-002', 'SC-003', 'SC-006'],
      decisiones: [],
    });
    expect(e.solicitud).toBe('SC-001');
    expect(e).not.toHaveProperty('decision');
  });

  it('[ADR 0006] solicitudes: una SC con dos versiones en el lote cuenta una vez', async () => {
    await sembrar();
    await registrar(
      lote([version(solicitud('SC-008', 1, 'propuesta'))], { rol: 'analista-impacto' }),
    );
    const e = await registrar(
      lote(
        [version(solicitud('SC-008', 2, 'aprobada')), version(solicitud('SC-008', 3, 'aplicada'))],
        { rol: 'orquestador', aprobacion: aprobar({ id: 'SC-008', version: 1 }) },
      ),
    );
    expect(e.carga.motivo.solicitudes).toEqual(['SC-008']);
    expect(e.solicitud).toBe('SC-008');
  });

  it('[ADR 0006] solicitudes: una SC nueva propuesta o sin cambio de estado no cuenta', async () => {
    // Dado SC-001 propuesta y SC-002 aprobada
    await sembrar();
    await registrar(
      lote([version(solicitud('SC-001', 1, 'propuesta'))], { rol: 'analista-impacto' }),
    );
    await scAprobada('SC-002');
    // Cuando un lote cambia su contenido sin cambiar su estado y crea SC-003 propuesta
    const e = await registrar(
      lote(
        [
          version(solicitud('SC-001', 2, 'propuesta', 'Otro título')),
          version(solicitud('SC-002', 3, 'aprobada', 'Otro título')),
          version(solicitud('SC-003', 1, 'propuesta')),
        ],
        { rol: 'analista-impacto' },
      ),
    );
    // Entonces no hay solicitudes en el motivo ni en la columna
    expect(e.carga.motivo).toEqual(SIN_MOTIVO);
    expect(e).not.toHaveProperty('solicitud');
    expect(e.tipo).toBe('elementos');
  });

  it('[ADR 0006] decisiones: las DEC que el lote crea o confirma; la columna guarda la primera', async () => {
    // Dado un lote que crea DEC-001 y DEC-003
    await sembrar();
    const creadas = await registrar(
      lote([version(decision('DEC-001', 1)), version(decision('DEC-003', 1, false, 'Sin papel'))]),
    );
    expect(creadas.carga.motivo).toEqual({ solicitudes: [], decisiones: ['DEC-001', 'DEC-003'] });
    expect(creadas.decision).toBe('DEC-001');
    // Cuando otro lote confirma DEC-001, crea DEC-002 y solo cambia el contenido de DEC-003
    const e = await registrar(
      lote(
        [
          version(decision('DEC-001', 2, true)),
          version(decision('DEC-002', 1, false, 'Atender por orden de llegada')),
          version(decision('DEC-003', 2, false, 'Sin papel en ninguna etapa')),
        ],
        { rol: 'orquestador', aprobacion: aprobar({ id: 'DEC-001', version: 1 }) },
      ),
    );
    // Entonces cuentan la confirmada y la nueva, no la que solo cambió de contenido
    expect(e.carga.motivo).toEqual({ solicitudes: [], decisiones: ['DEC-001', 'DEC-002'] });
    expect(e.decision).toBe('DEC-001');
    expect(e).not.toHaveProperty('solicitud');
  });

  it('[ADR 0006] decisiones: una DEC ya confirmada que cambia de contenido no cuenta', async () => {
    await sembrar();
    await registrar(lote([version(decision('DEC-001', 1))]));
    await registrar(
      lote([version(decision('DEC-001', 2, true))], {
        rol: 'orquestador',
        aprobacion: aprobar({ id: 'DEC-001', version: 1 }),
      }),
    );
    const e = await registrar(
      lote([version(decision('DEC-001', 3, true, 'Primero el canal web y luego el móvil'))], {
        rol: 'analista-impacto',
      }),
    );
    expect(e.carga.motivo).toEqual(SIN_MOTIVO);
    expect(e).not.toHaveProperty('decision');
  });
});

describe('aprobación registrada (§5.5, §18.3)', () => {
  beforeEach(armar);

  it('[§18.3] guarda quién aprobó, cuándo y qué decidió sobre cada versión', async () => {
    // Dado OBJ-001 y RF-001 por validar, y una aprobación del usuario de hace una hora
    await sembrar();
    await registrar(lote([version(objetivo('OBJ-001')), version(requisito('RF-001'))]));
    const fecha = reloj.ahora();
    const ap = aprobacionDelUsuario({
      proyectoId: P,
      fecha,
      elementos: [
        { id: 'OBJ-001', version: 1, decision: 'aprobar' },
        { id: 'RF-001', version: 1, decision: 'rechazar' },
      ],
    });
    reloj.avanzar({ horas: 1 });
    // Cuando se registra el lote que la aplica
    const e = await registrar(
      lote(
        [
          version(confirmado(objetivo('OBJ-001'))),
          version({ ...requisito('RF-001', 2), estado: 'rechazado' }),
        ],
        { rol: 'orquestador', aprobacion: ap },
      ),
    );
    // Entonces la entrada dice que aprobó el usuario, en la fecha de la aprobación, y qué decidió
    expect(e.aprobacion).toEqual({
      por: 'usuario',
      fecha,
      elementos: [
        { id: 'OBJ-001', version: 1, decision: 'aprobar' },
        { id: 'RF-001', version: 1, decision: 'rechazar' },
      ],
    });
    expect(e.aprobacion?.por).toBe(USUARIO.id);
    // Y la entrada lleva la hora del registro, no la de la aprobación
    expect(e.fecha).toBe('2026-01-05T10:00:00.000Z');
    expect(e.rol).toBe('orquestador');
    // Y se lee igual del registro
    expect(await actividad.registro.entradas(P, e.secuencia - 1)).toEqual([e]);
  });

  it('[§5.5] sin aprobación en el lote, la entrada no trae aprobación', async () => {
    await sembrar();
    const e = await registrar(lote([version(objetivo('OBJ-001'))]));
    expect(e).not.toHaveProperty('aprobacion');
    expect(primera(await actividad.registro.entradas(P, 1))).not.toHaveProperty('aprobacion');
  });
});

describe('puesta al día (ADR 0001, ADR 0006)', () => {
  beforeEach(armar);

  it('[ADR 0006] una entrada escrita sin proyectar se proyecta al poner al día', async () => {
    // Dado una entrada en el registro que no llegó a las proyecciones (el proceso se cortó)
    const operaciones = [proyecto(), version(objetivo('OBJ-001')), interesado(ana)];
    await crearAlmacen(storage).agregarEntrada({
      proyectoId: P,
      entradaId: 'cortada-1',
      fecha: INICIO,
      rol: 'orquestador',
      tipo: 'proyecto',
      carga: aJson({ operaciones, motivo: SIN_MOTIVO }),
    });
    expect(await actividad.lectura.proyeccionHasta(P)).toBe(0);
    expect(await actividad.lectura.elemento(P, 'OBJ-001')).toBeUndefined();
    // Cuando se pone al día
    await actividad.ponerAlDia(P);
    // Entonces la entrada quedó proyectada y se lee tipada
    expect(await actividad.lectura.proyeccionHasta(P)).toBe(1);
    expect(await actividad.lectura.proyecto(P)).toEqual({
      proyectoId: P,
      nombre: 'Proyecto ficticio',
      creado: INICIO,
    });
    expect(await actividad.lectura.elemento(P, 'OBJ-001')).toEqual(objetivo('OBJ-001'));
    expect(await actividad.lectura.interesados(P)).toEqual([ana]);
    expect(await actividad.registro.entradas(P)).toEqual([
      {
        proyectoId: P,
        secuencia: 1,
        entradaId: 'cortada-1',
        fecha: INICIO,
        rol: 'orquestador',
        tipo: 'proyecto',
        carga: { operaciones, motivo: SIN_MOTIVO },
      },
    ]);
  });

  it('[ADR 0006] poner al día dos veces seguidas no falla ni cambia nada', async () => {
    await sembrar();
    await registrar(lote([version(objetivo('OBJ-001')), abrir(DEPENDE)]));
    const antes = await foto(actividad);
    await actividad.ponerAlDia(P);
    await actividad.ponerAlDia(P);
    expect(await foto(actividad)).toEqual(antes);
  });
});

describe('lectura del registro (§5.5)', () => {
  beforeEach(armar);

  it('[§5.5] entradas y ultimaSecuencia devuelven las entradas tipadas, desde una secuencia', async () => {
    const e1 = await sembrar();
    const e2 = await registrar(lote([version(objetivo('OBJ-001'))]));
    const e3 = await registrar(lote([version(requisito('RF-001'))]));
    expect(await actividad.registro.entradas(P)).toEqual([e1, e2, e3]);
    expect(await actividad.registro.entradas(P, 1)).toEqual([e2, e3]);
    expect(await actividad.registro.entradas(P, 3)).toEqual([]);
    expect(await actividad.registro.ultimaSecuencia(P)).toBe(3);
    // Los campos tipados se leen sin conversión
    const leida = primera(await actividad.registro.entradas(P, 2));
    const tipo: TipoEntrada = leida.tipo;
    const rol: RolInterno = leida.rol;
    expect([tipo, rol]).toEqual(['elementos', 'entrevistador']);
    expect(leida.carga.operaciones).toEqual([version(requisito('RF-001'))]);
  });

  it('[§5.5] cada proyecto tiene su registro: se numera y se lee por separado', async () => {
    // Dado entradas intercaladas de dos proyectos
    const a1 = await sembrar();
    const b1 = await registrar(
      lote([proyecto('Otro proyecto', P2)], { rol: 'orquestador', proyectoId: P2 }),
    );
    const b2 = await registrar(lote([version(objetivo('OBJ-001', 1, 'Otro'))], { proyectoId: P2 }));
    const a2 = await registrar(lote([version(objetivo('OBJ-001'))]));
    // Entonces cada uno numera desde 1 y no ve las del otro
    expect([a1.secuencia, a2.secuencia, b1.secuencia, b2.secuencia]).toEqual([1, 2, 1, 2]);
    expect(await actividad.registro.entradas(P)).toEqual([a1, a2]);
    expect(await actividad.registro.entradas(P2)).toEqual([b1, b2]);
    expect(await actividad.registro.ultimaSecuencia(P2)).toBe(2);
    expect(await actividad.registro.ultimaSecuencia('proyecto-sin-entradas')).toBe(0);
    expect(await actividad.lectura.elemento(P, 'OBJ-001')).toEqual(objetivo('OBJ-001'));
    expect(await actividad.lectura.elemento(P2, 'OBJ-001')).toEqual(objetivo('OBJ-001', 1, 'Otro'));
    expect(await actividad.lectura.proyeccionHasta(P2)).toBe(2);
  });
});

describe('el registro no se edita ni se borra (§5.5)', () => {
  beforeEach(armar);

  const PROHIBIDO =
    /edit|modific|actualiz|update|borr|elimin|delete|remove|quitar|reemplaz|replace/i;

  it('[§5.5] no hay API para editar ni borrar entradas', () => {
    const claves = [
      ...Object.keys(actividad),
      ...Object.keys(actividad.registro),
      ...Object.keys(actividad.lectura),
    ];
    expect(claves.length).toBeGreaterThan(0);
    expect(claves.filter((k) => PROHIBIDO.test(k))).toEqual([]);
    expect(Object.keys(actividad.registro).sort()).toEqual(['entradas', 'ultimaSecuencia']);
    // @ts-expect-error: el registro no tiene una operación para editar (ADR 0006)
    const editar: unknown = actividad.registro.editar;
    expect(editar).toBeUndefined();
  });

  it('[§5.5] modificar un objeto devuelto no cambia el registro', async () => {
    // Dado dos entradas leídas
    await sembrar();
    await registrar(lote([version(objetivo('OBJ-001'))]));
    const leidas = await actividad.registro.entradas(P);
    const originales = structuredClone(leidas);
    // Cuando alguien modifica la copia que recibió
    const mutable = primera(leidas) as unknown as {
      rol: string;
      carga: { operaciones: unknown[] };
    };
    try {
      mutable.rol = 'redactor';
      mutable.carga.operaciones.push(version(objetivo('OBJ-999')));
    } catch {
      // Una entrada congelada tampoco cambia: también vale.
    }
    // Entonces al volver a leer está como era
    expect(await actividad.registro.entradas(P)).toEqual(originales);
    expect(await actividad.lectura.elemento(P, 'OBJ-999')).toBeUndefined();
  });

  it('[§5.5] un identificador de entrada repetido hace fallar el registro y no toca la entrada original', async () => {
    // Dado un registro cuyos identificadores siempre son 'x' y una primera entrada
    const repetidos = crearActividad({ storage, reloj, ids: { nuevo: () => 'x' } });
    const e1 = await repetidos.registrar(lote([proyecto()], { rol: 'orquestador' }));
    const antes = await foto(repetidos);
    // Cuando se registra otro lote con el mismo identificador
    reloj.avanzar({ minutos: 1 });
    await expect(
      repetidos.registrar(lote([version(objetivo('OBJ-001'))], { rol: 'analista-fuentes' })),
    ).rejects.toThrow();
    // Entonces la entrada original y las proyecciones no cambiaron
    expect(await foto(repetidos)).toEqual(antes);
    expect(await repetidos.registro.entradas(P)).toEqual([e1]);
    expect(await repetidos.lectura.elemento(P, 'OBJ-001')).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------------------------
// Comprobaciones estáticas sobre el código.

const SRC = new URL('../../', import.meta.url);
const MIGRACIONES = new URL('../../../migrations/', import.meta.url);

/** Los archivos de `carpeta` (con subcarpetas) que terminan en `extension`, con su texto. */
function archivos(
  carpeta: URL,
  extension: string,
): readonly { readonly nombre: string; readonly texto: string }[] {
  return readdirSync(carpeta, { recursive: true, encoding: 'utf8' })
    .map((n) => n.replaceAll('\\', '/'))
    .filter((n) => n.endsWith(extension))
    .sort()
    .map((nombre) => ({ nombre, texto: readFileSync(new URL(nombre, carpeta), 'utf8') }));
}

const fuentes = () => archivos(SRC, '.ts').filter((f) => !f.nombre.endsWith('.test.ts'));

describe('solo el registro de actividad escribe (§12.6-9, ADR 0006)', () => {
  const ESCRITURAS =
    /\.(guardarVersion|abrirRelacion|cerrarRelacion|guardarFicha|guardarInteresado|guardarProyecto|marcarProyeccion|agregarEntrada)\(/;
  const PUEDEN_ESCRIBIR = ['backend/repositorio/almacen.ts', 'backend/repositorio/actividad.ts'];

  it('[ADR 0006] fuera del almacén y del registro nadie llama a una escritura del almacén', () => {
    expect(ESCRITURAS.test('await almacen.agregarEntrada({})')).toBe(true);
    const todas = fuentes();
    expect(todas.some((f) => f.nombre === 'backend/repositorio/guardian.ts')).toBe(true);
    const infractores = todas
      .filter((f) => !PUEDEN_ESCRIBIR.includes(f.nombre))
      .filter((f) => ESCRITURAS.test(f.texto))
      .map((f) => f.nombre);
    expect(infractores).toEqual([]);
  });

  it('[§5.5] ningún código ni migración actualiza el registro', () => {
    const ACTUALIZA = /UPDATE\s+registro\b/i;
    const sql = archivos(MIGRACIONES, '.sql');
    expect(sql.length).toBeGreaterThan(0);
    const infractores = [...fuentes(), ...sql]
      .filter((f) => ACTUALIZA.test(f.texto))
      .map((f) => f.nombre);
    expect(infractores).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
// De punta a punta con el guardián.

const base = {
  titulo: 'Aprobación automática',
  descripcion: 'El sistema aprueba solo las solicitudes que cumplen la regla.',
  estado: 'por-validar',
  origen: { tipo: 'persona', nombre: 'Gerente comercial (ficticio)' },
  modoOrigen: 'A',
  confidencialidad: 'interno',
} as const;

function nuevo(
  rol: RolInterno,
  prefijo: Prefijo,
  clave: string,
  datos: Readonly<Record<string, unknown>>,
): PropuestaElementoNuevo {
  return { tipo: 'elemento-nuevo', rol, clave, prefijo, datos };
}

function cambio(
  rol: RolInterno,
  id: string,
  v: number,
  cambios: Readonly<Record<string, unknown>>,
): PropuestaCambio {
  return { tipo: 'elemento-cambio', rol, id, version: v, cambios };
}

describe('el guardián no aplica un cambio sin dejar su entrada (§12.6-9)', () => {
  beforeEach(() => {
    reloj = relojControlado(INICIO);
  });

  it('[§12.6-9] cada aplicar aceptado deja una entrada con su tipo, y las proyecciones salen del registro', async () => {
    // Dado un guardián y un registro de solo lectura sobre la misma base
    const s = nuevoStorage();
    const guardian = crearGuardian({ storage: s, reloj, ids: identificadoresSecuenciales('e') });
    const { registro } = crearActividad({
      storage: s,
      reloj,
      ids: identificadoresSecuenciales('lectura'),
    });

    /** Aplica el lote y devuelve la única entrada nueva. */
    async function paso(
      propuestas: readonly Propuesta[],
      ap?: AprobacionHumana,
    ): Promise<EntradaActividad> {
      const antes = await registro.ultimaSecuencia(P);
      const r = await guardian.aplicar(P, propuestas, ap);
      if (!r.ok) throw new Error(`Rechazado: ${JSON.stringify(r.rechazos)}`);
      expect(await registro.ultimaSecuencia(P)).toBe(antes + 1);
      const nuevas = await registro.entradas(P, antes);
      expect(nuevas).toHaveLength(1);
      reloj.avanzar({ minutos: 1 });
      return primera(nuevas);
    }

    // Cuando se aplica una serie de lotes aceptados
    const entradas = [
      await paso([{ tipo: 'proyecto', rol: 'orquestador', nombre: 'Proyecto ficticio' }]),
      await paso([
        { tipo: 'ficha', rol: 'orquestador', version: 0, datos: { nombre: 'Proyecto ficticio' } },
      ]),
      await paso([{ tipo: 'interesado-registrar', rol: 'orquestador', interesado: ana }]),
      await paso([
        nuevo('entrevistador', 'OBJ', '#obj', { ...base, titulo: 'Reducir el tiempo' }),
        nuevo('entrevistador', 'RF', '#rf1', { ...base, objetivo: '#obj' }),
        nuevo('entrevistador', 'RF', '#rf2', { ...base, titulo: 'Aviso', objetivo: '#obj' }),
        {
          tipo: 'relacion-abrir',
          rol: 'entrevistador',
          relacion: { origen: '#rf2', tipo: 'depende-de', destino: '#rf1' },
        },
      ]),
      await paso([
        nuevo('analista-impacto', 'SC', '#sc', {
          ...base,
          titulo: 'Subir el monto máximo',
          tipoCambio: 'parametro',
          motivo: 'decision-comercial',
          estadoSolicitud: 'propuesta',
          afectados: ['RF-001'],
        }),
      ]),
      await paso(
        [cambio('orquestador', 'RF-001', 1, { estado: 'confirmado' })],
        aprobar({ id: 'RF-001', version: 1 }),
      ),
      await paso(
        [cambio('orquestador', 'SC-001', 1, { estadoSolicitud: 'aprobada' })],
        aprobar({ id: 'SC-001', version: 1 }),
      ),
      await paso([
        cambio('analista-impacto', 'SC-001', 2, { estadoSolicitud: 'aplicada' }),
        cambio('analista-impacto', 'RF-001', 2, { titulo: 'Nuevo', modificadoPor: 'SC-001' }),
      ]),
    ];

    // Entonces cada entrada tiene el tipo que le corresponde, en orden
    expect(entradas.map((e) => e.tipo)).toEqual([
      'proyecto',
      'ficha',
      'interesados',
      'elementos',
      'elementos',
      'aprobacion',
      'aprobacion',
      'aplicacion-sc',
    ]);
    expect(entradas.map((e) => e.secuencia)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    const [, , , , , confirmacion, aprobacionSc, aplicacion] = entradas;
    // Y la confirmación dice que aprobó el usuario
    expect(confirmacion?.aprobacion).toEqual({
      por: 'usuario',
      fecha: '2026-01-05T09:05:00.000Z',
      elementos: [{ id: 'RF-001', version: 1, decision: 'aprobar' }],
    });
    expect(confirmacion?.rol).toBe('orquestador');
    // Y aprobar la SC y aplicarla las dejan en su motivo
    expect(aprobacionSc?.carga.motivo.solicitudes).toEqual(['SC-001']);
    expect(aprobacionSc?.solicitud).toBe('SC-001');
    expect(aplicacion?.carga.motivo.solicitudes).toEqual(['SC-001']);
    expect(aplicacion?.solicitud).toBe('SC-001');
    expect(aplicacion?.rol).toBe('analista-impacto');
    expect(aplicacion).not.toHaveProperty('aprobacion');

    // Y toda fila de las proyecciones nace de una entrada que existe en el registro
    const enRegistro = new Set(
      (await s.query('SELECT secuencia FROM registro WHERE proyecto_id = ?', [P])).map(
        (f) => f.secuencia,
      ),
    );
    expect(enRegistro.size).toBe(8);
    const proyectadas = [
      ...(await s.query('SELECT secuencia FROM elementos WHERE proyecto_id = ?', [P])),
      ...(await s.query('SELECT secuencia FROM ficha WHERE proyecto_id = ?', [P])),
      ...(await s.query('SELECT secuencia FROM interesados WHERE proyecto_id = ?', [P])),
      ...(await s.query('SELECT secuencia FROM proyectos WHERE proyecto_id = ?', [P])),
      ...(await s.query(
        'SELECT desde_secuencia AS secuencia FROM relaciones WHERE proyecto_id = ?',
        [P],
      )),
    ].map((f) => f.secuencia);
    expect(proyectadas.length).toBeGreaterThanOrEqual(10);
    expect(proyectadas.filter((x) => !enRegistro.has(x))).toEqual([]);

    // Y reproducir el registro en una base nueva da el mismo repositorio
    const copia = nuevoStorage();
    const almacenCopia = crearAlmacen(copia);
    const todas = await registro.entradas(P);
    for (const e of todas)
      await almacenCopia.agregarEntrada({
        proyectoId: e.proyectoId,
        entradaId: e.entradaId,
        fecha: e.fecha,
        rol: e.rol,
        tipo: e.tipo,
        ...(e.aprobacion === undefined ? {} : { aprobacion: aJson(e.aprobacion) }),
        ...(e.solicitud === undefined ? {} : { solicitud: e.solicitud }),
        ...(e.decision === undefined ? {} : { decision: e.decision }),
        carga: aJson(e.carga),
      });
    const reproducida = crearActividad({
      storage: copia,
      reloj,
      ids: identificadoresSecuenciales('copia'),
    });
    await reproducida.ponerAlDia(P);
    const original = crearActividad({ storage: s, reloj, ids: identificadoresSecuenciales('o') });
    expect(await foto(reproducida)).toEqual(await foto(original));
    expect(await reproducida.lectura.versiones(P, 'RF-001')).toEqual(
      await original.lectura.versiones(P, 'RF-001'),
    );
  });

  it('[§12.6-9] si no se puede escribir la entrada, el guardián falla y no cambia nada', async () => {
    // Dado un storage que falla al insertar en el registro cuando se le pide
    const real = nuevoStorage();
    let fallar = false;
    const s: AgentStorageService = {
      query: (sql, params) => real.query(sql, params),
      execute: (sql, params) =>
        fallar && sql.includes('INSERT INTO registro')
          ? Promise.reject(new Error('Falla simulada del storage'))
          : real.execute(sql, params),
    };
    const guardian = crearGuardian({ storage: s, reloj, ids: identificadoresSecuenciales('e') });
    const lector = crearActividad({ storage: real, reloj, ids: identificadoresSecuenciales('l') });
    const r = await guardian.aplicar(P, [
      { tipo: 'proyecto', rol: 'orquestador', nombre: 'Proyecto ficticio' },
    ]);
    expect(r.ok).toBe(true);
    const antes = await foto(lector);
    // Cuando el guardián acepta un lote pero la entrada no se puede escribir
    fallar = true;
    await expect(
      guardian.aplicar(P, [
        nuevo('entrevistador', 'OBJ', '#obj', { ...base, titulo: 'Reducir el tiempo' }),
      ]),
    ).rejects.toThrow('Falla simulada del storage');
    // Entonces no quedó nada: ni entrada, ni elemento, ni proyección nueva
    expect(await foto(lector)).toEqual(antes);
    expect(await lector.lectura.elementos(P)).toEqual([]);
    expect(await lector.lectura.proyeccionHasta(P)).toBe(1);
  });
});
