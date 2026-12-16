/**
 * Versiones de un elemento y vigencia de las reglas (§10.6, §12.6-8).
 *
 * Hay dos clases de versión:
 * - **La versión propia** de un elemento (`version`): sube con cada cambio de su contenido, con el
 *   mismo identificador, y el historial queda en el registro de actividad (§5.5). Una aclaración
 *   de redacción es una nueva versión propia.
 * - **Las versiones de una regla**: cuando una regla cambia desde una fecha (otro parámetro, otra
 *   lógica), la nueva versión es otra regla que "reemplaza" a la anterior, cada una con su
 *   vigencia. Así se sabe qué regla aplicaba en cada fecha (§10.6). La familia de una regla es su
 *   cadena de reemplazos.
 *
 * Las vigencias son fechas de calendario inclusivas: `vigenteHasta: 2026-03-31` y
 * `vigenteDesde: 2026-04-01` se suceden sin hueco. Sin `vigenteDesde`, rige desde siempre; sin
 * `vigenteHasta`, sigue vigente. Una regla rechazada nunca estuvo vigente.
 *
 * Son funciones puras. El guardián rechaza las superposiciones (§12.6-8) y el revisor de calidad
 * reporta los huecos (§15.1, "vigencias inconsistentes").
 */
import type { Elemento, ElementoDe } from '../../shared/dominio/elementos.js';
import { esFecha, esInstante, type Fecha, type Instante } from '../../shared/dominio/instante.js';

type Regla = ElementoDe<'RN'>;

export interface Superposicion {
  readonly a: string;
  readonly b: string;
  readonly desde: Fecha;
  readonly hasta: Fecha;
}

export interface Hueco {
  readonly antes: string;
  readonly despues: string;
  readonly desde: Fecha;
  readonly hasta: Fecha;
}

export interface RevisionVigencias {
  readonly superposiciones: readonly Superposicion[];
  readonly huecos: readonly Hueco[];
  /** Reglas cuya vigencia termina antes de empezar. */
  readonly invertidas?: readonly string[];
}

export type ResultadoVigente =
  | { readonly ok: true; readonly regla: Regla }
  | {
      readonly ok: false;
      readonly motivo: 'ninguna' | 'varias';
      readonly vigentes: readonly Regla[];
    };

const SIEMPRE = '0000-01-01';
const NUNCA = '9999-12-31';

const desde = (r: Regla): Fecha => r.vigenteDesde ?? SIEMPRE;
const hasta = (r: Regla): Fecha => r.vigenteHasta ?? NUNCA;
const cuenta = (r: Regla) => r.estado !== 'rechazado' && desde(r) <= hasta(r);

function moverDia(fecha: Fecha, dias: number): Fecha {
  const d = new Date(`${fecha}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Orden por código de caracteres, igual en cualquier máquina (ADR 0001). */
const comparar = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const porId = (a: { id: string }, b: { id: string }) => comparar(a.id, b.id);

/**
 * Las versiones de la regla `id`: todas las reglas unidas a ella por "reemplaza", en cualquier
 * sentido. No usa "reemplazado por", que es un dato deducido y podría estar mal (lo revisa
 * {@link revisarReemplazos}). Vacío si `id` no es una regla de la lista.
 */
export function familiaDe(reglas: readonly Regla[], id: string): Regla[] {
  const indice = new Map(reglas.map((r) => [r.id, r]));
  if (!indice.has(id)) return [];
  const vecinos = new Map<string, Set<string>>();
  const unir = (a: string, b: string) => {
    if (!indice.has(a) || !indice.has(b)) return;
    for (const [x, y] of [
      [a, b],
      [b, a],
    ] as const) {
      const s = vecinos.get(x) ?? new Set<string>();
      s.add(y);
      vecinos.set(x, s);
    }
  };
  for (const r of reglas) {
    if (r.reemplaza !== undefined) unir(r.id, r.reemplaza);
  }
  const vistos = new Set([id]);
  const pendientes = [id];
  for (let actual = pendientes.pop(); actual !== undefined; actual = pendientes.pop()) {
    for (const v of vecinos.get(actual) ?? []) {
      if (!vistos.has(v)) {
        vistos.add(v);
        pendientes.push(v);
      }
    }
  }
  return reglas.filter((r) => vistos.has(r.id)).sort(porId);
}

function familias(reglas: readonly Regla[]): Regla[][] {
  const hechas = new Set<string>();
  const resultado: Regla[][] = [];
  for (const r of [...reglas].sort(porId)) {
    if (hechas.has(r.id)) continue;
    const f = familiaDe(reglas, r.id);
    for (const x of f) hechas.add(x.id);
    resultado.push(f);
  }
  return resultado;
}

/** Superposiciones (§12.6-8), huecos (§15.1) y vigencias invertidas de cada familia de reglas. */
export function revisarVigencias(reglas: readonly Regla[]): RevisionVigencias {
  const superposiciones: Superposicion[] = [];
  const huecos: Hueco[] = [];
  const invertidas = reglas
    .filter((r) => r.estado !== 'rechazado' && desde(r) > hasta(r))
    .map((r) => r.id)
    .sort(comparar);
  for (const familia of familias(reglas)) {
    const vigentes = familia
      .filter(cuenta)
      .sort((a, b) => comparar(desde(a), desde(b)) || porId(a, b));
    for (const [i, a] of vigentes.entries()) {
      for (const b of vigentes.slice(i + 1)) {
        const ini = desde(b);
        const fin = hasta(a) < hasta(b) ? hasta(a) : hasta(b);
        if (ini <= fin) superposiciones.push({ a: a.id, b: b.id, desde: ini, hasta: fin });
      }
    }
    let cubiertoHasta: Fecha | undefined;
    let ultima: Regla | undefined;
    for (const r of vigentes) {
      if (cubiertoHasta !== undefined && ultima !== undefined && cubiertoHasta < NUNCA) {
        const siguiente = moverDia(cubiertoHasta, 1);
        if (desde(r) > siguiente) {
          huecos.push({
            antes: ultima.id,
            despues: r.id,
            desde: siguiente,
            hasta: moverDia(desde(r), -1),
          });
        }
      }
      if (cubiertoHasta === undefined || hasta(r) > cubiertoHasta) {
        cubiertoHasta = hasta(r);
        ultima = r;
      }
    }
  }
  return invertidas.length === 0
    ? { superposiciones, huecos }
    : { superposiciones, huecos, invertidas };
}

/**
 * Qué versión de la regla `id` aplicaba en `fecha` (§10.6). Si ninguna o varias, no elige: lo
 * dice y devuelve las que encontró, para mostrar la contradicción (§2-9).
 */
export function reglaVigente(reglas: readonly Regla[], id: string, fecha: Fecha): ResultadoVigente {
  if (!esFecha(fecha)) throw new Error(`No es una fecha AAAA-MM-DD: ${fecha}`);
  const vigentes = familiaDe(reglas, id).filter(
    (r) => cuenta(r) && desde(r) <= fecha && fecha <= hasta(r),
  );
  const [unica] = vigentes;
  if (vigentes.length === 1 && unica !== undefined) return { ok: true, regla: unica };
  return { ok: false, motivo: vigentes.length === 0 ? 'ninguna' : 'varias', vigentes };
}

const INMUTABLES = ['id', 'tipo', 'version', 'creado', 'actualizado'] as const;

/**
 * La siguiente versión propia de `e` con `cambios` aplicados: sube `version`, conserva `creado` y
 * pone `actualizado` en `ahora`. No valida la forma ni el estado: eso lo hace el guardián con
 * `validarElemento` y `validarTransicion`.
 */
export function nuevaVersion<E extends Elemento>(
  e: E,
  cambios: Partial<Omit<E, (typeof INMUTABLES)[number]>>,
  ahora: Instante,
): E {
  for (const campo of INMUTABLES) {
    if (Object.hasOwn(cambios, campo))
      throw new Error(`Una nueva versión no cambia "${campo}": lo asigna el repositorio.`);
  }
  if (!esInstante(ahora)) throw new Error(`No es un instante válido: ${ahora}`);
  if (ahora < e.actualizado)
    throw new Error(`La nueva versión no puede ser anterior a la última (${e.actualizado}).`);
  return { ...e, ...cambios, version: e.version + 1, actualizado: ahora };
}

/**
 * Problemas en las cadenas de reemplazo: un "reemplazado por" que no coincide con quien lo
 * reemplaza, un elemento reemplazado por dos, o una cadena que se cierra en un ciclo. Que el
 * elemento reemplazado exista lo comprueba el guardián (§12.6-3).
 */
export function revisarReemplazos(elementos: readonly Elemento[]): string[] {
  const problemas: string[] = [];
  const reemplazantes = new Map<string, string[]>();
  for (const e of elementos) {
    if (e.reemplaza === undefined) continue;
    reemplazantes.set(e.reemplaza, [...(reemplazantes.get(e.reemplaza) ?? []), e.id]);
  }
  const indice = new Map(elementos.map((e) => [e.id, e]));
  for (const [reemplazado, quienes] of reemplazantes) {
    if (quienes.length > 1)
      problemas.push(`${reemplazado} está reemplazado por dos o más: ${quienes.join(', ')}.`);
  }
  for (const e of elementos) {
    const quienes = reemplazantes.get(e.id) ?? [];
    if (e.reemplazadoPor !== undefined && !quienes.includes(e.reemplazadoPor))
      problemas.push(
        `${e.id} dice estar reemplazado por ${e.reemplazadoPor}, pero ${e.reemplazadoPor} no lo reemplaza.`,
      );
    if (e.reemplazadoPor === undefined && quienes.length === 1)
      problemas.push(`${e.id} está reemplazado por ${quienes.join('')} y no lo indica.`);
  }
  const enCiclo = new Set<string>();
  for (const e of elementos) {
    if (enCiclo.has(e.id)) continue;
    const vistos = new Set<string>([e.id]);
    for (let s = e.reemplaza; s !== undefined; s = indice.get(s)?.reemplaza) {
      if (s === e.id) {
        for (const v of vistos) enCiclo.add(v);
        problemas.push(
          `La cadena de reemplazos se cierra en un ciclo: ${[...vistos].sort(comparar).join(', ')}.`,
        );
        break;
      }
      if (vistos.has(s)) break;
      vistos.add(s);
    }
  }
  return problemas;
}
