# E19 · Confidencialidad

El nivel de cada elemento decide en qué vistas aparece (§21). Hay un solo usuario, así que no hay
visibilidad por persona (ADR 0002).

### E19-T01 · Niveles, propuesta y visibilidad

- estado: pendiente
- depende: E01-T05, E02-T05
- spec: §21.1, §21.2, §21.3
- aceptacion: —
- flujos: CF-3
- entrega: src/shared/dominio/confidencialidad.ts, src/backend/confidencialidad.ts

Público, interno y restringido; lo no clasificado es interno. El agente propone el nivel al crear
(costos, nombres, datos de clientes y estrategia como interno o restringido) y el usuario lo
ajusta. Las vistas para externos excluyen lo interno y lo restringido; los ejemplos usan datos
ficticios.

Hecho cuando:

- Una vista para externos nunca contiene elementos internos ni restringidos.
- Los niveles de §26.7 y "lo no clasificado es interno" viven en
  `src/shared/dominio/confidencialidad.ts`.
- Un cambio de nivel regenera las vistas y avisa si ya salió en una versión para externos (CF-3).
