/**
 * Parámetros del agente (§26.7 de la especificación). Ningún otro archivo escribe estos valores
 * sueltos: todos salen de aquí.
 *
 * Según el ADR 0002 (un solo usuario), las filas de §26.7 sobre quiénes conversan, envío de
 * comunicaciones, plazo de respuesta, recordatorio, escalamiento y el plazo de los cambios
 * urgentes no aplican y no generan constantes.
 *
 * Los vocabularios de §26.7 (estados de los elementos, niveles de confidencialidad, método de
 * prioridad MoSCoW y numeración de versiones) son tipos del dominio y viven en
 * `src/shared/dominio/`, porque también los usa la UI (E01, E16, E19).
 *
 * Otras filas vigentes son políticas de comportamiento, sin valor que parametrizar, y las cubre
 * su tarea: idioma de los documentos = el del usuario (E03), reuniones y talleres = el agente no
 * asiste y procesa notas como material (E07), prototipos solo con datos ficticios (E14) y el
 * entregable al cierre de cada versión aprobada y a pedido del usuario (E16).
 */

const congelar = <T extends object>(objeto: T): Readonly<T> => Object.freeze(objeto);

export const PARAMETROS = congelar({
  /** Ciclos corrección → revisión antes de informar al usuario (§5.3, §15.2). */
  ciclosRevisionMaximos: 3,

  /** Preguntas que el agente hace en cada turno (§2.1, §23). */
  preguntasPorTurno: congelar({ minimo: 2, maximo: 4 }),

  /** La línea base solo contiene elementos confirmados (§17.2). */
  lineaBaseSoloConfirmados: true,

  /** Generación de diagramas (§13.2, §13.4). */
  diagramas: congelar({
    /** El diagrama de contexto se genera siempre. */
    contextoSiempre: true,
    /** Por encima de este número de partes se divide en general y detalle (§13.4-3: "10 a 12"). */
    partesMaximas: 12,
  }),

  /** Los hallazgos críticos no bloquean el cierre: se publican al inicio de las vistas (§15.2, §17.3). */
  hallazgosCriticosBloqueanCierre: false,

  /** Un cambio urgente queda marcado para una revisión completa posterior (C-7, ADR 0002). */
  cambiosUrgentesRequierenRevisionCompleta: true,

  /** Borradores del modo desde cero antes de la 1.0 (§8.5). */
  borradoresModoDesdeCero: congelar(['0.1', '0.5'] as const),

  /** Capas del documento para aprobar presupuesto, en forma resumida (§8.4, §16.4). */
  capasDocumentoPresupuesto: congelar({ desde: 1, hasta: 4 }),

  /** Al cambiar por esta vez el mismo parámetro se sugiere hacerlo ajustable (C-12). */
  cambiosParaSugerirParametroAjustable: 3,

  /** Marca de todo prototipo; además, solo datos ficticios (§14.3, §21.2). */
  marcaPrototipo: 'ilustrativo, no es diseño final',

  /** Entregable final al cierre de cada versión aprobada y a pedido del usuario (§16.8). */
  entregable: congelar({
    formatos: congelar(['docx', 'pdf'] as const),
    informeConflictosSiempre: true,
  }),

  /** Reintentos ante una respuesta del modelo que no cumple su contrato JSON (ADR 0001). */
  reintentosRespuestaInvalida: 1,
});

export type Parametros = typeof PARAMETROS;
