# E08 · Modo B: proyecto existente

Reconstruir el estado actual, definir el futuro y obtener los requerimientos de la diferencia (§9).

### E08-T01 · Estado actual: inventario, reconstrucción y validación

- estado: pendiente
- depende: E07-T02, E10-T02
- spec: §9.1, §9.3, §26.6
- aceptacion: —
- flujos: B-1, B-2, B-6, B-7, B-9, B-11
- entrega: src/backend/modos/b/estado-actual.ts

Fases 1 a 4: inventario de fuentes, extracción, reconstrucción (capacidades, flujos, reglas
vigentes incluidas las escondidas, contexto actual) y validación con usuarios mediante las
preguntas de §9.3. Lo validado se convierte en línea base.

Hecho cuando:

- Sin validación a tiempo no se crea línea base y nada dependiente se confirma (B-7).
- Las reglas escondidas quedan como RN con su fuente y su dueño de negocio, por validar (B-9).
- Variantes por país o sucursal quedan relacionadas y se pregunta el alcance (B-11).

### E08-T02 · Estado futuro y análisis de brechas

- estado: pendiente
- depende: E08-T01, E06-T01
- spec: §9.4
- aceptacion: —
- flujos: B-5, B-8
- entrega: src/backend/modos/b/brechas.ts

Capas 1–3 del modo A ancladas a lo existente y clasificación de cada brecha (cubierto,
configuración, modificación, construcción nueva, cambio de proceso, fuera de alcance), considerando
siempre configuración y cambio de proceso antes que construir.

Hecho cuando:

- En una herramienta comprada, la propuesta prioriza configuración y registra la dependencia del proveedor (B-5).
- "Conviene reemplazar" se presenta como decisión con evidencia (B-8).

### E08-T03 · Requisitos de adaptación, transición y riesgos

- estado: pendiente
- depende: E08-T02
- spec: §9.5, §9.7
- aceptacion: —
- flujos: B-12
- entrega: src/backend/modos/b/adaptacion.ts

Cada requisito marcado como nuevo, modificado, se mantiene o se elimina, vinculado al elemento
actual. Requisitos de transición (migración, convivencia, conexiones, capacitación, fecha de corte)
y riesgos propios de lo existente.

Hecho cuando:

- Una brecha origina su requisito con la relación "origina".
- Información de mala calidad produce un requisito de limpieza y su riesgo (B-12).

### E08-T04 · Radio de impacto y casos acotados

- estado: pendiente
- depende: E08-T01, E02-T05
- spec: §9.6, §9.8
- aceptacion: —
- flujos: B-3, B-4, B-10
- entrega: src/backend/modos/b/

Documentar a fondo solo el radio de impacto, procesar el material por prioridad y pasar a modo C
cuando solo se quiere un cambio puntual.

Hecho cuando:

- Fuentes contradictorias se registran con sugerencia por jerarquía y la decisión queda en manos del usuario (B-3).
- B-4 y B-10 tienen su test.
