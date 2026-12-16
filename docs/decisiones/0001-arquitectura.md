# 0001. Arquitectura: roles internos sobre la suite

- Estado: aceptada
- Fecha: 2026-12-15
- Decide: Claude (implementación), por encargo del dueño del repositorio
- Tarea: E00-T01
- Especificación: §1.1, §1.2, §4, §5, §12.6, §20.2, §21
- Relacionado: [ADR 0002](0002-usuario-unico.md) (un solo usuario)

## Contexto

La especificación organiza el agente en un orquestador, seis subagentes y un guardián (§5). Ningún
subagente escribe en el repositorio: entregan propuestas que el guardián valida con reglas fijas, y
lo confirmado pasa siempre por una persona. Según el ADR 0002, esa persona es siempre el usuario: quien
desarrolla el informe.

El agente corre sobre el contrato 1.0.0 de la suite, que ofrece:

- `llm`: `complete` y `stream` con texto plano. No hay salida estructurada, herramientas ni
  elección de modelo; el JSON se pide y se valida en el agente.
- `storage`: `query` y `execute` sobre una SQLite propia (`agent.db`) con migraciones `.sql`. No
  hay API de transacciones.
- `core:read`: lista de proyectos y ejecuciones del núcleo.
- `events`: métricas propias.
- Un canal de mensajes con la UI. Es el único camino entre la UI y el backend.

`fs:read`, `fs:write`, `shell`, `git` y `network` existen como capacidades, pero no tienen
servicio en `AgentServices`. El SDK no da identidad de usuario, timers en segundo plano ni envío de
correo. Solo se pueden usar `@suite/*` y React (`pnpm arch:check`).

## Opciones

### Cómo garantizar escrituras atómicas e historial inmutable sin transacciones

1. **Tablas de estado con `UPDATE` y un registro aparte.** Es simple, pero si falla la segunda
   escritura el estado y el registro divergen. Además el historial depende de copiar filas antes
   de cada cambio.
2. **`BEGIN`/`COMMIT` con varios `execute`.** Depende de que el host use siempre la misma conexión,
   y el contrato no lo garantiza.
3. **Registro de actividad como fuente de verdad (elegida).** Cada cambio aplicado es **una** fila
   insertada en `registro` con una sola sentencia. El estado consultable (elementos vigentes,
   versiones, relaciones) es una proyección que se actualiza después y se puede reconstruir desde
   el registro.

### Cómo probar el `storage`

1. **Interfaz de repositorio con implementación en memoria.** Es rápida, pero deja sin probar el SQL
   real: triggers, restricciones y consultas.
2. **`node:sqlite` en memoria detrás de la interfaz `AgentStorageService` (elegida).** Node 24 lo
   trae incorporado y no agrega dependencias. Se comprobó que los triggers de inmutabilidad
   bloquean `UPDATE` y `DELETE`. Solo lo usan los tests, nunca el código del agente.

## Decisión

### Roles internos

| Rol                 | Dónde vive                          | Tipo                           | Lee                              | Propone                                                                    | Cómo llega al guardián                                               |
| ------------------- | ----------------------------------- | ------------------------------ | -------------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Orquestador         | `backend/orquestador.ts`            | Código + `llm` para redactar   | Todo                             | Ficha, preguntas abiertas, solicitudes de aprobación; registro de material | Propuestas; transmite la `AprobacionHumana`                          |
| Entrevistador       | `backend/roles/entrevistador.ts`    | `llm` con contrato             | Ficha y repositorio              | Elementos nuevos supuestos o por validar                                   | El orquestador entrega su salida al guardián                         |
| Analista de fuentes | `backend/roles/analista-fuentes.ts` | `llm` con contrato             | Material y repositorio           | Elementos nuevos, discrepancias e índice de fuentes                        | Igual                                                                |
| Analista de impacto | `backend/roles/analista-impacto.ts` | Código + `llm`                 | Todo el repositorio              | Solicitudes de cambio                                                      | Igual; la SC se aplica solo con aprobación humana                    |
| Modelador           | `backend/artefactos/`               | Código (+ `llm` puntual)       | Repositorio                      | Solo artefactos, nunca elementos                                           | Propuesta de tipo artefacto                                          |
| Redactor            | `backend/vistas/`                   | Código (+ `llm` puntual)       | Repositorio y artefactos         | Ningún elemento: genera vistas                                             | Las vistas emitidas y publicadas entran como propuesta de tipo vista |
| Revisor de calidad  | `backend/calidad/`                  | Código + `llm` aislado         | Repositorio, artefactos y vistas | Solo hallazgos (HAL)                                                       | Propuesta de tipo hallazgo                                           |
| Guardián            | `backend/repositorio/guardian.ts`   | Código determinista, sin `llm` | Propuesta y repositorio          | Nada: valida, aplica y registra                                            | Es el único que escribe                                              |

**Todo lo que se persiste pasa por el guardián**, no solo los elementos. También pasan por él los
artefactos, las vistas emitidas, las publicaciones para externos y el material con su índice (§20.2). Cada uno es un tipo de propuesta con sus propias reglas de
validación. Las reglas de §12.6 se aplican a los elementos; todo tipo queda en el registro
(§12.6-9).

Reglas comunes:

1. **Propuesta, no escritura.** Cada rol devuelve objetos `Propuesta` tipados con el rol que la
   origina. Solo `guardian.aplicar(propuestas, aprobacion?)` escribe en `storage`.
2. **El modelo nunca confirma.** El estado confirmado solo se acepta si la propuesta trae una
   `AprobacionHumana` del usuario (fecha y versión de los elementos). La `AprobacionHumana` solo nace
   de un mensaje tipado del protocolo: una acción de aprobar en la UI que lleva la versión de los
   elementos. Nunca nace de texto libre interpretado por el modelo, así que un "ok" sin contexto no
   cuenta (§18.3, EX-12). Ningún rol puede fabricarla. El guardián rechaza la aprobación si la
   versión aprobada ya no es la actual (§18.3).
3. **Determinismo del guardián.** Recibe el reloj y el generador de identificadores por inyección.
   La misma propuesta sobre el mismo repositorio da el mismo resultado (§5.1).
4. **Contrato de los roles con modelo.** `backend/llm/` pide JSON con un esquema, lo valida con un
   validador escrito a mano y reintenta una vez con el error. Si vuelve a fallar, el error se
   informa al usuario sin escribir nada. El material del usuario viaja siempre delimitado como
   dato (§21.2).
5. **Revisor aislado (§5.3).** La función del revisor recibe solo `{ repositorio, artefactos,
vistas }`. Su tipo no admite historial de conversación, y un test lo comprueba.

### Persistencia

- `migrations/0001_*.sql` crea `registro`, append-only, con triggers que abortan `UPDATE` y
  `DELETE`. Cada fila guarda proyecto, secuencia, fecha, rol proponente, aprobación del usuario,
  SC o decisión, y la carga del cambio en JSON (§5.5).
- **Cada llamada a `guardian.aplicar` que el guardián acepta produce una sola fila de `registro`**
  (con o sin aprobación humana: también los supuestos y lo por validar), con todas sus
  operaciones en la carga. Por ejemplo, una SC con varios elementos o una fusión R-1 se escribe con
  un solo `INSERT`: queda entera o no queda.
- > **Modificado en parte por el [ADR 0004](0004-esquema-de-persistencia.md):** no hay proyección
  > `versiones`, las proyecciones no se reconstruyen en la misma base y la vista histórica sale de
  > las versiones de `elementos` y la vigencia de `relaciones`.
- Las proyecciones (`elementos`, `versiones`, `relaciones`, `ficha`, `interesados`,
  `artefactos`, `vistas`, `material`) se actualizan reproduciendo el registro con escrituras
  idempotentes. La tabla `proyeccion_hasta(proyecto_id, secuencia)` guarda hasta dónde se
  aplicaron. **Antes de validar**, el guardián pone al día las secuencias pendientes, así que nunca
  valida contra un estado viejo (§5.1). La vista histórica (§16.1) se obtiene reproduciendo el
  registro hasta una fecha.
- **Varios proyectos (SE-5):** se modelan en la base propia; toda tabla lleva `proyecto_id` y toda
  consulta lo filtra. No se usa `core:read`.
- **Orden:** el orquestador procesa los mensajes de un proyecto en cola, uno a la vez. Cada mensaje
  se evalúa con el anterior ya aplicado.
- **Continuidad (§20.2):** el backend no guarda estado de conversación en memoria que no esté
  también en `storage`.

### Capacidades del manifiesto

- **`llm`:** los roles con criterio.
- **`storage`:** el repositorio, el registro y las proyecciones.
- **No se piden** `core:read`, `fs:*`, `shell`, `git` ni `network`. No tienen servicio o no hacen
  falta, y una capacidad de más es un permiso que el usuario aprueba sin necesidad. El material
  llega desde la UI: el usuario lo adjunta, la UI lo lee con la API de archivos del navegador y lo
  envía por el canal. Lo que no se pueda leer así se decide en el ADR 0003.

`defineAgent<'llm' | 'storage'>` y `connectAgentUi<'llm' | 'storage'>` deben coincidir con el
manifiesto. El cambio se hace en E00-T03, junto con la clave
`"storage": { "migrations": "migrations" }`.

**La UI no usa `host.storage` ni `host.llm`**, aunque el contrato se los entregue: solo
`host.backend`. Si los usara, escribiría sin pasar por el guardián o llamaría al modelo sin
delimitar el material. E00-T03 lo hace cumplir con una regla de lint
(`no-restricted-properties` en `src/ui/`).

**Reglas de dependencias nuevas** (E00-T03, `.dependency-cruiser.cjs`):

- `backend-sin-node`: el código del agente en `src/backend/` no importa módulos de Node
  (`node:sqlite`, `node:fs`…). Quedan exceptuados `src/backend/pruebas/` y los `*.test.ts`. Así
  nadie se salta las capacidades del manifiesto.
- `pruebas-solo-en-tests`: solo los `*.test.ts` y la propia carpeta importan desde
  `src/backend/pruebas/`.

### Identidad y aprobaciones

Un solo usuario usa el agente (ADR 0002): no hay identidad que verificar ni autoridad por persona.
Lo que protege la regla "el modelo propone, la persona aprueba" es que la `AprobacionHumana` solo
nace de una acción explícita en la UI.

### Sin tareas en segundo plano

El agente no envía mensajes ni corre tareas programadas (ADR 0002). Lo pendiente y las fechas
informativas que fije el usuario se muestran al iniciar cada sesión.

### Estructura de carpetas

```text
src/shared/              protocolo UI↔backend y tipos que la UI muestra
  protocol.ts
  dominio/               elementos, estados, personas, niveles, hallazgos (sin lógica de Node)
src/backend/
  index.ts               defineAgent: arma dependencias y conecta el orquestador
  parametros.ts          valores de §26.7 y técnicos
  orquestador.ts         turno: triage → rol → guardián → respuesta
  dominio/               reglas puras: estados, relaciones, versiones, reloj
  repositorio/           almacen (SQL), guardian, actividad, operaciones, consultas
  llm/                   cliente con JSON validado y delimitación del material
  roles/                 entrevistador, analista-fuentes, analista-impacto
  triage/  modos/a|b|d/  fuentes/  cambios/  aprobaciones/  calidad/
  artefactos/  vistas/  versiones/
  pruebas/               dobles para tests: llm con guion, reloj, storage en memoria
migrations/              0001_repositorio.sql, …
```

### Convención de pruebas

- **Modelo simulado:** `pruebas/llm-guion.ts` responde una lista fija de textos y guarda los
  pedidos para comprobarlos. Ningún test llama a un modelo real.
- **Reloj inyectado:** `pruebas/reloj.ts` con una hora controlable. Nada lee `Date.now()`
  directamente fuera de `index.ts`.
- **Storage:** `pruebas/storage-memoria.ts` implementa `AgentStorageService` sobre
  `node:sqlite` (`:memory:`) y aplica las migraciones reales.
- **Etiquetas:** cada flujo y criterio de la tarea tiene un test cuyo nombre empieza con
  `[CÓDIGO]`.
- Los dobles viven en `src/backend/pruebas/` y solo los importan los tests. Las reglas
  `backend-sin-node` y `pruebas-solo-en-tests` lo hacen cumplir.
- El reloj y el generador de identificadores se inyectan: nada fuera de `index.ts` lee
  `Date.now()` ni genera identificadores al azar.

## Consecuencias

- E00-T03 agrega `storage` al manifiesto, crea `parametros.ts` (con el límite de reintentos del
  modelo como parámetro técnico) y actualiza los tipos de `defineAgent` y `connectAgentUi`.
- E02-T01 crea `registro` con triggers de inmutabilidad y las proyecciones. E02-T02 implementa el
  guardián como único escritor.
- E03-T02 implementa `backend/llm/`. E03-T03 define el contrato de cada rol con su tipo de salida.
- La plantilla `Asistente` y el protocolo `preguntar/respuesta` se reemplazan en E03-T01 y E03-T04.
- El ADR 0003 (E00-T02) decide lectura de material, Word/PDF y diagramas.
- `CLAUDE.md` resume estas reglas.
