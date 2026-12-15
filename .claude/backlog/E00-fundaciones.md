# E00 · Fundaciones y decisiones

Decisiones de arquitectura y de plataforma que condicionan todo lo demás, y la base técnica común
(parámetros y calendario).

### E00-T01 · Arquitectura: roles internos sobre la suite

- estado: pendiente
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

### E00-T02 · Límites de plataforma: comunicaciones, Word/PDF, diagramas y material

- estado: pendiente
- depende: E00-T01
- spec: §16.8, §19.1, §26.7, §13.4, §9.1
- aceptacion: —
- flujos: —
- decide: humano
- entrega: docs/decisiones/0002-limites-de-plataforma.md

El SDK solo permite `@suite/*` y React, y no tiene servicio de correo. Hay que decidir con el dueño:
(1) cómo "envía" el agente las comunicaciones de §19 (bandeja de salida para copiar, capacidad
`network` hacia un webhook autorizado, u otra); (2) cómo genera Word (`.docx` propio con
`CompressionStream`) y PDF (escritor propio o impresión desde la UI); (3) en qué forma se dibujan y
exportan los diagramas (SVG propio, texto Mermaid/PlantUML para DG-5); (4) qué formatos de material
se leen (txt, md, docx, pdf) y cuáles quedan como "no legible" (EX-4).

Hecho cuando:

- Cada punto tiene opciones con consecuencias, la elección del dueño y su fecha.
- Las tareas afectadas (E07, E13, E16, E17) se actualizan si la decisión cambia su alcance.

### E00-T03 · Parámetros del agente y manifiesto

- estado: pendiente
- depende: E00-T01
- spec: §26.7
- aceptacion: —
- flujos: —
- entrega: src/backend/parametros.ts, manifest.json, migrations/

Llevar cada parámetro de §26.7 a una constante tipada y documentada (plazos, ciclos de revisión,
preguntas por turno, niveles, versiones de borrador…). Agregar al manifiesto las capacidades
decididas en el ADR 0001, `"storage": { "migrations": "migrations" }` y las métricas propias
(elementos registrados, solicitudes de cambio, hallazgos, preguntas abiertas). Actualizar
`defineAgent<…>` y `connectAgentUi<…>`.

Hecho cuando:

- Ningún valor de §26.7 aparece "mágico" en otro archivo: todos salen de `parametros.ts`.
- El manifiesto valida con `validateManifest` en un test.

### E00-T04 · Reloj inyectable y calendario de días hábiles

- estado: pendiente
- depende: E00-T03
- spec: §18.4
- aceptacion: —
- flujos: —
- entrega: src/backend/dominio/calendario.ts

Plazos de 3 días hábiles, recordatorio al segundo día hábil, urgentes a 1 día hábil con
recordatorio a las 4 horas. El reloj se inyecta para poder probar vencimientos sin esperar.

Hecho cuando:

- Hay funciones puras para sumar días y horas hábiles, calcular vencimiento y momento de recordatorio.
- Los tests cubren fines de semana y el caso urgente.
