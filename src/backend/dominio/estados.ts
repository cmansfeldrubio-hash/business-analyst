/**
 * Máquina de estados de los elementos (§12.4). Es código determinista, sin modelo: el guardián la
 * consulta antes de aceptar un cambio de estado (E02-T02).
 *
 * Según el ADR 0002, la "autoridad" que confirma, rechaza o aprueba una solicitud de cambio es el
 * usuario. Su aprobación llega como una `AprobacionHumana` que nace de una acción tipada de la UI
 * (ADR 0001); aquí basta con saber quién provoca la transición. Que la aprobación siga vigente, que
 * la solicitud de cambio esté aprobada y aplicada y que la versión sea la actual lo comprueba el
 * guardián con el repositorio.
 */
import type { RolProponente } from '../../shared/dominio/elementos.js';
import { ESTADOS_FINALES, NOMBRES_ESTADO, type Estado } from '../../shared/dominio/estados.js';

/** Estado de partida: un elemento que todavía no existe es `nuevo`. */
export type Desde = Estado | 'nuevo';

/** Quién provoca la transición. */
export type Causante =
  /** Un rol interno, con una propuesta. */
  | { readonly tipo: 'rol'; readonly rol: RolProponente }
  /** El usuario, con aprobación o rechazo explícito. */
  | { readonly tipo: 'usuario' }
  /** El usuario, al aplicar una solicitud de cambio que aprobó. */
  | { readonly tipo: 'usuario-via-sc'; readonly solicitud: string };

export interface Transicion {
  readonly desde: Desde;
  readonly hacia: Estado;
  /** `true` si el cambio crea una nueva versión del elemento (queda el historial). */
  readonly nuevaVersion: boolean;
  readonly causante: Causante;
  /** Obligatorio al rechazar. */
  readonly motivo?: string;
}

export type ResultadoTransicion =
  | { readonly ok: true; readonly regla: ReglaTransicion }
  | { readonly ok: false; readonly motivo: string };

type Quien = 'cualquier-rol' | 'orquestador' | 'usuario' | 'usuario-via-sc';

export interface ReglaTransicion {
  readonly desde: readonly Desde[];
  readonly hacia: readonly Estado[];
  readonly nuevaVersion: boolean;
  /** `true` si la transición conserva el estado (nueva versión en el mismo estado). */
  readonly mismoEstado?: true;
  readonly quien: Quien;
  readonly condicion: string;
}

const EDITABLES = ['supuesto', 'por-validar'] as const satisfies readonly Estado[];

/** Las filas de §12.4, en su orden. */
export const TRANSICIONES: readonly ReglaTransicion[] = [
  {
    desde: ['nuevo'],
    hacia: ['supuesto'],
    nuevaVersion: false,
    quien: 'cualquier-rol',
    condicion: 'el agente lo infiere o propone sin que nadie lo haya dicho',
  },
  {
    desde: ['nuevo'],
    hacia: ['por-validar'],
    nuevaVersion: false,
    quien: 'cualquier-rol',
    condicion: 'lo aportó alguien o salió de una fuente',
  },
  {
    desde: ['supuesto'],
    hacia: ['por-validar'],
    nuevaVersion: false,
    quien: 'orquestador',
    condicion: 'se planteó a un interesado para validarlo',
  },
  {
    desde: EDITABLES,
    hacia: ['confirmado'],
    nuevaVersion: false,
    quien: 'usuario',
    condicion: 'aprobación explícita',
  },
  {
    desde: EDITABLES,
    hacia: ['rechazado'],
    nuevaVersion: false,
    quien: 'usuario',
    condicion: 'rechazo explícito con motivo',
  },
  {
    desde: EDITABLES,
    hacia: EDITABLES,
    nuevaVersion: true,
    // Cada uno en su estado: pasar de supuesto a por validar es de la fila del orquestador, y
    // volver a supuesto no está en la tabla. Si no, la fila 3 quedaría vacía (§2-2).
    mismoEstado: true,
    quien: 'cualquier-rol',
    condicion: 'hay información nueva; queda el historial',
  },
  {
    // ADR 0007: la fusión (R-1) y la corrección de identificador (R-3) dejan obsoleto algo que
    // todavía no estaba confirmado. Lo decide el usuario.
    desde: EDITABLES,
    hacia: ['obsoleto'],
    nuevaVersion: false,
    quien: 'usuario',
    condicion: 'se fusionó con otro o se corrigió su identificador, con aprobación explícita',
  },
  {
    desde: ['confirmado'],
    hacia: ['confirmado'],
    nuevaVersion: true,
    quien: 'usuario-via-sc',
    condicion: 'la solicitud de cambio está aprobada y aplicada',
  },
  {
    desde: ['confirmado'],
    hacia: ['obsoleto'],
    nuevaVersion: false,
    quien: 'usuario-via-sc',
    condicion: 'se reemplazó o eliminó mediante una solicitud de cambio',
  },
];

const QUIEN: Readonly<Record<Quien, string>> = {
  'cualquier-rol': 'un rol interno',
  orquestador: 'el orquestador',
  usuario: 'el usuario, con su aprobación explícita',
  'usuario-via-sc': 'el usuario, mediante una solicitud de cambio aprobada y aplicada',
};

function puede(quien: Quien, causante: Causante): boolean {
  switch (quien) {
    case 'cualquier-rol':
      return causante.tipo === 'rol';
    case 'orquestador':
      return causante.tipo === 'rol' && causante.rol === 'orquestador';
    case 'usuario':
      return causante.tipo === 'usuario';
    case 'usuario-via-sc':
      return causante.tipo === 'usuario-via-sc';
  }
}

const nombre = (e: Desde) =>
  e === 'nuevo' ? 'un elemento nuevo' : NOMBRES_ESTADO[e].toLowerCase();

/**
 * Decide si una transición está permitida (§12.4). Si no lo está, devuelve un motivo legible para
 * el rol que la propuso o para el usuario.
 */
export function validarTransicion(t: Transicion): ResultadoTransicion {
  const { desde, hacia, nuevaVersion, causante } = t;
  if (desde !== 'nuevo' && ESTADOS_FINALES.includes(desde)) {
    return {
      ok: false,
      motivo: `${NOMBRES_ESTADO[desde]} es un estado final: el elemento ya no cambia y queda con su historial.`,
    };
  }
  if (desde === hacia && !nuevaVersion) {
    return {
      ok: false,
      motivo: `Quedarse en ${nombre(desde)} no es una transición: un cambio de contenido se registra como nueva versión.`,
    };
  }
  const regla = TRANSICIONES.find(
    (r) =>
      r.desde.includes(desde) &&
      r.hacia.includes(hacia) &&
      r.nuevaVersion === nuevaVersion &&
      (r.mismoEstado !== true || desde === hacia),
  );
  if (regla === undefined) {
    const version = nuevaVersion ? ' con una nueva versión' : '';
    const confirmado =
      desde === 'confirmado'
        ? ' Un elemento confirmado solo cambia mediante una solicitud de cambio aprobada.'
        : '';
    return {
      ok: false,
      motivo: `No se puede pasar de ${nombre(desde)} a ${nombre(hacia)}${version}.${confirmado}`,
    };
  }
  if (!puede(regla.quien, causante)) {
    return {
      ok: false,
      motivo: `Pasar de ${nombre(desde)} a ${nombre(hacia)} solo lo puede hacer ${QUIEN[regla.quien]} (${regla.condicion}).`,
    };
  }
  if (hacia === 'rechazado' && (t.motivo === undefined || t.motivo.trim() === '')) {
    return { ok: false, motivo: 'Rechazar un elemento exige un motivo explícito.' };
  }
  return { ok: true, regla };
}
