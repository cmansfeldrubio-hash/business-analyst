/**
 * Dobles de prueba del reloj y de los identificadores (ADR 0001). Solo los importan los tests
 * (regla `pruebas-solo-en-tests`).
 */
import { esInstante, type Identificadores, type Instante, type Reloj } from '../dominio/reloj.js';

const MINUTO = 60_000;

export interface Avance {
  readonly dias?: number;
  readonly horas?: number;
  readonly minutos?: number;
}

export interface RelojControlado extends Reloj {
  /** Adelanta el reloj; `avanzar` nunca retrocede. */
  avanzar(avance: Avance): void;
  /**
   * Lleva el reloj a un instante concreto. Puede ir hacia atrás a propósito, para armar escenarios
   * (por ejemplo, datos de una sesión antigua); para el paso normal del tiempo se usa `avanzar`.
   */
  fijar(instante: Instante): void;
}

/** Reloj que solo se mueve cuando el test lo pide. */
export function relojControlado(inicio: Instante = '2026-01-05T09:00:00.000Z'): RelojControlado {
  let actual = validar(inicio);
  return {
    ahora: () => new Date(actual).toISOString(),
    avanzar({ dias = 0, horas = 0, minutos = 0 }) {
      const delta = ((dias * 24 + horas) * 60 + minutos) * MINUTO;
      if (delta < 0) throw new Error('El reloj de prueba no puede retroceder.');
      actual += delta;
    },
    fijar(instante) {
      actual = validar(instante);
    },
  };
}

/** Identificadores previsibles: `id-0001`, `id-0002`… */
export function identificadoresSecuenciales(prefijo = 'id'): Identificadores {
  let siguiente = 1;
  return {
    nuevo: () => `${prefijo}-${String(siguiente++).padStart(4, '0')}`,
  };
}

function validar(instante: Instante): number {
  if (!esInstante(instante)) throw new Error(`No es un instante válido: ${instante}`);
  return Date.parse(instante);
}
