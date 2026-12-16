/**
 * Registro de actividad (§5.5, §12.6-9, ADR 0001, ADR 0006): la única capa que escribe en el
 * repositorio. La usa solo el guardián, después de validar.
 *
 * Cada lote aceptado es una entrada del registro, escrita con un solo INSERT, con qué rol lo
 * propuso, qué aprobó el usuario, cuándo y por qué solicitudes de cambio o decisiones. Después se
 * proyecta con su secuencia. El registro solo crece: no hay forma de editar ni borrar una entrada.
 */
import type { AgentStorageService } from '@suite/contract';

import type { Elemento } from '../../shared/dominio/elementos.js';
import type { Instante } from '../../shared/dominio/instante.js';
import { USUARIO, type Interesado } from '../../shared/dominio/personas.js';
import type { RolInterno } from '../../shared/dominio/roles.js';
import type { Identificadores, Reloj } from '../dominio/reloj.js';
import type { Relacion } from '../dominio/relaciones.js';
import {
  crearAlmacen,
  type Entrada,
  type EscrituraAlmacen,
  type Ficha,
  type Json,
  type LecturaAlmacen,
  type Proyecto,
} from './almacen.js';
import type { AprobacionHumana, VersionAprobada } from './aprobacion.js';

/** Una operación de la carga de una entrada: lo que se proyecta (ADR 0001). */
export type Operacion =
  | { readonly op: 'version'; readonly elemento: Elemento }
  | { readonly op: 'abrir' | 'cerrar'; readonly relacion: Relacion }
  | { readonly op: 'interesado'; readonly interesado: Interesado }
  | { readonly op: 'ficha'; readonly ficha: Ficha }
  | { readonly op: 'proyecto'; readonly proyecto: Proyecto };

/**
 * Qué clase de cambio es la entrada. Se calcula de las operaciones y la aprobación, en este orden
 * (ADR 0006).
 */
export const TIPOS_ENTRADA = [
  'proyecto',
  'aplicacion-sc',
  'aprobacion',
  'ficha',
  'interesados',
  'elementos',
] as const;
export type TipoEntrada = (typeof TIPOS_ENTRADA)[number];

/** La aprobación tal como queda en el registro: quién, cuándo y qué decidió (§5.5, §18.3). */
export interface AprobacionRegistrada {
  /** Siempre el usuario (ADR 0002). */
  readonly por: string;
  readonly fecha: Instante;
  readonly elementos: readonly VersionAprobada[];
}

/** Por qué se hizo el cambio: todas las SC y decisiones que el lote toca (ADR 0006). */
export interface Motivo {
  /** SC que el lote aprueba, aprueba en parte, rechaza o aplica. */
  readonly solicitudes: readonly string[];
  /** DEC que el lote crea o confirma. */
  readonly decisiones: readonly string[];
}

/** Una entrada del registro de actividad (§5.5). */
export interface EntradaActividad {
  readonly proyectoId: string;
  readonly secuencia: number;
  readonly entradaId: string;
  readonly fecha: Instante;
  readonly rol: RolInterno;
  readonly tipo: TipoEntrada;
  readonly aprobacion?: AprobacionRegistrada;
  /** La primera de `motivo.solicitudes`, para filtrar. */
  readonly solicitud?: string;
  /** La primera de `motivo.decisiones`, para filtrar. */
  readonly decision?: string;
  readonly carga: { readonly operaciones: readonly Operacion[]; readonly motivo: Motivo };
}

/** Un lote ya validado por el guardián. */
export interface LoteValidado {
  readonly proyectoId: string;
  readonly rol: RolInterno;
  readonly operaciones: readonly Operacion[];
  readonly aprobacion?: AprobacionHumana;
  /**
   * El instante con que el guardián armó las versiones (`actualizado`), para que la entrada lleve
   * el mismo. Sin él, se toma del reloj.
   */
  readonly fecha?: Instante;
}

/** Lectura del registro: solo consulta (§5.5). */
export interface LecturaActividad {
  /** Entradas con secuencia mayor que `desde`, en orden. */
  entradas(proyectoId: string, desde?: number): Promise<readonly EntradaActividad[]>;
  ultimaSecuencia(proyectoId: string): Promise<number>;
}

export interface Actividad {
  /** Proyecta lo que el registro tiene y las proyecciones todavía no (ADR 0001). */
  ponerAlDia(proyectoId: string): Promise<void>;
  /** Escribe la entrada del lote con un solo INSERT y la proyecta (§5.5, §12.6-9). */
  registrar(lote: LoteValidado): Promise<EntradaActividad>;
  /** El registro, solo para leer. */
  readonly registro: LecturaActividad;
  /** El repositorio, solo para leer. */
  readonly lectura: LecturaAlmacen;
}

export interface DependenciasActividad {
  readonly storage: AgentStorageService;
  readonly reloj: Reloj;
  readonly ids: Identificadores;
}

const SC_MOTIVO = ['aprobada', 'aprobada-parcialmente', 'rechazada', 'aplicada'] as const;

/** Orden por código de caracteres, igual en cualquier máquina (ADR 0001). */
const comparar = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Copia con las claves ordenadas en todos los niveles: el mismo dato da el mismo JSON. */
function ordenar(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(ordenar);
  if (typeof v === 'object' && v !== null)
    return Object.fromEntries(
      Object.keys(v)
        .sort(comparar)
        .map((k) => [k, ordenar((v as Readonly<Record<string, unknown>>)[k])]),
    );
  return v;
}

const aJson = (v: unknown): Json => ordenar(v) as Json;

/** Lo que el lote cambia de cada elemento: su versión anterior (si había) y la última del lote. */
function cambiosPorElemento(
  operaciones: readonly Operacion[],
  anteriores: ReadonlyMap<string, Elemento>,
): { readonly antes: Elemento | undefined; readonly despues: Elemento }[] {
  const ultima = new Map<string, Elemento>();
  for (const o of operaciones) if (o.op === 'version') ultima.set(o.elemento.id, o.elemento);
  return [...ultima.values()].map((despues) => ({ antes: anteriores.get(despues.id), despues }));
}

/** Por qué se hizo el cambio (§5.5, ADR 0006). */
function motivoDe(cambios: ReturnType<typeof cambiosPorElemento>): Motivo {
  const solicitudes = cambios
    .filter(
      ({ antes, despues }) =>
        despues.tipo === 'SC' &&
        (SC_MOTIVO as readonly string[]).includes(despues.estadoSolicitud) &&
        (antes?.tipo !== 'SC' || antes.estadoSolicitud !== despues.estadoSolicitud) &&
        antes !== undefined,
    )
    .map(({ despues }) => despues.id);
  const decisiones = cambios
    .filter(
      ({ antes, despues }) =>
        despues.tipo === 'DEC' &&
        (antes === undefined || (despues.estado === 'confirmado' && antes.estado !== 'confirmado')),
    )
    .map(({ despues }) => despues.id);
  return {
    solicitudes: [...new Set(solicitudes)].sort(comparar),
    decisiones: [...new Set(decisiones)].sort(comparar),
  };
}

/** Qué clase de cambio es la entrada, en el orden del ADR 0006. */
function tipoDe(
  operaciones: readonly Operacion[],
  cambios: ReturnType<typeof cambiosPorElemento>,
  conAprobacion: boolean,
): TipoEntrada {
  if (operaciones.some((o) => o.op === 'proyecto')) return 'proyecto';
  const aplica = cambios.some(
    ({ antes, despues }) =>
      despues.tipo === 'SC' &&
      despues.estadoSolicitud === 'aplicada' &&
      antes?.tipo === 'SC' &&
      antes.estadoSolicitud !== 'aplicada',
  );
  if (aplica) return 'aplicacion-sc';
  if (conAprobacion) return 'aprobacion';
  if (operaciones.length > 0 && operaciones.every((o) => o.op === 'ficha')) return 'ficha';
  if (operaciones.length > 0 && operaciones.every((o) => o.op === 'interesado'))
    return 'interesados';
  return 'elementos';
}

/** La entrada del almacén leída con sus tipos (la escribió esta capa). */
function aActividad(e: Entrada): EntradaActividad {
  return e as unknown as EntradaActividad;
}

/** Aplica a las proyecciones las operaciones de una entrada, con su secuencia (ADR 0001). */
async function proyectar(almacen: EscrituraAlmacen, entrada: EntradaActividad): Promise<void> {
  const p = entrada.proyectoId;
  const s = entrada.secuencia;
  for (const o of entrada.carga.operaciones) {
    switch (o.op) {
      case 'version':
        await almacen.guardarVersion(p, o.elemento, s);
        break;
      case 'abrir':
        await almacen.abrirRelacion(p, o.relacion, s);
        break;
      case 'cerrar':
        await almacen.cerrarRelacion(p, o.relacion, s);
        break;
      case 'interesado':
        await almacen.guardarInteresado(p, o.interesado, s);
        break;
      case 'ficha':
        await almacen.guardarFicha(p, o.ficha, s);
        break;
      case 'proyecto':
        await almacen.guardarProyecto(o.proyecto, s);
        break;
    }
  }
  await almacen.marcarProyeccion(p, s);
}

/** El registro de actividad sobre el `storage` del agente (§5.5). */
export function crearActividad(dependencias: DependenciasActividad): Actividad {
  const almacen = crearAlmacen(dependencias.storage);
  const { reloj, ids } = dependencias;

  const registro: LecturaActividad = {
    entradas: async (p, desde) => (await almacen.entradas(p, desde)).map(aActividad),
    ultimaSecuencia: (p) => almacen.ultimaSecuencia(p),
  };

  const lectura: LecturaAlmacen = {
    entradas: (p, desde) => almacen.entradas(p, desde),
    ultimaSecuencia: (p) => almacen.ultimaSecuencia(p),
    proyeccionHasta: (p) => almacen.proyeccionHasta(p),
    proyectos: () => almacen.proyectos(),
    proyecto: (p) => almacen.proyecto(p),
    ficha: (p) => almacen.ficha(p),
    interesados: (p) => almacen.interesados(p),
    elemento: (p, id) => almacen.elemento(p, id),
    versiones: (p, id) => almacen.versiones(p, id),
    elementos: (p) => almacen.elementos(p),
    relaciones: (p) => almacen.relaciones(p),
  };

  async function ponerAlDia(proyectoId: string): Promise<void> {
    const desde = await almacen.proyeccionHasta(proyectoId);
    for (const e of await almacen.entradas(proyectoId, desde))
      await proyectar(almacen, aActividad(e));
  }

  return {
    ponerAlDia,
    registro,
    lectura,
    async registrar(lote) {
      const { proyectoId, rol, operaciones, aprobacion } = lote;
      // Las versiones anteriores salen del repositorio al día: el guardián lo puso al día antes.
      const anteriores = new Map<string, Elemento>();
      for (const o of operaciones) {
        if (o.op !== 'version' || anteriores.has(o.elemento.id)) continue;
        const antes = await almacen.elemento(proyectoId, o.elemento.id);
        if (antes !== undefined) anteriores.set(o.elemento.id, antes);
      }
      const cambios = cambiosPorElemento(operaciones, anteriores);
      const motivo = motivoDe(cambios);
      const [solicitud] = motivo.solicitudes;
      const [decision] = motivo.decisiones;
      const registrada: AprobacionRegistrada | undefined =
        aprobacion === undefined
          ? undefined
          : { por: USUARIO.id, fecha: aprobacion.fecha, elementos: aprobacion.elementos };
      const entrada = aActividad(
        await almacen.agregarEntrada({
          proyectoId,
          entradaId: ids.nuevo(),
          fecha: lote.fecha ?? reloj.ahora(),
          rol,
          tipo: tipoDe(operaciones, cambios, aprobacion !== undefined),
          ...(registrada === undefined ? {} : { aprobacion: aJson(registrada) }),
          ...(solicitud === undefined ? {} : { solicitud }),
          ...(decision === undefined ? {} : { decision }),
          carga: aJson({ operaciones, motivo }),
        }),
      );
      await proyectar(almacen, entrada);
      return entrada;
    },
  };
}
