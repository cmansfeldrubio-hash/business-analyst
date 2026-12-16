import { describe, expect, it } from 'vitest';

import { ESTADOS, ESTADOS_FINALES, type Estado } from '../../shared/dominio/estados.js';
import { ROLES_PROPONENTES } from '../../shared/dominio/elementos.js';
import {
  TRANSICIONES,
  validarTransicion,
  type Causante,
  type Desde,
  type Transicion,
} from './estados.js';

const rol = (r: (typeof ROLES_PROPONENTES)[number]): Causante => ({ tipo: 'rol', rol: r });
const USUARIO: Causante = { tipo: 'usuario' };
const VIA_SC: Causante = { tipo: 'usuario-via-sc', solicitud: 'SC-001' };
const CAUSANTES: readonly Causante[] = [...ROLES_PROPONENTES.map(rol), USUARIO, VIA_SC];
const DESDE: readonly Desde[] = ['nuevo', ...ESTADOS];

const permitida = (t: Transicion) => validarTransicion(t).ok;
const motivo = (t: Transicion) => {
  const r = validarTransicion(t);
  return r.ok ? '' : r.motivo;
};

/**
 * La tabla de §12.4 escrita a mano, aparte de la implementación: (desde, hacia, nueva versión,
 * quién). "Cualquier rol interno" = los cinco roles que proponen; "autoridad" = el usuario
 * (ADR 0002). Una nueva versión de un supuesto o por validar conserva su estado: el paso de supuesto
 * a por validar es solo del orquestador.
 */
function esperada({ desde, hacia, nuevaVersion, causante }: Transicion): boolean {
  const esRol = causante.tipo === 'rol';
  const editable = (e: Desde) => e === 'supuesto' || e === 'por-validar';
  if (desde === 'nuevo') return esRol && !nuevaVersion && editable(hacia);
  if (desde === 'supuesto' && hacia === 'por-validar' && !nuevaVersion)
    return esRol && causante.rol === 'orquestador';
  if (editable(desde) && hacia === 'confirmado' && !nuevaVersion)
    return causante.tipo === 'usuario';
  if (editable(desde) && hacia === 'rechazado' && !nuevaVersion) return causante.tipo === 'usuario';
  // ADR 0007: fusión y corrección de identificador de algo no confirmado
  if (editable(desde) && hacia === 'obsoleto' && !nuevaVersion) return causante.tipo === 'usuario';
  if (editable(desde) && desde === hacia && nuevaVersion) return esRol;
  if (desde === 'confirmado' && hacia === 'confirmado' && nuevaVersion)
    return causante.tipo === 'usuario-via-sc';
  if (desde === 'confirmado' && hacia === 'obsoleto' && !nuevaVersion)
    return causante.tipo === 'usuario-via-sc';
  return false;
}

describe('máquina de estados (§12.4)', () => {
  it('cada fila de la tabla está permitida para quien la provoca', () => {
    const filas: Transicion[] = [
      { desde: 'nuevo', hacia: 'supuesto', nuevaVersion: false, causante: rol('entrevistador') },
      {
        desde: 'nuevo',
        hacia: 'por-validar',
        nuevaVersion: false,
        causante: rol('analista-fuentes'),
      },
      {
        desde: 'supuesto',
        hacia: 'por-validar',
        nuevaVersion: false,
        causante: rol('orquestador'),
      },
      { desde: 'supuesto', hacia: 'confirmado', nuevaVersion: false, causante: USUARIO },
      { desde: 'por-validar', hacia: 'confirmado', nuevaVersion: false, causante: USUARIO },
      {
        desde: 'por-validar',
        hacia: 'rechazado',
        nuevaVersion: false,
        causante: USUARIO,
        motivo: 'No aplica al negocio',
      },
      { desde: 'supuesto', hacia: 'supuesto', nuevaVersion: true, causante: rol('entrevistador') },
      {
        desde: 'por-validar',
        hacia: 'por-validar',
        nuevaVersion: true,
        causante: rol('analista-impacto'),
      },
      { desde: 'confirmado', hacia: 'confirmado', nuevaVersion: true, causante: VIA_SC },
      { desde: 'confirmado', hacia: 'obsoleto', nuevaVersion: false, causante: VIA_SC },
      { desde: 'supuesto', hacia: 'obsoleto', nuevaVersion: false, causante: USUARIO },
      { desde: 'por-validar', hacia: 'obsoleto', nuevaVersion: false, causante: USUARIO },
    ];
    for (const t of filas) expect([t, motivo(t)]).toEqual([t, '']);
  });

  it('toda combinación fuera de la tabla se rechaza con un motivo legible', () => {
    let revisadas = 0;
    for (const desde of DESDE)
      for (const hacia of ESTADOS)
        for (const nuevaVersion of [false, true])
          for (const causante of CAUSANTES) {
            const t: Transicion = { desde, hacia, nuevaVersion, causante, motivo: 'motivo' };
            revisadas++;
            expect([t, permitida(t)]).toEqual([t, esperada(t)]);
            if (!esperada(t)) expect(motivo(t)).toMatch(/^[A-ZÁÉÍÓÚ¿].{15,}\.$/);
          }
    expect(revisadas).toBe(6 * 5 * 2 * 7);
  });

  it('un rol interno nunca produce el estado confirmado', () => {
    for (const desde of DESDE)
      for (const nuevaVersion of [false, true])
        for (const r of ROLES_PROPONENTES) {
          const t: Transicion = { desde, hacia: 'confirmado', nuevaVersion, causante: rol(r) };
          expect(permitida(t)).toBe(false);
        }
    expect(
      motivo({
        desde: 'por-validar',
        hacia: 'confirmado',
        nuevaVersion: false,
        causante: rol('orquestador'),
      }),
    ).toMatch(/aprobación explícita/);
  });

  it('un confirmado solo cambia mediante una solicitud de cambio aprobada', () => {
    const t: Transicion = {
      desde: 'confirmado',
      hacia: 'confirmado',
      nuevaVersion: true,
      causante: USUARIO,
    };
    expect(motivo(t)).toMatch(/solicitud de cambio/);
  });

  it('una nueva versión no sirve para saltarse al orquestador', () => {
    for (const r of ROLES_PROPONENTES) {
      expect(
        permitida({
          desde: 'supuesto',
          hacia: 'por-validar',
          nuevaVersion: true,
          causante: rol(r),
        }),
      ).toBe(false);
      expect(
        permitida({
          desde: 'por-validar',
          hacia: 'supuesto',
          nuevaVersion: true,
          causante: rol(r),
        }),
      ).toBe(false);
    }
  });

  it('obsoleto y rechazado son finales', () => {
    expect(ESTADOS_FINALES).toEqual(['obsoleto', 'rechazado']);
    for (const desde of ESTADOS_FINALES)
      for (const hacia of ESTADOS)
        for (const causante of CAUSANTES) {
          const t: Transicion = { desde, hacia, nuevaVersion: true, causante };
          expect(motivo(t)).toMatch(/final/);
        }
  });

  it('rechazar exige un motivo', () => {
    const t: Transicion = {
      desde: 'supuesto',
      hacia: 'rechazado',
      nuevaVersion: false,
      causante: USUARIO,
    };
    expect(motivo(t)).toMatch(/motivo/);
    expect(permitida({ ...t, motivo: '   ' })).toBe(false);
    expect(permitida({ ...t, motivo: 'Duplicado de RF-002' })).toBe(true);
  });

  it('quedarse en el mismo estado sin nueva versión no es una transición', () => {
    for (const e of ['supuesto', 'por-validar', 'confirmado'] satisfies Estado[]) {
      expect(
        motivo({ desde: e, hacia: e, nuevaVersion: false, causante: rol('entrevistador') }),
      ).toMatch(/nueva versión/);
    }
  });

  it('la tabla tiene una regla por fila de §12.4, con su condición', () => {
    expect(TRANSICIONES).toHaveLength(9);
    for (const r of TRANSICIONES) expect(r.condicion.length).toBeGreaterThan(10);
  });
});
