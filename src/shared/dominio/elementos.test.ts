import { describe, expect, it } from 'vitest';

import {
  PREFIJOS,
  PRIORIDADES,
  TIPOS,
  atributosPropios,
  referenciasDe,
  validarElemento,
  type Elemento,
  type ErrorDeForma,
} from './elementos.js';

/** Atributos comunes válidos (§12.2) para armar elementos de prueba. */
const comunes = {
  titulo: 'Aprobación automática',
  descripcion: 'El sistema aprueba solo las solicitudes que cumplen la regla.',
  estado: 'supuesto',
  origen: { tipo: 'persona', nombre: 'Gerente comercial (ficticio)' },
  modoOrigen: 'A',
  version: 1,
  creado: '2026-01-05T09:00:00.000Z',
  actualizado: '2026-01-05T09:00:00.000Z',
  propuestoPor: 'entrevistador',
  confidencialidad: 'interno',
} as const;

const atributos = (errores: readonly ErrorDeForma[]) => errores.map((e) => e.atributo);

function errores(valor: unknown): readonly ErrorDeForma[] {
  const r = validarElemento(valor);
  return r.ok ? [] : r.errores;
}

describe('tipos de elemento (§12.1)', () => {
  it('hay exactamente los 14 tipos con su prefijo', () => {
    expect(PREFIJOS).toEqual([
      'OBJ',
      'ACT',
      'RF',
      'RNF',
      'RN',
      'SUP',
      'RES',
      'CA',
      'PA',
      'DEC',
      'SC',
      'RIE',
      'BR',
      'HAL',
    ]);
    expect(TIPOS.RN).toBe('Regla de negocio');
    expect(TIPOS.BR).toBe('Brecha');
  });

  it('la prioridad usa MoSCoW (§12.3, §26.7)', () => {
    expect(PRIORIDADES).toEqual(['must', 'should', 'could', 'wont']);
  });
});

describe('validador de forma', () => {
  it('acepta un elemento completo de cada tipo', () => {
    const ejemplos: Elemento[] = [
      { ...comunes, id: 'OBJ-001', tipo: 'OBJ' },
      { ...comunes, id: 'ACT-001', tipo: 'ACT' },
      { ...comunes, id: 'RF-001', tipo: 'RF', objetivo: 'OBJ-001', prioridad: 'must' },
      { ...comunes, id: 'RNF-001', tipo: 'RNF', objetivo: 'OBJ-001', categoria: 'rendimiento' },
      {
        ...comunes,
        id: 'RN-007',
        tipo: 'RN',
        objetivo: 'OBJ-001',
        condicion: 'monto menor o igual al máximo',
        accion: 'aprobar automáticamente',
        parametros: [{ nombre: 'monto máximo', valor: '1.000.000' }],
        vigenteDesde: '2026-02-01',
      },
      { ...comunes, id: 'SUP-001', tipo: 'SUP', validarCon: 'Área de riesgo' },
      { ...comunes, id: 'RES-001', tipo: 'RES' },
      {
        ...comunes,
        id: 'CA-001',
        tipo: 'CA',
        dado: 'una solicitud de 900.000',
        cuando: 'se evalúa',
        entonces: 'se aprueba sola',
        verifica: 'RN-007',
      },
      { ...comunes, id: 'PA-001', tipo: 'PA', pregunta: '¿Aplica a solicitudes en curso?' },
      { ...comunes, id: 'DEC-001', tipo: 'DEC', decision: 'Primero el canal web' },
      {
        ...comunes,
        id: 'SC-001',
        tipo: 'SC',
        tipoCambio: 'parametro',
        motivo: 'decision-comercial',
        estadoSolicitud: 'recibida',
        impacto: { nivel: 'bajo', directos: ['RN-007'] },
      },
      { ...comunes, id: 'RIE-001', tipo: 'RIE', probabilidad: 'media' },
      {
        ...comunes,
        id: 'BR-001',
        tipo: 'BR',
        modoOrigen: 'B',
        necesidad: 'Reservar stock para pedidos online',
        clasificacion: 'configuracion',
      },
      {
        ...comunes,
        id: 'HAL-001',
        tipo: 'HAL',
        propuestoPor: 'revisor-calidad',
        severidad: 'importante',
        chequeo: 'verificabilidad',
        afectado: 'RF-001',
        estadoHallazgo: 'abierto',
      },
    ];
    for (const e of ejemplos) expect([e.id, errores(e)]).toEqual([e.id, []]);
    expect(new Set(ejemplos.map((e) => e.tipo)).size).toBe(14);
  });

  it('reporta qué atributo común obligatorio falta', () => {
    const sinTituloNiOrigen: Record<string, unknown> = { ...comunes };
    delete sinTituloNiOrigen.titulo;
    delete sinTituloNiOrigen.origen;
    expect(atributos(errores({ ...sinTituloNiOrigen, id: 'ACT-001', tipo: 'ACT' }))).toEqual([
      'titulo',
      'origen',
    ]);
  });

  it('reporta qué atributo propio obligatorio falta', () => {
    const r = errores({ ...comunes, id: 'CA-002', tipo: 'CA', dado: 'x', cuando: 'y' });
    expect(atributos(r)).toEqual(['entonces', 'verifica']);
    expect(r.find((e) => e.atributo === 'entonces')?.motivo).toMatch(/falta/);
  });

  it('el objetivo es obligatorio solo para requisitos y reglas', () => {
    expect(atributos(errores({ ...comunes, id: 'RF-002', tipo: 'RF' }))).toEqual(['objetivo']);
    expect(errores({ ...comunes, id: 'RES-002', tipo: 'RES' })).toEqual([]);
  });

  it('confirmado por y fecha de confirmación son obligatorios solo si está confirmado', () => {
    const confirmado = { ...comunes, id: 'OBJ-002', tipo: 'OBJ', estado: 'confirmado' };
    expect(atributos(errores(confirmado))).toEqual(['confirmadoPor', 'fechaConfirmacion']);
    expect(
      errores({
        ...confirmado,
        confirmadoPor: 'Usuario',
        fechaConfirmacion: '2026-01-06T10:00:00.000Z',
      }),
    ).toEqual([]);
    for (const estado of ['supuesto', 'por-validar', 'obsoleto']) {
      expect(errores({ ...comunes, id: 'OBJ-003', tipo: 'OBJ', estado })).toEqual([]);
    }
    const rechazado = { ...comunes, id: 'OBJ-003', tipo: 'OBJ', estado: 'rechazado' };
    expect(errores({ ...rechazado, motivoEstado: 'Fuera de alcance' })).toEqual([]);
  });

  it('[EX-2] un rechazado lleva su motivo (ADR 0007)', () => {
    const rechazado = { ...comunes, id: 'OBJ-003', tipo: 'OBJ', estado: 'rechazado' };
    expect(atributos(errores(rechazado))).toEqual(['motivoEstado']);
  });

  it('[R-1] solo un obsoleto está sustituido por otro, y no por sí mismo (ADR 0007)', () => {
    const obsoleto = { ...comunes, id: 'OBJ-003', tipo: 'OBJ', estado: 'obsoleto' };
    expect(errores({ ...obsoleto, sustituidoPor: 'OBJ-004' })).toEqual([]);
    expect(atributos(errores({ ...obsoleto, sustituidoPor: 'OBJ-003' }))).toEqual([
      'sustituidoPor',
    ]);
    expect(
      atributos(errores({ ...obsoleto, estado: 'por-validar', sustituidoPor: 'OBJ-004' })),
    ).toEqual(['sustituidoPor']);
  });

  it('el identificador lleva el prefijo de su tipo y un número', () => {
    expect(
      atributos(errores({ ...comunes, id: 'RN-001', tipo: 'RF', objetivo: 'OBJ-001' })),
    ).toContain('id');
    expect(atributos(errores({ ...comunes, id: 'OBJ-1', tipo: 'OBJ' }))).toEqual(['id']);
    expect(errores({ ...comunes, id: 'OBJ-1234', tipo: 'OBJ' })).toEqual([]);
  });

  it('rechaza un tipo desconocido o algo que no es un objeto', () => {
    expect(atributos(errores({ ...comunes, id: 'XYZ-001', tipo: 'XYZ' }))).toEqual(['tipo']);
    expect(atributos(errores({ ...comunes, id: 'OBJ-001', tipo: 'toString' }))).toEqual(['tipo']);
    expect(atributos(errores('RF-001'))).toEqual(['elemento']);
    expect(atributos(errores(null))).toEqual(['elemento']);
  });

  it('rechaza valores fuera de su vocabulario y referencias al tipo equivocado', () => {
    const r = errores({
      ...comunes,
      id: 'RF-003',
      tipo: 'RF',
      objetivo: 'RN-001',
      prioridad: 'alta',
      estado: 'aprobado',
      confidencialidad: 'secreto',
    });
    expect(atributos(r)).toEqual(['confidencialidad', 'estado', 'objetivo', 'prioridad']);
  });

  it('rechaza atributos desconocidos, textos vacíos, fechas mal formadas y versiones no válidas', () => {
    const r = errores({
      ...comunes,
      id: 'OBJ-004',
      tipo: 'OBJ',
      color: 'rojo',
      descripcion: '   ',
      creado: '2026-01-05',
      version: 0,
    });
    expect(atributos(r)).toEqual(['descripcion', 'version', 'creado', 'color']);
  });

  it('valida los atributos anidados con su ruta', () => {
    const r = errores({
      ...comunes,
      id: 'RN-008',
      tipo: 'RN',
      objetivo: 'OBJ-001',
      condicion: 'c',
      accion: 'a',
      parametros: [{ nombre: 'tope' }],
      origen: { tipo: 'rumor', nombre: 'x' },
    });
    expect(atributos(r)).toEqual(['origen.tipo', 'parametros[0].valor']);
  });

  it('un hallazgo descartado exige el motivo (§26.3)', () => {
    const hallazgo = {
      ...comunes,
      id: 'HAL-002',
      tipo: 'HAL',
      propuestoPor: 'revisor-calidad',
      severidad: 'menor',
      chequeo: 'redacción',
      afectado: 'RF-001',
      estadoHallazgo: 'descartado',
    };
    expect(atributos(errores(hallazgo))).toEqual(['motivoDescarte']);
    expect(errores({ ...hallazgo, motivoDescarte: 'Es intencional' })).toEqual([]);
  });

  it('rechaza atributos con nombres heredados de Object.prototype', () => {
    const valido = { ...comunes, id: 'OBJ-007', tipo: 'OBJ' };
    expect(atributos(errores({ ...valido, constructor: 'x', toString: 'y' }))).toEqual([
      'constructor',
      'toString',
    ]);
    expect(
      atributos(errores(JSON.parse(`{"__proto__": {"x": 1}, ${JSON.stringify(valido).slice(1)}`))),
    ).toEqual(['__proto__']);
  });

  it('los roles que no proponen elementos no son proponentes válidos (§5.2)', () => {
    for (const rol of ['modelador', 'redactor', 'guardian']) {
      expect(
        atributos(errores({ ...comunes, id: 'OBJ-006', tipo: 'OBJ', propuestoPor: rol })),
      ).toContain('propuestoPor');
    }
  });
});

describe('el compilador exige los atributos obligatorios', () => {
  it('no compila un elemento sin atributos obligatorios (comprobado por tsc)', () => {
    // @ts-expect-error falta el título
    const sinTitulo: Elemento = { ...comunes, titulo: undefined, id: 'OBJ-001', tipo: 'OBJ' };
    // @ts-expect-error un requisito funcional exige su objetivo
    const sinObjetivo: Elemento = { ...comunes, id: 'RF-001', tipo: 'RF' };
    // @ts-expect-error confirmado exige confirmadoPor y fechaConfirmacion
    const confirmadoSinQuien: Elemento = {
      ...comunes,
      estado: 'confirmado',
      id: 'OBJ-001',
      tipo: 'OBJ',
    };
    const prioridad: Elemento = {
      ...comunes,
      id: 'RF-001',
      tipo: 'RF',
      objetivo: 'OBJ-001',
      // @ts-expect-error la prioridad es MoSCoW
      prioridad: 'alta',
    };
    expect([sinTitulo, sinObjetivo, confirmadoSinQuien, prioridad]).toHaveLength(4);
  });
});

describe('referencias y atributos propios (§12.6-3, ADR 0005)', () => {
  it('[§12.6-3] referenciasDe lista las referencias de un requisito con su atributo', () => {
    // Dado un requisito con objetivo, actor, reglas y criterios
    const rf: Elemento = {
      ...comunes,
      id: 'RF-001',
      tipo: 'RF',
      objetivo: 'OBJ-001',
      actor: 'ACT-002',
      reglas: ['RN-003', 'RN-004'],
      criterios: ['CA-005'],
    };
    // Cuando se piden sus referencias
    // Entonces salen todas, cada una con su atributo, y nada más
    expect([...referenciasDe(rf)].sort((a, b) => (a.id < b.id ? -1 : 1))).toEqual([
      { atributo: 'actor', id: 'ACT-002' },
      { atributo: 'criterios', id: 'CA-005' },
      { atributo: 'objetivo', id: 'OBJ-001' },
      { atributo: 'reglas', id: 'RN-003' },
      { atributo: 'reglas', id: 'RN-004' },
    ]);
  });

  it('[§12.6-3] referenciasDe incluye las comunes y las anidadas de una solicitud de cambio', () => {
    // Dado una SC con modificadoPor, afectados e impacto.directos
    const sc: Elemento = {
      ...comunes,
      id: 'SC-002',
      tipo: 'SC',
      tipoCambio: 'parametro',
      motivo: 'normativa',
      estadoSolicitud: 'propuesta',
      afectados: ['RN-001'],
      modificadoPor: 'SC-001',
      impacto: { nivel: 'medio', directos: ['RF-001', 'CA-001'] },
    };
    const refs = referenciasDe(sc);
    // Entonces aparecen las tres, con la ruta del atributo anidado
    expect(refs).toContainEqual({ atributo: 'afectados', id: 'RN-001' });
    expect(refs).toContainEqual({ atributo: 'modificadoPor', id: 'SC-001' });
    expect(refs).toContainEqual({ atributo: 'impacto.directos', id: 'RF-001' });
    expect(refs).toContainEqual({ atributo: 'impacto.directos', id: 'CA-001' });
    expect(refs).toHaveLength(4);
  });

  it('[§12.6-3] un elemento sin referencias no devuelve ninguna', () => {
    expect(referenciasDe({ ...comunes, id: 'OBJ-001', tipo: 'OBJ' })).toEqual([]);
  });

  it('[§12.6-3] atributosPropios separa los de una regla de los de un requisito', () => {
    expect(atributosPropios('RN')).toContain('condicion');
    expect(atributosPropios('RN')).toContain('parametros');
    expect(atributosPropios('RF')).not.toContain('condicion');
    expect(atributosPropios('RF')).toContain('objetivo');
    // Los comunes no son propios
    expect(atributosPropios('RN')).not.toContain('titulo');
    expect(atributosPropios('OBJ')).toEqual([]);
  });
});
