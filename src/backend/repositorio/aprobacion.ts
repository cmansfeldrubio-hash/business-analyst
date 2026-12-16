/**
 * Aprobación humana (§5.4, §18.3, ADR 0001, ADR 0005, ADR 0007): la única forma de que el usuario
 * confirme, rechace, deje obsoleto (fusión o corrección) o apruebe una solicitud de cambio. Dice de qué proyecto, cuándo y qué decidió sobre qué
 * versión de cada elemento.
 *
 * Es un tipo opaco: ningún rol ni JSON del modelo la produce. Solo la crean el orquestador y las
 * aprobaciones (E10-T02), a partir de una acción tipada de la UI; lo impone dependency-cruiser.
 */
import type { Instante } from '../../shared/dominio/instante.js';

declare const marca: unique symbol;

/**
 * Lo que decidió el usuario sobre una versión concreta de un elemento, tal como la vio (§18.2,
 * §18.3):
 * - `aprobar`: confirma un elemento o aprueba una solicitud de cambio;
 * - `rechazar`: lo descarta;
 * - `obsoletar`: deja obsoleto un no confirmado porque se fusionó con otro o se corrigió su
 *   identificador (R-1, R-3, ADR 0007). Aprobar no basta: confirmar y dejar obsoleto son decisiones
 *   distintas.
 *
 * Las respuestas "con observaciones" y "una parte" las agrega E10-T02.
 */
export interface VersionAprobada {
  readonly id: string;
  readonly version: number;
  readonly decision: 'aprobar' | 'rechazar' | 'obsoletar';
  /** Con "obsoletar" por una fusión: el elemento en que el usuario decidió fusionarlo. */
  readonly sustituidoPor?: string;
  /**
   * Con "obsoletar" por una corrección de identificador: el identificador correcto que eligió el
   * usuario, o el tipo correcto si el número lo asigna el guardián.
   */
  readonly corregidoComo?: string;
}

export interface AprobacionHumana {
  readonly [marca]: true;
  /** Los identificadores se numeran por proyecto: la aprobación vale solo en el suyo. */
  readonly proyectoId: string;
  readonly fecha: Instante;
  readonly elementos: readonly VersionAprobada[];
}

/**
 * Crea la aprobación del usuario sobre esas versiones de un proyecto (§18.3). La llama solo quien
 * recibe la acción de aprobar de la UI.
 */
export function aprobacionDelUsuario(datos: {
  readonly proyectoId: string;
  readonly fecha: Instante;
  readonly elementos: readonly VersionAprobada[];
}): AprobacionHumana {
  return {
    proyectoId: datos.proyectoId,
    fecha: datos.fecha,
    elementos: datos.elementos.map((e) => ({
      id: e.id,
      version: e.version,
      decision: e.decision,
      ...(e.sustituidoPor === undefined ? {} : { sustituidoPor: e.sustituidoPor }),
      ...(e.corregidoComo === undefined ? {} : { corregidoComo: e.corregidoComo }),
    })),
  } as unknown as AprobacionHumana;
}
