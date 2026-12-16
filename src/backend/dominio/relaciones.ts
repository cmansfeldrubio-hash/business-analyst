/**
 * Relaciones entre elementos (§12.5). Cada relación se registra una sola vez, en el sentido de la
 * tabla, y el inverso se deduce al leerla ("aplica la regla" ↔ "es aplicada por").
 *
 * Algunos atributos de §12.2 y §12.3 son relaciones: el objetivo, las reglas y los criterios de un
 * requisito, lo que verifica un criterio y lo que reemplaza un elemento. No se registran otra vez:
 * {@link relacionesDeAtributos} las deduce y {@link unirRelaciones} las junta con las registradas.
 *
 * `reemplazadoPor` no es una relación aparte: es el inverso de `reemplaza` y se deduce con
 * {@link entrantes}. Son funciones puras. Que los dos extremos existan (§12.6-3), que las relaciones de
 * los atributos cumplan las mismas reglas que {@link agregarRelacion} y que `reemplazadoPor` coincida
 * con su inverso lo comprueba el guardián (E02-T02).
 */
import { TIPOS, type Elemento, type Prefijo } from '../../shared/dominio/elementos.js';
import { esReferencia } from '../../shared/dominio/esquema.js';

interface DefinicionRelacion {
  readonly directa: string;
  readonly inversa: string;
  /** Se lee igual en los dos sentidos: A con B es lo mismo que B con A. */
  readonly simetrica?: true;
  /** Tipos que puede tener el destino, cuando el nombre de la relación lo dice. */
  readonly destino?: readonly Prefijo[];
  /** El destino es del mismo tipo que el origen (una regla reemplaza a una regla). */
  readonly mismoTipo?: true;
}

/** Las 10 relaciones de §12.5, en su orden. */
export const RELACIONES = {
  'depende-de': { directa: 'depende de', inversa: 'es requerido por' },
  'aplica-regla': { directa: 'aplica la regla', inversa: 'es aplicada por', destino: ['RN'] },
  'cubre-objetivo': { directa: 'cubre el objetivo', inversa: 'es cubierto por', destino: ['OBJ'] },
  conflicto: {
    directa: 'entra en conflicto con',
    inversa: 'entra en conflicto con',
    simetrica: true,
  },
  refina: { directa: 'refina', inversa: 'es refinado por', mismoTipo: true },
  'se-verifica-con': { directa: 'se verifica con', inversa: 'verifica', destino: ['CA'] },
  reemplaza: { directa: 'reemplaza', inversa: 'es reemplazado por', mismoTipo: true },
  'responde-a': { directa: 'responde a', inversa: 'es respondida por', destino: ['PA'] },
  mitiga: { directa: 'mitiga', inversa: 'es mitigado por', destino: ['RIE'] },
  origina: { directa: 'origina', inversa: 'es originado por' },
} as const satisfies Record<string, DefinicionRelacion>;

export type TipoRelacion = keyof typeof RELACIONES;

const DEFINICIONES: Readonly<Record<TipoRelacion, DefinicionRelacion>> = RELACIONES;

export interface Relacion {
  readonly origen: string;
  readonly tipo: TipoRelacion;
  readonly destino: string;
}

/** Una relación vista desde uno de sus extremos, con el nombre que corresponde a ese sentido. */
export interface RelacionVista {
  readonly tipo: TipoRelacion;
  readonly nombre: string;
  /** El elemento del otro extremo. */
  readonly otro: string;
}

export type ResultadoRelacion =
  | { readonly ok: true; readonly relaciones: readonly Relacion[] }
  | { readonly ok: false; readonly motivo: string };

const PREFIJOS_TODOS = Object.keys(TIPOS);

const esTipoRelacion = (t: unknown): t is TipoRelacion =>
  typeof t === 'string' && Object.hasOwn(RELACIONES, t);

/** `true` si `a` y `b` son la misma relación (para las simétricas, en cualquier sentido). */
function misma(a: Relacion, b: Relacion): boolean {
  if (a.tipo !== b.tipo) return false;
  if (a.origen === b.origen && a.destino === b.destino) return true;
  return (
    DEFINICIONES[a.tipo].simetrica === true && a.origen === b.destino && a.destino === b.origen
  );
}

/**
 * Agrega una relación a `existentes` sin modificarla. La rechaza, con un motivo legible, si ya está
 * registrada, si relaciona un elemento consigo mismo o si el destino no es del tipo que la relación
 * nombra.
 */
export function agregarRelacion(
  existentes: readonly Relacion[],
  nueva: Relacion,
): ResultadoRelacion {
  if (!esTipoRelacion(nueva.tipo)) {
    return { ok: false, motivo: `"${String(nueva.tipo)}" es una relación desconocida.` };
  }
  const def = DEFINICIONES[nueva.tipo];
  for (const id of [nueva.origen, nueva.destino]) {
    if (!esReferencia(id, PREFIJOS_TODOS)) {
      return { ok: false, motivo: `"${id}" no es un identificador de elemento válido.` };
    }
  }
  if (nueva.origen === nueva.destino) {
    return {
      ok: false,
      motivo: `Un elemento no puede relacionarse consigo mismo (${nueva.origen}).`,
    };
  }
  if (def.destino !== undefined && !esReferencia(nueva.destino, def.destino)) {
    const nombres = def.destino.map((p) => TIPOS[p].toLowerCase()).join(' o ');
    return {
      ok: false,
      motivo: `"${def.directa}" apunta a un elemento de tipo ${nombres}, y ${nueva.destino} no lo es.`,
    };
  }
  if (def.mismoTipo === true && nueva.origen.split('-')[0] !== nueva.destino.split('-')[0]) {
    return {
      ok: false,
      motivo: `"${def.directa}" relaciona elementos del mismo tipo, y ${nueva.origen} y ${nueva.destino} no lo son.`,
    };
  }
  if (existentes.some((e) => misma(e, nueva))) {
    return {
      ok: false,
      motivo: `La relación "${nueva.origen} ${def.directa} ${nueva.destino}" ya está registrada.`,
    };
  }
  return { ok: true, relaciones: [...existentes, nueva] };
}

/** Relaciones que salen de `id`, con su nombre directo (y las simétricas en cualquier sentido). */
export function salientes(relaciones: readonly Relacion[], id: string): RelacionVista[] {
  return relaciones.flatMap((r) => {
    const def = DEFINICIONES[r.tipo];
    if (r.origen === id) return [{ tipo: r.tipo, nombre: def.directa, otro: r.destino }];
    if (def.simetrica === true && r.destino === id)
      return [{ tipo: r.tipo, nombre: def.directa, otro: r.origen }];
    return [];
  });
}

/** Relaciones que llegan a `id`, con su nombre inverso. Las simétricas salen en {@link salientes}. */
export function entrantes(relaciones: readonly Relacion[], id: string): RelacionVista[] {
  return relaciones.flatMap((r) => {
    const def = DEFINICIONES[r.tipo];
    if (r.destino !== id || def.simetrica === true) return [];
    return [{ tipo: r.tipo, nombre: def.inversa, otro: r.origen }];
  });
}

/** Las relaciones que expresan los atributos de un elemento. */
export function relacionesDeAtributos(e: Elemento): Relacion[] {
  const rs: Relacion[] = [];
  const de = (tipo: TipoRelacion, destino: string) => rs.push({ origen: e.id, tipo, destino });
  if ('objetivo' in e) de('cubre-objetivo', e.objetivo);
  if (e.tipo === 'RF') {
    for (const rn of e.reglas ?? []) de('aplica-regla', rn);
    for (const ca of e.criterios ?? []) de('se-verifica-con', ca);
  }
  if (e.tipo === 'CA') rs.push({ origen: e.verifica, tipo: 'se-verifica-con', destino: e.id });
  if (e.reemplaza !== undefined) de('reemplaza', e.reemplaza);
  return rs;
}

/**
 * Todas las relaciones del repositorio: las de los atributos de `elementos` más las `registradas`,
 * sin repetir la misma relación aunque aparezca en los dos lados (por ejemplo, un requisito que
 * lista su criterio y el criterio que dice qué verifica).
 */
export function unirRelaciones(
  elementos: readonly Elemento[],
  registradas: readonly Relacion[],
): Relacion[] {
  const todas: Relacion[] = [];
  for (const r of [...elementos.flatMap(relacionesDeAtributos), ...registradas]) {
    if (!todas.some((t) => misma(t, r))) todas.push(r);
  }
  return todas;
}
