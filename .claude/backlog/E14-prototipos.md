# E14 · Prototipos y artefactos de especificación

Prototipos para validar requisitos, nunca diseño final, siempre desde el repositorio (§14).

### E14-T01 · Qué prototipo corresponde

- estado: pendiente
- depende: E13-T01
- spec: §14.1, §14.2
- aceptacion: —
- flujos: PR-1, PR-2
- entrega: src/backend/artefactos/prototipos/seleccion.ts

Según el componente del perfil, el uso del documento y la elección de la ficha (según perfil, solo
diagramas o ninguno). Un proyecto sin pantallas nunca recibe bocetos.

Hecho cuando:

- Sin prototipos se registra la decisión y se mantienen los diagramas obligatorios (PR-1).
- Un pedido de alta fidelidad se advierte como diseño y se ofrece aparte (PR-2).

### E14-T02 · Bocetos de pantallas y recorrido

- estado: pendiente
- depende: E14-T01, E13-T03
- spec: §14.3
- aceptacion: G2
- flujos: —
- entrega: src/backend/artefactos/prototipos/bocetos.ts

Pantallas clave con campos, acciones y mensajes; cada parte cita su requisito. Marca "ilustrativo,
no es diseño final" y solo datos ficticios. Con más de 3 pantallas, mapa de navegación.

Hecho cuando:

- Con interfaz y más de 3 pantallas se genera el mapa y los bocetos citan sus requisitos (G2).

### E14-T03 · Contrato de servicios y respuestas simuladas

- estado: pendiente
- depende: E14-T01
- spec: §14.1
- aceptacion: —
- flujos: PR-3
- entrega: src/backend/artefactos/prototipos/contrato.ts

Cada operación con lo que recibe, entrega, ejemplos, errores posibles y quién puede usarla, más
respuestas simuladas para los equipos consumidores.

Hecho cuando:

- Sin consumidores identificados, el contrato queda como borrador y se abre la pregunta (PR-3).

### E14-T04 · Tablas de decisión, casos de prueba y simulación

- estado: pendiente
- depende: E14-T01
- spec: §14.1, §14.3
- aceptacion: G7
- flujos: PR-5
- entrega: src/backend/artefactos/prototipos/motor.ts

Combinaciones de condiciones con su resultado, incluidos casos límite; los casos de prueba se
convierten en criterios de aceptación; simulación de reglas sobre casos de ejemplo.

Hecho cuando:

- Las combinaciones sin resultado aparecen como huecos y abren preguntas para el dueño de negocio de la regla (G7, PR-5).

### E14-T05 · Integración, procesos y validación de prototipos

- estado: pendiente
- depende: E14-T02, E14-T03, E14-T04
- spec: §14.1, §14.4
- aceptacion: —
- flujos: PR-4, PR-6, PR-7
- entrega: src/backend/artefactos/prototipos/

Contratos de mensajes y correspondencia de campos, ejemplos de archivos y calendario, guion de
escenario de proceso. Cada prototipo se presenta con las preguntas que surgieron al construirlo.

Hecho cuando:

- Un prototipo que contradice un requisito se detecta y se pregunta cuál vale (PR-4).
- Pantallas previas se vinculan como estado actual (PR-6); un requisito nuevo se pregunta en la misma presentación (PR-7).
