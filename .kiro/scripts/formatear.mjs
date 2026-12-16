#!/usr/bin/env node
/**
 * Hook PostFileSave de Kiro: formatea con Prettier el archivo que el agente acaba de escribir,
 * para que `pnpm format:check` quede limpio. Respeta `.prettierignore` y nunca bloquea: si algo
 * falla, solo avisa por stderr.
 *
 * La ruta llega como argumento (`{{filePath}}`) o, si no se sustituyó, en el JSON del evento por
 * stdin. Como el formato exacto del evento no está documentado, se prueban varias claves.
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, isAbsolute, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PRETTIER = join(RAIZ, 'node_modules', 'prettier', 'bin', 'prettier.cjs');
const EXTENSIONES = /\.(ts|tsx|js|mjs|cjs|json|md|css|html|ya?ml)$/;

/** Busca la ruta del archivo en el JSON del evento. */
function rutaDelEvento(texto) {
  if (!texto.trim()) return undefined;
  const e = JSON.parse(texto);
  const candidatos = [
    e?.filePath,
    e?.file_path,
    e?.path,
    e?.file?.path,
    e?.tool_input?.file_path,
    e?.tool_input?.path,
    e?.toolInput?.path,
    e?.toolInput?.filePath,
  ];
  return candidatos.find((c) => typeof c === 'string' && c.length > 0);
}

function formatear(ruta) {
  if (typeof ruta !== 'string' || !EXTENSIONES.test(ruta) || !existsSync(PRETTIER)) return;
  const absoluta = isAbsolute(ruta) ? ruta : join(RAIZ, ruta);
  const relativa = relative(RAIZ, absoluta);
  if (relativa.startsWith('..') || isAbsolute(relativa) || !existsSync(absoluta)) return;
  execFileSync(
    process.execPath,
    [PRETTIER, '--write', '--ignore-unknown', '--log-level', 'warn', relativa],
    {
      cwd: RAIZ,
      stdio: ['ignore', 'ignore', 'pipe'],
    },
  );
}

function avisar(error) {
  process.stderr.write(`formatear: ${error instanceof Error ? error.message : String(error)}\n`);
}

const argumento = process.argv[2];
if (argumento && !argumento.includes('{{')) {
  try {
    formatear(argumento);
  } catch (error) {
    avisar(error);
  }
} else {
  let entrada = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (parte) => (entrada += parte));
  process.stdin.on('end', () => {
    try {
      formatear(rutaDelEvento(entrada));
    } catch (error) {
      avisar(error);
    }
  });
}
