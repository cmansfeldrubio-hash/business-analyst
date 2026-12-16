import { describe, expect, it } from 'vitest';

import { crearDependenciasDelSistema } from '../index.js';
import { identificadoresSecuenciales, relojControlado } from '../pruebas/reloj.js';
import { esInstante, type Identificadores, type Reloj } from './reloj.js';

/** Un proceso cualquiera que sella eventos con fecha e identificador, como hará el registro. */
function sellar(eventos: readonly string[], reloj: Reloj, ids: Identificadores) {
  return eventos.map((evento) => ({ id: ids.nuevo(), fecha: reloj.ahora(), evento }));
}

describe('instantes', () => {
  it('acepta solo ISO 8601 en UTC con milisegundos', () => {
    expect(esInstante('2026-12-15T09:30:00.000Z')).toBe(true);
    expect(esInstante('2026-12-15T09:30:00Z')).toBe(false);
    expect(esInstante('2026-12-15 09:30')).toBe(false);
    expect(esInstante('2026-13-45T99:00:00.000Z')).toBe(false);
  });

  it('se ordenan comparándolos como texto', () => {
    const instantes = [
      '2026-12-15T10:05:00.000Z',
      '2026-01-02T00:00:00.000Z',
      '2026-12-15T09:30:00.000Z',
    ];
    expect([...instantes].sort()).toEqual([
      '2026-01-02T00:00:00.000Z',
      '2026-12-15T09:30:00.000Z',
      '2026-12-15T10:05:00.000Z',
    ]);
  });
});

describe('reloj controlado (doble de prueba)', () => {
  it('empieza en la hora indicada y solo avanza cuando el test lo pide', () => {
    const reloj = relojControlado('2026-01-05T09:00:00.000Z');
    expect(reloj.ahora()).toBe('2026-01-05T09:00:00.000Z');
    expect(reloj.ahora()).toBe('2026-01-05T09:00:00.000Z');
    reloj.avanzar({ dias: 7, horas: 2, minutos: 30 });
    expect(reloj.ahora()).toBe('2026-01-12T11:30:00.000Z');
  });

  it('se puede fijar en un instante y rechaza uno inválido', () => {
    const reloj = relojControlado();
    reloj.fijar('2027-03-01T00:00:00.000Z');
    expect(reloj.ahora()).toBe('2027-03-01T00:00:00.000Z');
    expect(() => {
      reloj.fijar('ayer');
    }).toThrow(/instante/);
  });

  it('no permite retroceder', () => {
    const reloj = relojControlado('2026-01-05T09:00:00.000Z');
    expect(() => {
      reloj.avanzar({ minutos: -1 });
    }).toThrow(/retroceder/);
  });
});

describe('identificadores secuenciales (doble de prueba)', () => {
  it('genera identificadores previsibles y distintos', () => {
    const ids = identificadoresSecuenciales('sc');
    expect([ids.nuevo(), ids.nuevo(), ids.nuevo()]).toEqual(['sc-0001', 'sc-0002', 'sc-0003']);
  });
});

describe('determinismo', () => {
  it('con el mismo reloj y los mismos identificadores simulados, dos ejecuciones dan lo mismo', () => {
    const correr = () =>
      sellar(
        ['propuesta', 'aprobación', 'cierre'],
        relojControlado('2026-01-05T09:00:00.000Z'),
        identificadoresSecuenciales(),
      );
    expect(correr()).toEqual(correr());
  });
});

describe('dependencias reales (index.ts)', () => {
  it('el reloj del sistema da la hora actual como instante', () => {
    const { reloj } = crearDependenciasDelSistema();
    const ahora = reloj.ahora();
    expect(esInstante(ahora)).toBe(true);
    expect(Math.abs(Date.parse(ahora) - Date.now())).toBeLessThan(5_000);
  });

  it('los identificadores del sistema no se repiten', () => {
    const { ids } = crearDependenciasDelSistema();
    const generados = new Set(Array.from({ length: 1_000 }, () => ids.nuevo()));
    expect(generados.size).toBe(1_000);
  });
});
