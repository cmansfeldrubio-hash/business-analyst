/**
 * Backend del agente. Vite lo compila en un único ESM sin dependencias (`dist/backend.mjs`): la
 * suite lo carga en su propio proceso y le da `context` con las capacidades del manifiesto.
 *
 * Es el único archivo del agente que lee la hora o el azar (ADR 0001): arma aquí las dependencias
 * reales y las pasa al resto.
 */
import { defineAgent } from '@suite/agent-runtime';

import { Asistente } from './asistente.js';
import type { Identificadores, Reloj } from './dominio/reloj.js';

export interface DependenciasDelSistema {
  readonly reloj: Reloj;
  readonly ids: Identificadores;
}

/** Reloj e identificadores reales. */
export function crearDependenciasDelSistema(): DependenciasDelSistema {
  return {
    reloj: { ahora: () => new Date().toISOString() },
    ids: { nuevo: () => crypto.randomUUID() },
  };
}

let stop: (() => void) | null = null;

export default defineAgent<'llm' | 'storage'>({
  activate(context) {
    const asistente = new Asistente(context);
    stop = context.ui.onMessage((message) => {
      void asistente.handle(message);
    });
  },
  deactivate() {
    stop?.();
    stop = null;
  },
});
