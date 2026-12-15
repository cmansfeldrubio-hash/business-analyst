# E19 · Confidencialidad

El nivel de cada elemento decide quién lo ve y en qué vistas aparece (§21).

### E19-T01 · Niveles, propuesta y visibilidad

- estado: pendiente
- depende: E01-T05, E02-T05
- spec: §21.1, §21.2, §21.3
- aceptacion: —
- flujos: CF-1, CF-3
- entrega: src/backend/confidencialidad.ts

Público, interno y restringido; lo no clasificado es interno. El agente propone el nivel al crear
(costos, nombres, datos de clientes y estrategia como interno o restringido) y el dueño lo ajusta.
Cada persona ve solo lo que su nivel permite; los ejemplos usan datos ficticios.

Hecho cuando:

- Pedir algo restringido sin permiso indica que existe y a quién pedir acceso, sin mostrarlo (CF-1).
- Un cambio de nivel regenera las vistas y avisa si ya salió en una versión para externos (CF-3).
