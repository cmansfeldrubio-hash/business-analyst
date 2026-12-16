# E04 · Arranque y ficha del proyecto

Una sola ronda de 5 a 8 preguntas que termina con la ficha confirmada (§6).

### E04-T01 · Ficha del proyecto

- estado: pendiente
- depende: E02-T01
- spec: §26.1, §6.4
- aceptacion: —
- flujos: —
- entrega: src/backend/ficha.ts

Los campos de §26.1, persistidos como primer elemento del repositorio y legibles por todos los
roles. Valores por defecto: formato del entregable "ambos", confidencialidad "interno".

Hecho cuando:

- La ficha se guarda, se lee y se muestra al usuario para confirmación.
- Un cambio de modo o perfil en la ficha exige pasar por la puerta de aprobación.

### E04-T02 · Conversación de arranque

- estado: pendiente
- depende: E04-T01, E03-T04
- spec: §6.1, §6.2, §6.3
- aceptacion: —
- flujos: —
- entrega: src/backend/arranque.ts

Cuatro bloques (situación, contexto, calibración, roles). No pregunta lo ya dicho, lee el material
antes de preguntar, infiere y confirma, ofrece opciones y registra cada "no sé" como pregunta
abierta. No pregunta requisitos detallados, reglas ni no funcionales.

Hecho cuando:

- El arranque nunca excede 8 preguntas en total ni 4 por turno.
- Termina mostrando la ficha y pidiendo confirmación.

### E04-T03 · Flujos alternativos del arranque

- estado: pendiente
- depende: E04-T02
- spec: §6.5
- aceptacion: —
- flujos: AR-1, AR-2, AR-3, AR-4, AR-5, AR-6, AR-7, AR-8, AR-9
- entrega: src/backend/arranque.ts

Cada flujo AR-1 a AR-9 tal como lo describe la tabla de §6.5, leído según el ADR 0002 (usuario
único). AR-10 queda excluido: el usuario es siempre el dueño del documento.

Hecho cuando:

- Hay un test etiquetado por cada flujo AR.
