#!/usr/bin/env node
/**
 * Hook PostToolUse (Write | Edit): formatea con Prettier el archivo que Claude acaba de escribir,
 * para que `pnpm format:check` quede limpio. Respeta `.prettierignore` y nunca bloquea: si algo
 * falla, solo avisa por stderr.
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, isAbsolute, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PRETTIER = join(RAIZ, 'node_modules', 'prettier', 'bin', 'prettier.cjs');
const EXTENSIONES = /\.(ts|tsx|js|mjs|cjs|json|md|css|html|ya?ml)$/;

let entrada = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (parte) => (entrada += parte));
process.stdin.on('end', () => {
  try {
    const ruta = JSON.parse(entrada)?.tool_input?.file_path;
    if (typeof ruta !== 'string' || !EXTENSIONES.test(ruta) || !existsSync(PRETTIER)) return;
    const absoluta = isAbsolute(ruta) ? ruta : join(RAIZ, ruta);
    const relativa = relative(RAIZ, absoluta);
    if (relativa.startsWith('..') || !existsSync(absoluta)) return;
    execFileSync(
      process.execPath,
      [PRETTIER, '--write', '--ignore-unknown', '--log-level', 'warn', relativa],
      {
        cwd: RAIZ,
        stdio: ['ignore', 'ignore', 'pipe'],
      },
    );
  } catch (error) {
    process.stderr.write(`formatear: ${error instanceof Error ? error.message : String(error)}\n`);
  }
});
