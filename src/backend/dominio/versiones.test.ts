import { describe, expect, it } from 'vitest';

import type { Elemento, ElementoDe } from '../../shared/dominio/elementos.js';
import {
  familiaDe,
  nuevaVersion,
  reglaVigente,
  revisarReemplazos,
  revisarVigencias,
} from './versiones.js';

const comunes = {
  titulo: 'Monto máximo de aprobación automática',
  descripcion: 'd',
  estado: 'confirmado',
  confirmadoPor: 'Usuario',
  fechaConfirmacion: '2026-01-05T10:00:00.000Z',
  origen: { tipo: 'persona', nombre: 'Gerente comercial (ficticio)' },
  modoOrigen: 'C',
  version: 1,
  creado: '2026-01-05T09:00:00.000Z',
  actualizado: '2026-01-05T09:00:00.000Z',
  propuestoPor: 'analista-impacto',
  confidencialidad: 'interno',
} as const;

function regla(
  id: string,
  vigencia: { desde?: string; hasta?: string },
  extra: Partial<ElementoDe<'RN'>> = {},
): ElementoDe<'RN'> {
  return {
    ...comunes,
    id,
    tipo: 'RN',
    objetivo: 'OBJ-001',
    condicion: 'monto menor o igual al máximo',
    accion: 'aprobar automáticamente',
    ...(vigencia.desde === undefined ? {} : { vigenteDesde: vigencia.desde }),
    ...(vigencia.hasta === undefined ? {} : { vigenteHasta: vigencia.hasta }),
    ...extra,
  };
}

/** Tres versiones de la regla 7, encadenadas con "reemplaza" y sin huecos ni superposiciones. */
const v1 = regla('RN-007', { hasta: '2026-03-31' }, { reemplazadoPor: 'RN-017' });
const v2 = regla(
  'RN-017',
  { desde: '2026-04-01', hasta: '2026-12-31' },
  { reemplaza: 'RN-007', reemplazadoPor: 'RN-021' },
);
const v3 = regla('RN-021', { desde: '2027-01-01' }, { reemplaza: 'RN-017' });
const otra = regla('RN-030', { desde: '2026-01-01' });

describe('familia de una regla', () => {
  it('reúne las versiones encadenadas con "reemplaza", desde cualquiera de ellas', () => {
    const todas = [v3, otra, v1, v2];
    for (const id of ['RN-007', 'RN-017', 'RN-021']) {
      expect(familiaDe(todas, id).map((r) => r.id)).toEqual(['RN-007', 'RN-017', 'RN-021']);
    }
    expect(familiaDe(todas, 'RN-030').map((r) => r.id)).toEqual(['RN-030']);
    expect(familiaDe(todas, 'RN-999')).toEqual([]);
  });
});

describe('vigencia (§10.6, §12.6-8)', () => {
  it('una cadena bien armada no tiene superposiciones ni huecos', () => {
    expect(revisarVigencias([v1, v2, v3, otra])).toEqual({ superposiciones: [], huecos: [] });
  });

  it('detecta dos versiones vigentes en las mismas fechas', () => {
    const solapada = { ...v2, vigenteDesde: '2026-03-15' };
    expect(revisarVigencias([v1, solapada, v3]).superposiciones).toEqual([
      { a: 'RN-007', b: 'RN-017', desde: '2026-03-15', hasta: '2026-03-31' },
    ]);
  });

  it('detecta una superposición con una vigencia abierta', () => {
    const sinTermino = regla('RN-007', { desde: '2026-01-01' }, { reemplazadoPor: 'RN-017' });
    expect(revisarVigencias([sinTermino, v2]).superposiciones).toEqual([
      { a: 'RN-007', b: 'RN-017', desde: '2026-04-01', hasta: '2026-12-31' },
    ]);
  });

  it('detecta los huecos entre versiones consecutivas', () => {
    const tardia = { ...v3, vigenteDesde: '2027-02-01' };
    expect(revisarVigencias([v1, v2, tardia]).huecos).toEqual([
      { antes: 'RN-017', despues: 'RN-021', desde: '2027-01-01', hasta: '2027-01-31' },
    ]);
  });

  it('el límite es inclusivo: terminar el 31 y empezar el 1 no es hueco ni superposición', () => {
    const r = revisarVigencias([v1, v2]);
    expect(r).toEqual({ superposiciones: [], huecos: [] });
  });

  it('reglas distintas pueden estar vigentes a la vez', () => {
    expect(
      revisarVigencias([otra, regla('RN-031', { desde: '2026-01-01' })]).superposiciones,
    ).toEqual([]);
  });

  it('una versión rechazada nunca estuvo vigente', () => {
    const rechazada = {
      ...v2,
      estado: 'rechazado',
      vigenteDesde: '2026-03-01',
    } as Elemento as ElementoDe<'RN'>;
    expect(revisarVigencias([v1, rechazada]).superposiciones).toEqual([]);
  });

  it('una vigencia que termina antes de empezar se reporta aparte', () => {
    const invertida = regla('RN-040', { desde: '2026-05-01', hasta: '2026-04-01' });
    expect(revisarVigencias([invertida]).invertidas).toEqual(['RN-040']);
  });
});

describe('vigencias: casos de borde', () => {
  it('una versión larga que contiene a otra corta da superposición, no hueco', () => {
    const larga = regla('RN-070', { desde: '2026-01-01', hasta: '2026-12-31' });
    const corta = regla(
      'RN-071',
      { desde: '2026-03-01', hasta: '2026-03-31' },
      { reemplaza: 'RN-070' },
    );
    const sigue = regla('RN-072', { desde: '2027-01-01' }, { reemplaza: 'RN-071' });
    const r = revisarVigencias([larga, corta, sigue]);
    expect(r.huecos).toEqual([]);
    expect(r.superposiciones).toEqual([
      { a: 'RN-070', b: 'RN-071', desde: '2026-03-01', hasta: '2026-03-31' },
    ]);
  });

  it('un "reemplazado por" equivocado no junta familias ajenas', () => {
    const mal = { ...otra, reemplazadoPor: 'RN-007' };
    expect(revisarVigencias([v1, v2, v3, mal]).superposiciones).toEqual([]);
  });
});

describe('qué regla aplicaba en una fecha', () => {
  const todas = [v1, v2, v3, otra];

  it('devuelve la versión vigente en cualquier fecha, desde cualquier versión de la familia', () => {
    expect(reglaVigente(todas, 'RN-021', '2025-06-30')).toMatchObject({
      ok: true,
      regla: { id: 'RN-007' },
    });
    expect(reglaVigente(todas, 'RN-007', '2026-03-31')).toMatchObject({
      ok: true,
      regla: { id: 'RN-007' },
    });
    expect(reglaVigente(todas, 'RN-007', '2026-04-01')).toMatchObject({
      ok: true,
      regla: { id: 'RN-017' },
    });
    expect(reglaVigente(todas, 'RN-017', '2030-01-01')).toMatchObject({
      ok: true,
      regla: { id: 'RN-021' },
    });
  });

  it('en un hueco no aplicaba ninguna versión', () => {
    const tardia = { ...v3, vigenteDesde: '2027-02-01' };
    expect(reglaVigente([v1, v2, tardia], 'RN-007', '2027-01-15')).toEqual({
      ok: false,
      motivo: 'ninguna',
      vigentes: [],
    });
  });

  it('con una superposición no elige: devuelve las dos versiones (§2-9)', () => {
    const solapada = { ...v2, vigenteDesde: '2026-03-15' };
    const r = reglaVigente([v1, solapada], 'RN-007', '2026-03-20');
    expect(r).toMatchObject({ ok: false, motivo: 'varias' });
    expect(r.ok ? [] : r.vigentes.map((x) => x.id)).toEqual(['RN-007', 'RN-017']);
  });

  it('no cuenta una versión rechazada ni una invertida', () => {
    const rechazada = { ...v2, estado: 'rechazado' } as Elemento as ElementoDe<'RN'>;
    expect(reglaVigente([v1, rechazada, v3], 'RN-007', '2026-05-01')).toMatchObject({
      ok: false,
      motivo: 'ninguna',
    });
    const invertida = { ...v2, vigenteDesde: '2026-12-31', vigenteHasta: '2026-04-01' };
    expect(reglaVigente([v1, invertida, v3], 'RN-007', '2026-05-01')).toMatchObject({
      ok: false,
      motivo: 'ninguna',
    });
  });

  it('rechaza una fecha mal formada', () => {
    expect(() => reglaVigente(todas, 'RN-007', '31-03-2026')).toThrow(/fecha/);
  });
});

describe('versión propia del elemento', () => {
  it('una nueva versión sube el número, conserva la creación y fecha la actualización', () => {
    const siguiente = nuevaVersion(
      v2,
      { titulo: 'Monto máximo (aclarado)' },
      '2026-06-01T12:00:00.000Z',
    );
    expect(siguiente).toMatchObject({
      id: 'RN-017',
      version: 2,
      titulo: 'Monto máximo (aclarado)',
      creado: comunes.creado,
      actualizado: '2026-06-01T12:00:00.000Z',
    });
    expect(v2.version).toBe(1);
  });

  it('no cambia el identificador, el tipo, la versión ni la creación', () => {
    for (const campo of ['tipo', 'creado', 'actualizado']) {
      expect(() => nuevaVersion(v2, { [campo]: 'x' }, '2026-06-01T12:00:00.000Z')).toThrow(campo);
    }
    expect(() => nuevaVersion(v2, {}, 'mañana')).toThrow(/instante/);
    expect(() => nuevaVersion(v2, { id: 'RN-099' } as never, '2026-06-01T12:00:00.000Z')).toThrow(
      /id/,
    );
    expect(() => nuevaVersion(v2, { version: 7 } as never, '2026-06-01T12:00:00.000Z')).toThrow(
      /version/,
    );
  });

  it('la actualización no puede ser anterior a la última', () => {
    expect(() => nuevaVersion(v2, {}, '2025-01-01T00:00:00.000Z')).toThrow(/anterior/);
  });
});

describe('cadena de reemplazos', () => {
  it('una cadena coherente no tiene problemas', () => {
    expect(revisarReemplazos([v1, v2, v3, otra])).toEqual([]);
  });

  it('reemplazado por debe coincidir con quien lo reemplaza', () => {
    const mal = { ...v1, reemplazadoPor: 'RN-030' };
    expect(revisarReemplazos([mal, v2, v3, otra])).toEqual(
      expect.arrayContaining([expect.stringMatching(/RN-007.*RN-030/)]),
    );
  });

  it('un elemento reemplazado debe indicarlo', () => {
    const sinIndicar: Record<string, unknown> = { ...v1 };
    delete sinIndicar.reemplazadoPor;
    expect(revisarReemplazos([sinIndicar as ElementoDe<'RN'>, v2, v3])).toEqual([
      'RN-007 está reemplazado por RN-017 y no lo indica.',
    ]);
  });

  it('un elemento no puede ser reemplazado por dos', () => {
    const doble = regla('RN-050', { desde: '2027-01-01' }, { reemplaza: 'RN-017' });
    expect(revisarReemplazos([v1, v2, v3, doble]).join(' ')).toMatch(/RN-017.*dos|dos.*RN-017/);
  });

  it('una cadena no puede cerrarse en un ciclo', () => {
    const a = regla('RN-060', {}, { reemplaza: 'RN-061', reemplazadoPor: 'RN-061' });
    const b = regla('RN-061', {}, { reemplaza: 'RN-060', reemplazadoPor: 'RN-060' });
    expect(revisarReemplazos([a, b])).toEqual([
      'La cadena de reemplazos se cierra en un ciclo: RN-060, RN-061.',
    ]);
  });
});
