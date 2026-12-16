import { describe, expect, it } from 'vitest';

import { validarElemento, type Elemento, type ErrorDeForma } from './elementos.js';
import {
  ROLES_HUMANOS,
  USUARIO,
  aQuienConsultar,
  aporteDeInteresado,
  aportesDe,
  buscarInteresado,
  duenoDeNegocio,
  interesadosVigentes,
  normalizarNombre,
  validarInteresado,
  validarInteresados,
  type Interesado,
} from './personas.js';

/** Atributos comunes válidos (§12.2), con la misma forma que en `elementos.test.ts`. */
const comunes = {
  titulo: 'Aprobación automática',
  descripcion: 'El sistema aprueba solo las solicitudes que cumplen la regla.',
  estado: 'supuesto',
  origen: { tipo: 'documento', nombre: 'Política de créditos (ficticia)' },
  modoOrigen: 'A',
  version: 1,
  creado: '2026-01-05T09:00:00.000Z',
  actualizado: '2026-01-05T09:00:00.000Z',
  propuestoPor: 'entrevistador',
  confidencialidad: 'interno',
} as const;

/** Una regla de negocio válida, sin autoridad ni etiquetas salvo que se pidan. */
function regla(extra: Partial<Record<string, unknown>> = {}): Elemento {
  return {
    ...comunes,
    id: 'RN-007',
    tipo: 'RN',
    objetivo: 'OBJ-001',
    condicion: 'monto menor o igual al máximo',
    accion: 'aprobar automáticamente',
    ...extra,
  };
}

function requisito(extra: Partial<Record<string, unknown>> = {}): Elemento {
  return { ...comunes, id: 'RF-001', tipo: 'RF', objetivo: 'OBJ-001', ...extra };
}

function supuesto(extra: Partial<Record<string, unknown>> = {}): Elemento {
  return { ...comunes, id: 'SUP-001', tipo: 'SUP', ...extra };
}

// Interesados ficticios (§21.2): ningún dato personal real.
const ana: Interesado = { nombre: 'Ana Rojas', area: 'Riesgo', reglas: ['RN-007'] };
const bruno: Interesado = { nombre: 'Bruno Díaz', area: 'Comercial', ambitos: ['Créditos'] };
const carla: Interesado = { nombre: 'Carla Soto', area: 'Operaciones', ambitos: ['créditos'] };
const dario: Interesado = { nombre: 'Darío Muñoz', area: 'Cobranza', reglas: ['RN-007'] };

const atributos = (errores: readonly ErrorDeForma[]) => errores.map((e) => e.atributo);

function errores(valor: unknown): readonly ErrorDeForma[] {
  const r = validarInteresado(valor);
  return r.ok ? [] : r.errores;
}

describe('roles humanos y usuario único (§3, ADR 0002)', () => {
  it('[§3] hay exactamente los cinco roles humanos con su nombre', () => {
    expect(ROLES_HUMANOS).toEqual({
      informante: 'Informante',
      autoridad: 'Autoridad',
      validador: 'Validador',
      lector: 'Lector',
      'dueno-documento': 'Dueño del documento',
    });
  });

  it('[§3] el usuario único tiene los cinco roles (ADR 0002)', () => {
    expect(USUARIO.id).toBe('usuario');
    expect(USUARIO.nombre.trim()).not.toBe('');
    expect([...USUARIO.roles].sort()).toEqual(Object.keys(ROLES_HUMANOS).sort());
    expect(new Set(USUARIO.roles).size).toBe(5);
  });
});

describe('interesados como datos (§3.1, ADR 0002)', () => {
  it('[§3.1] acepta un interesado con nombre, área, reglas, ámbitos y notas', () => {
    const completo = {
      nombre: 'Ana Rojas',
      area: 'Riesgo',
      reglas: ['RN-007', 'RN-010'],
      ambitos: ['créditos', 'cobranza'],
      notas: 'Disponible los martes.',
    };
    const r = validarInteresado(completo);
    expect(r).toEqual({ ok: true, interesado: completo });
    expect(validarInteresado({ nombre: 'Bruno Díaz' })).toEqual({
      ok: true,
      interesado: { nombre: 'Bruno Díaz' },
    });
  });

  it('[§3.1] el nombre es obligatorio y no vacío', () => {
    expect(atributos(errores({ area: 'Riesgo' }))).toEqual(['nombre']);
    expect(atributos(errores({ nombre: '   ' }))).toEqual(['nombre']);
  });

  it('[§3.1] rechaza tipos equivocados y reglas que no son referencias RN', () => {
    const r = errores({ nombre: 'Ana Rojas', area: 3, reglas: ['RF-001'], ambitos: 'créditos' });
    // Como en `validarElemento`, una lista de referencias se reporta entera (`esquema.ts`)
    expect(atributos(r).sort()).toEqual(['ambitos', 'area', 'reglas'].sort());
  });

  it('[§3] un interesado no puede llevar roles ni permisos de aprobación', () => {
    // Dado un interesado al que se le intenta dar poder de decisión
    const r = errores({ nombre: 'Ana Rojas', roles: ['autoridad'], puedeAprobar: true });
    // Entonces se rechaza: los roles son solo del usuario
    expect(atributos(r)).toEqual(['roles', 'puedeAprobar']);
    expect(validarInteresado({ nombre: 'Ana Rojas', roles: [] }).ok).toBe(false);
  });

  it('[§3.1] rechaza atributos desconocidos y lo que no es un objeto', () => {
    expect(atributos(errores({ nombre: 'Ana Rojas', telefono: '000' }))).toEqual(['telefono']);
    expect(validarInteresado(null).ok).toBe(false);
    expect(validarInteresado('Ana Rojas').ok).toBe(false);
  });

  it('[§3.1] el nombre se normaliza: espacios, mayúsculas y tildes', () => {
    expect(normalizarNombre('María  Pérez ')).toBe(normalizarNombre('maria perez'));
    expect(normalizarNombre('  MARÍA   PÉREZ')).toBe('maria perez');
    expect(normalizarNombre('Darío Muñoz')).toBe(normalizarNombre('dario munoz'));
    expect(normalizarNombre('Ana Rojas')).not.toBe(normalizarNombre('Ana Rosas'));
  });

  it('[§3.1] dos interesados con el mismo nombre normalizado son un error', () => {
    expect(validarInteresados([ana, bruno, carla])).toEqual([]);
    const r = validarInteresados([ana, bruno, { nombre: ' ana  ROJAS' }]);
    expect(atributos(r)).toEqual(['interesados[2].nombre']);
  });

  it('[§3.1] busca un interesado por su nombre normalizado', () => {
    expect(buscarInteresado('ANA rojas ', [bruno, ana])).toBe(ana);
    expect(buscarInteresado('Dario Munoz', [dario])).toBe(dario);
    expect(buscarInteresado('Elena Vidal', [ana, bruno])).toBeUndefined();
  });
});

describe('Hecho cuando (a): lo que trae un interesado queda por validar (§3.1)', () => {
  it('[§3.1] Hecho cuando (a): el aporte queda "por-validar" con el nombre del interesado', () => {
    // Dado un dato traído por un interesado y todavía sin confirmar
    const aporte = aporteDeInteresado('Bruno Díaz');
    // Entonces queda por validar y su origen es esa persona
    expect(aporte).toEqual({
      estado: 'por-validar',
      origen: { tipo: 'persona', nombre: 'Bruno Díaz' },
    });
  });

  it('[§3.1] Hecho cuando (a): el elemento con ese aporte es válido y se consulta a quien lo trajo', () => {
    // Dado un supuesto sin dueño ni responsable, armado con el aporte de un interesado
    const e = supuesto({ ...aporteDeInteresado('Bruno Díaz') });
    // Entonces pasa el validador de forma y no queda confirmado
    expect(validarElemento(e).ok).toBe(true);
    expect(e.estado).toBe('por-validar');
    expect(e.confirmadoPor).toBeUndefined();
    // Y a quien consultar es ese interesado, con su registro
    expect(aQuienConsultar(e, [ana, bruno])).toEqual({
      tipo: 'una',
      nombre: 'Bruno Díaz',
      interesado: bruno,
    });
  });

  it('[§3.1] Hecho cuando (a): quien debe confirmarlo queda como responsable y se le consulta', () => {
    // Dado un informante que trae una regla cuya autoridad es otra persona
    const aporte = aporteDeInteresado(' Bruno Díaz ', 'Ana Rojas');
    expect(aporte).toEqual({
      estado: 'por-validar',
      origen: { tipo: 'persona', nombre: 'Bruno Díaz' },
      responsable: 'Ana Rojas',
    });
    // Entonces se consulta a la autoridad, no al informante
    const e = regla({ id: 'RN-020', ...aporte });
    expect(validarElemento(e).ok).toBe(true);
    expect(aQuienConsultar(e, [ana, bruno])).toEqual({
      tipo: 'una',
      nombre: 'Ana Rojas',
      interesado: ana,
    });
    // Un nombre vacío de quien confirma no se guarda
    expect(aporteDeInteresado('Bruno Díaz', '  ')).toEqual(aporteDeInteresado('Bruno Díaz'));
  });

  it('[§3.1] Hecho cuando (a): sin nombre no hay aporte de interesado', () => {
    expect(() => aporteDeInteresado('')).toThrow(Error);
    expect(() => aporteDeInteresado('   ')).toThrow(Error);
  });

  it('[§3.1] los aportes de un interesado son los elementos cuyo origen es esa persona', () => {
    const suyo = supuesto({ id: 'SUP-001', ...aporteDeInteresado('bruno  diaz') });
    const otro = supuesto({ id: 'SUP-002', ...aporteDeInteresado('Carla Soto') });
    const deDocumento = supuesto({
      id: 'SUP-003',
      origen: { tipo: 'documento', nombre: 'Bruno Díaz' },
    });
    expect(aportesDe(bruno, [suyo, otro, deDocumento])).toEqual([suyo]);
    expect(aportesDe(dario, [suyo, otro, deDocumento])).toEqual([]);
  });
});

describe('Hecho cuando (b): dueño de negocio de un elemento (§3.1)', () => {
  it('[§3.1] Hecho cuando (b): la autoridad de la regla es su dueño, aunque no esté registrada', () => {
    expect(duenoDeNegocio(regla({ autoridad: 'ana  ROJAS' }), [bruno, ana])).toEqual({
      tipo: 'una',
      nombre: 'ana  ROJAS',
      interesado: ana,
    });
    // Una autoridad que no está entre los interesados da 'una' sin registro
    const r = duenoDeNegocio(regla({ autoridad: 'Elena Vidal' }), [bruno]);
    expect(r).toEqual({ tipo: 'una', nombre: 'Elena Vidal' });
    expect(r.tipo === 'una' && r.interesado).toBeFalsy();
  });

  it('[§3.1] Hecho cuando (b): el interesado que lista la regla es su dueño', () => {
    expect(duenoDeNegocio(regla(), [bruno, ana])).toEqual({
      tipo: 'una',
      nombre: 'Ana Rojas',
      interesado: ana,
    });
  });

  it('[§3.1] Hecho cuando (b): autoridad y reglas que nombran a la misma persona dan uno solo', () => {
    const r = duenoDeNegocio(regla({ autoridad: 'ANA ROJAS' }), [ana]);
    expect(r.tipo).toBe('una');
    expect(r.tipo === 'una' && r.interesado).toBe(ana);
  });

  it('[§3.1] Hecho cuando (b): sin dueño específico, lo es quien tiene el ámbito de una etiqueta', () => {
    const e = requisito({ etiquetas: ['Créditos '] });
    expect(duenoDeNegocio(e, [ana, bruno])).toEqual({
      tipo: 'una',
      nombre: 'Bruno Díaz',
      interesado: bruno,
    });
    // Una regla sin autoridad ni interesados que la listen también cae al ámbito
    expect(duenoDeNegocio(regla({ id: 'RN-020', etiquetas: ['creditos'] }), [ana, bruno])).toEqual({
      tipo: 'una',
      nombre: 'Bruno Díaz',
      interesado: bruno,
    });
  });

  it('[§3.1] Hecho cuando (b): el dueño específico de la regla prevalece sobre el ámbito', () => {
    const e = regla({ etiquetas: ['créditos'] });
    // Bruno y Carla tienen el ámbito, pero Ana es dueña específica de RN-007
    expect(duenoDeNegocio(e, [bruno, carla, ana])).toEqual({
      tipo: 'una',
      nombre: 'Ana Rojas',
      interesado: ana,
    });
    expect(
      duenoDeNegocio(regla({ autoridad: 'Elena Vidal', etiquetas: ['créditos'] }), [bruno]),
    ).toEqual({ tipo: 'una', nombre: 'Elena Vidal' });
  });

  it('[§3.1] Hecho cuando (b): dos dueños distintos son un conflicto y no se elige (§2)', () => {
    // Dos interesados listan la misma regla
    const porReglas = duenoDeNegocio(regla(), [ana, dario]);
    expect(porReglas.tipo).toBe('conflicto');
    expect(porReglas.tipo === 'conflicto' && [...porReglas.nombres].sort()).toEqual(
      ['Ana Rojas', 'Darío Muñoz'].sort(),
    );
    // La autoridad nombra a otra persona que quien lista la regla
    const porAutoridad = duenoDeNegocio(regla({ autoridad: 'Elena Vidal' }), [ana]);
    expect(porAutoridad.tipo === 'conflicto' && [...porAutoridad.nombres].sort()).toEqual(
      ['Ana Rojas', 'Elena Vidal'].sort(),
    );
    // Dos interesados con el mismo ámbito
    const porAmbito = duenoDeNegocio(requisito({ etiquetas: ['créditos'] }), [bruno, carla]);
    expect(porAmbito.tipo === 'conflicto' && [...porAmbito.nombres].sort()).toEqual(
      ['Bruno Díaz', 'Carla Soto'].sort(),
    );
  });

  it('[§3.1] Hecho cuando (b): sin candidatos no hay dueño', () => {
    expect(duenoDeNegocio(requisito(), [ana, bruno])).toEqual({ tipo: 'ninguna' });
    expect(duenoDeNegocio(requisito({ etiquetas: ['cobranza'] }), [ana, bruno])).toEqual({
      tipo: 'ninguna',
    });
    expect(duenoDeNegocio(regla({ id: 'RN-020' }), [ana, dario])).toEqual({ tipo: 'ninguna' });
    expect(duenoDeNegocio(regla(), [])).toEqual({ tipo: 'ninguna' });
  });

  it('[§3.1] Hecho cuando (b): las reglas de un interesado solo cuentan para reglas', () => {
    // Un requisito con el mismo número que una regla no la hereda
    expect(duenoDeNegocio(requisito({ id: 'RF-007' }), [ana])).toEqual({ tipo: 'ninguna' });
  });
});

describe('Hecho cuando (b): a quién consultar un elemento (§3.1)', () => {
  const interesados = [ana, bruno, carla];

  it('[§3.1] Hecho cuando (b): primero "validar con" del supuesto', () => {
    const e = supuesto({
      validarCon: 'carla soto',
      responsable: 'Bruno Díaz',
      etiquetas: ['créditos'],
      origen: { tipo: 'persona', nombre: 'Ana Rojas' },
    });
    expect(aQuienConsultar(e, interesados)).toEqual({
      tipo: 'una',
      nombre: 'carla soto',
      interesado: carla,
    });
  });

  it('[§3.1] Hecho cuando (b): luego el responsable', () => {
    const e = regla({
      responsable: 'Elena Vidal',
      autoridad: 'Ana Rojas',
      origen: { tipo: 'persona', nombre: 'Bruno Díaz' },
    });
    expect(aQuienConsultar(e, interesados)).toEqual({ tipo: 'una', nombre: 'Elena Vidal' });
    expect(aQuienConsultar(requisito({ responsable: 'BRUNO DIAZ' }), interesados)).toEqual({
      tipo: 'una',
      nombre: 'BRUNO DIAZ',
      interesado: bruno,
    });
  });

  it('[§3.1] Hecho cuando (b): luego el dueño de negocio, antes que el origen', () => {
    const e = regla({ origen: { tipo: 'persona', nombre: 'Bruno Díaz' } });
    expect(aQuienConsultar(e, interesados)).toEqual({
      tipo: 'una',
      nombre: 'Ana Rojas',
      interesado: ana,
    });
  });

  it('[§3.1] Hecho cuando (b): un conflicto de dueños se muestra, no cae al origen (§2)', () => {
    const e = requisito({
      etiquetas: ['créditos'],
      origen: { tipo: 'persona', nombre: 'Ana Rojas' },
    });
    const r = aQuienConsultar(e, interesados);
    expect(r.tipo).toBe('conflicto');
    expect(r.tipo === 'conflicto' && [...r.nombres].sort()).toEqual(
      ['Bruno Díaz', 'Carla Soto'].sort(),
    );
  });

  it('[§3.1] Hecho cuando (b): sin dueño, la persona de origen', () => {
    const e = requisito({ origen: { tipo: 'persona', nombre: 'Elena Vidal' } });
    expect(aQuienConsultar(e, interesados)).toEqual({ tipo: 'una', nombre: 'Elena Vidal' });
  });

  it('[§3.1] Hecho cuando (b): un origen que no es persona no da a quién consultar', () => {
    // El origen de `comunes` es un documento
    expect(aQuienConsultar(requisito(), interesados)).toEqual({ tipo: 'ninguna' });
    const reunion = requisito({ origen: { tipo: 'reunion', nombre: 'Comité de créditos' } });
    expect(aQuienConsultar(reunion, interesados)).toEqual({ tipo: 'ninguna' });
  });
});

describe('corrección de nombres de interesados (ADR 0005)', () => {
  const vieja: Interesado = { nombre: 'Ana Rojs', area: 'Riesgo', corregidoA: 'Ana Rojas' };
  const buena: Interesado = { nombre: 'Ana Rojas', area: 'Riesgo', reglas: ['RN-007'] };

  it('[ADR 0005] corregidoA es un atributo válido de un interesado', () => {
    expect(errores(vieja)).toEqual([]);
    expect(atributos(errores({ nombre: 'Ana Rojs', corregidoA: '' }))).toEqual(['corregidoA']);
  });

  it('[ADR 0005] buscarInteresado sigue la corrección hasta el nombre bueno', () => {
    // Dado la fila vieja con corregidoA y la buena
    const lista = [vieja, buena];
    // Cuando se busca por el nombre mal escrito (con otra forma)
    // Entonces devuelve la fila con el nombre bueno
    expect(buscarInteresado('ana  rojs', lista)).toEqual(buena);
    expect(buscarInteresado('Ana Rojas', lista)).toEqual(buena);
  });

  it('[ADR 0005] interesadosVigentes excluye la fila corregida', () => {
    expect(interesadosVigentes([vieja, buena, bruno])).toEqual([buena, bruno]);
  });

  it('[ADR 0005] la fila corregida no cuenta como dueño de negocio', () => {
    // Dado una fila vieja que lista la regla y la buena que no
    const viejaConRegla: Interesado = { ...vieja, reglas: ['RN-007'] };
    const buenaSinRegla: Interesado = { nombre: 'Ana Rojas', area: 'Riesgo' };
    // Entonces la fila vieja no aporta dueño
    expect(duenoDeNegocio(regla(), [viejaConRegla, buenaSinRegla])).toEqual({ tipo: 'ninguna' });
  });

  it('[ADR 0005] una autoridad con el nombre viejo resuelve a la persona buena, sin conflicto', () => {
    // Dado una regla cuya autoridad está escrita con el nombre viejo y la buena que la lista
    const r = regla({ autoridad: 'Ana Rojs' });
    // Entonces es una sola persona: la del nombre bueno
    const dueno = duenoDeNegocio(r, [vieja, buena]);
    expect(dueno.tipo).toBe('una');
    if (dueno.tipo === 'una') expect(dueno.interesado).toEqual(buena);
  });
});
