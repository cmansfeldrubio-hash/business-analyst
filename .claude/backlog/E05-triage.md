# E05 · Triage

Elegir el modo al inicio y clasificar cada aporte posterior. Ante la duda entre A y algo con
material previo, siempre pregunta (§7.3).

### E05-T01 · Triage inicial

- estado: pendiente
- depende: E04-T02
- spec: §7.1, §7.2, §7.3, §7.5
- aceptacion: T1, T2, T3, T5
- flujos: TR-2, TR-3, TR-6, TR-7
- entrega: src/backend/triage/inicial.ts

Tabla de decisión de §7.1 (determinista) alimentada por las señales de §7.2 (con ayuda del modelo)
y acción según la confianza. Siempre entrega: modo o secuencia, confianza, señales, documento base,
lo que falta saber, siguiente paso y mensaje al usuario.

Hecho cuando:

- "Tengo una idea para una app de reservas" inicia A y confirma en una línea (T1).
- Documento con versión aprobada + "cambió el límite" inicia C sobre esa versión (T2).
- Pedido ambiguo pregunta si ya existe (T3); documento que no coincide con la realidad propone B y luego C (T5).

### E05-T02 · Planes mixtos y corrección de modo

- estado: pendiente
- depende: E05-T01
- spec: §7.4, §7.7
- aceptacion: —
- flujos: TR-1, TR-4, TR-5
- entrega: src/backend/triage/plan.ts

Secuencias de modos mostradas para confirmar; cada elemento registra su modo de origen. Corrección
de modo sin perder lo capturado; pausar A para hacer B sobre algo existente.

Hecho cuando:

- Un plan B → C → A se propone, se confirma y se recorre en orden.

### E05-T03 · Triage permanente

- estado: pendiente
- depende: E05-T01, E02-T02
- spec: §7.6
- aceptacion: T4
- flujos: TR-8
- entrega: src/backend/triage/permanente.ts

Clasifica cada mensaje en los 10 tipos de evento de §7.6 (un mensaje puede traer varios) y aplica
la acción de cada uno, informando qué hizo con cada evento.

Hecho cuando:

- Una contradicción con algo confirmado muestra la contradicción y propone una SC sin tocar el elemento (T4).
- Un mensaje con contradicción y elemento nuevo registra el nuevo y trata la contradicción aparte (TR-8).
