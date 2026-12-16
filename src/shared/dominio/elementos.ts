/**
 * Elementos del repositorio (§12.1–§12.3): los 14 tipos, los atributos comunes y los propios de
 * cada tipo. De cada esquema sale el tipo de TypeScript y el validador que usa el guardián.
 *
 * Según el ADR 0002 hay un solo usuario: "confirmado por" es siempre él, y la "autoridad" de una
 * regla, el "responsable" de una pregunta o "con quién validar" un supuesto nombran a un
 * interesado (un dato, sin poder de aprobación).
 *
 * Lo que el revisor de calidad reporta como hallazgo cuando falta (un RNF sin métrica, un requisito
 * sin criterio de aceptación o sin actor) es opcional aquí: si fuera obligatorio, el guardián lo
 * rechazaría y el chequeo de §15.1 no tendría qué encontrar.
 */
import { NIVELES } from './confidencialidad.js';
import { ESTADOS, type Estado } from './estados.js';
import {
  esReferencia,
  validarCampos,
  type Campos,
  type ErrorDeForma,
  type Forma,
} from './esquema.js';

export type { ErrorDeForma } from './esquema.js';

/** Los 14 tipos de elemento con su nombre (§12.1). */
export const TIPOS = {
  OBJ: 'Objetivo de negocio',
  ACT: 'Actor',
  RF: 'Requisito funcional',
  RNF: 'Requisito no funcional',
  RN: 'Regla de negocio',
  SUP: 'Supuesto',
  RES: 'Restricción',
  CA: 'Criterio de aceptación',
  PA: 'Pregunta abierta',
  DEC: 'Decisión',
  SC: 'Solicitud de cambio',
  RIE: 'Riesgo',
  BR: 'Brecha',
  HAL: 'Hallazgo de calidad',
} as const;

export type Prefijo = keyof typeof TIPOS;

export const PREFIJOS = Object.keys(TIPOS) as readonly Prefijo[];

/** Prioridad MoSCoW (§12.3, §26.7): Must, Should, Could, Won't. */
export const PRIORIDADES = ['must', 'should', 'could', 'wont'] as const;
export type Prioridad = (typeof PRIORIDADES)[number];

/** Modos de trabajo (§4): A desde cero, B estado actual, C cambios, D documentación existente. */
export const MODOS = ['A', 'B', 'C', 'D'] as const;

export const CONFIANZAS = ['alta', 'media', 'baja'] as const;

/**
 * Roles internos que pueden proponer elementos (§5.2). El modelador y el redactor no proponen. Qué
 * tipos puede proponer cada rol (la tabla de permisos) lo valida el guardián (E02-T02).
 */
export const ROLES_PROPONENTES = [
  'orquestador',
  'entrevistador',
  'analista-fuentes',
  'analista-impacto',
  'revisor-calidad',
] as const;
export type RolProponente = (typeof ROLES_PROPONENTES)[number];

const texto = { k: 'texto' } as const;
const textoOpcional = { k: 'texto', opcional: true } as const;
const fechaOpcional = { k: 'fecha', opcional: true } as const;
const cualquiera = { k: 'ref', prefijos: PREFIJOS, opcional: true } as const;
const objetivo = { k: 'ref', prefijos: ['OBJ'] } as const;

/** Atributos comunes (§12.2), salvo los de certeza, que dependen del estado. */
const COMUNES = {
  id: texto,
  titulo: texto,
  descripcion: texto,
  origen: {
    k: 'objeto',
    campos: {
      tipo: { k: 'opcion', valores: ['persona', 'reunion', 'documento', 'sistema'] },
      nombre: texto,
    },
  },
  modoOrigen: { k: 'opcion', valores: MODOS },
  detalleFuente: textoOpcional,
  confianzaFuente: { k: 'opcion', valores: CONFIANZAS, opcional: true },
  justificacion: textoOpcional,
  version: { k: 'entero' },
  modificadoPor: { k: 'ref', prefijos: ['SC'], opcional: true },
  reemplaza: cualquiera,
  reemplazadoPor: cualquiera,
  /**
   * El elemento que sigue en lugar de este, que quedó obsoleto por una fusión (R-1) o una
   * corrección de identificador (R-3). No es `reemplaza`: no une familias de reglas (ADR 0007).
   */
  sustituidoPor: cualquiera,
  /** Por qué pasó a rechazado u obsoleto (§12.4, EX-2). Obligatorio al rechazar (ADR 0007). */
  motivoEstado: textoOpcional,
  creado: { k: 'instante' },
  actualizado: { k: 'instante' },
  propuestoPor: { k: 'opcion', valores: ROLES_PROPONENTES },
  responsable: textoOpcional,
  etiquetas: { k: 'textos', opcional: true },
  fase: textoOpcional,
  confidencialidad: { k: 'opcion', valores: NIVELES },
  notas: textoOpcional,
} as const satisfies Campos;

/**
 * Atributos de certeza (§12.2). Los de {@link DE_CONFIRMACION} son obligatorios solo si el estado es
 * confirmado: el tipo `Certeza` y el validador salen de esta misma lista.
 */
const CERTEZA = {
  estado: { k: 'opcion', valores: ESTADOS },
  confirmadoPor: textoOpcional,
  fechaConfirmacion: { k: 'instante', opcional: true },
} as const satisfies Campos;

const DE_CONFIRMACION = [
  'confirmadoPor',
  'fechaConfirmacion',
] as const satisfies readonly (keyof typeof CERTEZA)[];

/** Atributos propios de cada tipo (§12.3, §26.2, §26.3). */
const PROPIOS = {
  OBJ: {},
  ACT: {},
  RES: {},
  RF: {
    objetivo,
    actor: { k: 'ref', prefijos: ['ACT'], opcional: true },
    prioridad: { k: 'opcion', valores: PRIORIDADES, opcional: true },
    criterios: { k: 'refs', prefijos: ['CA'], opcional: true },
    reglas: { k: 'refs', prefijos: ['RN'], opcional: true },
    /** Solo en modo B: qué cambia respecto del estado actual. Lo exige y lo valida el modo B (E06). */
    cambioEstadoActual: {
      k: 'opcion',
      valores: ['nuevo', 'modificado', 'se-mantiene', 'se-elimina'],
      opcional: true,
    },
  },
  RNF: {
    objetivo,
    categoria: {
      k: 'opcion',
      valores: [
        'rendimiento',
        'seguridad',
        'disponibilidad',
        'usabilidad',
        'accesibilidad',
        'normativa',
      ],
    },
    metrica: textoOpcional,
    umbral: textoOpcional,
    verificacion: textoOpcional,
  },
  RN: {
    objetivo,
    condicion: texto,
    accion: texto,
    parametros: { k: 'lista', de: { nombre: texto, valor: texto }, opcional: true },
    excepciones: { k: 'textos', opcional: true },
    vigenteDesde: fechaOpcional,
    vigenteHasta: fechaOpcional,
    /** Interesado dueño de negocio de la regla (ADR 0002). */
    autoridad: textoOpcional,
    normativa: textoOpcional,
  },
  SUP: {
    riesgoSiFalso: textoOpcional,
    /** Interesado con quien validarlo (ADR 0002). */
    validarCon: textoOpcional,
    /** Fecha informativa, sin recordatorios (ADR 0002). */
    fechaLimite: fechaOpcional,
  },
  CA: {
    dado: texto,
    cuando: texto,
    entonces: texto,
    verifica: { k: 'ref', prefijos: ['RF', 'RNF', 'RN'] },
  },
  PA: {
    pregunta: texto,
    /** Fecha informativa, sin recordatorios (ADR 0002). */
    fechaLimite: fechaOpcional,
    bloquea: { k: 'refs', prefijos: PREFIJOS, opcional: true },
    respuesta: textoOpcional,
  },
  DEC: {
    decision: texto,
    alternativasDescartadas: { k: 'textos', opcional: true },
    motivo: textoOpcional,
    decidio: textoOpcional,
    fecha: fechaOpcional,
  },
  SC: {
    tipoCambio: {
      k: 'opcion',
      valores: [
        'parametro',
        'logica',
        'regla-nueva',
        'eliminacion',
        'excepcion',
        'aclaracion',
        'requisito',
      ],
    },
    afectados: { k: 'refs', prefijos: PREFIJOS, opcional: true },
    antes: textoOpcional,
    despues: textoOpcional,
    motivo: { k: 'opcion', valores: ['normativa', 'decision-comercial', 'correccion', 'mejora'] },
    motivoDetalle: textoOpcional,
    solicitante: textoOpcional,
    aprobador: textoOpcional,
    vigenteDesde: fechaOpcional,
    vigenteHasta: fechaOpcional,
    casosEnCurso: { k: 'opcion', valores: ['aplica', 'no-aplica', 'por-decidir'], opcional: true },
    impacto: {
      k: 'objeto',
      opcional: true,
      campos: {
        nivel: { k: 'opcion', valores: ['bajo', 'medio', 'alto'] },
        directos: { k: 'refs', prefijos: PREFIJOS, opcional: true },
        indirectos: { k: 'refs', prefijos: PREFIJOS, opcional: true },
      },
    },
    conflictos: { k: 'refs', prefijos: PREFIJOS, opcional: true },
    /** Las opciones de cada decisión y el resto del impacto de §26.2 los completa E09-T01. */
    decisionesPendientes: { k: 'textos', opcional: true },
    estadoSolicitud: {
      k: 'opcion',
      valores: [
        'recibida',
        'analizada',
        'propuesta',
        'aprobada',
        'aprobada-parcialmente',
        'rechazada',
        'aplicada',
        'comunicada',
        'revertida',
      ],
    },
  },
  RIE: {
    probabilidad: { k: 'opcion', valores: CONFIANZAS, opcional: true },
    efecto: textoOpcional,
    mitigacion: textoOpcional,
  },
  /** Las brechas nacen en el modo B (§12.1); que el modo de origen sea B lo valida el modo B (E06). */
  BR: {
    necesidad: texto,
    elementoActual: cualquiera,
    clasificacion: {
      k: 'opcion',
      valores: [
        'cubierto',
        'configuracion',
        'modificacion',
        'construccion-nueva',
        'cambio-de-proceso',
        'fuera-de-alcance',
      ],
    },
    decision: textoOpcional,
  },
  HAL: {
    severidad: { k: 'opcion', valores: ['critico', 'importante', 'menor'] },
    chequeo: texto,
    /** Elemento o vista afectada. */
    afectado: texto,
    propuesta: textoOpcional,
    estadoHallazgo: { k: 'opcion', valores: ['abierto', 'corregido', 'descartado'] },
    /** Obligatorio si el hallazgo está descartado (§26.3): lo exige el validador. */
    motivoDescarte: textoOpcional,
  },
} as const satisfies Record<Prefijo, Campos>;

type FormaCerteza = Forma<typeof CERTEZA>;
type Certeza =
  | ({ readonly estado: 'confirmado' } & Required<
      Pick<FormaCerteza, (typeof DE_CONFIRMACION)[number]>
    >)
  | ({ readonly estado: Exclude<Estado, 'confirmado'> } & Omit<FormaCerteza, 'estado'>);

/** Ningún atributo propio repite el nombre de uno común: el tipo (intersección) y el validador
 * (mezcla) dirían cosas distintas. Si hay un choque, esta línea no compila. */
type Choques = {
  [P in Prefijo]: Extract<
    keyof (typeof PROPIOS)[P],
    keyof typeof COMUNES | keyof typeof CERTEZA | 'tipo'
  >;
}[Prefijo];
type SinChoques<T extends never> = T;
export type ChoquesDeAtributos = SinChoques<Choques>;

/** Un elemento del repositorio: unión discriminada por `tipo`. */
export type Elemento = {
  [P in Prefijo]: { readonly tipo: P } & Forma<typeof COMUNES> &
    Forma<(typeof PROPIOS)[P]> &
    Certeza;
}[Prefijo];

/** El elemento de un tipo concreto, por ejemplo `ElementoDe<'RN'>`. */
export type ElementoDe<P extends Prefijo> = Extract<Elemento, { readonly tipo: P }>;

export type ResultadoValidacion =
  | { readonly ok: true; readonly elemento: Elemento }
  | { readonly ok: false; readonly errores: readonly ErrorDeForma[] };

const esPrefijo = (v: unknown): v is Prefijo => typeof v === 'string' && Object.hasOwn(TIPOS, v);

/** Los atributos propios de un tipo (§12.3), sin los comunes ni los de certeza. */
export function atributosPropios(prefijo: Prefijo): readonly string[] {
  return Object.keys(PROPIOS[prefijo]);
}

/** Una referencia de un elemento a otro: el atributo (con su ruta) y el identificador. */
export interface Referencia {
  readonly atributo: string;
  readonly id: string;
}

function referenciasEn(
  valor: Readonly<Record<string, unknown>>,
  campos: Campos,
  prefijo: string,
): Referencia[] {
  const salida: Referencia[] = [];
  for (const [nombre, campo] of Object.entries(campos)) {
    const v = valor[nombre];
    const ruta = `${prefijo}${nombre}`;
    if (v === undefined) continue;
    if (campo.k === 'ref' && typeof v === 'string') salida.push({ atributo: ruta, id: v });
    if (campo.k === 'refs' && Array.isArray(v))
      for (const x of v) if (typeof x === 'string') salida.push({ atributo: ruta, id: x });
    if (campo.k === 'objeto' && typeof v === 'object' && v !== null)
      salida.push(
        ...referenciasEn(v as Readonly<Record<string, unknown>>, campo.campos, `${ruta}.`),
      );
    if (campo.k === 'lista' && Array.isArray(v))
      v.forEach((x: unknown, i) => {
        if (typeof x === 'object' && x !== null)
          salida.push(
            ...referenciasEn(
              x as Readonly<Record<string, unknown>>,
              campo.de,
              `${ruta}[${String(i)}].`,
            ),
          );
      });
  }
  return salida;
}

/**
 * Todas las referencias de un elemento a otros, según su esquema (§12.6-3): las de los atributos
 * comunes (`modificadoPor`, `reemplaza`…) y las propias del tipo (`objetivo`, `reglas`…).
 */
export function referenciasDe(e: Elemento): readonly Referencia[] {
  return referenciasEn(e, { ...COMUNES, ...PROPIOS[e.tipo] }, '');
}

/** Las referencias de unos datos de un tipo, antes de que sean un elemento (§12.6-3). */
export function referenciasDeDatos(
  prefijo: Prefijo,
  datos: Readonly<Record<string, unknown>>,
): readonly Referencia[] {
  return referenciasEn(datos, { ...COMUNES, ...PROPIOS[prefijo] }, '');
}

/**
 * Valida la forma de un elemento (lo usa el guardián). Reporta cada atributo que falta o que no
 * cumple su forma, con su ruta. No mira el repositorio: que las referencias existan lo comprueba
 * el guardián (§12.6-3).
 */
export function validarElemento(valor: unknown): ResultadoValidacion {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) {
    return { ok: false, errores: [{ atributo: 'elemento', motivo: 'debe ser un objeto' }] };
  }
  const v = valor as Readonly<Record<string, unknown>>;
  const { tipo } = v;
  if (!esPrefijo(tipo)) {
    return {
      ok: false,
      errores: [{ atributo: 'tipo', motivo: `debe ser uno de: ${PREFIJOS.join(', ')}` }],
    };
  }
  const errores = validarCampos(v, {
    tipo: { k: 'texto' },
    ...COMUNES,
    ...CERTEZA,
    ...PROPIOS[tipo],
  });

  if (v.id !== undefined && !esReferencia(v.id, [tipo])) {
    errores.push({ atributo: 'id', motivo: `debe ser ${tipo}- seguido de tres dígitos o más` });
  }
  if (v.estado === 'confirmado') {
    for (const atributo of DE_CONFIRMACION) {
      if (v[atributo] === undefined)
        errores.push({ atributo, motivo: 'falta: es obligatorio si está confirmado' });
    }
  }
  if (v.estado === 'rechazado' && v.motivoEstado === undefined) {
    errores.push({ atributo: 'motivoEstado', motivo: 'falta: un elemento se rechaza con motivo' });
  }
  if (v.sustituidoPor !== undefined && v.estado !== 'obsoleto') {
    errores.push({
      atributo: 'sustituidoPor',
      motivo: 'solo un elemento obsoleto está sustituido por otro',
    });
  }
  if (v.sustituidoPor !== undefined && v.sustituidoPor === v.id) {
    errores.push({ atributo: 'sustituidoPor', motivo: 'un elemento no se sustituye a sí mismo' });
  }
  if (tipo === 'HAL' && v.estadoHallazgo === 'descartado' && v.motivoDescarte === undefined) {
    errores.push({
      atributo: 'motivoDescarte',
      motivo: 'falta: un hallazgo se descarta con motivo',
    });
  }

  return errores.length === 0 ? { ok: true, elemento: valor as Elemento } : { ok: false, errores };
}
