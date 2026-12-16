/**
 * Tests del almacén del repositorio (E02-T01 · Esquema de persistencia, §12, §20.2, ADR 0001).
 *
 * La tarea no tiene códigos de flujo ni de criterio: cada test se etiqueta con su sección y dice qué
 * "Hecho cuando" cubre.
 * - H1: "Las migraciones se aplican en una base vacía y el almacén pasa sus tests con un `storage`
 *   en memoria".
 * - H2: "No existe ninguna operación SQL `DELETE` sobre elementos o relaciones".
 */
import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Elemento } from '../../shared/dominio/elementos.js';
import type { Interesado } from '../../shared/dominio/personas.js';
import type { Relacion } from '../dominio/relaciones.js';
import {
  migraciones,
  storageEnMemoria,
  type StorageEnMemoria,
} from '../pruebas/storage-memoria.js';
import { relojControlado, type RelojControlado } from '../pruebas/reloj.js';
import { crearAlmacen, type EntradaNueva, type EscrituraAlmacen } from './almacen.js';

const P1 = 'proyecto-1';
const P2 = 'proyecto-2';

let storage: StorageEnMemoria;
let almacen: EscrituraAlmacen;
let reloj: RelojControlado;

beforeEach(() => {
  storage = storageEnMemoria();
  almacen = crearAlmacen(storage);
  reloj = relojControlado();
});

afterEach(() => {
  storage.cerrar();
});

/** Un objetivo válido (§12.2) con datos ficticios. */
function objetivo(
  id: string,
  version: number,
  titulo = 'Reducir el tiempo de aprobación',
): Elemento {
  return {
    id,
    tipo: 'OBJ',
    titulo,
    descripcion: 'Las solicitudes simples se aprueban el mismo día.',
    estado: 'supuesto',
    origen: { tipo: 'persona', nombre: 'Gerente comercial (ficticio)' },
    modoOrigen: 'A',
    version,
    creado: '2026-01-05T09:00:00.000Z',
    actualizado: '2026-01-05T09:00:00.000Z',
    propuestoPor: 'entrevistador',
    confidencialidad: 'interno',
  };
}

/** Una actividad válida (§12.2). */
function actividad(id: string): Elemento {
  return { ...objetivo(id, 1, 'Revisar la solicitud'), tipo: 'ACT' };
}

function entrada(
  proyectoId: string,
  entradaId: string,
  extra: Partial<EntradaNueva> = {},
): EntradaNueva {
  return {
    proyectoId,
    entradaId,
    fecha: reloj.ahora(),
    rol: 'entrevistador',
    tipo: 'propuesta',
    carga: { elementos: ['OBJ-001'] },
    ...extra,
  };
}

const REGLA: Relacion = { origen: 'RF-001', tipo: 'aplica-regla', destino: 'RN-001' };
const OBJETIVO: Relacion = { origen: 'RF-001', tipo: 'cubre-objetivo', destino: 'OBJ-001' };
const DEPENDE: Relacion = { origen: 'RF-002', tipo: 'depende-de', destino: 'RF-001' };

async function filasDeRelacion(proyectoId: string, r: Relacion) {
  return storage.query(
    'SELECT desde_secuencia, hasta_secuencia FROM relaciones WHERE proyecto_id = ? AND origen = ? AND tipo = ? AND destino = ? ORDER BY desde_secuencia',
    [proyectoId, r.origen, r.tipo, r.destino],
  );
}

/** Los `.ts` de todo `src/backend/`, con subcarpetas y sin tests, con su texto. */
function fuentesDelBackend(): readonly { readonly nombre: string; readonly texto: string }[] {
  const carpeta = new URL('../', import.meta.url);
  return readdirSync(carpeta, { recursive: true, encoding: 'utf8' })
    .map((n) => n.replaceAll('\\', '/'))
    .filter((n) => n.endsWith('.ts') && !n.endsWith('.test.ts'))
    .sort()
    .map((nombre) => ({ nombre, texto: readFileSync(new URL(nombre, carpeta), 'utf8') }));
}

/** Los `.ts` del repositorio que no son tests, con su texto. */
function fuentesDelRepositorio(): readonly { readonly nombre: string; readonly texto: string }[] {
  const carpeta = new URL('./', import.meta.url);
  return readdirSync(carpeta)
    .filter((n) => n.endsWith('.ts') && !n.endsWith('.test.ts'))
    .sort()
    .map((nombre) => ({ nombre, texto: readFileSync(new URL(nombre, carpeta), 'utf8') }));
}

describe('esquema (§12, H1)', () => {
  it('[§12] H1: las migraciones crean en una base vacía las 7 tablas del repositorio', async () => {
    // Dado una base vacía con las migraciones aplicadas (storageEnMemoria)
    // Cuando se consultan sus tablas
    const filas = await storage.query(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    );
    // Entonces están exactamente las 7 del repositorio
    expect(filas.map((f) => f.name)).toEqual([
      'elementos',
      'ficha',
      'interesados',
      'proyeccion_hasta',
      'proyectos',
      'registro',
      'relaciones',
    ]);
  });

  it('[§12] H1: el almacén funciona sobre ese storage y empieza vacío', async () => {
    // Dado un almacén recién creado sobre la base vacía
    // Entonces no hay nada en ninguna lectura
    expect(await almacen.proyectos()).toEqual([]);
    expect(await almacen.proyecto(P1)).toBeUndefined();
    expect(await almacen.ficha(P1)).toBeUndefined();
    expect(await almacen.interesados(P1)).toEqual([]);
    expect(await almacen.elementos(P1)).toEqual([]);
    expect(await almacen.elemento(P1, 'OBJ-001')).toBeUndefined();
    expect(await almacen.versiones(P1, 'OBJ-001')).toEqual([]);
    expect(await almacen.relaciones(P1)).toEqual([]);
    expect(await almacen.entradas(P1)).toEqual([]);
    expect(await almacen.ultimaSecuencia(P1)).toBe(0);
    expect(await almacen.proyeccionHasta(P1)).toBe(0);
  });
});

describe('nada se borra (§2, §12.6, H2)', () => {
  it('[§2] H2: ni las migraciones ni el código del backend tienen un DELETE FROM', () => {
    // Dado el SQL de las migraciones y todo el código del backend (sin tests)
    const fuentes = [
      ...migraciones().map((m) => ({ nombre: m.nombre, texto: m.sql })),
      ...fuentesDelBackend(),
    ];
    expect(fuentes.map((f) => f.nombre)).toContain('0001_repositorio.sql');
    expect(fuentes.map((f) => f.nombre)).toContain('repositorio/almacen.ts');
    expect(fuentes.map((f) => f.nombre)).toContain('pruebas/storage-memoria.ts');
    // Entonces ninguno borra filas (los triggers `BEFORE DELETE` sí se permiten)
    const conDelete = fuentes
      .filter((f) => /\bDELETE\s+FROM\b/i.test(f.texto))
      .map((f) => f.nombre);
    expect(conDelete).toEqual([]);
    // Ni reemplazan filas ni quitan tablas o triggers
    const conReemplazo = fuentes
      .filter((f) =>
        /\bOR\s+REPLACE\b|\bREPLACE\s+INTO\b|\bDROP\s+(TABLE|TRIGGER|INDEX)\b/i.test(f.texto),
      )
      .map((f) => f.nombre);
    expect(conReemplazo).toEqual([]);
  });

  it('[§2] H2: reemplazar una fila no reescribe el registro, una versión ni una relación', async () => {
    // Dados una entrada, una versión confirmada y una relación cerrada
    const e = await almacen.agregarEntrada(entrada(P1, 'e-1'));
    const v1: Elemento = {
      ...objetivo('OBJ-001', 1),
      estado: 'confirmado',
      confirmadoPor: 'Usuario',
      fechaConfirmacion: reloj.ahora(),
    };
    await almacen.guardarVersion(P1, v1, 1);
    await almacen.abrirRelacion(P1, OBJETIVO, 1);
    await almacen.cerrarRelacion(P1, OBJETIVO, 2);
    await almacen.marcarProyeccion(P1, 2);
    // Cuando se intenta reemplazar cada fila por otra con la misma clave
    await expect(
      storage.execute(
        `INSERT OR REPLACE INTO registro
           (proyecto_id, secuencia, entrada_id, fecha, rol, tipo, carga)
         VALUES (?, 1, 'e-1', ?, 'otro', 'otro', '{}')`,
        [P1, reloj.ahora()],
      ),
    ).rejects.toThrow(/inmutable/);
    await storage.execute(
      `REPLACE INTO elementos (proyecto_id, id, version, tipo, estado, datos, secuencia)
       VALUES (?, 'OBJ-001', 1, 'OBJ', 'supuesto', '{}', 9)`,
      [P1],
    );
    await expect(
      storage.execute(
        `REPLACE INTO relaciones (proyecto_id, origen, tipo, destino, desde_secuencia)
         VALUES (?, ?, ?, ?, 1)`,
        [P1, OBJETIVO.origen, OBJETIVO.tipo, OBJETIVO.destino],
      ),
    ).rejects.toThrow(/ya está registrada/);
    await expect(
      storage.execute('REPLACE INTO proyeccion_hasta (proyecto_id, secuencia) VALUES (?, 1)', [P1]),
    ).rejects.toThrow(/no retrocede/);
    // Entonces nada cambió
    expect(await almacen.entradas(P1)).toEqual([e]);
    expect(await almacen.versiones(P1, 'OBJ-001')).toEqual([v1]);
    expect(await almacen.relaciones(P1)).toEqual([]);
    expect(await filasDeRelacion(P1, OBJETIVO)).toEqual([
      { desde_secuencia: 1, hasta_secuencia: 2 },
    ]);
    expect(await almacen.proyeccionHasta(P1)).toBe(2);
  });

  it('[§2] H2: DELETE directo sobre elementos y relaciones lo rechaza la base', async () => {
    // Dado un elemento y una relación guardados
    await almacen.guardarVersion(P1, objetivo('OBJ-001', 1), 1);
    await almacen.abrirRelacion(P1, OBJETIVO, 1);
    // Cuando se intenta borrarlos con el storage directo
    // Entonces la base lo rechaza
    await expect(storage.execute('DELETE FROM elementos')).rejects.toThrow(/nada se borra/);
    await expect(storage.execute('DELETE FROM relaciones')).rejects.toThrow(/nada se borra/);
    // Y siguen ahí
    expect(await almacen.elemento(P1, 'OBJ-001')).toEqual(objetivo('OBJ-001', 1));
    expect(await almacen.relaciones(P1)).toEqual([OBJETIVO]);
  });

  it('[§12.6] H2: DELETE directo sobre registro, proyectos, ficha, interesados y proyeccion_hasta lo rechaza la base', async () => {
    // Dado una fila en cada tabla
    await almacen.agregarEntrada(entrada(P1, 'e-1'));
    await almacen.guardarProyecto({ proyectoId: P1, nombre: 'Créditos', creado: reloj.ahora() }, 1);
    await almacen.guardarFicha(
      P1,
      { datos: { objetivo: 'x' }, version: 1, actualizado: reloj.ahora() },
      1,
    );
    await almacen.guardarInteresado(P1, { nombre: 'Ana Rojas' }, 1);
    await almacen.marcarProyeccion(P1, 1);
    // Cuando se intenta borrar cada una
    // Entonces todas lo rechazan y la fila sigue
    for (const tabla of ['registro', 'proyectos', 'ficha', 'interesados', 'proyeccion_hasta']) {
      await expect(storage.execute(`DELETE FROM ${tabla}`), tabla).rejects.toThrow(
        /nada se borra|inmutable/,
      );
      const [fila] = await storage.query(`SELECT COUNT(*) AS n FROM ${tabla}`);
      expect(fila?.n, tabla).toBe(1);
    }
  });
});

describe('registro de actividad append-only (§12, ADR 0001)', () => {
  it('[§12] UPDATE y DELETE directos sobre el registro los rechaza la base', async () => {
    // Dado una entrada en el registro
    await almacen.agregarEntrada(entrada(P1, 'e-1', { rol: 'entrevistador' }));
    // Cuando se intenta modificarla o borrarla
    await expect(storage.execute("UPDATE registro SET rol = 'otro'")).rejects.toThrow(/inmutable/);
    await expect(storage.execute('DELETE FROM registro')).rejects.toThrow(/inmutable/);
    // Entonces sigue igual
    const [e] = await almacen.entradas(P1);
    expect(e?.rol).toBe('entrevistador');
  });

  it('[§12] las secuencias van 1, 2, 3 por proyecto, independientes entre proyectos', async () => {
    // Dado entradas intercaladas de dos proyectos
    const a1 = await almacen.agregarEntrada(entrada(P1, 'e-1'));
    const b1 = await almacen.agregarEntrada(entrada(P2, 'e-2'));
    const a2 = await almacen.agregarEntrada(entrada(P1, 'e-3'));
    const a3 = await almacen.agregarEntrada(entrada(P1, 'e-4'));
    const b2 = await almacen.agregarEntrada(entrada(P2, 'e-5'));
    // Entonces cada proyecto numera desde 1, sin huecos
    expect([a1.secuencia, a2.secuencia, a3.secuencia]).toEqual([1, 2, 3]);
    expect([b1.secuencia, b2.secuencia]).toEqual([1, 2]);
    expect(await almacen.ultimaSecuencia(P1)).toBe(3);
    expect(await almacen.ultimaSecuencia(P2)).toBe(2);
    expect((await almacen.entradas(P1)).map((e) => e.entradaId)).toEqual(['e-1', 'e-3', 'e-4']);
    expect((await almacen.entradas(P2)).map((e) => e.entradaId)).toEqual(['e-2', 'e-5']);
  });

  it('[§12] entradas(p, desde) devuelve solo las posteriores, en orden', async () => {
    for (const id of ['e-1', 'e-2', 'e-3', 'e-4']) await almacen.agregarEntrada(entrada(P1, id));
    expect((await almacen.entradas(P1, 2)).map((e) => e.secuencia)).toEqual([3, 4]);
    expect((await almacen.entradas(P1, 0)).map((e) => e.secuencia)).toEqual([1, 2, 3, 4]);
    expect(await almacen.entradas(P1, 4)).toEqual([]);
  });

  it('[§12] aprobación, solicitud y decisión vuelven igual si se dieron y ausentes si no', async () => {
    // Dado una entrada con los tres opcionales y otra sin ninguno
    const completa = entrada(P1, 'e-1', {
      rol: 'guardian',
      tipo: 'confirmacion',
      aprobacion: { usuario: 'usuario', accion: 'confirmar', version: 2 },
      solicitud: 'SC-003',
      decision: 'DEC-001',
    });
    const simple = entrada(P1, 'e-2');
    const r1 = await almacen.agregarEntrada(completa);
    const r2 = await almacen.agregarEntrada(simple);
    // Entonces agregarEntrada y entradas devuelven exactamente lo dado, con su secuencia
    expect(r1).toStrictEqual({ ...completa, secuencia: 1 });
    expect(r2).toStrictEqual({ ...simple, secuencia: 2 });
    const [l1, l2] = await almacen.entradas(P1);
    expect(l1).toStrictEqual({ ...completa, secuencia: 1 });
    expect(l2).toStrictEqual({ ...simple, secuencia: 2 });
    expect(l2).not.toHaveProperty('aprobacion');
    expect(l2).not.toHaveProperty('solicitud');
    expect(l2).not.toHaveProperty('decision');
  });

  it('[§12] la carga JSON va y vuelve sin cambios', async () => {
    const carga = {
      texto: 'Aprobación automática «hasta» 1.000.000',
      numero: 3.5,
      entero: 0,
      verdad: true,
      falso: false,
      nulo: null,
      lista: [1, 'dos', [3], { cuatro: 4 }],
      anidado: { vacio: {}, listaVacia: [] },
    };
    await almacen.agregarEntrada(entrada(P1, 'e-1', { carga }));
    const [e] = await almacen.entradas(P1);
    expect(e?.carga).toStrictEqual(carga);
  });

  it('[§12] un entradaId repetido se rechaza y no avanza la secuencia', async () => {
    await almacen.agregarEntrada(entrada(P1, 'e-1'));
    // Cuando se repite el id, en el mismo proyecto o en otro
    await expect(almacen.agregarEntrada(entrada(P1, 'e-1'))).rejects.toThrow(/ya existe/);
    await expect(almacen.agregarEntrada(entrada(P2, 'e-1'))).rejects.toThrow(/ya existe/);
    // Entonces no quedó ninguna entrada nueva
    expect(await almacen.ultimaSecuencia(P1)).toBe(1);
    expect(await almacen.ultimaSecuencia(P2)).toBe(0);
    expect(await almacen.entradas(P1)).toHaveLength(1);
  });
});

describe('elementos: una fila por versión (§12.2)', () => {
  it('[§12] cada versión es una fila; versiones() da la 1 y la 2, elemento() y elementos() la última', async () => {
    // Dado un objetivo en dos versiones
    const v1 = objetivo('OBJ-001', 1);
    const v2 = {
      ...objetivo('OBJ-001', 2, 'Aprobar en menos de un día'),
      actualizado: '2026-01-06T09:00:00.000Z',
    };
    await almacen.guardarVersion(P1, v1, 1);
    await almacen.guardarVersion(P1, v2, 2);
    // Entonces hay dos filas
    const [fila] = await storage.query(
      'SELECT COUNT(*) AS n FROM elementos WHERE proyecto_id = ?',
      [P1],
    );
    expect(fila?.n).toBe(2);
    // Y las lecturas distinguen historia y última versión
    expect(await almacen.versiones(P1, 'OBJ-001')).toEqual([v1, v2]);
    expect(await almacen.elemento(P1, 'OBJ-001')).toEqual(v2);
    expect(await almacen.elementos(P1)).toEqual([v2]);
  });

  it('[§12] elementos() da la última versión de cada id, ordenados por id', async () => {
    await almacen.guardarVersion(P1, objetivo('OBJ-002', 1), 1);
    await almacen.guardarVersion(P1, objetivo('OBJ-001', 1), 2);
    await almacen.guardarVersion(P1, objetivo('OBJ-002', 2, 'Segunda'), 3);
    await almacen.guardarVersion(P1, actividad('ACT-001'), 4);
    const todos = await almacen.elementos(P1);
    expect(todos.map((e) => [e.id, e.version])).toEqual([
      ['ACT-001', 1],
      ['OBJ-001', 1],
      ['OBJ-002', 2],
    ]);
    expect(todos[2]?.titulo).toBe('Segunda');
  });

  it('[§12.6] guardar la misma versión con los mismos datos no hace nada; con datos distintos lanza', async () => {
    const v1 = objetivo('OBJ-001', 1);
    await almacen.guardarVersion(P1, v1, 1);
    // Cuando se repite igual (reproceso idempotente)
    await expect(almacen.guardarVersion(P1, v1, 1)).resolves.toBeUndefined();
    expect(await almacen.versiones(P1, 'OBJ-001')).toEqual([v1]);
    // Cuando se repite la versión 1 con otros datos
    await expect(
      almacen.guardarVersion(P1, objetivo('OBJ-001', 1, 'Otro título'), 2),
    ).rejects.toThrow(/una versión no cambia/);
    // Entonces la versión guardada no cambió
    expect(await almacen.versiones(P1, 'OBJ-001')).toEqual([v1]);
  });

  it('[§12.6] UPDATE directo sobre elementos lo rechaza la base', async () => {
    await almacen.guardarVersion(P1, objetivo('OBJ-001', 1), 1);
    await expect(storage.execute("UPDATE elementos SET estado = 'confirmado'")).rejects.toThrow(
      /no se modifica/,
    );
    expect((await almacen.elemento(P1, 'OBJ-001'))?.estado).toBe('supuesto');
  });
});

describe('relaciones (§12.5)', () => {
  it('[§12.5] abrir una relación la muestra; abrirla otra vez no la duplica', async () => {
    await almacen.abrirRelacion(P1, OBJETIVO, 1);
    await almacen.abrirRelacion(P1, OBJETIVO, 2);
    expect(await almacen.relaciones(P1)).toEqual([OBJETIVO]);
    expect(await filasDeRelacion(P1, OBJETIVO)).toEqual([
      { desde_secuencia: 1, hasta_secuencia: null },
    ]);
  });

  it('[§12.5] relaciones() da solo las abiertas, en orden de origen, tipo y destino', async () => {
    await almacen.abrirRelacion(P1, DEPENDE, 1);
    await almacen.abrirRelacion(P1, OBJETIVO, 1);
    await almacen.abrirRelacion(P1, REGLA, 1);
    expect(await almacen.relaciones(P1)).toEqual([REGLA, OBJETIVO, DEPENDE]);
  });

  it('[§2] cerrar una relación la quita de relaciones() pero la fila sigue', async () => {
    await almacen.abrirRelacion(P1, OBJETIVO, 2);
    await almacen.abrirRelacion(P1, REGLA, 2);
    // Cuando se cierra
    await almacen.cerrarRelacion(P1, OBJETIVO, 3);
    // Entonces ya no rige
    expect(await almacen.relaciones(P1)).toEqual([REGLA]);
    // Pero no se borró: quedó cerrada en la secuencia 3
    expect(await filasDeRelacion(P1, OBJETIVO)).toEqual([
      { desde_secuencia: 2, hasta_secuencia: 3 },
    ]);
    const [fila] = await storage.query(
      'SELECT COUNT(*) AS n FROM relaciones WHERE proyecto_id = ?',
      [P1],
    );
    expect(fila?.n).toBe(2);
  });

  it('[§12.5] cerrar dos veces o cerrar una que no existe no falla ni cambia nada', async () => {
    await almacen.abrirRelacion(P1, OBJETIVO, 2);
    await almacen.cerrarRelacion(P1, OBJETIVO, 3);
    await expect(almacen.cerrarRelacion(P1, OBJETIVO, 5)).resolves.toBeUndefined();
    await expect(almacen.cerrarRelacion(P1, DEPENDE, 5)).resolves.toBeUndefined();
    expect(await filasDeRelacion(P1, OBJETIVO)).toEqual([
      { desde_secuencia: 2, hasta_secuencia: 3 },
    ]);
    expect(await filasDeRelacion(P1, DEPENDE)).toEqual([]);
  });

  it('[§12.5] reabrir tras cerrar con otra secuencia la vuelve a mostrar y conserva la historia', async () => {
    await almacen.abrirRelacion(P1, OBJETIVO, 2);
    await almacen.cerrarRelacion(P1, OBJETIVO, 3);
    await almacen.abrirRelacion(P1, OBJETIVO, 4);
    expect(await almacen.relaciones(P1)).toEqual([OBJETIVO]);
    expect(await filasDeRelacion(P1, OBJETIVO)).toEqual([
      { desde_secuencia: 2, hasta_secuencia: 3 },
      { desde_secuencia: 4, hasta_secuencia: null },
    ]);
  });

  it('[§12.6] UPDATE directo que cambia el origen de una relación lo rechaza la base', async () => {
    await almacen.abrirRelacion(P1, OBJETIVO, 2);
    await expect(storage.execute("UPDATE relaciones SET origen = 'RF-999'")).rejects.toThrow(
      /solo se cierra/,
    );
    await expect(
      storage.execute("UPDATE relaciones SET origen = 'RF-999', hasta_secuencia = 3"),
    ).rejects.toThrow(/solo se cierra/);
    expect(await almacen.relaciones(P1)).toEqual([OBJETIVO]);
  });

  it('[§12.6] una relación cerrada no se reabre ni se vuelve a cerrar con UPDATE directo', async () => {
    await almacen.abrirRelacion(P1, OBJETIVO, 2);
    await almacen.cerrarRelacion(P1, OBJETIVO, 3);
    await expect(
      storage.execute('UPDATE relaciones SET hasta_secuencia = NULL WHERE desde_secuencia = 2'),
    ).rejects.toThrow(/solo se cierra/);
    await expect(
      storage.execute('UPDATE relaciones SET hasta_secuencia = 9 WHERE desde_secuencia = 2'),
    ).rejects.toThrow(/solo se cierra/);
    expect(await filasDeRelacion(P1, OBJETIVO)).toEqual([
      { desde_secuencia: 2, hasta_secuencia: 3 },
    ]);
  });

  it('[§12.5] la base no admite dos filas abiertas de la misma relación', async () => {
    await almacen.abrirRelacion(P1, OBJETIVO, 2);
    await expect(
      storage.execute(
        'INSERT INTO relaciones (proyecto_id, origen, tipo, destino, desde_secuencia) VALUES (?, ?, ?, ?, 7)',
        [P1, OBJETIVO.origen, OBJETIVO.tipo, OBJETIVO.destino],
      ),
    ).rejects.toThrow(/ya está registrada/);
  });

  it('[§12.5] reproducir dos veces una entrada que cierra y reabre una relación la deja abierta', async () => {
    // Dada una relación abierta en la entrada 2
    await almacen.abrirRelacion(P1, REGLA, 2);
    // Cuando la entrada 5 la cierra y la reabre, y esa entrada se reproduce otra vez
    for (let i = 0; i < 2; i++) {
      await almacen.cerrarRelacion(P1, REGLA, 5);
      await almacen.abrirRelacion(P1, REGLA, 5);
    }
    // Entonces rige, con una sola fila abierta desde la 5
    expect(await almacen.relaciones(P1)).toEqual([REGLA]);
    expect(await filasDeRelacion(P1, REGLA)).toEqual([
      { desde_secuencia: 2, hasta_secuencia: 5 },
      { desde_secuencia: 5, hasta_secuencia: null },
    ]);
  });
});

describe('proyectos, ficha e interesados (§12)', () => {
  it('[§12] una secuencia anterior no pisa lo guardado por una posterior', async () => {
    // Dados un proyecto, una ficha y un interesado guardados por la entrada 5
    const creado = reloj.ahora();
    await almacen.guardarProyecto({ proyectoId: P1, nombre: 'Nuevo', creado }, 5);
    await almacen.guardarFicha(P1, { datos: { v: 2 }, version: 2, actualizado: creado }, 5);
    await almacen.guardarInteresado(P1, { nombre: 'Ana Rojas', area: 'Riesgo' }, 5);
    // Cuando se reproduce fuera de orden la entrada 3
    await almacen.guardarProyecto({ proyectoId: P1, nombre: 'Viejo', creado }, 3);
    await almacen.guardarFicha(P1, { datos: { v: 1 }, version: 1, actualizado: creado }, 3);
    await almacen.guardarInteresado(P1, { nombre: 'Ana Rojas', area: 'Comercial' }, 3);
    // Entonces queda lo de la 5
    expect((await almacen.proyecto(P1))?.nombre).toBe('Nuevo');
    expect((await almacen.ficha(P1))?.version).toBe(2);
    expect(await almacen.interesados(P1)).toEqual([{ nombre: 'Ana Rojas', area: 'Riesgo' }]);
  });

  it('[§12] guardarProyecto crea y renombrar actualiza el nombre; proyectos() ordena por creado y id', async () => {
    const creadoA = reloj.ahora();
    reloj.avanzar({ horas: 1 });
    const creadoB = reloj.ahora();
    await almacen.guardarProyecto({ proyectoId: 'p-z', nombre: 'Tarde', creado: creadoB }, 1);
    await almacen.guardarProyecto({ proyectoId: 'p-b', nombre: 'Temprano B', creado: creadoA }, 1);
    await almacen.guardarProyecto({ proyectoId: 'p-a', nombre: 'Temprano A', creado: creadoA }, 1);
    // Cuando se renombra uno
    await almacen.guardarProyecto(
      { proyectoId: 'p-z', nombre: 'Tarde renombrado', creado: creadoB },
      2,
    );
    // Entonces hay tres, ordenados, con el nombre nuevo
    expect(await almacen.proyectos()).toEqual([
      { proyectoId: 'p-a', nombre: 'Temprano A', creado: creadoA },
      { proyectoId: 'p-b', nombre: 'Temprano B', creado: creadoA },
      { proyectoId: 'p-z', nombre: 'Tarde renombrado', creado: creadoB },
    ]);
    expect(await almacen.proyecto('p-z')).toEqual({
      proyectoId: 'p-z',
      nombre: 'Tarde renombrado',
      creado: creadoB,
    });
  });

  it('[§12] guardarFicha inserta y actualiza; ficha() da la última', async () => {
    const f1 = {
      datos: { objetivo: 'Agilizar créditos', alcance: ['web'] },
      version: 1,
      actualizado: reloj.ahora(),
    };
    await almacen.guardarFicha(P1, f1, 1);
    expect(await almacen.ficha(P1)).toEqual(f1);
    reloj.avanzar({ minutos: 30 });
    const f2 = {
      datos: { objetivo: 'Agilizar créditos', alcance: ['web', 'sucursal'] },
      version: 2,
      actualizado: reloj.ahora(),
    };
    await almacen.guardarFicha(P1, f2, 2);
    expect(await almacen.ficha(P1)).toEqual(f2);
    const [fila] = await storage.query('SELECT COUNT(*) AS n FROM ficha');
    expect(fila?.n).toBe(1);
  });

  it('[§12] interesados únicos por nombre normalizado: "Ana Rojas" y "ana rojas" son la misma fila y gana el último', async () => {
    const primero: Interesado = { nombre: 'Ana Rojas', area: 'Ventas' };
    const ultimo: Interesado = { nombre: 'ana  rojas', area: 'Finanzas', reglas: ['RN-001'] };
    await almacen.guardarInteresado(P1, primero, 1);
    await almacen.guardarInteresado(P1, ultimo, 2);
    expect(await almacen.interesados(P1)).toEqual([ultimo]);
    const [fila] = await storage.query(
      'SELECT COUNT(*) AS n FROM interesados WHERE proyecto_id = ?',
      [P1],
    );
    expect(fila?.n).toBe(1);
  });

  it('[§12] interesados() ordena por nombre normalizado (sin tildes ni mayúsculas)', async () => {
    const bruno: Interesado = { nombre: 'bruno Díaz' };
    const angela: Interesado = { nombre: 'Ángela Soto', ambitos: ['riesgo'] };
    const carla: Interesado = { nombre: 'Carla Pinto', notas: 'Experta ficticia' };
    await almacen.guardarInteresado(P1, carla, 1);
    await almacen.guardarInteresado(P1, bruno, 1);
    await almacen.guardarInteresado(P1, angela, 1);
    expect(await almacen.interesados(P1)).toEqual([angela, bruno, carla]);
  });
});

describe('proyección (ADR 0001)', () => {
  it('[§12] proyeccionHasta empieza en 0, avanza y no retrocede', async () => {
    expect(await almacen.proyeccionHasta(P1)).toBe(0);
    await almacen.marcarProyeccion(P1, 3);
    expect(await almacen.proyeccionHasta(P1)).toBe(3);
    await almacen.marcarProyeccion(P1, 3);
    await almacen.marcarProyeccion(P1, 5);
    expect(await almacen.proyeccionHasta(P1)).toBe(5);
    // Cuando se intenta retroceder
    await expect(almacen.marcarProyeccion(P1, 4)).rejects.toThrow(/no retrocede/);
    await expect(
      storage.execute("UPDATE proyeccion_hasta SET proyecto_id = 'otro', secuencia = 9"),
    ).rejects.toThrow(/no retrocede/);
    // Entonces se queda donde estaba, y el otro proyecto no se ve afectado
    expect(await almacen.proyeccionHasta(P1)).toBe(5);
    expect(await almacen.proyeccionHasta(P2)).toBe(0);
  });
});

describe('aislamiento entre proyectos (§20.2, SE-5)', () => {
  it('[§20.2] SE-5: cada lectura solo ve lo de su proyecto', async () => {
    // Dado dos proyectos con el mismo id de elemento y datos distintos en todo
    const obj1 = objetivo('OBJ-001', 1, 'Objetivo del proyecto 1');
    const obj2 = objetivo('OBJ-001', 1, 'Objetivo del proyecto 2');
    const soloP1 = objetivo('OBJ-002', 1, 'Solo en el proyecto 1');
    const f1 = { datos: { nombre: 'uno' }, version: 1, actualizado: reloj.ahora() };
    const f2 = { datos: { nombre: 'dos' }, version: 1, actualizado: reloj.ahora() };
    await almacen.agregarEntrada(entrada(P1, 'e-1'));
    await almacen.agregarEntrada(entrada(P2, 'e-2'));
    await almacen.agregarEntrada(entrada(P2, 'e-3'));
    await almacen.guardarProyecto({ proyectoId: P1, nombre: 'Uno', creado: reloj.ahora() }, 1);
    await almacen.guardarProyecto({ proyectoId: P2, nombre: 'Dos', creado: reloj.ahora() }, 1);
    await almacen.guardarFicha(P1, f1, 1);
    await almacen.guardarFicha(P2, f2, 1);
    await almacen.guardarInteresado(P1, { nombre: 'Ana Rojas', area: 'Ventas' }, 1);
    await almacen.guardarInteresado(P2, { nombre: 'Ana Rojas', area: 'Finanzas' }, 1);
    await almacen.guardarInteresado(P2, { nombre: 'Bruno Díaz' }, 2);
    await almacen.guardarVersion(P1, obj1, 1);
    await almacen.guardarVersion(P1, soloP1, 1);
    await almacen.guardarVersion(P2, obj2, 1);
    await almacen.guardarVersion(P2, objetivo('OBJ-001', 2, 'Segunda del proyecto 2'), 2);
    await almacen.abrirRelacion(P1, OBJETIVO, 1);
    await almacen.abrirRelacion(P2, REGLA, 1);
    await almacen.abrirRelacion(P2, OBJETIVO, 1);
    await almacen.cerrarRelacion(P2, OBJETIVO, 2);
    await almacen.marcarProyeccion(P2, 2);

    // Entonces el proyecto 1 solo ve lo suyo
    expect((await almacen.entradas(P1)).map((e) => e.entradaId)).toEqual(['e-1']);
    expect(await almacen.ultimaSecuencia(P1)).toBe(1);
    expect(await almacen.ficha(P1)).toEqual(f1);
    expect(await almacen.interesados(P1)).toEqual([{ nombre: 'Ana Rojas', area: 'Ventas' }]);
    expect(await almacen.elementos(P1)).toEqual([obj1, soloP1]);
    expect(await almacen.elemento(P1, 'OBJ-001')).toEqual(obj1);
    expect(await almacen.versiones(P1, 'OBJ-001')).toEqual([obj1]);
    expect(await almacen.relaciones(P1)).toEqual([OBJETIVO]);
    expect(await almacen.proyeccionHasta(P1)).toBe(0);
    expect((await almacen.proyecto(P1))?.nombre).toBe('Uno');

    // Y el proyecto 2 solo lo suyo
    expect((await almacen.entradas(P2)).map((e) => e.entradaId)).toEqual(['e-2', 'e-3']);
    expect(await almacen.ultimaSecuencia(P2)).toBe(2);
    expect(await almacen.ficha(P2)).toEqual(f2);
    expect(await almacen.interesados(P2)).toEqual([
      { nombre: 'Ana Rojas', area: 'Finanzas' },
      { nombre: 'Bruno Díaz' },
    ]);
    expect((await almacen.elementos(P2)).map((e) => [e.id, e.version, e.titulo])).toEqual([
      ['OBJ-001', 2, 'Segunda del proyecto 2'],
    ]);
    expect(await almacen.elemento(P2, 'OBJ-002')).toBeUndefined();
    expect((await almacen.versiones(P2, 'OBJ-001')).map((e) => e.titulo)).toEqual([
      'Objetivo del proyecto 2',
      'Segunda del proyecto 2',
    ]);
    expect(await almacen.relaciones(P2)).toEqual([REGLA]);
    expect(await almacen.proyeccionHasta(P2)).toBe(2);
    // El cierre en el proyecto 2 no tocó la relación igual del proyecto 1
    expect(await filasDeRelacion(P1, OBJETIVO)).toEqual([
      { desde_secuencia: 1, hasta_secuencia: null },
    ]);
  });
});

describe('determinismo (ADR 0001)', () => {
  it('[§12] ni la migración ni el repositorio toman la hora de la base', () => {
    const fuentes = [
      ...migraciones().map((m) => ({ nombre: m.nombre, texto: m.sql })),
      ...fuentesDelRepositorio(),
    ];
    const conHora = fuentes
      .filter((f) =>
        /CURRENT_TIMESTAMP|CURRENT_DATE|CURRENT_TIME|['"]now['"]|julianday\s*\(|unixepoch\s*\(/i.test(
          f.texto,
        ),
      )
      .map((f) => f.nombre);
    expect(conHora).toEqual([]);
  });

  it('[§12] las fechas guardadas son las que se pasan, aunque no sean de hoy', async () => {
    // Dado fechas del reloj inyectado, fijado en el pasado
    reloj.fijar('2001-02-03T04:05:06.789Z');
    const fecha = reloj.ahora();
    await almacen.agregarEntrada(entrada(P1, 'e-1', { fecha }));
    await almacen.guardarProyecto({ proyectoId: P1, nombre: 'Antiguo', creado: fecha }, 1);
    await almacen.guardarFicha(P1, { datos: {}, version: 1, actualizado: fecha }, 1);
    // Entonces vuelven tal cual, como texto
    expect((await almacen.entradas(P1))[0]?.fecha).toBe('2001-02-03T04:05:06.789Z');
    expect((await almacen.proyecto(P1))?.creado).toBe('2001-02-03T04:05:06.789Z');
    expect((await almacen.ficha(P1))?.actualizado).toBe('2001-02-03T04:05:06.789Z');
    const [fila] = await storage.query('SELECT fecha FROM registro');
    expect(fila?.fecha).toBe('2001-02-03T04:05:06.789Z');
  });
});
