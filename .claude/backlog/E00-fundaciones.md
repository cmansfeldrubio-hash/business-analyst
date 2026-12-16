# E00 · Fundaciones y decisiones

Decisiones de arquitectura y de plataforma que condicionan todo lo demás, y la base técnica común
(parámetros y calendario).

### E00-T01 · Arquitectura: roles internos sobre la suite

- estado: hecha
- depende: —
- spec: §1.1, §1.2, §5, §4
- aceptacion: —
- flujos: —
- entrega: docs/decisiones/0001-arquitectura.md

Decidir cómo se mapean el orquestador, los seis subagentes y el guardián (§5) a módulos del backend:
los roles con criterio son llamadas al servicio `llm` con un contrato de entrada y salida; el
guardián es código determinista sin LLM. Fijar la estructura de carpetas de `src/backend/`, qué
tipos van en `src/shared/` (visibles por la UI) y la estrategia de pruebas con un `llm` simulado
que responde guiones fijos.

Hecho cuando:

- El ADR describe cada rol interno, dónde vive, qué lee, qué propone y cómo llega al guardián.
- El ADR declara qué capacidades pide el manifiesto y por qué (mínimo `llm` y `storage`).
- El ADR fija la convención de tests: LLM simulado, reloj inyectado, etiquetas `[CÓDIGO]`.
- `CLAUDE.md` queda alineado con lo decidido.

### E00-T02 · Límites de plataforma: Word/PDF, diagramas y material

- estado: hecha
- depende: E00-T01
- spec: §16.8, §26.7, §13.4, §9.1
- aceptacion: —
- flujos: —
- decide: humano
- entrega: docs/decisiones/0003-limites-de-plataforma.md

El SDK solo permite `@suite/*` y React. Hay que decidir con el dueño: (1) cómo genera Word
(`.docx` propio con `CompressionStream`) y PDF (escritor propio o impresión desde la UI); (2) en
qué forma se dibujan y exportan los diagramas (SVG propio, texto Mermaid/PlantUML para DG-5); (3) qué
formatos de material se leen (txt, md, docx, pdf, csv, xlsx) y cuáles quedan como "no legible" (EX-4). Las
comunicaciones no se envían (ADR 0002).

Hecho cuando:

- Cada punto tiene opciones con consecuencias, la elección del dueño y su fecha.
- Las tareas afectadas (E07, E13, E16, E21) se actualizan si la decisión cambia su alcance.

### E00-T03 · Parámetros del agente y manifiesto

- estado: hecha
- depende: E00-T01
- spec: §26.7
- aceptacion: —
- flujos: —
- entrega: src/backend/parametros.ts, manifest.json, migrations/

Llevar a una constante tipada y documentada cada parámetro de §26.7 que siga vigente según el ADR
0002 (ciclos de revisión, preguntas por turno, versiones de borrador…). Los vocabularios (estados,
niveles, MoSCoW, numeración) van en `src/shared/dominio/` con E01, E16 y E19. Las filas de
conversantes, envío de comunicaciones, plazo, recordatorio, escalamiento y el plazo de los cambios
urgentes no generan constantes. Agregar al manifiesto las capacidades
decididas en el ADR 0001, `"storage": { "migrations": "migrations" }` y las métricas propias
(elementos registrados, solicitudes de cambio, hallazgos, preguntas abiertas). Actualizar
`defineAgent<…>` y `connectAgentUi<…>`.

Hecho cuando:

- Ningún valor vigente de §26.7 aparece "mágico" en otro archivo: todos salen de `parametros.ts`.
- El manifiesto valida con `validateManifest` en un test.
- Reglas `backend-sin-node` y `pruebas-solo-en-tests` en `.dependency-cruiser.cjs` (ADR 0001),
  con una prueba de que fallan ante una importación prohibida.
- Regla de lint que impide usar `host.storage` y `host.llm` desde `src/ui/` (ADR 0001).
- Regla de lint `no-restricted-globals` en `src/shared/` (`DOMParser`, `XMLSerializer`, `document`,
  `window`) (ADR 0003).

### E00-T04 · Reloj inyectable

- estado: pendiente
- depende: E00-T03
- spec: §5.5, §20.1
- aceptacion: —
- flujos: —
- entrega: src/backend/dominio/reloj.ts

Fecha de cada fila del registro (§5.5) y "cambios desde la última sesión" (§20.1). El reloj y el
generador de identificadores se inyectan para que el guardián sea determinista y los tests no
dependan de la hora real. Sin plazos ni días hábiles (ADR 0002).

Hecho cuando:

- `Reloj` e `Identificadores` son interfaces; `index.ts` arma las reales y los tests las simuladas.
- Con el mismo reloj y los mismos identificadores simulados, dos ejecuciones dan el mismo resultado.
