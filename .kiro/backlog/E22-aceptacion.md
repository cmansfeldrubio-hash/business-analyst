# E22 · Aceptación del agente

Comprobar de punta a punta que el agente cumple la especificación (§23, §24).

### E22-T01 · Suite de aceptación de punta a punta

- estado: pendiente
- depende: E20-T01, E18-T02, E16-T05, E14-T05, E11-T02, E08-T04, E06-T06
- spec: §24
- aceptacion: T1, T2, T3, T4, T5, R1, R2, R3, R4, R5, C1, C2, C3, C4, C6, G1, G2, G3, G4, G5, G6, G7, G8, G9, Q1, Q2, Q3, Q4
- flujos: —
- entrega: src/backend/aceptacion/

Los 28 escenarios de §24 (C5 excluido por el ADR 0002) ejecutados contra el orquestador completo (no contra módulos sueltos),
con `llm` simulado, `storage` en memoria y reloj controlado. Cada test lleva su código y sigue el
Dado / Cuando / Entonces de la tabla.

Hecho cuando:

- Los 28 escenarios pasan en `pnpm check`.
- `backlog.mjs validar` no reporta criterios sin test.

### E22-T02 · Guion de validación con el modelo real

- estado: pendiente
- depende: E22-T01, E21-T05
- spec: §23
- aceptacion: —
- flujos: —
- entrega: docs/validacion-manual.md

Los requisitos de calidad de §23 (exactitud, consistencia, economía de preguntas, idioma, tono,
prudencia…) dependen del modelo real y no se prueban con un LLM simulado. Escribir un guion de
conversaciones para ejecutar en el dashboard con `pnpm dev`, con el resultado esperado de cada una
y una planilla para anotar lo observado.

Hecho cuando:

- Cada atributo de §23 tiene al menos una conversación del guion que lo pone a prueba.
- El guion se ejecutó una vez y sus hallazgos quedaron como tareas nuevas del backlog.
