/**
 * Mensajes entre la UI y el backend del agente, por el canal que crea la suite (`context.ui` en el
 * backend, `host.backend` en la UI). Es protocolo propio del agente: cámbialo a tu gusto.
 */

/** UI → backend. */
export interface ParaBackend {
  readonly type: 'preguntar';
  readonly texto: string;
}

/** Backend → UI. */
export type ParaUi =
  | { readonly type: 'respuesta'; readonly texto: string }
  | { readonly type: 'error'; readonly mensaje: string };

/** Máximo de caracteres de una pregunta. */
export const MAX_CARACTERES = 4000;

/** `true` si `value` es un mensaje válido de la UI para el backend. */
export function esParaBackend(value: unknown): value is ParaBackend {
  if (typeof value !== 'object' || value === null) return false;
  const { type, texto } = value as Record<string, unknown>;
  return type === 'preguntar' && typeof texto === 'string';
}

/** `true` si `value` tiene la forma de un mensaje del backend para la UI. */
export function esParaUi(value: unknown): value is ParaUi {
  if (typeof value !== 'object' || value === null) return false;
  const message = value as Record<string, unknown>;
  if (message.type === 'respuesta') return typeof message.texto === 'string';
  if (message.type === 'error') return typeof message.mensaje === 'string';
  return false;
}
