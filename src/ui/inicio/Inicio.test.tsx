import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { MODOS, TIPOS } from '../../shared/dominio/elementos.js';
import { ESTADOS } from '../../shared/dominio/estados.js';
import * as contenido from './contenido.js';
import { CIFRAS, ELEMENTOS, MODOS_TRABAJO } from './contenido.js';
import { Inicio } from './Inicio.js';

const html = () =>
  renderToStaticMarkup(
    <Inicio
      onEmpezar={() => {
        // sin navegación en el test
      }}
    />,
  );

describe('pantalla de inicio', () => {
  it('muestra cada sección de la landing', () => {
    const pagina = html();

    for (const texto of [
      'aria-label="Lo principal"',
      'aria-label="Cómo funciona"',
      'aria-label="Soher Analyst en cifras"',
      'Qué es Soher Analyst',
      'aria-label="Modos de trabajo"',
      'La incertidumbre,',
      'Primeros pasos',
      'Lo que guarda el repositorio',
      'tus requerimientos?',
    ]) {
      expect(pagina).toContain(texto);
    }
  });

  it('tiene un botón para empezar arriba y en el cierre', () => {
    expect(html().match(/Empezar un proyecto/g)).toHaveLength(2);
  });

  it('marca como ficticios los datos del ejemplo', () => {
    expect(html()).toContain('ejemplo con datos ficticios');
  });

  it('incluye el icono animado de la marca', () => {
    expect(html()).toContain('aria-label="Soher Analyst"');
  });
});

describe('contenido de la pantalla de inicio', () => {
  it('las cifras y listas salen del vocabulario del dominio', () => {
    expect(CIFRAS.map((cifra) => cifra.valor).slice(0, 3)).toEqual([
      String(MODOS.length),
      String(Object.keys(TIPOS).length),
      String(ESTADOS.length),
    ]);
    expect(MODOS_TRABAJO.map((modo) => modo.letra)).toEqual([...MODOS]);
    expect(ELEMENTOS).toContain('RN · Regla de negocio');
    expect(ELEMENTOS).toHaveLength(Object.keys(TIPOS).length);
  });

  it('no repite lo que ya explica la pantalla de inicio de la suite', () => {
    const textos = JSON.stringify(contenido).toLowerCase();

    for (const tema of ['api key', '.suiteagent', ' firmad', 'capacidades', 'métricas']) {
      expect(textos).not.toContain(tema);
    }
  });
});
