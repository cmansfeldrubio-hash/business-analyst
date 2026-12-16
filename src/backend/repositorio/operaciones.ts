/**
 * Operaciones especiales del repositorio (§12.7, §22, ADR 0007): fusión (R-1), división (R-2),
 * corrección de identificador (R-3), importación (R-5) y "borrado" (EX-2).
 *
 * Son funciones puras: arman los lotes de propuestas que después aplica el guardián, el único que
 * escribe. No llaman al guardián ni crean la aprobación del usuario: dicen qué hace falta
 * (`requiere`) para que el orquestador la pida en la UI o aplique la SC aprobada. Nada se renombra,
 * se reutiliza ni se borra: lo que sale pasa a obsoleto o rechazado y queda con su historial.
 */
import {
  referenciasDe,
  referenciasDeDatos,
  type Elemento,
  type Prefijo,
} from '../../shared/dominio/elementos.js';
import { ESTADOS_FINALES } from '../../shared/dominio/estados.js';
import { USUARIO } from '../../shared/dominio/personas.js';
import type { RolInterno } from '../../shared/dominio/roles.js';
import type { Relacion } from '../dominio/relaciones.js';
import type { VersionAprobada } from './aprobacion.js';
import type { Propuesta, PropuestaCambio } from './guardian.js';

/** Lo que hace falta para aplicar el lote. */
export interface Requisito {
  /** Lo que el usuario debe decidir en la UI antes de aplicar (§18.3). */
  readonly aprobacion?: readonly VersionAprobada[];
  /** La SC aprobada que el lote aplica, si toca confirmados (§12.6-5). */
  readonly solicitud?: string;
}

/** Un lote listo para `guardian.aplicar`. */
export interface LotePreparado {
  readonly rol: RolInterno;
  readonly propuestas: readonly Propuesta[];
  readonly requiere: Requisito;
  /** Qué va a pasar, para mostrárselo al usuario (§22, EX-2). */
  readonly explicacion: string;
  /** Lo que sigue apuntando a lo que queda obsoleto: se corrige después (ADR 0007). */
  readonly pendientes: readonly string[];
}

export type Preparacion =
  | { readonly ok: true; readonly lotes: readonly LotePreparado[] }
  | { readonly ok: false; readonly motivo: string };

/** El repositorio actual, para encontrar lo que apunta a un elemento. */
export interface Contexto {
  readonly elementos: readonly Elemento[];
  readonly relaciones: readonly Relacion[];
}

const SC_APROBADA: readonly string[] = ['aprobada', 'aprobada-parcialmente'];
const PARTES_ROLES: readonly RolInterno[] = ['entrevistador', 'analista-fuentes'];
const CON_OBJETIVO: readonly Prefijo[] = ['RF', 'RNF', 'RN'];
const NO_SE_IMPORTAN = new Set([
  'id',
  'tipo',
  'version',
  'creado',
  'actualizado',
  'propuestoPor',
  'confirmadoPor',
  'fechaConfirmacion',
  'modificadoPor',
  'reemplazadoPor',
  'sustituidoPor',
  'motivoEstado',
]);

const SIN_MOTIVO =
  'Falta el motivo: lo que pasa a obsoleto o rechazado queda con su motivo (EX-2).';

const comparar = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const esFinal = (e: Elemento) => ESTADOS_FINALES.includes(e.estado);
const no = (motivo: string): Preparacion => ({ ok: false, motivo });
const uno = (lote: LotePreparado): Preparacion => ({ ok: true, lotes: [lote] });

/** Lo que apunta a `id`: referencias de otros elementos y relaciones registradas (ADR 0007). */
export function pendientesDe(id: string, contexto: Contexto): readonly string[] {
  const deElementos = contexto.elementos
    .filter((e) => e.id !== id && !esFinal(e))
    .flatMap((e) =>
      referenciasDe(e)
        .filter((r) => r.id === id)
        .map((r) => `${e.id} cita a ${id} en "${r.atributo}"`),
    );
  const deRelaciones = contexto.relaciones
    .filter((r) => r.origen === id || r.destino === id)
    .map((r) => `La relación ${r.origen} ${r.tipo} ${r.destino} sigue registrada`);
  return [...deElementos.sort(comparar), ...deRelaciones.sort(comparar)];
}

/** La SC aprobada que autoriza tocar `confirmados`, o el motivo por el que no sirve. */
function revisarSolicitud(
  solicitud: Elemento | undefined,
  confirmados: readonly Elemento[],
  /** El tipo de cambio que corresponde a la operación: una SC aprobada para otra cosa no sirve. */
  tipoCambio: 'eliminacion' | 'aclaracion',
): string | undefined {
  if (confirmados.length === 0) return undefined;
  const ids = confirmados.map((e) => e.id).join(', ');
  if (solicitud === undefined)
    return `${ids} está confirmado: hace falta una solicitud de cambio aprobada (§12.6-5).`;
  if (solicitud.tipo !== 'SC' || !SC_APROBADA.includes(solicitud.estadoSolicitud))
    return `${solicitud.id} no es una solicitud de cambio aprobada.`;
  if (solicitud.tipoCambio !== tipoCambio)
    return `${solicitud.id} se aprobó para un cambio de tipo ${solicitud.tipoCambio}, no ${tipoCambio}: el usuario no aprobó esto.`;
  const faltan = confirmados.filter((e) => !(solicitud.afectados ?? []).includes(e.id));
  if (faltan.length > 0)
    return `${solicitud.id} no lista a ${faltan.map((e) => e.id).join(', ')} entre sus afectados.`;
  return undefined;
}

/** El cambio que pasa la SC aprobada a aplicada. */
const aplicarSc = (sc: Elemento): PropuestaCambio => ({
  tipo: 'elemento-cambio',
  rol: 'orquestador',
  id: sc.id,
  version: sc.version,
  cambios: { estadoSolicitud: 'aplicada' },
});

/** R-1: los duplicados pasan a obsoleto, sustituidos por el que se conserva. */
export function prepararFusion(datos: {
  readonly conservado: Elemento;
  readonly duplicados: readonly Elemento[];
  readonly motivo: string;
  /** La SC aprobada, si algún duplicado está confirmado. */
  readonly solicitud?: Elemento;
  readonly contexto?: Contexto;
}): Preparacion {
  const { conservado, duplicados, motivo, solicitud, contexto } = datos;
  if (motivo.trim() === '') return no(SIN_MOTIVO);
  if (duplicados.length === 0) return no('No hay duplicados que fusionar.');
  if (duplicados.some((d) => d.id === conservado.id))
    return no(`${conservado.id} no se fusiona consigo mismo.`);
  const otroTipo = duplicados.filter((d) => d.tipo !== conservado.tipo);
  if (otroTipo.length > 0)
    return no(
      `Solo se fusionan elementos del mismo tipo: ${otroTipo.map((d) => d.id).join(', ')} no es ${conservado.tipo}.`,
    );
  const finales = [conservado, ...duplicados].filter(esFinal);
  if (finales.length > 0)
    return no(
      `${finales.map((e) => `${e.id} está ${e.estado}`).join(', ')}: ya no cambia y su historial se conserva.`,
    );
  const confirmados = duplicados.filter((d) => d.estado === 'confirmado');
  const problema = revisarSolicitud(solicitud, confirmados, 'eliminacion');
  if (problema !== undefined) return no(problema);
  const conSc = solicitud !== undefined && confirmados.length > 0;

  const propuestas: Propuesta[] = [
    ...(conSc ? [aplicarSc(solicitud)] : []),
    ...duplicados.map((d): PropuestaCambio => ({
      tipo: 'elemento-cambio',
      rol: 'orquestador',
      id: d.id,
      version: d.version,
      cambios: {
        estado: 'obsoleto',
        sustituidoPor: conservado.id,
        ...(d.estado === 'confirmado' && conSc ? { modificadoPor: solicitud.id } : {}),
      },
      motivo,
    })),
  ];
  const aprobacion = duplicados
    .filter((d) => d.estado !== 'confirmado')
    .map((d): VersionAprobada => ({
      id: d.id,
      version: d.version,
      decision: 'obsoletar',
      sustituidoPor: conservado.id,
    }));
  const ids = duplicados.map((d) => d.id).join(', ');
  return uno({
    rol: 'orquestador',
    propuestas,
    requiere: {
      ...(aprobacion.length === 0 ? {} : { aprobacion }),
      ...(conSc ? { solicitud: solicitud.id } : {}),
    },
    explicacion: `${ids} se fusiona en ${conservado.id}, que sigue con su identificador y su historial. ${ids} pasa a obsoleto; no se borra y su historial se conserva.`,
    pendientes:
      contexto === undefined ? [] : duplicados.flatMap((d) => pendientesDe(d.id, contexto)),
  });
}

/** R-2: partes nuevas del mismo tipo que refinan al original, que queda como está. */
export function prepararDivision(datos: {
  readonly original: Elemento;
  readonly rol: RolInterno;
  /** Los atributos de cada parte, sin los que fija el guardián. */
  readonly partes: readonly Readonly<Record<string, unknown>>[];
}): Preparacion {
  const { original, rol, partes } = datos;
  if (partes.length < 2) return no('Dividir un elemento da al menos dos partes.');
  if (esFinal(original))
    return no(`${original.id} está ${original.estado}: ya no cambia y su historial se conserva.`);
  if (!PARTES_ROLES.includes(rol))
    return no('Las partes las propone el entrevistador o el analista de fuentes (§5.2).');
  const propuestas: Propuesta[] = partes.flatMap((datosParte, i): Propuesta[] => {
    const clave = `#parte-${String(i + 1)}`;
    return [
      { tipo: 'elemento-nuevo', rol, clave, prefijo: original.tipo, datos: datosParte },
      {
        tipo: 'relacion-abrir',
        rol,
        relacion: { origen: clave, tipo: 'refina', destino: original.id },
      },
    ];
  });
  return uno({
    rol,
    propuestas,
    requiere: {},
    explicacion: `${original.id} se divide en ${String(partes.length)} elementos nuevos que lo refinan. ${original.id} queda como está, con su historial.`,
    pendientes: [],
  });
}

/** R-3: un elemento nuevo con el identificador correcto; el anterior queda obsoleto. */
export function prepararCorreccionId(datos: {
  readonly elemento: Elemento;
  readonly prefijo: Prefijo;
  readonly idPropuesto?: string;
  readonly cambios?: Readonly<Record<string, unknown>>;
  readonly motivo: string;
  readonly solicitud?: Elemento;
  readonly contexto?: Contexto;
}): Preparacion {
  const { elemento, prefijo, idPropuesto, cambios, motivo, solicitud, contexto } = datos;
  if (motivo.trim() === '') return no(SIN_MOTIVO);
  if (esFinal(elemento))
    return no(`${elemento.id} está ${elemento.estado}: ya no cambia y su historial se conserva.`);
  const confirmado = elemento.estado === 'confirmado';
  const problema = revisarSolicitud(solicitud, confirmado ? [elemento] : [], 'aclaracion');
  if (problema !== undefined) return no(problema);
  const conSc = confirmado && solicitud !== undefined;
  const propuestas: Propuesta[] = [
    ...(conSc ? [aplicarSc(solicitud)] : []),
    {
      tipo: 'elemento-corregir-id',
      rol: 'orquestador',
      id: elemento.id,
      version: elemento.version,
      clave: '#correcto',
      prefijo,
      ...(idPropuesto === undefined ? {} : { idPropuesto }),
      ...(cambios === undefined ? {} : { cambios }),
      ...(conSc ? { solicitud: solicitud.id } : {}),
      motivo,
    },
  ];
  return uno({
    rol: 'orquestador',
    propuestas,
    requiere: conSc
      ? { solicitud: solicitud.id }
      : {
          aprobacion: [
            {
              id: elemento.id,
              version: elemento.version,
              decision: 'obsoletar',
              corregidoComo: idPropuesto ?? prefijo,
            },
          ],
        },
    explicacion: `${elemento.id} no se renombra: se crea un elemento nuevo con el identificador correcto y el mismo contenido, que vuelve a validarse. ${elemento.id} pasa a obsoleto y su historial se conserva; su número no se reutiliza.`,
    pendientes: contexto === undefined ? [] : pendientesDe(elemento.id, contexto),
  });
}

/** Un elemento de la otra herramienta. Las referencias entre ellos usan `claveImportada(id)`. */
export interface ElementoImportado {
  readonly idOriginal: string;
  readonly prefijo: Prefijo;
  readonly datos: Readonly<Record<string, unknown>>;
}

/** La etiqueta con que se conserva el identificador de la otra herramienta (R-5, ADR 0007). */
export function etiquetaOriginal(idOriginal: string): string {
  return `id-original:${idOriginal}`;
}

/** La clave local de un elemento importado, para citarlo desde otro del mismo lote. */
export function claveImportada(idOriginal: string): string {
  return `#imp-${encodeURIComponent(idOriginal)}`;
}

/** R-5: todo entra por validar, con el identificador original como etiqueta. */
export function prepararImportacion(datos: {
  readonly herramienta: string;
  readonly origen: 'sistema' | 'documento';
  /** Lo común a todos: modo, confidencialidad y, si se sabe, el objetivo. */
  readonly comunes: Readonly<Record<string, unknown>>;
  readonly elementos: readonly ElementoImportado[];
  /** Identificadores de este repositorio que el usuario indicó como destino de referencias. */
  readonly locales?: readonly string[];
}): Preparacion {
  const { herramienta, origen, comunes, elementos } = datos;
  if (elementos.length === 0) return no('No hay elementos que importar.');
  // El analista de fuentes no propone solicitudes de cambio ni hallazgos (§5.2)
  const ajenos = elementos.filter((e) => e.prefijo === 'SC' || e.prefijo === 'HAL');
  if (ajenos.length > 0)
    return no(
      `${ajenos.map((e) => e.idOriginal).join(', ')} no se importan: solicitudes de cambio y hallazgos tienen su propio rol.`,
    );
  // Una referencia cita a otro importado (por su clave) o a uno de aquí que indicó el usuario:
  // un identificador de la otra herramienta no existe aquí o nombraría a otro elemento (§12.6-3)
  const claves = new Set(elementos.map((e) => claveImportada(e.idOriginal)));
  const locales = new Set(datos.locales ?? []);
  const sueltas = elementos.flatMap((e) =>
    referenciasDeDatos(e.prefijo, e.datos)
      .filter((r) => !claves.has(r.id) && !locales.has(r.id))
      .map((r) => `${e.idOriginal} (${r.atributo}: ${r.id})`),
  );
  if (sueltas.length > 0)
    return no(
      `Estas referencias no citan a otro importado ni a un elemento de aquí: ${sueltas.join(', ')}. Hay que indicar a qué elemento apuntan.`,
    );
  const vistos = new Set<string>();
  const repetidos = new Set<string>();
  for (const e of elementos) {
    if (vistos.has(e.idOriginal)) repetidos.add(e.idOriginal);
    vistos.add(e.idOriginal);
  }
  if (repetidos.size > 0)
    return no(`Hay identificadores repetidos: ${[...repetidos].sort(comparar).join(', ')}.`);
  // Lo obligatorio que falta no se inventa (ADR 0007)
  const sinObjetivo = elementos
    .filter(
      (e) =>
        CON_OBJETIVO.includes(e.prefijo) &&
        e.datos.objetivo === undefined &&
        comunes.objetivo === undefined,
    )
    .map((e) => e.idOriginal);
  if (sinObjetivo.length > 0)
    return no(
      `A ${sinObjetivo.join(', ')} les falta el objetivo que cubren: hay que indicarlo antes de importar.`,
    );
  const lista = (v: unknown): unknown[] => (Array.isArray(v) ? (v as unknown[]) : []);
  const propuestas: Propuesta[] = elementos.map((e) => {
    const etiquetas = [...new Set([...lista(comunes.etiquetas), ...lista(e.datos.etiquetas)])];
    // Lo que asigna el guardián o el ciclo de vida no viene de la otra herramienta: un id o una
    // fecha de allá tumbaría toda la carga (R-5).
    const limpio = Object.fromEntries(
      Object.entries({ ...comunes, ...e.datos }).filter(([k]) => !NO_SE_IMPORTAN.has(k)),
    );
    return {
      tipo: 'elemento-nuevo',
      rol: 'analista-fuentes',
      clave: claveImportada(e.idOriginal),
      prefijo: e.prefijo,
      datos: {
        ...limpio,
        // Entra por validar aunque en la otra herramienta estuviera aprobado (R-5)
        estado: 'por-validar',
        origen: { tipo: origen, nombre: herramienta },
        etiquetas: [...etiquetas, etiquetaOriginal(e.idOriginal)],
      },
    };
  });
  return uno({
    rol: 'analista-fuentes',
    propuestas,
    requiere: {},
    explicacion: `Se importan ${String(elementos.length)} elementos de ${herramienta}, todos por validar. Cada uno conserva su identificador original como etiqueta.`,
    pendientes: [],
  });
}

/**
 * EX-2: no hay borrado. Un no confirmado pasa a rechazado con motivo (con la decisión del
 * usuario). Un confirmado pasa a obsoleto con una SC de eliminación: si no la hay, el lote la
 * propone; si está aprobada, el lote la aplica.
 */
export function prepararBorrado(datos: {
  readonly elemento: Elemento;
  readonly motivo: string;
  readonly solicitud?: Elemento;
  readonly contexto?: Contexto;
}): Preparacion {
  const { elemento: e, motivo, solicitud, contexto } = datos;
  if (motivo.trim() === '') return no(SIN_MOTIVO);
  if (esFinal(e))
    return no(
      `${e.id} ya está ${e.estado}: no cambia más y su historial se conserva. No hay nada que borrar.`,
    );
  const pendientes = contexto === undefined ? [] : pendientesDe(e.id, contexto);
  if (e.estado !== 'confirmado')
    return uno({
      rol: 'orquestador',
      propuestas: [
        {
          tipo: 'elemento-cambio',
          rol: 'orquestador',
          id: e.id,
          version: e.version,
          cambios: { estado: 'rechazado' },
          motivo,
        },
      ],
      requiere: { aprobacion: [{ id: e.id, version: e.version, decision: 'rechazar' }] },
      explicacion: `${e.id} no se borra: pasa a rechazado con su motivo, y su historial se conserva.`,
      pendientes,
    });
  if (solicitud === undefined)
    return uno({
      rol: 'analista-impacto',
      propuestas: [
        {
          tipo: 'elemento-nuevo',
          rol: 'analista-impacto',
          clave: '#eliminacion',
          prefijo: 'SC',
          datos: {
            titulo: `Eliminar ${e.id}`,
            descripcion: `Se pide eliminar ${e.id} (${e.titulo}): ${motivo}`,
            estado: 'por-validar',
            origen: { tipo: 'persona', nombre: USUARIO.nombre },
            modoOrigen: e.modoOrigen,
            confidencialidad: e.confidencialidad,
            tipoCambio: 'eliminacion',
            motivo: 'correccion',
            motivoDetalle: motivo,
            afectados: [e.id],
            estadoSolicitud: 'propuesta',
          },
        },
      ],
      requiere: {},
      explicacion: `${e.id} está confirmado: no se borra. Se propone una solicitud de cambio para dejarlo obsoleto; cuando la apruebes, se aplica y su historial se conserva.`,
      pendientes,
    });
  const problema = revisarSolicitud(solicitud, [e], 'eliminacion');
  if (problema !== undefined) return no(problema);
  return uno({
    rol: 'orquestador',
    propuestas: [
      aplicarSc(solicitud),
      {
        tipo: 'elemento-cambio',
        rol: 'orquestador',
        id: e.id,
        version: e.version,
        cambios: { estado: 'obsoleto', modificadoPor: solicitud.id },
        motivo,
      },
    ],
    requiere: { solicitud: solicitud.id },
    explicacion: `${e.id} pasa a obsoleto con ${solicitud.id}: no se borra y su historial se conserva.`,
    pendientes,
  });
}
