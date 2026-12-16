import { existsSync, readFileSync, statSync } from 'node:fs';

import { validateManifest } from '@suite/contract';
import { describe, expect, it } from 'vitest';

const manifiesto: unknown = JSON.parse(readFileSync('manifest.json', 'utf8'));

describe('manifiesto del agente', () => {
  it('valida con el contrato de la suite', () => {
    const resultado = validateManifest(manifiesto);
    expect(resultado.ok ? [] : resultado.errors).toEqual([]);
  });

  it('pide solo las capacidades del ADR 0001: llm y storage', () => {
    const resultado = validateManifest(manifiesto);
    if (!resultado.ok) throw new Error('manifiesto inválido');
    expect([...(resultado.manifest.capabilities ?? [])].sort()).toEqual(['llm', 'storage']);
  });

  it('declara la carpeta de migraciones y existe', () => {
    const resultado = validateManifest(manifiesto);
    if (!resultado.ok) throw new Error('manifiesto inválido');
    const carpeta = resultado.manifest.storage?.migrations;
    expect(carpeta).toBe('migrations');
    expect(carpeta !== undefined && existsSync(carpeta) && statSync(carpeta).isDirectory()).toBe(
      true,
    );
  });

  it('declara las métricas propias del agente', () => {
    const resultado = validateManifest(manifiesto);
    if (!resultado.ok) throw new Error('manifiesto inválido');
    const nombres = (resultado.manifest.metrics ?? []).map((m) => m.name);
    expect(nombres).toEqual(
      expect.arrayContaining([
        'elementos_registrados',
        'solicitudes_cambio',
        'hallazgos',
        'preguntas_abiertas',
      ]),
    );
  });
});

describe('las capacidades coinciden en el manifiesto, el backend y la UI', () => {
  const resultado = validateManifest(manifiesto);
  const capacidades = resultado.ok ? [...(resultado.manifest.capabilities ?? [])].sort() : [];
  /** Capacidades del genérico de `nombre<…>` en `archivo`, ordenadas. */
  const generico = (archivo: string, nombre: string): string[] => {
    const texto = readFileSync(archivo, 'utf8');
    const m = new RegExp(`${nombre}<([^>]+)>`).exec(texto);
    if (m?.[1] === undefined) throw new Error(`${archivo} no usa ${nombre}<…>`);
    return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1] ?? '').sort();
  };

  it.each([
    ['src/backend/index.ts', 'defineAgent'],
    ['src/ui/main.tsx', 'connectAgentUi'],
    ['src/ui/App.tsx', 'AgentUiContext'],
  ])('%s usa %s con las capacidades del manifiesto', (archivo, nombre) => {
    expect(generico(archivo, nombre)).toEqual(capacidades);
  });
});
