/**
 * Reloj e identificadores inyectables (ADR 0001, E00-T04). El guardián y el registro de actividad
 * (§5.5) los reciben como dependencias: así la misma propuesta sobre el mismo repositorio da
 * siempre el mismo resultado (§5.1) y los tests no dependen de la hora real.
 *
 * Las implementaciones reales se arman en `backend/index.ts`, el único archivo del agente que lee
 * la hora o el azar (lo vigila el lint). Las simuladas están en `backend/pruebas/reloj.ts`.
 */

import type { Instante } from '../../shared/dominio/instante.js';

export { esInstante, type Instante } from '../../shared/dominio/instante.js';

export interface Reloj {
  /** El instante actual. */
  ahora(): Instante;
}

/**
 * Identificadores técnicos (proyectos, filas del registro, mensajes). Los identificadores que ve
 * el usuario (RF-001, SC-003…) no salen de aquí: los asigna el guardián en orden, sin reutilizar
 * ninguno (§12.6-1).
 */
export interface Identificadores {
  nuevo(): string;
}
