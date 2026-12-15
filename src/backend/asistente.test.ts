import { CONTRACT_VERSION } from '@suite/contract';
import type { AgentEmittableEvent, LlmRequest, LlmResponse } from '@suite/contract';
import { describe, expect, it } from 'vitest';

import { Asistente, SISTEMA, type AsistenteContext } from './asistente.js';

/** Contexto simulado: el modelo responde con `responder` y se guarda lo que sale hacia la UI. */
function contexto(responder: (request: LlmRequest) => Promise<LlmResponse>) {
  const enviados: unknown[] = [];
  const eventos: AgentEmittableEvent[] = [];
  const pedidos: LlmRequest[] = [];
  const context: AsistenteContext = {
    agent: { id: 'business-analyst', version: '0.1.0' },
    hostContractVersion: CONTRACT_VERSION,
    events: {
      emit: (event) => {
        eventos.push(event);
        return Promise.resolve();
      },
    },
    ui: {
      postMessage: (message) => enviados.push(message),
      onMessage: () => () => undefined,
    },
    llm: {
      complete: (request) => {
        pedidos.push(request);
        return responder(request);
      },
      stream: () => {
        throw new Error('El asistente no usa stream.');
      },
    },
  };
  return { context, enviados, eventos, pedidos };
}

const respuesta = (text: string): LlmResponse => ({
  text,
  inputTokens: 10,
  outputTokens: 5,
  costUsd: 0.0001,
});

describe('Asistente', () => {
  it('manda la pregunta al modelo y devuelve la respuesta a la UI', async () => {
    const { context, enviados, eventos, pedidos } = contexto(() =>
      Promise.resolve(respuesta('¡Hola!')),
    );

    await new Asistente(context).handle({ type: 'preguntar', texto: '  hola  ' });

    expect(pedidos).toEqual([{ system: SISTEMA, messages: [{ role: 'user', text: 'hola' }] }]);
    expect(enviados).toEqual([{ type: 'respuesta', texto: '¡Hola!' }]);
    expect(eventos).toEqual([{ type: 'MetricRecorded', name: 'preguntas', value: 1 }]);
  });

  it('si el modelo falla, avisa a la UI y registra el error', async () => {
    const { context, enviados, eventos } = contexto(() =>
      Promise.reject(new Error('Sin clave de API.')),
    );

    await new Asistente(context).handle({ type: 'preguntar', texto: 'hola' });

    expect(enviados).toEqual([{ type: 'error', mensaje: 'Sin clave de API.' }]);
    expect(eventos).toEqual([{ type: 'MetricRecorded', name: 'errores', value: 1 }]);
  });

  it('rechaza mensajes desconocidos y preguntas vacías sin llamar al modelo', async () => {
    const { context, enviados, pedidos } = contexto(() => Promise.resolve(respuesta('no')));
    const asistente = new Asistente(context);

    await asistente.handle({ type: 'otro' });
    await asistente.handle({ type: 'preguntar', texto: '   ' });

    expect(pedidos).toEqual([]);
    expect(enviados).toEqual([
      { type: 'error', mensaje: 'Mensaje no reconocido.' },
      { type: 'error', mensaje: 'Escribe una pregunta de 1 a 4000 caracteres.' },
    ]);
  });

  it('no atiende otra pregunta mientras espera al modelo', async () => {
    let terminar: (value: LlmResponse) => void = () => undefined;
    const { context, enviados } = contexto(
      () =>
        new Promise((resolve) => {
          terminar = resolve;
        }),
    );
    const asistente = new Asistente(context);

    const primera = asistente.handle({ type: 'preguntar', texto: 'uno' });
    await asistente.handle({ type: 'preguntar', texto: 'dos' });
    terminar(respuesta('listo'));
    await primera;

    expect(enviados).toEqual([
      { type: 'error', mensaje: 'Espera a que termine la respuesta.' },
      { type: 'respuesta', texto: 'listo' },
    ]);
  });
});
