/**
 * Esquemas de forma: una sola declaración de la que salen el tipo de TypeScript ({@link Forma}) y
 * el validador en tiempo de ejecución ({@link validarCampos}). Así el compilador y el guardián no
 * pueden discrepar sobre qué atributos son obligatorios.
 */
import { esFecha, esInstante, type Fecha, type Instante } from './instante.js';

interface Base {
  /** Ausente = obligatorio. */
  readonly opcional?: true;
}

export type Campo =
  | (Base & { readonly k: 'texto' })
  | (Base & { readonly k: 'textos' })
  | (Base & { readonly k: 'instante' })
  | (Base & { readonly k: 'fecha' })
  | (Base & { readonly k: 'entero' })
  | (Base & { readonly k: 'opcion'; readonly valores: readonly string[] })
  | (Base & { readonly k: 'ref'; readonly prefijos: readonly string[] })
  | (Base & { readonly k: 'refs'; readonly prefijos: readonly string[] })
  | (Base & { readonly k: 'objeto'; readonly campos: Campos })
  | (Base & { readonly k: 'lista'; readonly de: Campos });

export type Campos = Readonly<Record<string, Campo>>;

type Valor<C> = C extends { k: 'texto' }
  ? string
  : C extends { k: 'textos' }
    ? readonly string[]
    : C extends { k: 'instante' }
      ? Instante
      : C extends { k: 'fecha' }
        ? Fecha
        : C extends { k: 'entero' }
          ? number
          : C extends { k: 'opcion'; valores: readonly (infer V)[] }
            ? V
            : C extends { k: 'ref' }
              ? string
              : C extends { k: 'refs' }
                ? readonly string[]
                : C extends { k: 'objeto'; campos: infer S }
                  ? Forma<S>
                  : C extends { k: 'lista'; de: infer S }
                    ? readonly Forma<S>[]
                    : never;

type Obligatorios<S> = {
  [K in keyof S]: S[K] extends { opcional: true } ? never : K;
}[keyof S];

type Aplanar<T> = { [K in keyof T]: T[K] } & {};

/** El tipo de los valores que cumplen el esquema `S`. */
export type Forma<S> = Aplanar<
  { readonly [K in Obligatorios<S>]: Valor<S[K]> } & {
    readonly [K in Exclude<keyof S, Obligatorios<S>>]?: Valor<S[K]>;
  }
>;

/** Un problema de forma: qué atributo (con su ruta) y por qué. */
export interface ErrorDeForma {
  readonly atributo: string;
  readonly motivo: string;
}

const esObjeto = (v: unknown): v is Readonly<Record<string, unknown>> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const esTexto = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';

/** `true` si `v` es un identificador `PREFIJO-NNN` (tres dígitos o más) con uno de `prefijos`. */
export function esReferencia(v: unknown, prefijos: readonly string[]): boolean {
  if (typeof v !== 'string') return false;
  const m = /^([A-Z]+)-\d{3,}$/.exec(v);
  return m?.[1] !== undefined && prefijos.includes(m[1]);
}

function validarValor(v: unknown, campo: Campo, ruta: string): ErrorDeForma[] {
  const error = (motivo: string): ErrorDeForma[] => [{ atributo: ruta, motivo }];
  switch (campo.k) {
    case 'texto':
      return esTexto(v) ? [] : error('debe ser un texto no vacío');
    case 'textos':
      return Array.isArray(v) && v.every(esTexto) ? [] : error('debe ser una lista de textos');
    case 'instante':
      return esInstante(v) ? [] : error('debe ser un instante ISO 8601 en UTC');
    case 'fecha':
      return esFecha(v) ? [] : error('debe ser una fecha AAAA-MM-DD');
    case 'entero':
      return Number.isInteger(v) && (v as number) >= 1 ? [] : error('debe ser un entero desde 1');
    case 'opcion':
      return typeof v === 'string' && campo.valores.includes(v)
        ? []
        : error(`debe ser uno de: ${campo.valores.join(', ')}`);
    case 'ref':
      return esReferencia(v, campo.prefijos)
        ? []
        : error(`debe referenciar un elemento ${campo.prefijos.join(', ')}`);
    case 'refs':
      return Array.isArray(v) && v.every((x) => esReferencia(x, campo.prefijos))
        ? []
        : error(`debe ser una lista de elementos ${campo.prefijos.join(', ')}`);
    case 'objeto':
      return esObjeto(v) ? validarCampos(v, campo.campos, `${ruta}.`) : error('debe ser un objeto');
    case 'lista':
      return Array.isArray(v)
        ? v.flatMap((x, i) =>
            esObjeto(x)
              ? validarCampos(x, campo.de, `${ruta}[${String(i)}].`)
              : [{ atributo: `${ruta}[${String(i)}]`, motivo: 'debe ser un objeto' }],
          )
        : error('debe ser una lista');
  }
}

/**
 * Valida `valor` contra `campos`: obligatorios presentes, cada valor con su forma y ningún atributo
 * desconocido. `prefijo` antepone la ruta en los atributos anidados.
 */
export function validarCampos(
  valor: Readonly<Record<string, unknown>>,
  campos: Campos,
  prefijo = '',
): ErrorDeForma[] {
  const errores: ErrorDeForma[] = [];
  for (const [nombre, campo] of Object.entries(campos)) {
    const v = valor[nombre];
    const ruta = `${prefijo}${nombre}`;
    if (v === undefined) {
      if (campo.opcional !== true) errores.push({ atributo: ruta, motivo: 'falta' });
      continue;
    }
    errores.push(...validarValor(v, campo, ruta));
  }
  for (const nombre of Object.keys(valor)) {
    if (!Object.hasOwn(campos, nombre))
      errores.push({ atributo: `${prefijo}${nombre}`, motivo: 'atributo desconocido' });
  }
  return errores;
}
