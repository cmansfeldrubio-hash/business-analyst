/**
 * Backend del agente. Vite lo compila en un único ESM sin dependencias (`dist/backend.mjs`): la
 * suite lo carga en su propio proceso y le da `context` con las capacidades del manifiesto.
 */
import { defineAgent } from '@suite/agent-runtime';

import { Asistente } from './asistente.js';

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
