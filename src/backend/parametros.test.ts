import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { PARAMETROS } from './parametros.js';

/** Filas de la tabla de §26.7: parámetro → valor, tal como las escribe la especificación. */
const leerSpec = (): string =>
  readFileSync('docs/especificacion.md', 'utf8').replace(/\r\n/g, '\n');

/** `true` si el objeto y todo lo que contiene está congelado. */
function congeladoEntero(valor: unknown): boolean {
  if (typeof valor !== 'object' || valor === null) return true;
  return Object.isFrozen(valor) && Object.values(valor).every(congeladoEntero);
}

function tabla2667(): Map<string, string> {
  const spec = leerSpec();
  const inicio = spec.indexOf('### 26.7');
  const seccion = spec.slice(inicio, spec.indexOf('\n## ', inicio));
  const filas = new Map<string, string>();
  for (const m of seccion.matchAll(/^\| ([^|]+?) \| ([^|]+?) \| [^|]+ \|$/gm)) {
    const [, parametro, valor] = m;
    if (parametro !== undefined && valor !== undefined) filas.set(parametro, valor);
  }
  return filas;
}

describe('parámetros del agente (§26.7)', () => {
  const spec = tabla2667();
  const valor = (parametro: string): string => {
    const v = spec.get(parametro);
    if (v === undefined) throw new Error(`§26.7 no tiene la fila «${parametro}»`);
    return v;
  };

  it('los ciclos de corrección y revisión coinciden con la especificación', () => {
    expect(valor('Ciclos de corrección y revisión')).toMatch(
      new RegExp(`^Máximo ${String(PARAMETROS.ciclosRevisionMaximos)}\\b`),
    );
  });

  it('las preguntas por turno coinciden con la especificación', () => {
    const { minimo, maximo } = PARAMETROS.preguntasPorTurno;
    expect(valor('Preguntas por turno')).toBe(`Entre ${String(minimo)} y ${String(maximo)}`);
    expect(minimo).toBeLessThanOrEqual(maximo);
  });

  it('los borradores del modo desde cero coinciden con la especificación', () => {
    const [primero, segundo] = PARAMETROS.borradoresModoDesdeCero;
    expect(valor('Borradores en el modo desde cero')).toContain(`${primero} y ${segundo}`);
  });

  it('el documento para aprobar presupuesto usa las capas de la especificación', () => {
    const { desde, hasta } = PARAMETROS.capasDocumentoPresupuesto;
    expect(valor('Documento para aprobar presupuesto')).toContain(
      `Capas ${String(desde)} a ${String(hasta)}`,
    );
  });

  it('se sugiere un parámetro ajustable al cambiar por tercera vez', () => {
    expect(valor('Sugerir parámetros ajustables por el negocio')).toContain('tercera vez');
    expect(PARAMETROS.cambiosParaSugerirParametroAjustable).toBe(3);
  });

  it('la marca de los prototipos es la de la especificación', () => {
    expect(valor('Prototipos')).toContain(`"${PARAMETROS.marcaPrototipo}"`);
  });

  it('el entregable final se genera en Word y PDF con el informe de conflictos', () => {
    expect(valor('Entregable final')).toContain('Word y PDF');
    expect(PARAMETROS.entregable.formatos).toEqual(['docx', 'pdf']);
    expect(PARAMETROS.entregable.informeConflictosSiempre).toBe(true);
  });

  it('los hallazgos críticos no bloquean el cierre', () => {
    expect(valor('Hallazgos críticos al cierre')).toMatch(/^No bloquean/);
    expect(PARAMETROS.hallazgosCriticosBloqueanCierre).toBe(false);
  });

  it('la línea base solo contiene elementos confirmados', () => {
    expect(valor('Contenido de la línea base')).toBe('Solo elementos confirmados');
    expect(PARAMETROS.lineaBaseSoloConfirmados).toBe(true);
  });

  it('el diagrama de contexto se genera siempre y los grandes se dividen (§13.4)', () => {
    expect(valor('Generación de diagramas')).toContain('el de contexto siempre');
    expect(PARAMETROS.diagramas.contextoSiempre).toBe(true);
    // §13.4-3: "más de 10 a 12 partes"; se usa el extremo superior (ADR 0003).
    const s134 = leerSpec().slice(leerSpec().indexOf('### 13.4'));
    expect(s134).toContain('10 a 12 partes');
    expect(PARAMETROS.diagramas.partesMaximas).toBe(12);
  });

  it('los cambios urgentes quedan marcados para revisión completa, sin plazo (ADR 0002)', () => {
    expect(valor('Cambios urgentes')).toContain('revisión completa posterior');
    expect(PARAMETROS.cambiosUrgentesRequierenRevisionCompleta).toBe(true);
  });

  it('el modelo tiene un reintento ante una respuesta inválida (ADR 0001)', () => {
    expect(PARAMETROS.reintentosRespuestaInvalida).toBe(1);
  });

  it('los parámetros no se pueden modificar en ejecución', () => {
    expect(congeladoEntero(PARAMETROS)).toBe(true);
  });

  it('tiene exactamente los parámetros vigentes: ni plazos, ni recordatorios, ni envíos', () => {
    expect(Object.keys(PARAMETROS).sort()).toEqual(
      [
        'borradoresModoDesdeCero',
        'cambiosParaSugerirParametroAjustable',
        'cambiosUrgentesRequierenRevisionCompleta',
        'capasDocumentoPresupuesto',
        'ciclosRevisionMaximos',
        'diagramas',
        'entregable',
        'hallazgosCriticosBloqueanCierre',
        'lineaBaseSoloConfirmados',
        'marcaPrototipo',
        'preguntasPorTurno',
        'reintentosRespuestaInvalida',
      ].sort(),
    );
  });
});
