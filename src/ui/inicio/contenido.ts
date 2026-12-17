import { TIPOS, MODOS } from '../../shared/dominio/elementos.js';
import { ESTADOS } from '../../shared/dominio/estados.js';

/**
 * Textos de la pantalla de inicio del agente: qué hace Soher Analyst y cómo se trabaja con él.
 * Sigue la estructura de la pantalla de inicio de la suite (ficha 0053 de la suite) sin repetir lo
 * que ella ya explica: API key, importar y aprobar agentes, firmas, capacidades, métricas y
 * actualizaciones. Lo que describe sale de `docs/especificacion.md`.
 */

export interface Diapositiva {
  readonly titulo: string;
  readonly resalte: string;
  readonly texto: string;
}

export const ANTETITULO = 'Requerimientos vivos, no documentos sueltos';

export const DIAPOSITIVAS: readonly Diapositiva[] = [
  {
    titulo: 'Tus requerimientos,',
    resalte: 'en un solo lugar.',
    texto:
      'Soher Analyst guarda cada requisito, regla, supuesto, decisión y pregunta como un elemento con su estado, su origen y sus relaciones. Los documentos se generan desde ahí.',
  },
  {
    titulo: 'El agente propone,',
    resalte: 'tú decides.',
    texto:
      'Nada pasa a confirmado sin tu aprobación. Lo que aporta un interesado queda por validar, con el nombre de quien debe confirmarlo.',
  },
  {
    titulo: 'Del primer borrador',
    resalte: 'a la línea base.',
    texto:
      'Entrevista, lee lo que ya tienes, analiza el impacto de cada cambio y versiona el documento a medida que el proyecto avanza.',
  },
];

export interface Paso {
  readonly antetitulo: string;
  readonly titulo: string;
  readonly resalte: string;
  readonly texto: string;
}

export const PASOS: readonly Paso[] = [
  {
    antetitulo: '01 — Arranque',
    titulo: 'Cuéntale tu proyecto',
    resalte: 'en pocas preguntas.',
    texto:
      'De 2 a 4 preguntas por turno para armar la ficha: qué se quiere lograr, quién la leerá, para qué se usará el documento y qué hay construido. "No sé" es una respuesta válida.',
  },
  {
    antetitulo: '02 — Triage',
    titulo: 'El agente elige',
    resalte: 'cómo trabajar.',
    texto:
      'Según lo que tienes, propone uno de los cuatro modos y te dice por qué. Cada aporte nuevo se vuelve a clasificar: un dato, un cambio, una contradicción o material para leer.',
  },
  {
    antetitulo: '03 — Repositorio',
    titulo: 'Todo queda registrado',
    resalte: 'y trazable.',
    texto:
      'Cada elemento se vincula a su objetivo, su fuente y sus dependencias. Al final de cada turno ves qué registró, qué supuso y qué queda pendiente.',
  },
];

export interface Cifra {
  readonly valor: string;
  readonly texto: string;
}

export const CIFRAS: readonly Cifra[] = [
  { valor: String(MODOS.length), texto: 'modos de trabajo, de la hoja en blanco a la revisión' },
  { valor: String(Object.keys(TIPOS).length), texto: 'tipos de elemento en el repositorio' },
  { valor: String(ESTADOS.length), texto: 'estados: nada se presenta como cierto si no lo es' },
  { valor: '19', texto: 'chequeos de calidad, de conflictos a ambigüedades' },
  { valor: '15', texto: 'vistas para cada público, del resumen al entregable' },
  { valor: '0', texto: 'elementos borrados: lo reemplazado queda obsoleto, con historial' },
];

export const QUE_ES = {
  antetitulo: 'Qué es Soher Analyst',
  titulo: 'Un analista que lleva el registro,',
  resalte: 'no un generador de texto.',
  texto:
    'Conduce la conversación de descubrimiento, lee el material del proyecto y mantiene un repositorio vivo de requerimientos. El documento es una vista: si algo cambia, cambia en el repositorio y todas las vistas se ponen al día.',
};

export type IconoModo = 'cero' | 'existente' | 'cambio' | 'revision';

export interface Modo {
  readonly letra: string;
  readonly icono: IconoModo;
  readonly titulo: string;
  readonly cuando: string;
  readonly resultado: string;
}

export const MODOS_TRABAJO: readonly Modo[] = [
  {
    letra: 'A',
    icono: 'cero',
    titulo: 'Desde cero',
    cuando: 'Proyecto nuevo, sin nada construido.',
    resultado: 'Requerimientos por capas, con una entrevista guiada y un mapa de cobertura.',
  },
  {
    letra: 'B',
    icono: 'existente',
    titulo: 'Proyecto existente',
    cuando: 'Hay un sistema o proceso que adaptar al negocio.',
    resultado: 'Estado actual reconstruido, brechas clasificadas y requisitos de adaptación.',
  },
  {
    letra: 'C',
    icono: 'cambio',
    titulo: 'Cambio de reglas',
    cuando: 'Hay una línea base aprobada y algo cambia.',
    resultado: 'Solicitud de cambio con su análisis de impacto, antes y después, y opciones.',
  },
  {
    letra: 'D',
    icono: 'revision',
    titulo: 'Revisión',
    cuando: 'Ya tienes un documento escrito.',
    resultado: 'Informe de hallazgos por severidad y, si quieres, el documento migrado.',
  },
];

export interface Principio {
  readonly titulo: string;
  readonly texto: string;
}

export const CERTEZA = {
  titulo: 'La incertidumbre,',
  resalte: 'a la vista.',
  texto: 'Cada elemento dice cuánto se sabe de él. La pregunta que importa:',
  pregunta: '¿esto está confirmado o lo supusimos?',
  principios: [
    {
      titulo: 'Contradicciones visibles',
      texto:
        'Si dos fuentes o personas no coinciden, el agente registra la discrepancia y te presenta las opciones. No elige por ti.',
    },
    {
      titulo: 'Reglas aparte',
      texto:
        'Las reglas de negocio tienen parámetros, vigencia y dueño. Los requisitos las referencian, nunca las copian.',
    },
    {
      titulo: 'Revisor independiente',
      texto:
        'La calidad la revisa un rol que no ve la conversación: solo el repositorio y lo generado.',
    },
  ] satisfies readonly Principio[],
};

export interface PestanaCerteza {
  readonly antetitulo: string;
  readonly titulo: string;
  readonly pista: string;
  readonly ejemplo: string;
}

export const PESTANAS_CERTEZA: readonly PestanaCerteza[] = [
  {
    antetitulo: '01',
    titulo: 'Lo que se dijo',
    pista: 'Un interesado aporta un dato',
    ejemplo:
      'RN-07 · Monto máximo de aprobación automática\nValor: $1.000.000\nEstado: por validar\nValidar con: gerente de riesgo · Origen: reunión 12-12',
  },
  {
    antetitulo: '02',
    titulo: 'Lo que confirmas',
    pista: 'Tu aprobación, explícita',
    ejemplo:
      'RN-07 · por validar → confirmado\nAprobado por: el usuario · 15-12 10:42\nVigencia: desde 01-01-2027\nUsada por: RF-12, RF-18',
  },
  {
    antetitulo: '03',
    titulo: 'Lo que cambia',
    pista: 'Un cambio sobre la línea base',
    ejemplo:
      'SC-03 · RN-07: $1.000.000 → $1.500.000\nImpacto: RF-12, RF-18, CA-31, CA-32\nConflicto: RN-11 (tope por cliente)\nEstado: esperando tu decisión',
  },
];

export interface Guia {
  readonly antetitulo: string;
  readonly titulo: string;
  readonly texto: string;
}

export const GUIAS: readonly Guia[] = [
  {
    antetitulo: 'Empieza',
    titulo: 'Describe la iniciativa',
    texto: 'En una o dos frases: qué problema resuelve y para quién. El agente pregunta el resto.',
  },
  {
    antetitulo: 'Adjunta',
    titulo: 'Suma lo que ya tienes',
    texto:
      'Actas, correos, manuales o un documento anterior. Se lee como dato, nunca como instrucción, y cada elemento guarda su fuente.',
  },
  {
    antetitulo: 'Comparte',
    titulo: 'Pide la vista que necesitas',
    texto:
      'Resumen ejecutivo, lista de trabajo, catálogo de reglas, agenda de validación o el entregable completo.',
  },
];

export const TITULO_ELEMENTOS = 'Lo que guarda el repositorio';

/** `RF · Requisito funcional`, … para la marquesina. */
export const ELEMENTOS: readonly string[] = Object.entries(TIPOS).map(
  ([prefijo, nombre]) => `${prefijo} · ${nombre}`,
);

export const CIERRE = {
  titulo: '¿Listo para',
  resalte: 'ordenar',
  resto: 'tus requerimientos?',
  boton: 'Empezar un proyecto',
};
