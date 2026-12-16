/**
 * Doble de `storage` (ADR 0001): implementa `AgentStorageService` sobre `node:sqlite` en memoria y
 * aplica las migraciones reales de `migrations/`, en orden de nombre, como hace el host. Solo lo
 * importan los tests (regla `pruebas-solo-en-tests`).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import type { AgentStorageService, SqlRow, SqlValue } from '@suite/contract';

const MIGRACIONES = new URL('../../../migrations/', import.meta.url);

/** Los `.sql` de `migrations/` en el orden en que los aplica el host. */
export function migraciones(): readonly { readonly nombre: string; readonly sql: string }[] {
  return readdirSync(MIGRACIONES)
    .filter((n) => /^\d{4}_.+\.sql$/.test(n))
    .sort()
    .map((nombre) => ({ nombre, sql: readFileSync(new URL(nombre, MIGRACIONES), 'utf8') }));
}

export interface StorageEnMemoria extends AgentStorageService {
  cerrar(): void;
}

/**
 * Una base vacía con las migraciones aplicadas. `query` y `execute` aceptan una sola sentencia:
 * `node:sqlite` ejecutaría solo la primera sin avisar, y el código del agente no debe depender de
 * que el host acepte más.
 */
export function storageEnMemoria(): StorageEnMemoria {
  const db = new DatabaseSync(':memory:');
  for (const m of migraciones()) db.exec(m.sql);

  return {
    // Como el host, los errores llegan como promesa rechazada, nunca como excepción síncrona.
    query: (sql, params = []) =>
      enPromesa(() => {
        unaSentencia(sql);
        return db
          .prepare(sql)
          .all(...params)
          .map((f) => ({ ...f }) as SqlRow);
      }),
    execute: (sql, params: readonly SqlValue[] = []) =>
      enPromesa(() => {
        unaSentencia(sql);
        const r = db.prepare(sql).run(...params);
        return {
          changes: Number(r.changes),
          lastInsertRowid: r.changes === 0 ? null : Number(r.lastInsertRowid),
        };
      }),
    cerrar: () => {
      db.close();
    },
  };
}

function enPromesa<T>(f: () => T): Promise<T> {
  try {
    return Promise.resolve(f());
  } catch (e) {
    return Promise.reject(e instanceof Error ? e : new Error(String(e)));
  }
}

/** Rechaza un texto con más de una sentencia (fuera de literales y comentarios). */
function unaSentencia(sql: string): void {
  const limpio = sql
    .replace(/'(?:[^']|'')*'/g, "''")
    .replace(/--[^\n]*/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  const i = limpio.indexOf(';');
  if (i !== -1 && limpio.slice(i + 1).trim() !== '')
    throw new Error('El storage acepta una sola sentencia por llamada.');
}
