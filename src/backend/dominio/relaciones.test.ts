import { describe, expect, it } from 'vitest';

import type { Elemento } from '../../shared/dominio/elementos.js';
import {
  agregarRelacion,
  entrantes,
  RELACIONES,
  relacionesDeAtributos,
  salientes,
  unirRelaciones,
  type Relacion,
} from './relaciones.js';

const comunes = {
  titulo: 't',
  descripcion: 'd',
  estado: 'supuesto',
  origen: { tipo: 'persona', nombre: 'Interesado (ficticio)' },
  modoOrigen: 'A',
  version: 1,
  creado: '2026-01-05T09:00:00.000Z',
  actualizado: '2026-01-05T09:00:00.000Z',
  propuestoPor: 'entrevistador',
  confidencialidad: 'interno',
} as const;

const r = (origen: string, tipo: Relacion['tipo'], destino: string): Relacion => ({
  origen,
  tipo,
  destino,
});

function agregar(existentes: readonly Relacion[], nueva: Relacion): readonly Relacion[] {
  const res = agregarRelacion(existentes, nueva);
  if (!res.ok) throw new Error(res.motivo);
  return res.relaciones;
}

const motivo = (existentes: readonly Relacion[], nueva: Relacion) => {
  const res = agregarRelacion(existentes, nueva);
  return res.ok ? '' : res.motivo;
};

describe('relaciones (§12.5)', () => {
  it('hay exactamente las 10 relaciones con nombre, cada una con su inverso', () => {
    expect(Object.values(RELACIONES).map((x) => x.directa)).toEqual([
      'depende de',
      'aplica la regla',
      'cubre el objetivo',
      'entra en conflicto con',
      'refina',
      'se verifica con',
      'reemplaza',
      'responde a',
      'mitiga',
      'origina',
    ]);
    expect(Object.values(RELACIONES).map((x) => x.inversa)).toEqual([
      'es requerido por',
      'es aplicada por',
      'es cubierto por',
      'entra en conflicto con',
      'es refinado por',
      'verifica',
      'es reemplazado por',
      'es respondida por',
      'es mitigado por',
      'es originado por',
    ]);
  });

  it('se registra una vez y el inverso se deduce con su nombre', () => {
    const rs = agregar([], r('RF-021', 'aplica-regla', 'RN-007'));
    expect(rs).toHaveLength(1);
    expect(salientes(rs, 'RF-021')).toEqual([
      { tipo: 'aplica-regla', nombre: 'aplica la regla', otro: 'RN-007' },
    ]);
    expect(entrantes(rs, 'RN-007')).toEqual([
      { tipo: 'aplica-regla', nombre: 'es aplicada por', otro: 'RF-021' },
    ]);
    expect(salientes(rs, 'RN-007')).toEqual([]);
    expect(entrantes(rs, 'RF-021')).toEqual([]);
  });

  it('cada ejemplo de la tabla se registra y se lee en los dos sentidos', () => {
    const ejemplos = [
      r('RF-034', 'depende-de', 'RF-021'),
      r('RF-021', 'aplica-regla', 'RN-007'),
      r('RF-021', 'cubre-objetivo', 'OBJ-002'),
      r('RN-007', 'conflicto', 'RN-012'),
      r('RF-211', 'refina', 'RF-021'),
      r('RF-021', 'se-verifica-con', 'CA-211'),
      r('RN-017', 'reemplaza', 'RN-007'),
      r('DEC-005', 'responde-a', 'PA-009'),
      r('RF-040', 'mitiga', 'RIE-003'),
      r('BR-006', 'origina', 'RF-052'),
    ];
    let rs: readonly Relacion[] = [];
    for (const e of ejemplos) rs = agregar(rs, e);
    expect(rs).toHaveLength(10);
    for (const e of ejemplos) {
      expect(salientes(rs, e.origen).map((x) => x.otro)).toContain(e.destino);
      // El conflicto es simétrico: el otro extremo lo ve como saliente, con el mismo nombre.
      const vistas = e.tipo === 'conflicto' ? salientes(rs, e.destino) : entrantes(rs, e.destino);
      expect(vistas).toContainEqual({
        tipo: e.tipo,
        nombre: e.tipo === 'conflicto' ? RELACIONES[e.tipo].directa : RELACIONES[e.tipo].inversa,
        otro: e.origen,
      });
    }
  });

  it('no se puede registrar dos veces la misma relación', () => {
    const rs = agregar([], r('RF-034', 'depende-de', 'RF-021'));
    expect(motivo(rs, r('RF-034', 'depende-de', 'RF-021'))).toMatch(/ya está registrada/);
  });

  it('el conflicto es simétrico: registrarlo al revés también es duplicarlo', () => {
    const rs = agregar([], r('RN-007', 'conflicto', 'RN-012'));
    expect(motivo(rs, r('RN-012', 'conflicto', 'RN-007'))).toMatch(/ya está registrada/);
    expect(salientes(rs, 'RN-012')).toEqual([
      { tipo: 'conflicto', nombre: 'entra en conflicto con', otro: 'RN-007' },
    ]);
  });

  it('una relación asimétrica al revés no es un duplicado', () => {
    const rs = agregar([], r('RF-034', 'depende-de', 'RF-021'));
    expect(agregarRelacion(rs, r('RF-021', 'depende-de', 'RF-034')).ok).toBe(true);
  });

  it('rechaza un elemento relacionado consigo mismo, identificadores mal formados y tipos desconocidos', () => {
    expect(motivo([], r('RF-001', 'depende-de', 'RF-001'))).toMatch(/consigo mismo/);
    expect(motivo([], r('RF-1', 'depende-de', 'RF-002'))).toMatch(/identificador/);
    expect(
      motivo([], { origen: 'RF-001', tipo: 'parecido' as Relacion['tipo'], destino: 'RF-002' }),
    ).toMatch(/relación desconocida/);
  });

  it('el destino tiene el tipo que la relación nombra', () => {
    expect(motivo([], r('RF-001', 'aplica-regla', 'RF-002'))).toMatch(/regla de negocio/i);
    expect(motivo([], r('RF-001', 'cubre-objetivo', 'RN-002'))).toMatch(/objetivo/i);
    expect(motivo([], r('RF-001', 'se-verifica-con', 'RN-002'))).toMatch(/criterio/i);
    expect(motivo([], r('DEC-001', 'responde-a', 'RF-002'))).toMatch(/pregunta/i);
    expect(motivo([], r('RF-001', 'mitiga', 'RF-002'))).toMatch(/riesgo/i);
  });

  it('refina y reemplaza relacionan elementos del mismo tipo', () => {
    expect(motivo([], r('RF-211', 'refina', 'RN-021'))).toMatch(/mismo tipo/);
    expect(motivo([], r('RN-017', 'reemplaza', 'RF-007'))).toMatch(/mismo tipo/);
  });

  it('agregar no modifica la lista recibida', () => {
    const rs: readonly Relacion[] = Object.freeze([r('RF-034', 'depende-de', 'RF-021')]);
    const nuevas = agregar(rs, r('RF-021', 'cubre-objetivo', 'OBJ-001'));
    expect(rs).toHaveLength(1);
    expect(nuevas).toHaveLength(2);
  });
});

describe('relaciones que salen de los atributos', () => {
  const rf: Elemento = {
    ...comunes,
    id: 'RF-021',
    tipo: 'RF',
    objetivo: 'OBJ-002',
    reglas: ['RN-007'],
    criterios: ['CA-211'],
  };
  const ca: Elemento = {
    ...comunes,
    id: 'CA-211',
    tipo: 'CA',
    dado: 'x',
    cuando: 'y',
    entonces: 'z',
    verifica: 'RF-021',
  };

  it('objetivo, reglas, criterios, verifica y reemplaza son relaciones, no un registro aparte', () => {
    expect(relacionesDeAtributos(rf)).toEqual([
      r('RF-021', 'cubre-objetivo', 'OBJ-002'),
      r('RF-021', 'aplica-regla', 'RN-007'),
      r('RF-021', 'se-verifica-con', 'CA-211'),
    ]);
    expect(relacionesDeAtributos(ca)).toEqual([r('RF-021', 'se-verifica-con', 'CA-211')]);
    expect(
      relacionesDeAtributos({
        ...comunes,
        id: 'RN-017',
        tipo: 'RN',
        objetivo: 'OBJ-001',
        condicion: 'c',
        accion: 'a',
        reemplaza: 'RN-007',
      }),
    ).toEqual([r('RN-017', 'cubre-objetivo', 'OBJ-001'), r('RN-017', 'reemplaza', 'RN-007')]);
  });

  it('unir relaciones de atributos y registradas no duplica la misma relación', () => {
    const todas = unirRelaciones([rf, ca], [r('RF-034', 'depende-de', 'RF-021')]);
    expect(todas).toHaveLength(4);
    expect(entrantes(todas, 'RF-021')).toEqual([
      { tipo: 'depende-de', nombre: 'es requerido por', otro: 'RF-034' },
    ]);
    expect(motivo(todas, r('RF-021', 'aplica-regla', 'RN-007'))).toMatch(/ya está registrada/);
  });
});
