# 0004. Esquema de persistencia del repositorio

- Estado: aceptada
- Fecha: 2026-12-16
- Decide: agente de desarrollo, con las opciones conservadoras de la skill `req-implementar`
- Tarea: E02-T01
- Especificación: §2-7, §12, §12.5, §20.2
- Modifica en parte: ADR 0001 (la proyección `versiones`, la reconstrucción de las proyecciones y
  cómo se obtiene la vista histórica). El resto del ADR 0001 sigue vigente.

## Contexto

El ADR 0001 fija el registro de actividad como fuente de verdad y las tablas de estado como
proyecciones. Deja abiertos algunos detalles del esquema, y la especificación no los resuelve:

- El ADR nombra una proyección `versiones` aparte, pero el backlog pide "elementos, una fila por
  versión".
- Una relación puede dejar de regir (una versión nueva deja de depender de algo, una fusión) y
  nada se borra.
- El ADR lista proyecciones de artefactos, vistas y material, que pertenecen a épicas posteriores.
- El contrato del host no dice si `execute` acepta varias sentencias, si activa las claves
  foráneas ni si su SQLite trae JSON1.

## Opciones

1. **Tabla `versiones` aparte de `elementos` (vigentes).** Hay dos escrituras por cambio y dos
   lugares que pueden discrepar.
2. **Una sola tabla `elementos` con una fila por versión (elegida).** La clave es
   `(proyecto_id, id, version)` y una versión no se modifica (trigger). La vigente es la de mayor
   versión.

Para las relaciones:

1. **Borrar la relación que deja de regir.** Va contra §2-7 y pierde la historia que necesita
   E02-T05.
2. **Vigencia por secuencia (elegida).** Cada fila tiene `desde_secuencia` y `hasta_secuencia`.
   Dejar de regir es cerrar `hasta_secuencia`, una sola vez; un trigger impide cualquier otro
   cambio.

## Decisión

- `migrations/0001_repositorio.sql` crea solo lo que pide E02-T01: `registro`, `proyeccion_hasta`,
  `proyectos`, `ficha`, `interesados`, `elementos` y `relaciones`. Artefactos, vistas y material
  llegan en migraciones nuevas con sus épicas (E07, E13, E14, E15).
- **Nada se borra:** todas las tablas tienen un trigger `BEFORE DELETE` que aborta. `registro` y
  `elementos` tampoco admiten `UPDATE`. `proyeccion_hasta` no retrocede.
- **Ni se reemplaza:** la resolución de conflictos por reemplazo (`INSERT OR REPLACE`) borra la
  fila vieja sin disparar los triggers de `UPDATE` ni de `DELETE`. Por eso `registro`,
  `relaciones` y `proyeccion_hasta` tienen además un trigger `BEFORE INSERT` que aborta si la
  fila ya existe, y `elementos` uno que ignora el `INSERT` de una versión existente. Un test
  estático impide escribir reemplazos o `DROP` en el código.
- **Secuencia por proyecto:** `registro` tiene la clave `(proyecto_id, secuencia)`. La secuencia
  se calcula dentro del mismo `INSERT … SELECT max + 1`, así que cada entrada es una sola
  sentencia. `entrada_id` es único en toda la base.
- **Proyecciones idempotentes:** `elementos` y `relaciones` solo agregan filas, y repetir una
  escritura no hace nada. `proyectos`, `ficha` e `interesados` se actualizan por upsert. Su
  historia queda en `registro`. Cada fila guarda la `secuencia` de la entrada que la produjo.
- **Interesados:** la clave es el nombre normalizado (`normalizarNombre`, E01-T05).
- **Filtro por proyecto:** toda consulta filtra por `proyecto_id`. La única excepción es la lista
  de proyectos (`proyectos()`), que sirve para elegir uno (SE-5).
- **Una relación abierta a la vez:** un índice único parcial impide dos filas abiertas de la misma
  relación (§12.5). Dentro de una entrada, el guardián no abre y cierra la misma relación: si la
  cierra y la reabre, lo hace en ese orden.

### Qué cambia respecto del ADR 0001

- **No hay proyección `versiones`:** las versiones son las filas de `elementos`.
- **Las proyecciones no se reconstruyen en la misma base,** porque nada se borra. Se ponen al día
  reproduciendo el registro desde `proyeccion_hasta`. Reconstruir desde cero sería sobre una base
  nueva.
- **La vista histórica** (§16.1) se obtiene con las versiones de `elementos` y la vigencia de
  `relaciones` hasta una secuencia, no reproduciendo el registro cada vez. El registro sigue
  siendo la fuente de verdad, y el resultado tiene que coincidir.
- **Sin vocabularios en el SQL:** estados, tipos y roles no llevan `CHECK`. Viven en
  `src/shared/dominio/` y los valida el guardián. Si se duplicaran, cada cambio de vocabulario
  exigiría una migración.
- **Sin claves foráneas ni hora de la base:** la integridad referencial la valida el guardián
  (§12.6-3). Las fechas llegan del reloj inyectado.
- **Una sentencia por llamada a `storage`.** El doble de pruebas rechaza varias, porque
  `node:sqlite` ejecutaría solo la primera sin avisar.
- **La conversación no se guarda:** lo conversado queda como elementos (§20.2). Si E18 necesita
  estado de sesión, lo agrega en su migración.
- **El almacén separa lectura y escritura:** `LecturaAlmacen` y `EscrituraAlmacen`. Solo el
  guardián (y su registro) reciben la escritura.

## Consecuencias

- E02-T02 agrega una regla de dependency-cruiser: solo `repositorio/guardian.ts` y
  `repositorio/actividad.ts` crean el almacén de escritura.
- E02-T05 resuelve "el repositorio en una fecha" con `desde_secuencia` y `hasta_secuencia` y con
  las versiones de `elementos`.
- E21-T01 comprueba en el host que JSON1 está disponible (`json_valid` en los `CHECK`).
- El ADR 0001 lleva una nota que remite a este en los puntos que cambian.
