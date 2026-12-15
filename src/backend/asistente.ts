import type { AgentContext } from '@suite/contract';

import { MAX_CARACTERES, esParaBackend, type ParaUi } from '../shared/protocol.js';

/** Lo que el backend recibe de la suite: solo `llm`, la capacidad que pide el manifiesto. */
export type AsistenteContext = AgentContext<'llm'>;

/** Instrucciones de sistema del agente. */
export const SISTEMA =
  'Eres Soher Analyst, un agente de la Suite de Agentes. Responde en español, breve y claro.';

/**
 * Lógica del backend: recibe la pregunta de la UI, se la manda al modelo (`llm`), devuelve la
 * respuesta y registra sus métricas (declaradas en `manifest.json`).
 */
export class Asistente {
  readonly #context: AsistenteContext;
  #ocupado = false;

  constructor(context: AsistenteContext) {
    this.#context = context;
  }

  /** Atiende un mensaje de la UI. Nunca lanza: los problemas van a la UI como `error`. */
  async handle(message: unknown): Promise<void> {
    if (!esParaBackend(message)) {
      this.#send({ type: 'error', mensaje: 'Mensaje no reconocido.' });
      return;
    }
    const texto = message.texto.trim();
    if (texto.length === 0 || texto.length > MAX_CARACTERES) {
      this.#send({
        type: 'error',
        mensaje: `Escribe una pregunta de 1 a ${String(MAX_CARACTERES)} caracteres.`,
      });
      return;
    }
    if (this.#ocupado) {
      this.#send({ type: 'error', mensaje: 'Espera a que termine la respuesta.' });
      return;
    }

    this.#ocupado = true;
    try {
      const respuesta = await this.#context.llm.complete({
        system: SISTEMA,
        messages: [{ role: 'user', text: texto }],
      });
      await this.#context.events.emit({ type: 'MetricRecorded', name: 'preguntas', value: 1 });
      this.#send({ type: 'respuesta', texto: respuesta.text });
    } catch (error: unknown) {
      await this.#context.events.emit({ type: 'MetricRecorded', name: 'errores', value: 1 });
      this.#send({
        type: 'error',
        mensaje: error instanceof Error ? error.message : 'No se pudo responder.',
      });
    } finally {
      this.#ocupado = false;
    }
  }

  #send(message: ParaUi): void {
    this.#context.ui.postMessage(message);
  }
}
