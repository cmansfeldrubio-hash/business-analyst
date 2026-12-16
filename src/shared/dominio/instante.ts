/**
 * Instante en ISO 8601, UTC y con milisegundos (`2026-12-15T09:30:00.000Z`), el formato de
 * `Date.prototype.toISOString`. Se guarda tal cual en SQLite y se ordena comparándolo como texto.
 * Lo produce el `Reloj` inyectado del backend (ADR 0001).
 */
export type Instante = string;

/** Fecha de calendario (`2026-12-15`), para vigencias y fechas informativas. */
export type Fecha = string;

const FORMATO_INSTANTE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const FORMATO_FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** `true` si `valor` es un instante válido con el formato exacto de {@link Instante}. */
export function esInstante(valor: unknown): boolean {
  if (typeof valor !== 'string' || !FORMATO_INSTANTE.test(valor)) return false;
  const fecha = new Date(valor);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString() === valor;
}

/** `true` si `valor` es una fecha de calendario válida con el formato de {@link Fecha}. */
export function esFecha(valor: unknown): boolean {
  return (
    typeof valor === 'string' && FORMATO_FECHA.test(valor) && esInstante(`${valor}T00:00:00.000Z`)
  );
}
