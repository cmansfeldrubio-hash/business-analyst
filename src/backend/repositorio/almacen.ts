/**
 * Almacén del repositorio (§12, §20.2, ADR 0001, ADR 0004): la única capa que habla SQL con
 * `storage`. Lee y escribe las tablas de `migrations/0001_repositorio.sql`.
 *
 * - `registro` es la fuente de verdad: {@link EscrituraAlmacen.agregarEntrada} inserta una fila con
 *   una sola sentencia. Las demás tablas son proyecciones y cada escritura es idempotente, para
 *   poder reproducir el registro.
 * - Toda consulta filtra por `proyecto_id` (SE-5), salvo la lista de proyectos.
 * - Nada se borra (§2-7): no hay borrado de filas; una relación deja de regir cerrándose.
 * - Las fechas llegan del reloj inyectado; el almacén no lee la hora.
 *
 * {@link EscrituraAlmacen} solo la usa el guardián y su registro (E02-T02, E02-T03). El resto del
 * backend recibe {@link LecturaAlmacen}.
 */
import type { AgentStorageService, SqlRow, SqlValue } from '@suite/contract';

import type { Elemento } from '../../shared/dominio/elementos.js';
import type { Instante } from '../../shared/dominio/instante.js';
import { normalizarNombre, type Interesado } from '../../shared/dominio/personas.js';
import type { Relacion, TipoRelacion } from '../dominio/relaciones.js';

/** Un valor JSON: lo que admiten la carga del registro y la ficha. */
export type Json =
  null | boolean | number | string | readonly Json[] | { readonly [k: string]: Json };

/** Una entrada del registro de actividad antes de numerarla (§5.5, ADR 0001). */
export interface EntradaNueva {
  readonly proyectoId: string;
  readonly entradaId: string;
  readonly fecha: Instante;
  /** Rol interno que propuso el cambio. El vocabulario está en `shared/dominio/roles.ts`. */
  readonly rol: string;
  /** Qué clase de cambio es. El vocabulario lo fija el registro (`actividad.ts`, ADR 0006). */
  readonly tipo: string;
  /** La aprobación del usuario, si la hubo (§18.3). */
  readonly aprobacion?: Json;
  readonly solicitud?: string;
  readonly decision?: string;
  readonly carga: Json;
}

/** Una entrada ya numerada: `secuencia` empieza en 1 en cada proyecto. */
export interface Entrada extends EntradaNueva {
  readonly secuencia: number;
}

export interface Proyecto {
  readonly proyectoId: string;
  readonly nombre: string;
  readonly creado: Instante;
}

/** La ficha del proyecto (§26.1). Su contenido lo define E04-T01. */
export interface Ficha {
  readonly datos: Json;
  readonly version: number;
  readonly actualizado: Instante;
}

/** Lecturas del repositorio, siempre de un proyecto (§12, §20.2). */
export interface LecturaAlmacen {
  /** Entradas del registro con secuencia mayor que `desde`, en orden (§5.5). */
  entradas(proyectoId: string, desde?: number): Promise<readonly Entrada[]>;
  /** La última secuencia del registro; 0 si está vacío. */
  ultimaSecuencia(proyectoId: string): Promise<number>;
  /** Hasta qué secuencia están al día las proyecciones; 0 si nunca se aplicó nada. */
  proyeccionHasta(proyectoId: string): Promise<number>;
  /** Todos los proyectos, por fecha de creación (SE-5). */
  proyectos(): Promise<readonly Proyecto[]>;
  proyecto(proyectoId: string): Promise<Proyecto | undefined>;
  ficha(proyectoId: string): Promise<Ficha | undefined>;
  /** Interesados por nombre normalizado (§3.1). */
  interesados(proyectoId: string): Promise<readonly Interesado[]>;
  /** La última versión de un elemento (§12.2). */
  elemento(proyectoId: string, id: string): Promise<Elemento | undefined>;
  /** Todas las versiones de un elemento, de la primera a la última (§2-7). */
  versiones(proyectoId: string, id: string): Promise<readonly Elemento[]>;
  /** La última versión de cada elemento, por identificador. Incluye obsoletos y rechazados. */
  elementos(proyectoId: string): Promise<readonly Elemento[]>;
  /** Las relaciones que rigen ahora (§12.5). */
  relaciones(proyectoId: string): Promise<readonly Relacion[]>;
}

/**
 * Escrituras del repositorio: solo las usa el guardián (ADR 0001). Los upserts (proyecto, ficha,
 * interesado) ignoran una secuencia anterior a la guardada, para que reproducir fuera de orden no
 * pise un dato nuevo con uno viejo.
 */
export interface EscrituraAlmacen extends LecturaAlmacen {
  /** Agrega una entrada al registro con un solo INSERT y la devuelve numerada (§5.5, §12.6-9). */
  agregarEntrada(entrada: EntradaNueva): Promise<Entrada>;
  guardarProyecto(proyecto: Proyecto, secuencia: number): Promise<void>;
  guardarFicha(proyectoId: string, ficha: Ficha, secuencia: number): Promise<void>;
  /** Un interesado por nombre normalizado y proyecto (§3.1): el último guardado manda. */
  guardarInteresado(proyectoId: string, interesado: Interesado, secuencia: number): Promise<void>;
  /**
   * Agrega una versión de un elemento (§12.2). Repetirla con los mismos datos no hace nada; con
   * otros datos es un error, porque una versión no cambia.
   */
  guardarVersion(proyectoId: string, elemento: Elemento, secuencia: number): Promise<void>;
  /** Registra una relación una sola vez (§12.5); si ya rige, no hace nada. */
  abrirRelacion(proyectoId: string, relacion: Relacion, secuencia: number): Promise<void>;
  /**
   * La relación deja de regir; su fila queda para la historia (§2-7). Solo cierra lo abierto por
   * una entrada anterior: así, reproducir una entrada que la cierra y la reabre deja una abierta.
   */
  cerrarRelacion(proyectoId: string, relacion: Relacion, secuencia: number): Promise<void>;
  /** Las proyecciones quedan al día hasta `secuencia`; no retrocede (ADR 0001). */
  marcarProyeccion(proyectoId: string, secuencia: number): Promise<void>;
}

const COLUMNAS_REGISTRO =
  'secuencia, entrada_id, fecha, rol, tipo, aprobacion, solicitud, decision, carga';

/** El almacén sobre el `storage` del agente (§12, ADR 0001). */
export function crearAlmacen(storage: AgentStorageService): EscrituraAlmacen {
  const filas = (sql: string, params: readonly SqlValue[]) => storage.query(sql, params);
  const primera = async (sql: string, params: readonly SqlValue[]) => (await filas(sql, params))[0];

  return {
    async entradas(proyectoId, desde = 0) {
      const r = await filas(
        `SELECT ${COLUMNAS_REGISTRO} FROM registro
          WHERE proyecto_id = ? AND secuencia > ? ORDER BY secuencia`,
        [proyectoId, desde],
      );
      return r.map((f) => aEntrada(proyectoId, f));
    },

    async ultimaSecuencia(proyectoId) {
      const f = await primera(
        'SELECT coalesce(max(secuencia), 0) AS s FROM registro WHERE proyecto_id = ?',
        [proyectoId],
      );
      return numero(f?.s ?? 0);
    },

    async proyeccionHasta(proyectoId) {
      const f = await primera('SELECT secuencia FROM proyeccion_hasta WHERE proyecto_id = ?', [
        proyectoId,
      ]);
      return f === undefined ? 0 : numero(f.secuencia);
    },

    async proyectos() {
      const r = await filas(
        'SELECT proyecto_id, nombre, creado FROM proyectos ORDER BY creado, proyecto_id',
        [],
      );
      return r.map(aProyecto);
    },

    async proyecto(proyectoId) {
      const f = await primera(
        'SELECT proyecto_id, nombre, creado FROM proyectos WHERE proyecto_id = ?',
        [proyectoId],
      );
      return f === undefined ? undefined : aProyecto(f);
    },

    async ficha(proyectoId) {
      const f = await primera(
        'SELECT datos, version, actualizado FROM ficha WHERE proyecto_id = ?',
        [proyectoId],
      );
      return f === undefined
        ? undefined
        : { datos: json(f.datos), version: numero(f.version), actualizado: texto(f.actualizado) };
    },

    async interesados(proyectoId) {
      const r = await filas('SELECT datos FROM interesados WHERE proyecto_id = ? ORDER BY clave', [
        proyectoId,
      ]);
      return r.map((f) => leerInteresado(f.datos));
    },

    async elemento(proyectoId, id) {
      const f = await primera(
        `SELECT datos FROM elementos WHERE proyecto_id = ? AND id = ?
          ORDER BY version DESC LIMIT 1`,
        [proyectoId, id],
      );
      return f === undefined ? undefined : leerElemento(f.datos);
    },

    async versiones(proyectoId, id) {
      const r = await filas(
        'SELECT datos FROM elementos WHERE proyecto_id = ? AND id = ? ORDER BY version',
        [proyectoId, id],
      );
      return r.map((f) => leerElemento(f.datos));
    },

    async elementos(proyectoId) {
      const r = await filas(
        `SELECT e.datos FROM elementos e
          WHERE e.proyecto_id = ?
            AND e.version = (SELECT max(v.version) FROM elementos v
                              WHERE v.proyecto_id = e.proyecto_id AND v.id = e.id)
          ORDER BY e.id`,
        [proyectoId],
      );
      return r.map((f) => leerElemento(f.datos));
    },

    async relaciones(proyectoId) {
      const r = await filas(
        `SELECT origen, tipo, destino FROM relaciones
          WHERE proyecto_id = ? AND hasta_secuencia IS NULL
          ORDER BY origen, tipo, destino`,
        [proyectoId],
      );
      return r.map((f) => ({
        origen: texto(f.origen),
        tipo: texto(f.tipo) as TipoRelacion,
        destino: texto(f.destino),
      }));
    },

    async agregarEntrada(e) {
      // Una sola sentencia: la secuencia se calcula en el mismo INSERT (ADR 0001).
      await storage.execute(
        `INSERT INTO registro (proyecto_id, ${COLUMNAS_REGISTRO})
         SELECT ?, coalesce(max(secuencia), 0) + 1, ?, ?, ?, ?, ?, ?, ?, ?
           FROM registro WHERE proyecto_id = ?`,
        [
          e.proyectoId,
          e.entradaId,
          e.fecha,
          e.rol,
          e.tipo,
          e.aprobacion === undefined ? null : JSON.stringify(e.aprobacion),
          e.solicitud ?? null,
          e.decision ?? null,
          JSON.stringify(e.carga),
          e.proyectoId,
        ],
      );
      const f = await primera(
        `SELECT ${COLUMNAS_REGISTRO} FROM registro WHERE proyecto_id = ? AND entrada_id = ?`,
        [e.proyectoId, e.entradaId],
      );
      if (f === undefined) throw new Error(`No quedó la entrada ${e.entradaId} en el registro.`);
      return aEntrada(e.proyectoId, f);
    },

    async guardarProyecto(p, secuencia) {
      await storage.execute(
        `INSERT INTO proyectos (proyecto_id, nombre, creado, secuencia) VALUES (?, ?, ?, ?)
         ON CONFLICT (proyecto_id) DO UPDATE
           SET nombre = excluded.nombre, secuencia = excluded.secuencia
         WHERE excluded.secuencia >= proyectos.secuencia`,
        [p.proyectoId, p.nombre, p.creado, secuencia],
      );
    },

    async guardarFicha(proyectoId, ficha, secuencia) {
      await storage.execute(
        `INSERT INTO ficha (proyecto_id, datos, version, actualizado, secuencia)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (proyecto_id) DO UPDATE
           SET datos = excluded.datos, version = excluded.version,
               actualizado = excluded.actualizado, secuencia = excluded.secuencia
         WHERE excluded.secuencia >= ficha.secuencia`,
        [proyectoId, JSON.stringify(ficha.datos), ficha.version, ficha.actualizado, secuencia],
      );
    },

    async guardarInteresado(proyectoId, interesado, secuencia) {
      await storage.execute(
        `INSERT INTO interesados (proyecto_id, clave, datos, secuencia) VALUES (?, ?, ?, ?)
         ON CONFLICT (proyecto_id, clave) DO UPDATE
           SET datos = excluded.datos, secuencia = excluded.secuencia
         WHERE excluded.secuencia >= interesados.secuencia`,
        [proyectoId, normalizarNombre(interesado.nombre), JSON.stringify(interesado), secuencia],
      );
    },

    async guardarVersion(proyectoId, elemento, secuencia) {
      // Se compara el JSON tal cual: al reproducir el registro, la carga trae las claves en el mismo
      // orden. Si el guardián arma la misma versión con otro orden, cuenta como datos distintos.
      const datos = JSON.stringify(elemento);
      const r = await storage.execute(
        `INSERT INTO elementos (proyecto_id, id, version, tipo, estado, datos, secuencia)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (proyecto_id, id, version) DO NOTHING`,
        [
          proyectoId,
          elemento.id,
          elemento.version,
          elemento.tipo,
          elemento.estado,
          datos,
          secuencia,
        ],
      );
      if (r.changes > 0) return;
      const f = await primera(
        'SELECT datos FROM elementos WHERE proyecto_id = ? AND id = ? AND version = ?',
        [proyectoId, elemento.id, elemento.version],
      );
      if (f?.datos !== datos)
        throw new Error(
          `La versión ${String(elemento.version)} de ${elemento.id} ya existe con otros datos: ` +
            'una versión no cambia.',
        );
    },

    async abrirRelacion(proyectoId, r, secuencia) {
      // No se abre si ya rige, ni si esa misma secuencia ya la abrió (reproducir es idempotente).
      await storage.execute(
        `INSERT INTO relaciones (proyecto_id, origen, tipo, destino, desde_secuencia)
         SELECT ?, ?, ?, ?, ?
          WHERE NOT EXISTS (
            SELECT 1 FROM relaciones
             WHERE proyecto_id = ? AND origen = ? AND tipo = ? AND destino = ?
               AND (hasta_secuencia IS NULL OR desde_secuencia = ?))`,
        [
          proyectoId,
          r.origen,
          r.tipo,
          r.destino,
          secuencia,
          proyectoId,
          r.origen,
          r.tipo,
          r.destino,
          secuencia,
        ],
      );
    },

    async cerrarRelacion(proyectoId, r, secuencia) {
      await storage.execute(
        `UPDATE relaciones SET hasta_secuencia = ?
          WHERE proyecto_id = ? AND origen = ? AND tipo = ? AND destino = ?
            AND hasta_secuencia IS NULL AND desde_secuencia < ?`,
        [secuencia, proyectoId, r.origen, r.tipo, r.destino, secuencia],
      );
    },

    async marcarProyeccion(proyectoId, secuencia) {
      await storage.execute(
        `INSERT INTO proyeccion_hasta (proyecto_id, secuencia) VALUES (?, ?)
         ON CONFLICT (proyecto_id) DO UPDATE SET secuencia = excluded.secuencia`,
        [proyectoId, secuencia],
      );
    },
  };
}

function aEntrada(proyectoId: string, f: SqlRow): Entrada {
  return {
    proyectoId,
    secuencia: numero(f.secuencia),
    entradaId: texto(f.entrada_id),
    fecha: texto(f.fecha),
    rol: texto(f.rol),
    tipo: texto(f.tipo),
    ...(f.aprobacion === null ? {} : { aprobacion: json(f.aprobacion) }),
    ...(f.solicitud === null ? {} : { solicitud: texto(f.solicitud) }),
    ...(f.decision === null ? {} : { decision: texto(f.decision) }),
    carga: json(f.carga),
  };
}

function aProyecto(f: SqlRow): Proyecto {
  return { proyectoId: texto(f.proyecto_id), nombre: texto(f.nombre), creado: texto(f.creado) };
}

function texto(v: SqlValue | undefined): string {
  if (typeof v !== 'string') throw new Error('Se esperaba un texto en la base.');
  return v;
}

function numero(v: SqlValue | undefined): number {
  if (typeof v !== 'number') throw new Error('Se esperaba un número en la base.');
  return v;
}

function json(v: SqlValue | undefined): Json {
  return JSON.parse(texto(v)) as Json;
}

// Lo que guardó el almacén vuelve con la forma con que se guardó: lo validó el guardián.
const leerElemento = (v: SqlValue | undefined) => JSON.parse(texto(v)) as Elemento;
const leerInteresado = (v: SqlValue | undefined) => JSON.parse(texto(v)) as Interesado;
