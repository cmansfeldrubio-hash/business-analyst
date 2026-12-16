/**
 * Usuario e interesados (§3, §3.1, ADR 0002).
 *
 * Hay un solo usuario, quien desarrolla el informe, y tiene los cinco roles de §3. Las demás
 * personas (gerentes, áreas, expertos) son **interesados**: datos del informe, sin poder de
 * aprobación. De ellos se registra quién aportó un dato (fuente), de quién es una regla o un ámbito
 * (dueño de negocio) y a quién consultar algo. Nada de este módulo produce un causante que confirme:
 * confirmar es una acción del usuario (§2.3, `backend/dominio/estados.ts`).
 *
 * Interpretaciones (ambigüedades menores de §3.1, resueltas por la opción más conservadora):
 * - Un interesado se identifica por su nombre normalizado, único por proyecto. Los atributos de los
 *   elementos que nombran personas (`origen.nombre`, `responsable`, `RN.autoridad`,
 *   `SUP.validarCon`) siguen siendo texto; que lo citado esté registrado lo puede comprobar el
 *   guardián (E02-T02).
 * - "Ámbito" (§3, §3.1-2) no está definido: es un texto (área o módulo) que se compara con las
 *   `etiquetas` del elemento.
 * - "Qué aportó" no se guarda en el interesado: se deriva de `origen` ({@link aportesDe}), para que
 *   el repositorio siga siendo la única fuente (§2-1).
 * - Si no hay dueño registrado (§3.1-3), el dominio no bloquea: devuelve `ninguna` y quien orquesta
 *   le pregunta al usuario (E06, E10-T01).
 * - Si hay más de un dueño posible, se devuelve `conflicto` con todos: no se elige (§2-9).
 */
import type { Elemento } from './elementos.js';
import { validarCampos, type Campos, type ErrorDeForma, type Forma } from './esquema.js';
import type { Estado } from './estados.js';

/** Los roles humanos de §3 con su nombre visible. */
export const ROLES_HUMANOS = {
  informante: 'Informante',
  autoridad: 'Autoridad',
  validador: 'Validador',
  lector: 'Lector',
  'dueno-documento': 'Dueño del documento',
} as const;

export type RolHumano = keyof typeof ROLES_HUMANOS;

/** El usuario único: tiene todos los roles de §3 (ADR 0002). "Confirmado por" es siempre él. */
export const USUARIO = {
  id: 'usuario',
  nombre: 'Usuario',
  roles: Object.keys(ROLES_HUMANOS) as readonly RolHumano[],
} as const;

/**
 * Atributos de un interesado (ADR 0002). No hay roles ni permisos: un atributo desconocido, como
 * `roles` o `puedeAprobar`, se rechaza.
 */
const CAMPOS_INTERESADO = {
  nombre: { k: 'texto' },
  area: { k: 'texto', opcional: true },
  /** Reglas de negocio de las que es dueño de negocio (§3.1-2). */
  reglas: { k: 'refs', prefijos: ['RN'], opcional: true },
  /** Ámbitos (áreas o módulos) de los que es dueño de negocio (§3.1-2). */
  ambitos: { k: 'textos', opcional: true },
  notas: { k: 'texto', opcional: true },
  /**
   * Nombre bueno de un interesado registrado con el nombre mal escrito (ADR 0005). La fila vieja no
   * se borra: las búsquedas siguen esta marca y no cuenta como dueño de nada.
   */
  corregidoA: { k: 'texto', opcional: true },
} as const satisfies Campos;

/** Un interesado: dato del informe, sin poder de aprobación (§3.1, ADR 0002). */
export type Interesado = Forma<typeof CAMPOS_INTERESADO>;

export type ResultadoInteresado =
  | { readonly ok: true; readonly interesado: Interesado }
  | { readonly ok: false; readonly errores: readonly ErrorDeForma[] };

/** Valida la forma de un interesado (§3.1, ADR 0002). */
export function validarInteresado(valor: unknown): ResultadoInteresado {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) {
    return { ok: false, errores: [{ atributo: 'interesado', motivo: 'debe ser un objeto' }] };
  }
  const errores = validarCampos(valor as Readonly<Record<string, unknown>>, CAMPOS_INTERESADO);
  return errores.length === 0
    ? { ok: true, interesado: valor as Interesado }
    : { ok: false, errores };
}

/**
 * Forma de comparar nombres de personas y ámbitos (§3.1): sin espacios sobrantes, en minúsculas y
 * sin tildes. "María  Pérez " y "maria perez" son la misma persona.
 */
export function normalizarNombre(nombre: string): string {
  return nombre.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ');
}

/** Los interesados de un proyecto no repiten nombre normalizado (§3.1). */
export function validarInteresados(interesados: readonly Interesado[]): readonly ErrorDeForma[] {
  const vistos = new Map<string, number>();
  const errores: ErrorDeForma[] = [];
  interesados.forEach((i, n) => {
    const clave = normalizarNombre(i.nombre);
    const previo = vistos.get(clave);
    if (previo === undefined) vistos.set(clave, n);
    else
      errores.push({
        atributo: `interesados[${String(n)}].nombre`,
        motivo: `repite el nombre de interesados[${String(previo)}]`,
      });
  });
  return errores;
}

/**
 * El interesado con ese nombre, comparado normalizado (§3.1). Si ese nombre se corrigió
 * (`corregidoA`), devuelve el interesado con el nombre bueno (ADR 0005).
 */
export function buscarInteresado(
  nombre: string,
  interesados: readonly Interesado[],
): Interesado | undefined {
  let clave = normalizarNombre(nombre);
  // Cada salto va a otro nombre; más saltos que interesados sería un ciclo.
  for (let saltos = 0; saltos <= interesados.length; saltos++) {
    const i = interesados.find((x) => normalizarNombre(x.nombre) === clave);
    if (i?.corregidoA === undefined) return i;
    clave = normalizarNombre(i.corregidoA);
  }
  return undefined;
}

/** Los interesados vigentes: sin los registros de nombres corregidos (ADR 0005). */
export function interesadosVigentes(interesados: readonly Interesado[]): readonly Interesado[] {
  return interesados.filter((i) => i.corregidoA === undefined);
}

const POR_VALIDAR = 'por-validar' satisfies Estado;

/** Atributos de {@link aporteDeInteresado}. */
export interface Aporte {
  readonly estado: typeof POR_VALIDAR;
  readonly origen: { readonly tipo: 'persona'; readonly nombre: string };
  readonly responsable?: string;
}

/**
 * Atributos de un dato que el usuario trae de un interesado sin confirmar: queda por validar, con
 * ese interesado como origen (§3.1-1, ADR 0002). Si se sabe quién debe confirmarlo (su autoridad,
 * R2), va como `responsable`; si no, {@link aQuienConsultar} cae al dueño de negocio y, por último,
 * a quien lo trajo. Lo confirma después el usuario.
 */
export function aporteDeInteresado(nombre: string, quienConfirma?: string): Aporte {
  const fuente = nombre.trim();
  if (fuente === '') throw new Error('Un aporte de interesado necesita su nombre.');
  const origen = { tipo: 'persona', nombre: fuente } as const;
  const responsable = quienConfirma?.trim();
  return responsable === undefined || responsable === ''
    ? { estado: POR_VALIDAR, origen }
    : { estado: POR_VALIDAR, origen, responsable };
}

/** Los elementos que aportó un interesado: los que tienen a esa persona como origen (§3.1). */
export function aportesDe(
  interesado: Interesado,
  elementos: readonly Elemento[],
): readonly Elemento[] {
  const clave = normalizarNombre(interesado.nombre);
  return elementos.filter(
    (e) => e.origen.tipo === 'persona' && normalizarNombre(e.origen.nombre) === clave,
  );
}

/**
 * Una persona resuelta para un elemento. `nombre` es el texto tal como se citó; `interesado`, su
 * registro si existe. `conflicto` muestra a todos los candidatos sin elegir (§2-9).
 */
export type Persona =
  | { readonly tipo: 'una'; readonly nombre: string; readonly interesado?: Interesado }
  | { readonly tipo: 'ninguna' }
  | { readonly tipo: 'conflicto'; readonly nombres: readonly string[] };

function una(nombre: string, interesados: readonly Interesado[]): Persona {
  const interesado = buscarInteresado(nombre, interesados);
  return interesado === undefined ? { tipo: 'una', nombre } : { tipo: 'una', nombre, interesado };
}

/** Resuelve una lista de candidatos: sin repetidos (por nombre normalizado), uno o conflicto. */
function resolver(candidatos: readonly string[], interesados: readonly Interesado[]): Persona {
  const porClave = new Map<string, string>();
  for (const c of candidatos) {
    // Un nombre corregido cuenta como la persona con el nombre bueno (ADR 0005).
    const clave = normalizarNombre(buscarInteresado(c, interesados)?.nombre ?? c);
    if (!porClave.has(clave)) porClave.set(clave, c);
  }
  const nombres = [...porClave.values()];
  const [primero] = nombres;
  if (primero === undefined) return { tipo: 'ninguna' };
  return nombres.length === 1 ? una(primero, interesados) : { tipo: 'conflicto', nombres };
}

/**
 * El dueño de negocio de un elemento (§3.1-2, ADR 0002). Primero lo específico de una regla: su
 * `autoridad` y los interesados que la listan en `reglas`. Si no hay, los interesados dueños de
 * algún ámbito que coincida con las `etiquetas` del elemento. Más de un candidato en el mismo nivel
 * es un conflicto, que se muestra sin elegir (§2-9).
 */
export function duenoDeNegocio(elemento: Elemento, interesados: readonly Interesado[]): Persona {
  // Un registro con el nombre corregido no es dueño de nada: lo es el del nombre bueno.
  const vigentes = interesadosVigentes(interesados);
  if (elemento.tipo === 'RN') {
    const especificos = [
      ...(elemento.autoridad === undefined ? [] : [elemento.autoridad]),
      ...vigentes.filter((i) => i.reglas?.includes(elemento.id) === true).map((i) => i.nombre),
    ];
    if (especificos.length > 0) return resolver(especificos, interesados);
  }
  const etiquetas = new Set((elemento.etiquetas ?? []).map(normalizarNombre));
  const porAmbito = vigentes
    .filter((i) => (i.ambitos ?? []).some((a) => etiquetas.has(normalizarNombre(a))))
    .map((i) => i.nombre);
  return resolver(porAmbito, interesados);
}

/**
 * A quién consultar un elemento (§3.1, §19.2, ADR 0002): con quién validar el supuesto, si no el
 * responsable, si no el dueño de negocio (también si está en conflicto, para mostrarlo) y, por
 * último, la persona que lo aportó. `ninguna` si no hay a quién: el agente le pregunta al usuario
 * (§3.1-3).
 */
export function aQuienConsultar(elemento: Elemento, interesados: readonly Interesado[]): Persona {
  if (elemento.tipo === 'SUP' && elemento.validarCon !== undefined)
    return una(elemento.validarCon, interesados);
  if (elemento.responsable !== undefined) return una(elemento.responsable, interesados);
  const dueno = duenoDeNegocio(elemento, interesados);
  if (dueno.tipo !== 'ninguna') return dueno;
  if (elemento.origen.tipo === 'persona') return una(elemento.origen.nombre, interesados);
  return { tipo: 'ninguna' };
}
