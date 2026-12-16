# E17 · Seguimiento

El agente no envía mensajes (ADR 0002). Le da al usuario la agenda de validación para llevar las
preguntas a los interesados.

### E17-T02 · Agenda de validación

- estado: pendiente
- depende: E15-T03, E01-T05
- spec: §19.2, §16.6
- aceptacion: —
- flujos: —
- entrega: src/backend/vistas/agenda.ts

Pendientes agrupados por interesado a consultar, ordenados: vencido (según la fecha informativa
que fije el usuario), luego lo que bloquea y luego lo demás. Se genera cuando la pide el usuario,
por ejemplo antes de una reunión.

Hecho cuando:

- La agenda del ejemplo de §16.6 se reproduce con un repositorio de prueba.
