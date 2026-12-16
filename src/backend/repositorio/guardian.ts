/**
 * Guardián del repositorio (§5.2, §12.6, ADR 0001, ADR 0005): el único camino de escritura.
 * Código determinista, sin modelo.
 *
 * `aplicar` recibe un lote de propuestas de un solo rol interno y, opcionalmente, la aprobación del
 * usuario. Pone al día las proyecciones, arma el estado que resultaría, lo valida contra las 9
 * reglas de §12.6 y la tabla de permisos de §5.2 y, si todo está bien, escribe una sola entrada del
 * registro con todas las operaciones y las proyecta. Si algo falla, no escribe nada y devuelve
 * todos los rechazos, cada uno con su regla y su rol (R-6).
 */
import type { AgentStorageService } from '@suite/contract';

import {
  PREFIJOS,
  TIPOS,
  atributosPropios,
  referenciasDe,
  validarElemento,
  type Elemento,
  type ElementoDe,
  type Prefijo,
  type RolProponente,
} from '../../shared/dominio/elementos.js';
import { ESTADOS, ESTADOS_FINALES, type Estado } from '../../shared/dominio/estados.js';
import { esReferencia, type ErrorDeForma } from '../../shared/dominio/esquema.js';
import {
  USUARIO,
  normalizarNombre,
  validarInteresado,
  validarInteresados,
  type Interesado,
} from '../../shared/dominio/personas.js';
import { validarTransicion, type Causante } from '../dominio/estados.js';
import {
  agregarRelacion,
  relacionesDeAtributos,
  unirRelaciones,
  type Relacion,
} from '../dominio/relaciones.js';
import type { Identificadores, Reloj } from '../dominio/reloj.js';
import { revisarReemplazos, revisarVigencias } from '../dominio/versiones.js';
import { NOMBRES_ROL, esRolInterno, type RolInterno } from '../../shared/dominio/roles.js';
import { crearActividad, type EntradaActividad, type Operacion } from './actividad.js';
import type { Json, LecturaAlmacen } from './almacen.js';
import type { AprobacionHumana, VersionAprobada } from './aprobacion.js';

export type { RolInterno };

/** Un elemento nuevo. El guardián le asigna el identificador (ADR 0005). */
export interface PropuestaElementoNuevo {
  readonly tipo: 'elemento-nuevo';
  readonly rol: RolInterno;
  /** Clave local (`#…`) con la que lo citan las demás propuestas del lote. */
  readonly clave: string;
  readonly prefijo: Prefijo;
  /** Solo si respeta una numeración existente (modo D, importación) y nunca se usó. */
  readonly idPropuesto?: string;
  /** Los atributos del elemento, sin los que fija el guardián. */
  readonly datos: Readonly<Record<string, unknown>>;
}

/** Un cambio sobre un elemento existente: contenido, estado o ambos. */
export interface PropuestaCambio {
  readonly tipo: 'elemento-cambio';
  readonly rol: RolInterno;
  readonly id: string;
  /** La versión que leyó quien propone; si ya no es la actual, se rechaza. */
  readonly version: number;
  /** Atributos que cambian; `null` quita un atributo opcional. */
  readonly cambios: Readonly<Record<string, unknown>>;
  /** Obligatorio al rechazar un elemento (§12.4). */
  readonly motivo?: string;
}

/** Una relación registrada (§12.5); las de los atributos salen de los elementos. */
export interface PropuestaRelacion {
  readonly tipo: 'relacion-abrir' | 'relacion-cerrar';
  readonly rol: RolInterno;
  /** Origen y destino pueden ser claves locales de elementos nuevos del lote. */
  readonly relacion: Relacion;
}

export interface PropuestaInteresado {
  readonly tipo: 'interesado-registrar' | 'interesado-actualizar';
  readonly rol: RolInterno;
  readonly interesado: Interesado;
}

/** Corrige un nombre mal escrito: la fila vieja queda con `corregidoA` (ADR 0005). */
export interface PropuestaCorreccionInteresado {
  readonly tipo: 'interesado-corregir';
  readonly rol: RolInterno;
  readonly nombre: string;
  readonly corregidoA: string;
}

/** La ficha del proyecto (§26.1); su contenido lo valida E04-T01. */
export interface PropuestaFicha {
  readonly tipo: 'ficha';
  readonly rol: RolInterno;
  /** La versión de la ficha que leyó; 0 si todavía no hay. */
  readonly version: number;
  readonly datos: Readonly<Record<string, Json>>;
}

export interface PropuestaProyecto {
  readonly tipo: 'proyecto';
  readonly rol: RolInterno;
  readonly nombre: string;
}

/**
 * Corrige un identificador mal asignado (§12.7 R-3, ADR 0007): no se renombra ni se reutiliza. El
 * guardián copia el contenido a un elemento nuevo con el identificador correcto y deja el anterior
 * obsoleto, sustituido por el nuevo, en una sola entrada. Lo transmite el orquestador: con la
 * aprobación del usuario si el anterior no está confirmado, o con una SC aprobada que se aplica en
 * el mismo lote si lo está.
 */
export interface PropuestaCorreccionId {
  readonly tipo: 'elemento-corregir-id';
  readonly rol: RolInterno;
  /** El identificador mal asignado. */
  readonly id: string;
  readonly version: number;
  /** Clave local del elemento correcto. */
  readonly clave: string;
  /** El tipo correcto (puede ser el mismo). */
  readonly prefijo: Prefijo;
  /** Un número concreto que nunca se usó; si no, el siguiente libre. */
  readonly idPropuesto?: string;
  /** Ajustes al contenido copiado (otro tipo pide otros atributos); `null` quita uno. */
  readonly cambios?: Readonly<Record<string, unknown>>;
  /** SC aprobada que autoriza tocar un confirmado. */
  readonly solicitud?: string;
  readonly motivo: string;
}

export type Propuesta =
  | PropuestaElementoNuevo
  | PropuestaCorreccionId
  | PropuestaCambio
  | PropuestaRelacion
  | PropuestaInteresado
  | PropuestaCorreccionInteresado
  | PropuestaFicha
  | PropuestaProyecto;

/** Qué regla se incumplió (R-6). */
export type ReglaIncumplida =
  /** Una de las 9 reglas de integridad (§12.6). */
  | { readonly tipo: 'integridad'; readonly numero: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 }
  /** La tabla de permisos por rol (§5.2). */
  | { readonly tipo: 'permiso' }
  /** Una transición de estado que §12.4 no permite. */
  | { readonly tipo: 'transicion' }
  /** La aprobación del usuario no cubre la versión actual (§18.3). */
  | { readonly tipo: 'aprobacion' }
  /** Quien propone leyó una versión que ya no es la actual. */
  | { readonly tipo: 'version' }
  /** La propuesta está mal armada (lote vacío, varios roles, tipo desconocido…). */
  | { readonly tipo: 'forma' };

export interface Rechazo {
  readonly regla: ReglaIncumplida;
  /** El rol que propuso; ausente si el lote trae un rol que no existe. */
  readonly rol?: RolInterno;
  /** Índice de la propuesta en el lote; ausente si el problema es del lote o de la aprobación. */
  readonly propuesta?: number;
  /** Identificador o clave local del elemento afectado. */
  readonly elemento?: string;
  readonly motivo: string;
  readonly errores?: readonly ErrorDeForma[];
}

export type ResultadoAplicar =
  | {
      readonly ok: true;
      readonly entrada: EntradaActividad;
      /** Clave local → identificador asignado. */
      readonly ids: Readonly<Record<string, string>>;
      /** Las versiones escritas, en el orden del lote. */
      readonly elementos: readonly Elemento[];
    }
  | { readonly ok: false; readonly rechazos: readonly Rechazo[] };

export interface Guardian {
  /**
   * Valida el lote contra §12.6 y §5.2 y, si lo acepta, lo escribe en una sola entrada del
   * registro y pone al día las proyecciones (§12.6-9). Si rechaza algo, no escribe nada (R-6).
   */
  aplicar(
    proyectoId: string,
    propuestas: readonly Propuesta[],
    aprobacion?: AprobacionHumana,
  ): Promise<ResultadoAplicar>;
  /** Lectura del repositorio para el resto del backend. */
  readonly lectura: LecturaAlmacen;
}

export interface DependenciasGuardian {
  readonly storage: AgentStorageService;
  readonly reloj: Reloj;
  readonly ids: Identificadores;
}

// ---------------------------------------------------------------------------------------------
// Vocabularios

/** Cómo se nombra cada rol en un rechazo (R-6). */
const NOMBRE_ROL = NOMBRES_ROL;

/** Las 9 reglas de integridad (§12.6), tal como las enuncia la especificación. */
const REGLAS_INTEGRIDAD: Readonly<Record<1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9, string>> = {
  1: 'ningún identificador se reutiliza',
  2: 'todo elemento tiene sus atributos obligatorios completos',
  3: 'toda relación apunta a elementos que existen',
  4: 'ningún rol interno puede dejar un elemento como confirmado',
  5: 'un elemento confirmado solo cambia con una solicitud de cambio aprobada',
  6: 'nada se borra: lo eliminado pasa a obsoleto',
  7: 'los requisitos referencian reglas; una regla escrita dentro de un requisito se rechaza',
  8: 'dos versiones de una misma regla no pueden estar vigentes en las mismas fechas',
  9: 'cada cambio queda en el registro de actividad',
};

/** Atributos que fija el guardián (ADR 0005). */
const DEL_GUARDIAN = ['id', 'tipo', 'version', 'creado', 'actualizado', 'propuestoPor'] as const;
/** Atributos de confirmación: solo los pone el guardián, con la aprobación del usuario (§12.6-4). */
const DE_CONFIRMACION = ['confirmadoPor', 'fechaConfirmacion'] as const;
/** Lo que no cuenta como contenido para §12.4 (ADR 0005). */
const NO_CONTENIDO = new Set<string>([
  ...DEL_GUARDIAN,
  ...DE_CONFIRMACION,
  'estado',
  'modificadoPor',
  // ADR 0007: acompañan el paso a obsoleto o rechazado, no son contenido
  'sustituidoPor',
  'motivoEstado',
]);

/**
 * Lo que no pasa del identificador mal asignado al correcto (R-3, ADR 0007): lo que fija el
 * guardián, la certeza y los enlaces de versión. `reemplaza` no se copia porque dos reglas que
 * reemplazan a la misma serían un problema de §12.6-8.
 */
const NO_SE_COPIAN = new Set<string>([
  ...DEL_GUARDIAN,
  ...DE_CONFIRMACION,
  'estado',
  'modificadoPor',
  'reemplaza',
  'reemplazadoPor',
  'sustituidoPor',
  'motivoEstado',
]);

const REQUISITOS: readonly Prefijo[] = ['RF', 'RNF'];
const SC_DECIDIDA = ['aprobada', 'aprobada-parcialmente', 'rechazada'] as const;
const SC_APROBADA = ['aprobada', 'aprobada-parcialmente'] as const;
const SC_SIN_DECIDIR = ['recibida', 'analizada', 'propuesta'] as const;

/** Qué tipos de elemento puede proponer cada rol (§5.2, ADR 0005). */
function puedeProponerTipo(rol: RolInterno, prefijo: Prefijo): boolean {
  switch (rol) {
    case 'orquestador':
      return prefijo === 'PA';
    case 'entrevistador':
    case 'analista-fuentes':
      return prefijo !== 'HAL' && prefijo !== 'SC';
    case 'analista-impacto':
      return prefijo === 'SC';
    case 'revisor-calidad':
      return prefijo === 'HAL';
    case 'modelador':
    case 'redactor':
      return false;
  }
}

/** Quién registra relaciones (§5.2, ADR 0005): los roles que proponen elementos. */
const PROPONEN_RELACIONES: readonly RolInterno[] = [
  'entrevistador',
  'analista-fuentes',
  'analista-impacto',
];

// ---------------------------------------------------------------------------------------------
// Utilidades puras

type Datos = Readonly<Record<string, unknown>>;

const esObjeto = (v: unknown): v is Datos =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const esPrefijo = (v: unknown): v is Prefijo =>
  typeof v === 'string' && (PREFIJOS as readonly string[]).includes(v);

const esEstado = (v: unknown): v is Estado =>
  typeof v === 'string' && (ESTADOS as readonly string[]).includes(v);

/** Orden por código de caracteres, igual en cualquier máquina (ADR 0001). */
const comparar = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Copia con las claves ordenadas en todos los niveles: el mismo dato da el mismo JSON. */
function ordenar(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(ordenar);
  if (esObjeto(v))
    return Object.fromEntries(
      Object.keys(v)
        .sort(comparar)
        .map((k) => [k, ordenar(v[k])]),
    );
  return v;
}

/**
 * Reemplaza en todos los niveles los textos que son claves locales por su identificador. Alcanza
 * también a un texto libre que sea exactamente una clave (`#rf`), cosa que no pasa con un título o
 * una descripción reales; a cambio, no depende de saber qué atributos son referencias.
 */
function resolverClaves(v: unknown, ids: ReadonlyMap<string, string>): unknown {
  if (typeof v === 'string') return ids.get(v) ?? v;
  if (Array.isArray(v)) return v.map((x) => resolverClaves(x, ids));
  if (esObjeto(v))
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, resolverClaves(x, ids)]));
  return v;
}

const aJson = (v: unknown): Json => ordenar(v) as Json;
const igual = (a: unknown, b: unknown) => JSON.stringify(ordenar(a)) === JSON.stringify(ordenar(b));

function numeroDe(id: string): number {
  const n = /-(\d+)$/.exec(id)?.[1];
  return n === undefined ? 0 : Number(n);
}

/** `true` si el contenido (§12.4) de `a` y `b` es distinto. */
function cambiaContenido(a: Datos, b: Datos): boolean {
  const claves = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of claves) if (!NO_CONTENIDO.has(k) && !igual(a[k], b[k])) return true;
  return false;
}

// ---------------------------------------------------------------------------------------------
// El guardián

/**
 * El guardián sobre el `storage` del agente (§12.6, ADR 0001). Valida; la escritura la hace el
 * registro de actividad (`actividad.ts`), que deja la entrada y proyecta (§5.5, ADR 0006).
 */
export function crearGuardian(dependencias: DependenciasGuardian): Guardian {
  const actividad = crearActividad(dependencias);
  const { reloj } = dependencias;
  const { lectura } = actividad;

  return {
    lectura,
    async aplicar(proyectoId, propuestas, aprobacion) {
      await actividad.ponerAlDia(proyectoId);
      const ahora = reloj.ahora();
      const resultado = await validar(lectura, proyectoId, propuestas, ahora, aprobacion);
      if (!resultado.ok) return resultado;
      const { operaciones, rol } = resultado;
      const entrada = await actividad.registrar({
        proyectoId,
        rol,
        operaciones,
        fecha: ahora,
        ...(aprobacion === undefined ? {} : { aprobacion }),
      });
      return {
        ok: true,
        entrada,
        ids: resultado.ids,
        elementos: operaciones.flatMap((o) => (o.op === 'version' ? [o.elemento] : [])),
      };
    },
  };
}

type Validacion =
  | {
      readonly ok: true;
      readonly rol: RolInterno;
      readonly operaciones: readonly Operacion[];
      readonly ids: Readonly<Record<string, string>>;
    }
  | { readonly ok: false; readonly rechazos: readonly Rechazo[] };

/** Un cambio de elemento aceptado en la primera pasada, para las revisiones del estado final. */
interface Tocado {
  readonly propuesta: number;
  readonly despues: Elemento;
  readonly viaSc?: string;
}

/**
 * Valida el lote sobre el estado actual sin escribir nada (§12.6, §5.2). Devuelve las operaciones
 * a registrar o todos los rechazos.
 */
async function validar(
  almacen: LecturaAlmacen,
  proyectoId: string,
  propuestas: readonly Propuesta[],
  ahora: string,
  aprobacion: AprobacionHumana | undefined,
): Promise<Validacion> {
  const primera = propuestas[0];
  // Un rol desconocido no se atribuye a otro: el rechazo va sin rol (R-6).
  const rolDelLote = esRolInterno(primera?.rol) ? primera.rol : undefined;
  const rechazos: Rechazo[] = [];
  const rechazar = (
    regla: ReglaIncumplida,
    motivo: string,
    extra: { propuesta?: number; elemento?: string; errores?: readonly ErrorDeForma[] } = {},
  ) => {
    rechazos.push({
      regla,
      ...(rolDelLote === undefined ? {} : { rol: rolDelLote }),
      motivo,
      ...extra,
    });
  };

  // El lote
  if (primera === undefined) {
    rechazar({ tipo: 'forma' }, 'El lote está vacío: no hay nada que aplicar.');
    return { ok: false, rechazos };
  }
  if (rolDelLote === undefined || !propuestas.every((p) => p.rol === rolDelLote)) {
    rechazar(
      { tipo: 'forma' },
      'Un lote trae las propuestas de un solo rol interno; este mezcla roles o trae uno desconocido.',
    );
    return { ok: false, rechazos };
  }
  const rol = rolDelLote;

  // El estado actual
  const repo = new Map((await almacen.elementos(proyectoId)).map((e) => [e.id, e]));
  const abiertas = await almacen.relaciones(proyectoId);
  const interesados = [...(await almacen.interesados(proyectoId))];
  const ficha = await almacen.ficha(proyectoId);
  const proyecto = await almacen.proyecto(proyectoId);

  // La aprobación, si la hay, es de este proyecto y cubre versiones que siguen siendo las actuales
  // (§18.3). Los identificadores se numeran por proyecto: RF-001 existe en todos.
  const aprobadas = new Map<string, VersionAprobada>();
  if (aprobacion !== undefined && aprobacion.proyectoId !== proyectoId) {
    rechazar(
      { tipo: 'aprobacion' },
      `La aprobación es del proyecto ${aprobacion.proyectoId}, no de ${proyectoId}.`,
    );
    return { ok: false, rechazos };
  }
  for (const v of aprobacion?.elementos ?? []) {
    const actual = repo.get(v.id);
    if (actual?.version !== v.version) {
      rechazar(
        { tipo: 'aprobacion' },
        actual === undefined
          ? `La aprobación cita ${v.id}, que no existe.`
          : `La aprobación es sobre la versión ${String(v.version)} de ${v.id}, y la actual es la ${String(actual.version)}: hay que volver a pedirla.`,
        { elemento: v.id },
      );
    } else aprobadas.set(v.id, v);
  }

  // Primera pasada: identificadores de los elementos nuevos (§12.6-1, ADR 0005)
  const asignados = new Map<string, string>();
  const usados = new Set(repo.keys());
  const siguiente = new Map<Prefijo, number>();
  for (const id of repo.keys()) {
    const prefijo = id.split('-')[0];
    if (esPrefijo(prefijo))
      siguiente.set(prefijo, Math.max(siguiente.get(prefijo) ?? 0, numeroDe(id)));
  }
  const errorDeClave = new Map<number, string>();
  propuestas.forEach((p, i) => {
    if (p.tipo !== 'elemento-nuevo' && p.tipo !== 'elemento-corregir-id') return;
    if (!esPrefijo(p.prefijo)) {
      errorDeClave.set(i, `"${String(p.prefijo)}" no es un tipo de elemento (§12.1).`);
      return;
    }
    if (typeof p.clave !== 'string' || !/^#\S+$/.test(p.clave)) {
      errorDeClave.set(i, `La clave local "${p.clave}" debe empezar con # (ADR 0005).`);
      return;
    }
    if (asignados.has(p.clave)) {
      errorDeClave.set(i, `La clave local ${p.clave} se repite en el lote.`);
      return;
    }
    let id: string;
    if (p.idPropuesto !== undefined) {
      if (!esReferencia(p.idPropuesto, [p.prefijo])) {
        errorDeClave.set(
          i,
          `El identificador propuesto ${p.idPropuesto} no es de tipo ${p.prefijo} (${p.prefijo}-NNN).`,
        );
        return;
      }
      if (usados.has(p.idPropuesto)) {
        errorDeClave.set(i, '');
        return;
      }
      id = p.idPropuesto;
    } else {
      id = `${p.prefijo}-${String((siguiente.get(p.prefijo) ?? 0) + 1).padStart(3, '0')}`;
    }
    usados.add(id);
    siguiente.set(p.prefijo, Math.max(siguiente.get(p.prefijo) ?? 0, numeroDe(id)));
    asignados.set(p.clave, id);
  });

  // Segunda pasada: cada propuesta sobre el estado que va quedando
  const estado = new Map(repo);
  const tocados: Tocado[] = [];
  const operaciones: Operacion[] = [];
  const abiertasEnLote: Relacion[] = [];
  const cerradasEnLote: { relacion: Relacion; propuesta: number }[] = [];
  let interesadosFinal = interesados;
  let fichaFinal = ficha;

  for (const [i, p] of propuestas.entries()) {
    const de = { propuesta: i };
    switch (p.tipo) {
      case 'elemento-nuevo': {
        const error = errorDeClave.get(i);
        if (error !== undefined) {
          if (error === '')
            rechazar(
              { tipo: 'integridad', numero: 1 },
              `El identificador ${String(p.idPropuesto)} ya se usó: un identificador no se reutiliza, aunque el elemento esté obsoleto.`,
              { ...de, elemento: p.clave },
            );
          else rechazar({ tipo: 'forma' }, error, { ...de, elemento: p.clave });
          break;
        }
        const id = asignados.get(p.clave);
        if (id === undefined) break;
        const e = nuevoElemento(p, id, rol, ahora, asignados, rechazar, i);
        if (e === undefined) break;
        estado.set(id, e);
        tocados.push({ propuesta: i, despues: e });
        operaciones.push({ op: 'version', elemento: e });
        break;
      }
      case 'elemento-corregir-id': {
        // R-3 (ADR 0007): el correcto es un elemento nuevo con el contenido del anterior, y el
        // anterior queda obsoleto, sustituido por él. Nada se renombra ni se reutiliza.
        if (rol !== 'orquestador') {
          rechazar(
            { tipo: 'permiso' },
            `Corregir un identificador lo transmite el orquestador, con la decisión del usuario; no el ${NOMBRE_ROL[rol]}.`,
            { ...de, elemento: p.id },
          );
          break;
        }
        const error = errorDeClave.get(i);
        if (error !== undefined) {
          if (error === '')
            rechazar(
              { tipo: 'integridad', numero: 1 },
              `El identificador ${String(p.idPropuesto)} ya se usó: un identificador no se reutiliza, aunque el elemento esté obsoleto.`,
              { ...de, elemento: p.clave },
            );
          else rechazar({ tipo: 'forma' }, error, { ...de, elemento: p.clave });
          break;
        }
        const id = asignados.get(p.clave);
        const anterior = estado.get(p.id);
        if (id === undefined) break;
        if (anterior === undefined) {
          rechazar({ tipo: 'forma' }, `${p.id} no existe.`, { ...de, elemento: p.id });
          break;
        }
        if (p.version !== anterior.version) {
          rechazar(
            { tipo: 'version' },
            `La propuesta parte de la versión ${String(p.version)} de ${p.id}, y la actual es la ${String(anterior.version)}.`,
            { ...de, elemento: p.id },
          );
          break;
        }
        // El identificador o el tipo correcto lo eligió el usuario (ADR 0007)
        const decidida = aprobadas.get(p.id);
        const correcto = p.idPropuesto ?? p.prefijo;
        if (decidida?.decision === 'obsoletar' && decidida.corregidoComo !== correcto) {
          rechazar(
            { tipo: 'aprobacion' },
            `El usuario decidió corregir ${p.id} como ${String(decidida.corregidoComo)}, y la propuesta lo corrige como ${correcto}.`,
            { ...de, elemento: p.id },
          );
          break;
        }
        const ajustes = p.cambios ?? {};
        const delGuardian = atributosDelGuardian(ajustes);
        if (delGuardian !== undefined) {
          rechazar(delGuardian.regla, delGuardian.motivo, { ...de, elemento: p.clave });
          break;
        }
        // La aprobación es sobre el anterior: el correcto lleva su mismo contenido. Solo se
        // adaptan los atributos propios que cambian con el tipo, y no nace una SC ni un hallazgo,
        // que tienen su propio rol (§5.2, ADR 0007).
        if (p.prefijo === 'SC' || p.prefijo === 'HAL') {
          rechazar(
            { tipo: 'permiso' },
            `Una corrección de identificador no crea un elemento de tipo ${TIPOS[p.prefijo].toLowerCase()}: lo propone su rol.`,
            { ...de, elemento: p.clave },
          );
          break;
        }
        const adaptables = new Set([
          ...atributosPropios(p.prefijo),
          ...atributosPropios(anterior.tipo),
        ]);
        const ajenos = Object.keys(ajustes).filter((k) => !adaptables.has(k));
        if (ajenos.length > 0) {
          rechazar(
            { tipo: 'permiso' },
            `Al corregir el identificador solo se adaptan los atributos propios del tipo; ${ajenos.join(', ')} es contenido y lo cambia el rol que corresponde.`,
            { ...de, elemento: p.clave },
          );
          break;
        }
        const copiado: Record<string, unknown> = Object.fromEntries(
          Object.entries({ ...anterior, ...ajustes }).filter(
            ([k, v]) => !NO_SE_COPIAN.has(k) && v !== null,
          ),
        );
        // Lo confirmado vuelve a validarse con su identificador correcto (ADR 0007)
        copiado.estado = anterior.estado === 'supuesto' ? 'supuesto' : 'por-validar';
        const nuevo: PropuestaElementoNuevo = {
          tipo: 'elemento-nuevo',
          rol,
          clave: p.clave,
          prefijo: p.prefijo,
          datos: copiado,
        };
        const e = nuevoElemento(nuevo, id, rol, ahora, asignados, rechazar, i, true);
        if (e === undefined) break;
        const r = cambiarElemento(
          {
            tipo: 'elemento-cambio',
            rol,
            id: p.id,
            version: p.version,
            cambios: {
              estado: 'obsoleto',
              sustituidoPor: id,
              ...(p.solicitud === undefined ? {} : { modificadoPor: p.solicitud }),
            },
            motivo: p.motivo,
          },
          estado,
          repo,
          aprobadas,
          aprobacion,
          rol,
          ahora,
          asignados,
          true,
        );
        if (!r.ok) {
          rechazar(r.regla, r.motivo, { ...de, elemento: p.id, ...r.extra });
          break;
        }
        estado.set(id, e);
        estado.set(r.elemento.id, r.elemento);
        tocados.push({ propuesta: i, despues: e });
        tocados.push({
          propuesta: i,
          despues: r.elemento,
          ...(r.viaSc === undefined ? {} : { viaSc: r.viaSc }),
        });
        operaciones.push({ op: 'version', elemento: e }, { op: 'version', elemento: r.elemento });
        break;
      }
      case 'elemento-cambio': {
        const r = cambiarElemento(p, estado, repo, aprobadas, aprobacion, rol, ahora, asignados);
        if (!r.ok) {
          rechazar(r.regla, r.motivo, { ...de, elemento: p.id, ...r.extra });
          break;
        }
        estado.set(r.elemento.id, r.elemento);
        tocados.push({
          propuesta: i,
          despues: r.elemento,
          ...(r.viaSc === undefined ? {} : { viaSc: r.viaSc }),
        });
        operaciones.push({ op: 'version', elemento: r.elemento });
        break;
      }
      case 'relacion-abrir':
      case 'relacion-cerrar': {
        if (!PROPONEN_RELACIONES.includes(rol)) {
          rechazar(
            { tipo: 'permiso' },
            `El ${NOMBRE_ROL[rol]} no registra relaciones entre elementos.`,
            de,
          );
          break;
        }
        const relacion = ordenar(resolverClaves(p.relacion, asignados)) as Relacion;
        if (p.tipo === 'relacion-abrir') {
          abiertasEnLote.push(relacion);
          operaciones.push({ op: 'abrir', relacion });
        } else {
          cerradasEnLote.push({ relacion, propuesta: i });
          operaciones.push({ op: 'cerrar', relacion });
        }
        break;
      }
      case 'interesado-registrar':
      case 'interesado-actualizar':
      case 'interesado-corregir': {
        if (rol !== 'orquestador') {
          rechazar(
            { tipo: 'permiso' },
            `Los interesados los registra el orquestador, no el ${NOMBRE_ROL[rol]}.`,
            de,
          );
          break;
        }
        const r = cambiarInteresados(p, interesadosFinal);
        if (!r.ok) {
          rechazar({ tipo: 'forma' }, r.motivo, { ...de, ...r.extra });
          break;
        }
        interesadosFinal = r.interesados;
        for (const x of r.escritos) operaciones.push({ op: 'interesado', interesado: x });
        break;
      }
      case 'ficha': {
        if (rol !== 'orquestador') {
          rechazar(
            { tipo: 'permiso' },
            `La ficha la propone el orquestador, no el ${NOMBRE_ROL[rol]}.`,
            de,
          );
          break;
        }
        const actual = fichaFinal?.version ?? 0;
        if (p.version !== actual) {
          rechazar(
            { tipo: 'version' },
            `La propuesta parte de la versión ${String(p.version)} de la ficha, y la actual es la ${String(actual)}.`,
            de,
          );
          break;
        }
        if (!esObjeto(p.datos)) {
          rechazar({ tipo: 'forma' }, 'La ficha debe ser un objeto.', de);
          break;
        }
        fichaFinal = { datos: aJson(p.datos), version: actual + 1, actualizado: ahora };
        operaciones.push({ op: 'ficha', ficha: fichaFinal });
        break;
      }
      case 'proyecto': {
        if (rol !== 'orquestador') {
          rechazar(
            { tipo: 'permiso' },
            `El proyecto lo crea el orquestador, no el ${NOMBRE_ROL[rol]}.`,
            de,
          );
          break;
        }
        if (typeof p.nombre !== 'string' || p.nombre.trim() === '') {
          rechazar({ tipo: 'forma' }, 'El proyecto necesita un nombre.', de);
          break;
        }
        operaciones.push({
          op: 'proyecto',
          proyecto: { proyectoId, nombre: p.nombre.trim(), creado: proyecto?.creado ?? ahora },
        });
        break;
      }
      default: {
        const desconocida = p as { readonly tipo?: unknown };
        const tipo = String(desconocida.tipo);
        if (/borr|elimin|delete|remove|quitar/i.test(tipo))
          rechazar(
            { tipo: 'integridad', numero: 6 },
            `No existe la operación "${tipo}": nada se borra; lo eliminado pasa a obsoleto o rechazado con una solicitud de cambio.`,
            de,
          );
        else rechazar({ tipo: 'forma' }, `"${tipo}" no es un tipo de propuesta.`, de);
      }
    }
  }

  // Revisiones sobre el estado final
  const final = [...estado.values()];
  const primeraQueToca = new Map<string, number>();
  for (const t of tocados)
    if (!primeraQueToca.has(t.despues.id)) primeraQueToca.set(t.despues.id, t.propuesta);
  const ultimaVersion = new Map(tocados.map((t) => [t.despues.id, t.despues]));

  // §12.6-3: toda referencia apunta a un elemento que existe
  for (const [id, e] of ultimaVersion) {
    const faltan = referenciasDe(e).filter((r) => !estado.has(r.id));
    if (faltan.length > 0)
      rechazar(
        { tipo: 'integridad', numero: 3 },
        `${id} referencia a ${faltan.map((r) => `${r.id} (${r.atributo})`).join(', ')}, que no existe.`,
        { propuesta: primeraQueToca.get(id) ?? 0, elemento: claveDe(id, asignados) },
      );
  }

  // §12.6-5: un cambio sobre un confirmado vale solo con una SC aprobada que se aplica en el lote
  const scAplicadasEnLote = new Set<string>();
  for (const t of tocados) {
    if (t.despues.tipo !== 'SC' || t.despues.estadoSolicitud !== 'aplicada') continue;
    const antes = repo.get(t.despues.id);
    if (antes?.tipo === 'SC' && (SC_APROBADA as readonly string[]).includes(antes.estadoSolicitud))
      scAplicadasEnLote.add(t.despues.id);
  }
  for (const t of tocados) {
    if (t.viaSc === undefined) continue;
    // Los afectados son los de la versión que aprobó el usuario, no los del lote (§18.3)
    const s = repo.get(t.viaSc);
    const lista = s?.tipo === 'SC' ? (s.afectados ?? []) : [];
    if (!scAplicadasEnLote.has(t.viaSc) || !lista.includes(t.despues.id))
      rechazar(
        { tipo: 'integridad', numero: 5 },
        `${t.despues.id} está confirmado y solo cambia con una solicitud de cambio aprobada que se aplica en este mismo lote y lo lista entre sus afectados; ${t.viaSc} no cumple eso.`,
        { propuesta: t.propuesta, elemento: t.despues.id },
      );
  }

  // Relaciones registradas (§12.5, §12.6-3, §12.6-5)
  revisarRelaciones({
    rol,
    repo,
    estado,
    abiertas,
    abiertasEnLote,
    cerradasEnLote,
    propuestas,
    tocados,
    rechazar,
  });

  // §12.6-3 (reemplazos) y §12.6-8 (vigencias), solo lo que toca este lote
  const tocadosIds = new Set(ultimaVersion.keys());
  // `revisarReemplazos` (E01-T04) devuelve textos: se atribuye cada problema al primer elemento del
  // lote que nombra. Uno que no nombra a ninguno del lote ya estaba antes y no es de esta propuesta.
  const deTocado = (texto: string) =>
    [...texto.matchAll(/\b[A-Z]+-\d{3,}\b/g)].map((m) => m[0]).find((id) => tocadosIds.has(id));
  for (const problema of revisarReemplazos(final)) {
    const id = deTocado(problema);
    if (id !== undefined)
      rechazar({ tipo: 'integridad', numero: 3 }, problema, {
        propuesta: primeraQueToca.get(id) ?? 0,
        elemento: claveDe(id, asignados),
      });
  }
  const reglas = final.filter((e): e is ElementoDe<'RN'> => e.tipo === 'RN');
  const vigencias = revisarVigencias(reglas);
  for (const s of vigencias.superposiciones) {
    const id = [s.a, s.b].find((x) => tocadosIds.has(x));
    if (id !== undefined)
      rechazar(
        { tipo: 'integridad', numero: 8 },
        `${s.a} y ${s.b} son versiones de la misma regla y rigen a la vez entre ${s.desde} y ${s.hasta}.`,
        { propuesta: primeraQueToca.get(id) ?? 0, elemento: claveDe(id, asignados) },
      );
  }
  for (const id of vigencias.invertidas ?? []) {
    if (tocadosIds.has(id))
      rechazar(
        { tipo: 'integridad', numero: 2 },
        `La vigencia de ${id} termina antes de empezar.`,
        { propuesta: primeraQueToca.get(id) ?? 0, elemento: claveDe(id, asignados) },
      );
  }

  // Interesados: sin nombres repetidos (§3.1)
  for (const error of validarInteresados(interesadosFinal))
    rechazar({ tipo: 'forma' }, `Interesados: ${error.atributo} ${error.motivo}.`);

  if (rechazos.length > 0) {
    // Primero lo del lote y la aprobación, después por propuesta; estable dentro de cada una.
    const orden = rechazos.map((r, n) => ({ r, n }));
    orden.sort((a, b) => (a.r.propuesta ?? -1) - (b.r.propuesta ?? -1) || a.n - b.n);
    return { ok: false, rechazos: orden.map((x) => x.r) };
  }

  return { ok: true, rol, operaciones, ids: Object.fromEntries(asignados) };
}

/** La clave local con la que se propuso `id`, si es nuevo; si no, el propio `id`. */
function claveDe(id: string, asignados: ReadonlyMap<string, string>): string {
  for (const [clave, x] of asignados) if (x === id) return clave;
  return id;
}

type Rechazar = (
  regla: ReglaIncumplida,
  motivo: string,
  extra?: { propuesta?: number; elemento?: string; errores?: readonly ErrorDeForma[] },
) => void;

/** Rechazo por atributos que fija el guardián (ADR 0005, §12.6-4). */
function atributosDelGuardian(
  datos: Datos,
): { regla: ReglaIncumplida; motivo: string } | undefined {
  const confirmacion = DE_CONFIRMACION.filter((k) => Object.hasOwn(datos, k));
  if (confirmacion.length > 0)
    return {
      regla: { tipo: 'integridad', numero: 4 },
      motivo: `Trae ${confirmacion.join(' y ')}: ningún rol interno confirma; lo hace el usuario con su aprobación.`,
    };
  const fijos = [...DEL_GUARDIAN, 'motivoEstado'].filter((k) => Object.hasOwn(datos, k));
  if (fijos.length > 0)
    return {
      regla: { tipo: 'forma' },
      motivo: `Trae ${fijos.join(', ')}, que asigna el guardián (el motivo va en la propuesta).`,
    };
  return undefined;
}

/** Rechazo por una regla escrita dentro de un requisito (§12.6-7). */
function reglaDentro(prefijo: Prefijo, e: Datos): string | undefined {
  if (!REQUISITOS.includes(prefijo)) return undefined;
  const propios = new Set(atributosPropios(prefijo));
  const deRegla = atributosPropios('RN').filter((k) => !propios.has(k) && Object.hasOwn(e, k));
  return deRegla.length === 0
    ? undefined
    : `Un ${TIPOS[prefijo].toLowerCase()} trae ${deRegla.join(', ')}, que son de una regla de negocio: la regla va aparte y el requisito la referencia.`;
}

/** Arma y valida un elemento nuevo (§12.6-2, -4, -7, §5.2, §12.4). */
function nuevoElemento(
  p: PropuestaElementoNuevo,
  id: string,
  rol: RolInterno,
  ahora: string,
  asignados: ReadonlyMap<string, string>,
  rechazar: Rechazar,
  i: number,
  /** El elemento sale de una corrección de identificador (R-3): no lo redacta el rol. */
  porCorreccion = false,
): Elemento | undefined {
  const de = { propuesta: i, elemento: p.clave };
  if (!esObjeto(p.datos)) {
    rechazar({ tipo: 'forma' }, 'Los datos del elemento deben ser un objeto.', de);
    return undefined;
  }
  const delGuardian = atributosDelGuardian(p.datos);
  if (delGuardian !== undefined) {
    rechazar(delGuardian.regla, delGuardian.motivo, de);
    return undefined;
  }
  if (p.datos.estado === 'confirmado') {
    rechazar(
      { tipo: 'integridad', numero: 4 },
      'Un elemento nuevo no nace confirmado: ningún rol interno confirma; lo hace el usuario con su aprobación.',
      de,
    );
    return undefined;
  }
  if (!porCorreccion && !puedeProponerTipo(rol, p.prefijo)) {
    rechazar(
      { tipo: 'permiso' },
      `El ${NOMBRE_ROL[rol]} no propone elementos de tipo ${TIPOS[p.prefijo].toLowerCase()}.`,
      de,
    );
    return undefined;
  }
  // Una SC nace sin decidir: aprobarla o rechazarla es del usuario (§12.6-5, §5.4)
  if (
    p.prefijo === 'SC' &&
    !(SC_SIN_DECIDIR as readonly unknown[]).includes(p.datos.estadoSolicitud)
  ) {
    rechazar(
      { tipo: 'integridad', numero: 5 },
      `Una solicitud de cambio nueva está ${SC_SIN_DECIDIR.join(', ')}: aprobarla, rechazarla o aplicarla viene después, con el usuario.`,
      de,
    );
    return undefined;
  }
  const regla = reglaDentro(p.prefijo, p.datos);
  if (regla !== undefined) {
    rechazar({ tipo: 'integridad', numero: 7 }, regla, de);
    return undefined;
  }
  const candidato = ordenar({
    ...(resolverClaves(p.datos, asignados) as Datos),
    id,
    tipo: p.prefijo,
    version: 1,
    creado: ahora,
    actualizado: ahora,
    propuestoPor: rol,
  });
  const forma = validarElemento(candidato);
  if (!forma.ok) {
    rechazar(
      { tipo: 'integridad', numero: 2 },
      `A ${p.clave} le faltan atributos o tienen otra forma: ${forma.errores.map((e) => e.atributo).join(', ')}.`,
      { ...de, errores: forma.errores },
    );
    return undefined;
  }
  const t = validarTransicion({
    desde: 'nuevo',
    hacia: forma.elemento.estado,
    nuevaVersion: false,
    causante: { tipo: 'rol', rol: rol as RolProponente },
  });
  if (!t.ok) {
    rechazar({ tipo: 'transicion' }, t.motivo, de);
    return undefined;
  }
  return forma.elemento;
}

type ResultadoCambio =
  | { readonly ok: true; readonly elemento: Elemento; readonly viaSc?: string }
  | {
      readonly ok: false;
      readonly regla: ReglaIncumplida;
      readonly motivo: string;
      readonly extra?: { readonly errores?: readonly ErrorDeForma[] };
    };

const falla = (
  regla: ReglaIncumplida,
  motivo: string,
  extra?: { readonly errores?: readonly ErrorDeForma[] },
): ResultadoCambio =>
  extra === undefined ? { ok: false, regla, motivo } : { ok: false, regla, motivo, extra };

/** Arma y valida un cambio sobre un elemento existente (§12.4, §12.6, §5.2, §18.3). */
function cambiarElemento(
  p: PropuestaCambio,
  estado: ReadonlyMap<string, Elemento>,
  repo: ReadonlyMap<string, Elemento>,
  aprobadas: ReadonlyMap<string, VersionAprobada>,
  aprobacion: AprobacionHumana | undefined,
  rol: RolInterno,
  ahora: string,
  asignados: ReadonlyMap<string, string>,
  /** El cambio sale de una corrección de identificador, que ya comprobó `corregidoComo`. */
  desdeCorreccion = false,
): ResultadoCambio {
  if (!esObjeto(p.cambios)) return falla({ tipo: 'forma' }, 'Los cambios deben ser un objeto.');
  const delGuardian = atributosDelGuardian(p.cambios);
  if (delGuardian !== undefined) return falla(delGuardian.regla, delGuardian.motivo);
  const actual = estado.get(p.id);
  if (actual === undefined) return falla({ tipo: 'forma' }, `${p.id} no existe.`);
  if (p.version !== actual.version)
    return falla(
      { tipo: 'version' },
      `La propuesta parte de la versión ${String(p.version)} de ${p.id}, y la actual es la ${String(actual.version)}.`,
    );

  // El candidato: lo actual con los cambios (null quita el atributo)
  const cambios = resolverClaves(p.cambios, asignados) as Datos;
  const quitados = new Set(
    Object.entries(cambios)
      .filter(([, v]) => v === null)
      .map(([k]) => k),
  );
  const base: Record<string, unknown> = Object.fromEntries(
    Object.entries({ ...actual, ...cambios }).filter(([k]) => !quitados.has(k)),
  );
  const desde = actual.estado;
  const hacia = esEstado(base.estado) ? base.estado : desde;
  const contenido = cambiaContenido(actual, base);

  // Quién lo provoca
  const modificadoPor = base.modificadoPor;
  const viaSc =
    desde === 'confirmado' &&
    typeof modificadoPor === 'string' &&
    modificadoPor !== actual.modificadoPor
      ? modificadoPor
      : undefined;
  const cubierto =
    aprobacion !== undefined &&
    aprobadas.get(p.id)?.version === actual.version &&
    repo.get(p.id)?.version === actual.version;
  const causante: Causante =
    viaSc !== undefined
      ? { tipo: 'usuario-via-sc', solicitud: viaSc }
      : cubierto
        ? { tipo: 'usuario' }
        : { tipo: 'rol', rol: rol as RolProponente };

  // §12.6-6 y §12.6-5 antes que los permisos: dicen mejor qué falta
  if (ESTADOS_FINALES.includes(desde))
    return falla(
      { tipo: 'integridad', numero: 6 },
      `${p.id} está ${desde}: es un estado final, ya no cambia y queda con su historial.`,
    );
  if (desde === 'confirmado' && viaSc === undefined)
    return falla(
      { tipo: 'integridad', numero: 5 },
      `${p.id} está confirmado: solo cambia con una solicitud de cambio aprobada (modificadoPor).`,
    );
  if (hacia === 'confirmado' && desde !== 'confirmado' && causante.tipo !== 'usuario')
    return falla(
      { tipo: 'integridad', numero: 4 },
      `Pasar ${p.id} a confirmado lo hace el usuario con su aprobación sobre la versión ${String(actual.version)}.`,
    );

  // Solicitudes de cambio: decidirla es del usuario y aplicarla exige que esté aprobada (ADR 0005)
  const decisionDeSc =
    actual.tipo === 'SC' &&
    base.estadoSolicitud !== actual.estadoSolicitud &&
    !cambiaContenido({ ...actual, estadoSolicitud: null }, { ...base, estadoSolicitud: null });
  // Una SC aprobada queda como la aprobó el usuario: solo se aplica o vuelve a proponerse (§18.3)
  if (
    actual.tipo === 'SC' &&
    (SC_APROBADA as readonly string[]).includes(actual.estadoSolicitud) &&
    cambiaContenido({ ...actual, estadoSolicitud: null }, { ...base, estadoSolicitud: null })
  )
    return falla(
      { tipo: 'integridad', numero: 5 },
      `${p.id} está ${actual.estadoSolicitud}: su contenido es el que aprobó el usuario. Para cambiarlo, vuelve a propuesta y se pide otra aprobación.`,
    );
  if (actual.tipo === 'SC' && base.estadoSolicitud !== actual.estadoSolicitud) {
    const nuevo = base.estadoSolicitud;
    if ((SC_DECIDIDA as readonly unknown[]).includes(nuevo) && causante.tipo !== 'usuario')
      return falla(
        { tipo: 'aprobacion' },
        `Pasar ${p.id} a ${String(nuevo)} es una decisión del usuario: necesita su aprobación sobre la versión ${String(actual.version)}.`,
      );
    if (
      nuevo === 'aplicada' &&
      !(SC_APROBADA as readonly string[]).includes(actual.estadoSolicitud)
    )
      return falla(
        { tipo: 'transicion' },
        `${p.id} está ${actual.estadoSolicitud}: solo se aplica una solicitud de cambio aprobada.`,
      );
  }

  // Permisos (§5.2, ADR 0005)
  const aplicaSc = decisionDeSc && base.estadoSolicitud === 'aplicada';
  const permiso = permisoDeCambio(rol, actual.tipo, causante, contenido, decisionDeSc, aplicaSc);
  if (permiso !== undefined) return falla({ tipo: 'permiso' }, permiso);

  // Lo que se aplica es lo que decidió el usuario, no lo que elija quien transmite (§18.2)
  if (causante.tipo === 'usuario') {
    const nuevoSc = actual.tipo === 'SC' ? base.estadoSolicitud : undefined;
    const pide =
      (hacia === 'confirmado' && desde !== 'confirmado') ||
      (decisionDeSc && (SC_APROBADA as readonly unknown[]).includes(nuevoSc))
        ? 'aprobar'
        : hacia === 'rechazado' || (decisionDeSc && nuevoSc === 'rechazada')
          ? 'rechazar'
          : hacia === 'obsoleto' && desde !== 'confirmado'
            ? 'obsoletar'
            : undefined;
    const decision = aprobadas.get(p.id);
    const decidio = decision?.decision;
    if (pide !== decidio)
      return falla(
        { tipo: 'aprobacion' },
        pide === undefined
          ? `La aprobación del usuario sobre ${p.id} no corresponde a este cambio.`
          : `El usuario decidió ${String(decidio)} ${p.id}, y la propuesta pide ${pide}.`,
      );
    // Con "obsoletar", el destino también lo decidió el usuario (ADR 0007). La corrección de
    // identificador lo comprueba con `corregidoComo` antes de llegar aquí.
    if (pide === 'obsoletar' && !desdeCorreccion && decision?.corregidoComo !== undefined)
      return falla(
        { tipo: 'aprobacion' },
        `El usuario decidió corregir el identificador de ${p.id}: eso se hace con una corrección, no con un cambio.`,
      );
    if (pide === 'obsoletar' && !desdeCorreccion && decision?.sustituidoPor !== base.sustituidoPor)
      return falla(
        { tipo: 'aprobacion' },
        `El usuario decidió fusionar ${p.id} en ${String(decision?.sustituidoPor)}, y la propuesta lo sustituye por ${String(base.sustituidoPor)}.`,
      );
  }

  // Transición (§12.4). El usuario decide el estado; un cambio sin cambio de estado que transmite
  // el orquestador (la decisión sobre una SC) es del orquestador.
  const t = validarTransicion({
    desde,
    hacia,
    nuevaVersion: contenido,
    causante:
      causante.tipo === 'usuario' && desde === hacia
        ? { tipo: 'rol', rol: 'orquestador' }
        : causante,
    ...(p.motivo === undefined ? {} : { motivo: p.motivo }),
  });
  if (!t.ok) return falla({ tipo: 'transicion' }, t.motivo);

  // La nueva versión
  if (hacia === 'confirmado' && desde !== 'confirmado' && aprobacion !== undefined) {
    base.confirmadoPor = USUARIO.nombre;
    base.fechaConfirmacion = aprobacion.fecha;
  }
  // Un no confirmado queda obsoleto solo si se fusionó o se corrigió: lo sustituye otro (§12.4)
  if (hacia === 'obsoleto' && desde !== 'confirmado' && typeof base.sustituidoPor !== 'string')
    return falla(
      { tipo: 'transicion' },
      `${p.id} no está confirmado: queda obsoleto solo si se fusionó con otro o se corrigió su identificador (sustituidoPor). Para descartarlo, se rechaza con motivo.`,
    );
  // Lo que sustituye a otro sigue vigente: no está obsoleto ni rechazado (ADR 0007)
  if (typeof base.sustituidoPor === 'string' && base.sustituidoPor !== actual.sustituidoPor) {
    const destino = estado.get(base.sustituidoPor);
    if (destino !== undefined && ESTADOS_FINALES.includes(destino.estado))
      return falla(
        { tipo: 'transicion' },
        `${base.sustituidoPor} está ${destino.estado}: no puede sustituir a ${p.id}.`,
      );
  }

  // El motivo del paso a rechazado u obsoleto queda en el elemento (EX-2, ADR 0007)
  const motivo = p.motivo?.trim();
  if ((hacia === 'rechazado' || hacia === 'obsoleto') && hacia !== desde && motivo)
    base.motivoEstado = motivo;
  base.version = actual.version + 1;
  base.actualizado = ahora;
  base.propuestoPor = rol;
  const regla = reglaDentro(actual.tipo, base);
  if (regla !== undefined) return falla({ tipo: 'integridad', numero: 7 }, regla);
  const forma = validarElemento(ordenar(base));
  if (!forma.ok)
    return falla(
      { tipo: 'integridad', numero: 2 },
      `${p.id} quedaría con atributos que faltan o tienen otra forma: ${forma.errores.map((e) => e.atributo).join(', ')}.`,
      { errores: forma.errores },
    );
  return viaSc === undefined
    ? { ok: true, elemento: forma.elemento }
    : { ok: true, elemento: forma.elemento, viaSc };
}

/** Qué cambios puede proponer cada rol (§5.2, ADR 0005). `undefined` si puede. */
function permisoDeCambio(
  rol: RolInterno,
  prefijo: Prefijo,
  causante: Causante,
  contenido: boolean,
  decisionDeSc: boolean,
  /** Solo pasa una SC aprobada a aplicada: el orquestador también la aplica (ADR 0005, 0007). */
  aplicaSc = false,
): string | undefined {
  const nombre = NOMBRE_ROL[rol];
  const tipo = TIPOS[prefijo].toLowerCase();
  if (causante.tipo === 'usuario') {
    if (rol !== 'orquestador')
      return `La aprobación del usuario la transmite el orquestador, no el ${nombre}.`;
    if (contenido && !decisionDeSc)
      return 'Con la aprobación del usuario solo cambia el estado: el contenido aprobado no se toca.';
    return undefined;
  }
  if (causante.tipo === 'usuario-via-sc')
    return rol === 'orquestador' || rol === 'analista-impacto'
      ? undefined
      : `Aplicar una solicitud de cambio lo hacen el analista de impacto o el orquestador, no el ${nombre}.`;
  if (rol === 'orquestador')
    return !contenido || prefijo === 'PA' || aplicaSc
      ? undefined
      : `El orquestador no cambia el contenido de un ${tipo}: solo propone la ficha y preguntas abiertas.`;
  return puedeProponerTipo(rol, prefijo)
    ? undefined
    : `El ${nombre} no cambia elementos de tipo ${tipo}.`;
}

/** Valida las relaciones registradas del lote sobre el estado final (§12.5, §12.6-3, -5). */
function revisarRelaciones(c: {
  readonly rol: RolInterno;
  readonly repo: ReadonlyMap<string, Elemento>;
  readonly estado: ReadonlyMap<string, Elemento>;
  readonly abiertas: readonly Relacion[];
  readonly abiertasEnLote: readonly Relacion[];
  readonly cerradasEnLote: readonly { relacion: Relacion; propuesta: number }[];
  readonly propuestas: readonly Propuesta[];
  readonly tocados: readonly Tocado[];
  readonly rechazar: Rechazar;
}): void {
  const misma = (a: Relacion, b: Relacion) =>
    a.origen === b.origen && a.tipo === b.tipo && a.destino === b.destino;
  const indice = (r: Relacion, tipo: Propuesta['tipo']) =>
    c.propuestas.findIndex(
      (p) =>
        p.tipo === tipo &&
        (p.tipo === 'relacion-abrir' || p.tipo === 'relacion-cerrar') &&
        misma(ordenar(p.relacion) as Relacion, r),
    );
  const cerradas = c.cerradasEnLote.map((x) => x.relacion);

  // Cerrar
  for (const { relacion, propuesta } of c.cerradasEnLote) {
    if (c.abiertasEnLote.some((a) => misma(a, relacion))) {
      c.rechazar({ tipo: 'forma' }, 'Un lote no abre y cierra la misma relación (ADR 0004).', {
        propuesta,
        elemento: relacion.origen,
      });
      continue;
    }
    if (!c.abiertas.some((a) => misma(a, relacion))) {
      c.rechazar(
        { tipo: 'forma' },
        `La relación ${relacion.origen} ${relacion.tipo} ${relacion.destino} no rige: no hay nada que cerrar.`,
        { propuesta, elemento: relacion.origen },
      );
      continue;
    }
    const origen = c.estado.get(relacion.origen);
    const conSc = c.tocados.some((t) => t.despues.id === relacion.origen && t.viaSc !== undefined);
    if (c.rol === 'analista-impacto' && !conSc)
      c.rechazar(
        { tipo: 'permiso' },
        `El analista de impacto cierra relaciones solo al aplicar una solicitud de cambio sobre ${relacion.origen}.`,
        { propuesta, elemento: relacion.origen },
      );
    else if (origen?.estado === 'confirmado' && !conSc)
      c.rechazar(
        { tipo: 'integridad', numero: 5 },
        `${relacion.origen} está confirmado: quitarle una relación exige una solicitud de cambio aprobada que se aplique en el mismo lote.`,
        { propuesta, elemento: relacion.origen },
      );
  }

  // Abrir: los extremos existen y la relación es válida y nueva
  const elementos = [...c.estado.values()];
  let vigentes: readonly Relacion[] = unirRelaciones(
    elementos,
    c.abiertas.filter((a) => !cerradas.some((x) => misma(x, a))),
  );
  for (const relacion of c.abiertasEnLote) {
    const propuesta = indice(relacion, 'relacion-abrir');
    if (cerradas.some((x) => misma(x, relacion))) continue;
    const faltan = [relacion.origen, relacion.destino].filter((id) => !c.estado.has(id));
    if (faltan.length > 0) {
      c.rechazar(
        { tipo: 'integridad', numero: 3 },
        `La relación ${relacion.origen} ${relacion.tipo} ${relacion.destino} apunta a ${faltan.join(' y ')}, que no existe.`,
        { propuesta, elemento: relacion.origen },
      );
      continue;
    }
    // Agregarle una relación a un confirmado lo cambia (§12.6-5). Un conflicto no: es mostrar una
    // contradicción, que nunca se esconde (§2-9, ADR 0005).
    const origen = c.estado.get(relacion.origen);
    const conSc = c.tocados.some((t) => t.despues.id === relacion.origen && t.viaSc !== undefined);
    // El analista de impacto propone solicitudes de cambio (§5.2): registra relaciones solo al
    // aplicar una sobre el origen.
    if (c.rol === 'analista-impacto' && !conSc) {
      c.rechazar(
        { tipo: 'permiso' },
        `El analista de impacto registra relaciones solo al aplicar una solicitud de cambio sobre ${relacion.origen}.`,
        { propuesta, elemento: relacion.origen },
      );
      continue;
    }
    if (origen?.estado === 'confirmado' && relacion.tipo !== 'conflicto' && !conSc) {
      c.rechazar(
        { tipo: 'integridad', numero: 5 },
        `${relacion.origen} está confirmado: agregarle una relación exige una solicitud de cambio aprobada que se aplique en el mismo lote.`,
        { propuesta, elemento: relacion.origen },
      );
      continue;
    }
    const r = agregarRelacion(vigentes, relacion);
    if (!r.ok) {
      c.rechazar({ tipo: 'forma' }, r.motivo, { propuesta, elemento: relacion.origen });
      continue;
    }
    vigentes = r.relaciones;
  }

  // Las relaciones que nacen de los atributos de lo que cambió en el lote (§12.5): mismas
  // reglas que las registradas. Las que ya estaban en la versión anterior no se vuelven a revisar.
  for (const t of c.tocados) {
    const antes = c.repo.get(t.despues.id);
    const previas = antes === undefined ? [] : relacionesDeAtributos(antes);
    for (const relacion of relacionesDeAtributos(t.despues)) {
      if (previas.some((x) => misma(x, relacion))) continue;
      const de = { propuesta: t.propuesta, elemento: t.despues.id };
      // Solo la validez de la relación: un duplicado entre atributo y registro no es un error.
      const r = agregarRelacion([], relacion);
      if (!r.ok) {
        c.rechazar({ tipo: 'forma' }, r.motivo, de);
        continue;
      }
      const origen = c.estado.get(relacion.origen);
      const conSc = c.tocados.some(
        (x) => x.despues.id === relacion.origen && x.viaSc !== undefined,
      );
      if (origen?.estado === 'confirmado' && relacion.origen !== t.despues.id && !conSc)
        c.rechazar(
          { tipo: 'integridad', numero: 5 },
          `${relacion.origen} está confirmado: ${t.despues.id} le agrega la relación "${relacion.tipo}", y eso exige una solicitud de cambio aprobada que se aplique en el mismo lote.`,
          de,
        );
    }
  }
}

type ResultadoInteresados =
  | {
      readonly ok: true;
      readonly interesados: Interesado[];
      readonly escritos: readonly Interesado[];
    }
  | {
      readonly ok: false;
      readonly motivo: string;
      readonly extra?: { readonly errores: readonly ErrorDeForma[] };
    };

/** Registrar, actualizar o corregir un interesado (§3.1, ADR 0005). */
function cambiarInteresados(
  p: PropuestaInteresado | PropuestaCorreccionInteresado,
  interesados: readonly Interesado[],
): ResultadoInteresados {
  const indice = (nombre: string) => {
    const clave = normalizarNombre(nombre);
    return interesados.findIndex((x) => normalizarNombre(x.nombre) === clave);
  };
  const reemplazar = (lista: readonly Interesado[], i: number, x: Interesado) =>
    lista.map((y, n) => (n === i ? x : y));

  if (p.tipo === 'interesado-corregir') {
    const i = indice(p.nombre);
    const viejo = interesados[i];
    if (viejo === undefined) return { ok: false, motivo: `${p.nombre} no está registrado.` };
    if (viejo.corregidoA !== undefined)
      return { ok: false, motivo: `${p.nombre} ya se corrigió a ${viejo.corregidoA}.` };
    if (normalizarNombre(p.corregidoA) === normalizarNombre(p.nombre) || p.corregidoA.trim() === '')
      return { ok: false, motivo: 'El nombre corregido debe ser otro.' };
    const marcado: Interesado = { ...viejo, corregidoA: p.corregidoA.trim() };
    const j = indice(p.corregidoA);
    const bueno = interesados[j];
    if (bueno !== undefined) {
      if (bueno.corregidoA !== undefined)
        return { ok: false, motivo: `${bueno.nombre} también está corregido.` };
      return { ok: true, interesados: reemplazar(interesados, i, marcado), escritos: [marcado] };
    }
    // El registro bueno hereda los datos del viejo (que no estaba corregido: se comprobó arriba).
    const nuevo: Interesado = { ...viejo, nombre: p.corregidoA.trim() };
    return {
      ok: true,
      interesados: [...reemplazar(interesados, i, marcado), nuevo],
      escritos: [marcado, nuevo],
    };
  }

  const forma = validarInteresado(p.interesado);
  if (!forma.ok)
    return {
      ok: false,
      motivo: `El interesado tiene atributos que faltan o no corresponden: ${forma.errores.map((e) => e.atributo).join(', ')}.`,
      extra: { errores: forma.errores },
    };
  const x = forma.interesado;
  const i = indice(x.nombre);
  if (p.tipo === 'interesado-registrar') {
    if (i !== -1) return { ok: false, motivo: `${x.nombre} ya está registrado.` };
    return { ok: true, interesados: [...interesados, x], escritos: [x] };
  }
  if (i === -1)
    return { ok: false, motivo: `${x.nombre} no está registrado: no hay qué actualizar.` };
  const corregido = interesados[i]?.corregidoA;
  if (corregido !== undefined)
    return {
      ok: false,
      motivo: `${x.nombre} se corrigió a ${corregido}: se actualiza ese registro, no el del nombre viejo.`,
    };
  return { ok: true, interesados: reemplazar(interesados, i, x), escritos: [x] };
}

/** El rechazo explicado para el rol o para el usuario (R-6). */
export function explicarRechazo(rechazo: Rechazo): string {
  const { regla } = rechazo;
  const cual =
    regla.tipo === 'integridad'
      ? `Regla ${String(regla.numero)} de integridad (§12.6, ${REGLAS_INTEGRIDAD[regla.numero]})`
      : regla.tipo === 'permiso'
        ? 'Permiso de la tabla de roles (§5.2)'
        : regla.tipo === 'transicion'
          ? 'Transición de estado no permitida (§12.4)'
          : regla.tipo === 'aprobacion'
            ? 'Aprobación del usuario no vigente (§18.3)'
            : regla.tipo === 'version'
              ? 'Versión leída que ya no es la actual'
              : 'Propuesta mal armada';
  const quien = rechazo.rol === undefined ? 'un rol desconocido' : `el ${NOMBRE_ROL[rechazo.rol]}`;
  const donde = rechazo.elemento === undefined ? '' : `, sobre ${rechazo.elemento}`;
  return `${cual}. Lo propuso ${quien}${donde}: ${rechazo.motivo}`;
}
