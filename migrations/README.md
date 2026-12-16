# Migraciones de `agent.db`

El host aplica los `.sql` de esta carpeta en orden de nombre (`0001_….sql`, `0002_….sql`), una sola
vez cada uno, al activar el agente (capacidad `storage`).

- Una migración ya publicada **no se edita**: los cambios van en una migración nueva.
- Toda tabla lleva `proyecto_id` (ADR 0001).
- El registro de actividad es append-only: sus triggers impiden `UPDATE` y `DELETE` (ADR 0001).
- Los tests aplican estas mismas migraciones sobre `node:sqlite` en memoria
  (`src/backend/pruebas/`).

- `0001_repositorio.sql` (E02-T01, ADR 0004): registro, proyecciones de proyectos, ficha,
  interesados, elementos y relaciones. Ninguna tabla admite `DELETE`.
