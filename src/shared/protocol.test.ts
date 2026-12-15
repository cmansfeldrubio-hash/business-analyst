import { describe, expect, it } from 'vitest';

import { esParaBackend, esParaUi } from './protocol.js';

describe('protocolo entre la UI y el backend', () => {
  it('reconoce los mensajes de la UI', () => {
    expect(esParaBackend({ type: 'preguntar', texto: 'hola' })).toBe(true);
    expect(esParaBackend({ type: 'preguntar' })).toBe(false);
    expect(esParaBackend({ type: 'otro', texto: 'hola' })).toBe(false);
    expect(esParaBackend(null)).toBe(false);
  });

  it('reconoce los mensajes del backend', () => {
    expect(esParaUi({ type: 'respuesta', texto: 'hola' })).toBe(true);
    expect(esParaUi({ type: 'error', mensaje: 'falló' })).toBe(true);
    expect(esParaUi({ type: 'error' })).toBe(false);
    expect(esParaUi('respuesta')).toBe(false);
  });
});
