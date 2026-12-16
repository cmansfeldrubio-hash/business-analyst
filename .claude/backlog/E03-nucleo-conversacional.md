# E03 · Núcleo conversacional y roles internos

El canal con la UI, el uso del modelo con salidas estructuradas y el orquestador que conduce cada
turno.

### E03-T01 · Protocolo UI ↔ backend

- estado: pendiente
- depende: E01-T01
- spec: §1.2
- aceptacion: —
- flujos: —
- entrega: src/shared/protocol.ts

Reemplazar el protocolo de ejemplo (preguntar/respuesta) por los mensajes del agente: turno de
conversación con avances, ficha, repositorio, aprobaciones, vistas, artefactos y descargas. Todos
serializables y con validadores.

Hecho cuando:

- Cada mensaje tiene su validador y test de forma; el backend rechaza lo desconocido sin lanzar.

### E03-T02 · Modelo con salida estructurada y material como dato

- estado: pendiente
- depende: E03-T01
- spec: §21.2, §23
- aceptacion: —
- flujos: —
- entrega: src/backend/llm/

Envoltura del servicio `llm`: pide JSON con un esquema, valida la respuesta, reintenta una vez con
el error y, si falla, devuelve un error legible. El material del usuario siempre viaja delimitado
como dato, nunca como instrucción. Informa avances cuando una tarea tarda (respuesta oportuna).

Hecho cuando:

- Los tests usan un `llm` simulado con guiones y cubren respuesta válida, inválida y reintento.
- Ningún prompt concatena material del usuario fuera de su delimitador.

### E03-T03 · Roles internos con contrato

- estado: pendiente
- depende: E03-T02, E02-T02
- spec: §5.1, §5.3, §2
- aceptacion: —
- flujos: —
- entrega: src/backend/roles/

Entrevistador, analista de fuentes, analista de impacto, modelador, redactor y revisor de calidad:
cada uno con su prompt, lo que lee, lo que puede proponer (§5.2) y su salida tipada. El revisor
recibe solo el resultado y el repositorio, nunca la conversación ni el razonamiento (§5.3).

Hecho cuando:

- Ningún rol escribe en el repositorio: solo devuelve propuestas para el guardián.
- Un test demuestra que la entrada del revisor no contiene la conversación.

### E03-T04 · Orquestador del turno

- estado: pendiente
- depende: E03-T03
- spec: §2.1, §23, §5.4
- aceptacion: R5
- flujos: EX-5, EX-12
- entrega: src/backend/orquestador.ts

Bucle de cada mensaje: triage permanente → despacho al rol → guardián → respuesta. Cada respuesta
dice qué registró, qué supuso y qué queda pendiente; hace entre 2 y 4 preguntas, ofrece opciones
cuando se conocen y usa el idioma y vocabulario del usuario. Ante algo irreversible y ambiguo,
pregunta antes de actuar.

Hecho cuando:

- Se retiran la plantilla `Asistente` y las métricas `preguntas` y `errores` del manifiesto (las
  reemplazan las de E00-T03); el test del manifiesto pasa a exigir exactamente
  las métricas propias.
- Ninguna respuesta tiene más de 4 preguntas y todas informan lo registrado (R5).
- Si el usuario se frustra, reduce a lo crítico y propone supuestos (EX-5).
- Publicar, aprobar o comunicar con instrucción ambigua siempre pregunta (EX-12).
