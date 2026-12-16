#!/usr/bin/env node
/**
 * Backlog de requisitos del agente. Lee las épicas de `.claude/backlog/E*.md` y las cruza con la
 * especificación (`docs/especificacion.md`).
 *
 * Uso: node .claude/scripts/backlog.mjs <comando>
 *   resumen              Una línea de avance y la siguiente tarea (lo usa el hook de inicio).
 *   estado               Avance por épica, tareas en curso, bloqueadas y disponibles.
 *   siguiente            La tarea en curso o, si no hay, la primera pendiente con dependencias hechas.
 *   mostrar <ID>         El bloque completo de una tarea.
 *   marcar <ID> <estado> Cambia el estado (pendiente | en-curso | hecha | bloqueada).
 *   validar              Formato, dependencias, cobertura de la especificación y tests etiquetados.
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIR_BACKLOG = join(RAIZ, '.claude', 'backlog');
const SPEC = join(RAIZ, 'docs', 'especificacion.md');
const SRC = join(RAIZ, 'src');
const ESTADOS = ['pendiente', 'en-curso', 'hecha', 'bloqueada'];
/** Secciones de la especificación que no piden comportamiento (cómo leer el documento). */
const SECCIONES_SIN_TAREA = new Set(['1.3', '1.4']);

/** Códigos que una decisión dejó fuera del alcance (`.claude/backlog/exclusiones.md`). */
function leerExclusiones() {
  let texto;
  try {
    texto = leer(join(DIR_BACKLOG, 'exclusiones.md'));
  } catch {
    return new Set();
  }
  const codigo = /^(§\d+(?:\.\d+)?|[A-Z]{1,2}-\d+|[A-Z]\d+)$/;
  const excluidos = new Set();
  for (const fila of texto.matchAll(/^\| ([^|]+?) +\|/gm)) {
    const c = fila[1];
    if (c === 'Código' || /^-+$/.test(c)) continue;
    if (codigo.test(c)) excluidos.add(c);
    else console.log(`aviso: exclusiones.md tiene un código no reconocido: ${c}.`);
  }
  // Citar una sección padre (§18) no choca con sus subsecciones excluidas (§18.4).
  return excluidos;
}

const leer = (ruta) => readFileSync(ruta, 'utf8').replace(/\r\n/g, '\n');

function archivosEpica() {
  return readdirSync(DIR_BACKLOG)
    .filter((f) => /^E\d{2}-.*\.md$/.test(f))
    .sort();
}

function leerTareas() {
  const tareas = [];
  for (const archivo of archivosEpica()) {
    const texto = leer(join(DIR_BACKLOG, archivo));
    const epica = /^# (E\d{2}) · (.+)$/m.exec(texto);
    const bloques = texto.split(/^(?=### E\d{2}-T\d{2} · )/m).slice(1);
    for (const bloque of bloques) {
      const cabecera = /^### (E\d{2}-T\d{2}) · (.+)$/m.exec(bloque);
      const campo = (nombre) =>
        new RegExp(`^- ${nombre}: (.*)$`, 'm').exec(bloque)?.[1].trim() ?? '';
      const lista = (nombre) =>
        campo(nombre)
          .split(',')
          .map((s) => s.trim())
          .filter((s) => s !== '' && s !== '—');
      tareas.push({
        id: cabecera[1],
        titulo: cabecera[2].trim(),
        archivo,
        epica: epica?.[1] ?? '?',
        nombreEpica: epica?.[2] ?? '?',
        estado: campo('estado'),
        depende: lista('depende'),
        spec: lista('spec'),
        aceptacion: lista('aceptacion'),
        flujos: lista('flujos'),
        decide: campo('decide'),
        bloqueo: campo('bloqueo'),
        texto: bloque.replace(/\n---\s*$/, '').trimEnd(),
      });
    }
  }
  return tareas;
}

const porId = (tareas) => new Map(tareas.map((t) => [t.id, t]));

function disponibles(tareas) {
  const mapa = porId(tareas);
  return tareas.filter(
    (t) => t.estado === 'pendiente' && t.depende.every((d) => mapa.get(d)?.estado === 'hecha'),
  );
}

function siguiente(tareas) {
  return tareas.find((t) => t.estado === 'en-curso') ?? disponibles(tareas)[0];
}

function avance(tareas) {
  const hechas = tareas.filter((t) => t.estado === 'hecha').length;
  const pct = tareas.length === 0 ? 0 : Math.round((hechas / tareas.length) * 100);
  return { hechas, total: tareas.length, pct };
}

// ---------------------------------------------------------------- comandos

function cmdResumen() {
  const tareas = leerTareas();
  const { hechas, total, pct } = avance(tareas);
  const sig = siguiente(tareas);
  const bloqueadas = tareas.filter((t) => t.estado === 'bloqueada').length;
  console.log(
    `Backlog de requisitos: ${String(hechas)}/${String(total)} tareas hechas (${String(pct)}%)` +
      (bloqueadas > 0 ? `, ${String(bloqueadas)} bloqueadas` : '') +
      '.',
  );
  if (sig) {
    const verbo = sig.estado === 'en-curso' ? 'En curso' : 'Siguiente';
    console.log(
      `${verbo}: ${sig.id} · ${sig.titulo} (usa /req-siguiente o /req-implementar ${sig.id}).`,
    );
  } else {
    console.log('No hay tareas disponibles: revisa las bloqueadas con /req-estado.');
  }
}

function cmdEstado() {
  const tareas = leerTareas();
  const { hechas, total, pct } = avance(tareas);
  console.log(`Avance total: ${String(hechas)}/${String(total)} (${String(pct)}%)\n`);
  const epicas = new Map();
  for (const t of tareas) {
    const e = epicas.get(t.epica) ?? { nombre: t.nombreEpica, tareas: [] };
    e.tareas.push(t);
    epicas.set(t.epica, e);
  }
  for (const [id, e] of epicas) {
    const h = e.tareas.filter((t) => t.estado === 'hecha').length;
    const marca = h === e.tareas.length ? '✔' : h > 0 ? '◐' : '○';
    console.log(`${marca} ${id} · ${e.nombre}: ${String(h)}/${String(e.tareas.length)}`);
  }
  const listar = (titulo, lista, extra = () => '') => {
    if (lista.length === 0) return;
    console.log(`\n${titulo}:`);
    for (const t of lista) console.log(`  - ${t.id} · ${t.titulo}${extra(t)}`);
  };
  listar(
    'En curso',
    tareas.filter((t) => t.estado === 'en-curso'),
  );
  listar(
    'Bloqueadas',
    tareas.filter((t) => t.estado === 'bloqueada'),
    (t) => (t.bloqueo ? ` — ${t.bloqueo}` : ''),
  );
  listar('Disponibles', disponibles(tareas).slice(0, 5), (t) =>
    t.decide === 'humano' ? ' (requiere decisión humana)' : '',
  );
}

function cmdSiguiente() {
  const sig = siguiente(leerTareas());
  if (!sig) {
    console.log('No hay tareas disponibles. Revisa las bloqueadas con `estado`.');
    return;
  }
  console.log(`[${sig.estado}] ${sig.archivo}\n`);
  console.log(sig.texto);
}

function cmdMostrar(id) {
  const t = porId(leerTareas()).get(id);
  if (!t) salir(`No existe la tarea ${String(id)}.`);
  console.log(`[${t.estado}] ${t.archivo}\n`);
  console.log(t.texto);
}

function cmdMarcar(id, estado) {
  if (!ESTADOS.includes(estado))
    salir(`Estado inválido: ${String(estado)}. Usa: ${ESTADOS.join(', ')}.`);
  const tareas = leerTareas();
  const t = porId(tareas).get(id);
  if (!t) salir(`No existe la tarea ${String(id)}.`);
  if (estado === 'hecha') {
    const mapa = porId(tareas);
    const faltan = t.depende.filter((d) => mapa.get(d)?.estado !== 'hecha');
    if (faltan.length > 0) salir(`${id} depende de tareas sin hacer: ${faltan.join(', ')}.`);
    const sinTest = idsSinTest(t, indiceTests());
    if (sinTest.length > 0)
      salir(
        `${id} no puede quedar hecha: faltan tests etiquetados con ${sinTest.map((x) => `[${x}]`).join(', ')}.`,
      );
  }
  const ruta = join(DIR_BACKLOG, t.archivo);
  const texto = leer(ruta);
  const inicio = texto.indexOf(`### ${id} · `);
  const fin = texto.indexOf('\n### ', inicio + 1);
  const bloque = texto.slice(inicio, fin === -1 ? undefined : fin);
  const nuevo = bloque.replace(/^- estado: .*$/m, `- estado: ${estado}`);
  writeFileSync(ruta, texto.slice(0, inicio) + nuevo + (fin === -1 ? '' : texto.slice(fin)));
  console.log(`${id}: ${t.estado} → ${estado}`);
}

// ---------------------------------------------------------------- validación

function codigosSpec() {
  const spec = leer(SPEC);
  const flujos = new Set([...spec.matchAll(/^\| ([A-Z]{1,2}-\d+) \|/gm)].map((m) => m[1]));
  const s24 = spec.slice(spec.indexOf('## 24.'), spec.indexOf('## 25.'));
  const aceptacion = new Set([...s24.matchAll(/^\| ([A-Z]\d+) \|/gm)].map((m) => m[1]));
  const subsecciones = [...spec.matchAll(/^### (\d+\.\d+) /gm)].map((m) => m[1]);
  const principales = [...spec.matchAll(/^## (\d+)\. /gm)].map((m) => m[1]);
  const secciones = new Set(subsecciones.filter((s) => !SECCIONES_SIN_TAREA.has(s)));
  for (const p of principales) {
    if (!subsecciones.some((s) => s.startsWith(`${p}.`))) secciones.add(p);
  }
  return { flujos, aceptacion, secciones };
}

function archivosTest(dir) {
  const salida = [];
  let entradas;
  try {
    entradas = readdirSync(dir);
  } catch {
    return salida;
  }
  for (const nombre of entradas) {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) salida.push(...archivosTest(ruta));
    else if (/\.test\.tsx?$/.test(nombre)) salida.push(ruta);
  }
  return salida;
}

/** Códigos `[X]` que aparecen en los tests: X → archivos. */
function indiceTests() {
  const indice = new Map();
  for (const ruta of archivosTest(SRC)) {
    for (const m of leer(ruta).matchAll(/\[([A-Z]{1,2}-?\d+)\]/g)) {
      const lista = indice.get(m[1]) ?? new Set();
      lista.add(relative(RAIZ, ruta));
      indice.set(m[1], lista);
    }
  }
  return indice;
}

const idsSinTest = (t, indice) => [...t.aceptacion, ...t.flujos].filter((x) => !indice.has(x));

function cmdValidar() {
  const tareas = leerTareas();
  const errores = [];
  const avisos = [];
  const mapa = new Map();
  for (const t of tareas) {
    if (mapa.has(t.id)) errores.push(`ID repetido: ${t.id}.`);
    mapa.set(t.id, t);
    if (!t.id.startsWith(`${t.epica}-`)) errores.push(`${t.id} está en la épica ${t.epica}.`);
    if (!ESTADOS.includes(t.estado)) errores.push(`${t.id}: estado inválido "${t.estado}".`);
    if (t.spec.length === 0)
      errores.push(`${t.id}: sin referencias a la especificación (- spec:).`);
    for (const s of t.spec)
      if (!/^§\d+(\.\d+)?$/.test(s)) errores.push(`${t.id}: referencia mal escrita "${s}".`);
    if (!/^- entrega: /m.test(t.texto)) errores.push(`${t.id}: falta "- entrega:".`);
    if (!/^Hecho cuando:$/m.test(t.texto)) errores.push(`${t.id}: falta la lista "Hecho cuando:".`);
    if (t.estado === 'bloqueada' && !t.bloqueo)
      errores.push(`${t.id}: bloqueada sin "- bloqueo:".`);
  }
  for (const t of tareas) {
    for (const d of t.depende) {
      if (!mapa.has(d)) errores.push(`${t.id} depende de ${d}, que no existe.`);
      else if (t.estado === 'hecha' && mapa.get(d).estado !== 'hecha')
        errores.push(`${t.id} está hecha pero ${d} no.`);
    }
  }
  // Ciclos de dependencias.
  const visitando = new Set();
  const visitadas = new Set();
  const visitar = (id, camino) => {
    if (visitadas.has(id) || !mapa.has(id)) return;
    if (visitando.has(id)) {
      errores.push(`Ciclo de dependencias: ${[...camino, id].join(' → ')}.`);
      return;
    }
    visitando.add(id);
    for (const d of mapa.get(id).depende) visitar(d, [...camino, id]);
    visitando.delete(id);
    visitadas.add(id);
  };
  for (const t of tareas) visitar(t.id, []);

  // Cobertura de la especificación.
  const { flujos, aceptacion, secciones } = codigosSpec();
  const enTareas = (campo) => new Set(tareas.flatMap((t) => t[campo]));
  const flujosTareas = enTareas('flujos');
  const aceptTareas = enTareas('aceptacion');
  const refs = enTareas('spec');
  const excluidos = leerExclusiones();
  const faltan = (conjunto, cubiertos) =>
    [...conjunto].filter((x) => !cubiertos.has(x) && !excluidos.has(x));
  const fF = faltan(flujos, flujosTareas);
  const fA = faltan(aceptacion, aceptTareas);
  const fS = [...secciones].filter(
    (s) => !excluidos.has(`§${s}`) && !refs.has(`§${s}`) && !refs.has(`§${s.split('.')[0]}`),
  );
  for (const x of excluidos) {
    const existe = x.startsWith('§')
      ? secciones.has(x.slice(1))
      : flujos.has(x) || aceptacion.has(x);
    if (!existe) errores.push(`Exclusión ${x} no existe en la especificación.`);
  }
  for (const t of tareas)
    for (const x of [...t.flujos, ...t.aceptacion, ...t.spec])
      if (excluidos.has(x)) errores.push(`${t.id} cita ${x}, que está en exclusiones.md.`);
  if (fF.length) errores.push(`Flujos alternativos sin tarea: ${fF.join(', ')}.`);
  if (fA.length) errores.push(`Criterios de aceptación sin tarea: ${fA.join(', ')}.`);
  if (fS.length)
    errores.push(`Secciones de la especificación sin tarea: ${fS.map((s) => `§${s}`).join(', ')}.`);
  for (const x of flujosTareas)
    if (!flujos.has(x)) errores.push(`Flujo ${x} no existe en la especificación.`);
  for (const x of aceptTareas)
    if (!aceptacion.has(x)) errores.push(`Criterio ${x} no existe en la especificación.`);

  // Tareas hechas: cada flujo y criterio con al menos un test etiquetado.
  const indice = indiceTests();
  for (const t of tareas.filter((x) => x.estado === 'hecha')) {
    const sin = idsSinTest(t, indice);
    if (sin.length)
      errores.push(
        `${t.id} está hecha sin tests etiquetados: ${sin.map((x) => `[${x}]`).join(', ')}.`,
      );
  }
  for (const t of tareas.filter((x) => x.estado === 'en-curso')) {
    const sin = idsSinTest(t, indice);
    if (sin.length) avisos.push(`${t.id} (en curso) aún sin tests para: ${sin.join(', ')}.`);
  }

  console.log(
    `Tareas: ${String(tareas.length)} · flujos cubiertos: ${String(flujos.size - fF.length)}/${String(flujos.size)}` +
      ` · criterios: ${String(aceptacion.size - fA.length)}/${String(aceptacion.size)}` +
      ` · secciones: ${String(secciones.size - fS.length)}/${String(secciones.size)}` +
      ` (${String(excluidos.size)} excluidos por decisión)`,
  );
  for (const a of avisos) console.log(`aviso: ${a}`);
  if (errores.length) {
    for (const e of errores) console.error(`error: ${e}`);
    process.exit(1);
  }
  console.log('Backlog válido.');
}

function salir(mensaje) {
  console.error(mensaje);
  process.exit(1);
}

const [comando, ...args] = process.argv.slice(2);
const comandos = {
  resumen: cmdResumen,
  estado: cmdEstado,
  siguiente: cmdSiguiente,
  mostrar: () => cmdMostrar(args[0]),
  marcar: () => cmdMarcar(args[0], args[1]),
  validar: cmdValidar,
};
const fn = comandos[comando ?? 'estado'];
if (!fn)
  salir(`Comando desconocido: ${String(comando)}. Usa: ${Object.keys(comandos).join(', ')}.`);
fn();
