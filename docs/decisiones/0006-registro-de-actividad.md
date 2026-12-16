# 0006. Registro de actividad: qué guarda cada entrada y quién lo escribe

- Estado: aceptada
- Fecha: 2026-12-16
- Decide: usuario (Camilo), en conversación; los detalles no visibles, el agente de desarrollo con
  la opción más conservadora
- Tarea: E02-T03
- Especificación: §5.5, §12.6-9, §16.8-2, §18.3, ADR 0001, ADR 0002, ADR 0005

## Contexto

§5.5 pide que cada cambio guarde qué rol lo propuso, qué persona lo aprobó, cuándo y por qué
solicitud de cambio o decisión, y que el registro no se pueda modificar. Hasta E02-T02 el guardián
escribía la entrada directamente con `tipo: 'lote'`, guardaba una sola SC y nunca llenaba la
decisión ni quién aprobó.

## Decisión

### Lo que decidió el usuario

1. **Todas las SC del lote.** La carga guarda `motivo.solicitudes`: todas las SC que el lote
   aprueba, aprueba en parte, rechaza o aplica. La columna `solicitud` guarda la primera, para
   filtrar.
2. **La decisión se deduce del lote.** `motivo.decisiones` son las DEC que el lote crea o confirma;
   la columna `decision` guarda la primera. No cambia la firma de `Guardian.aplicar`.
3. **Quién aprobó.** La aprobación registrada lleva `por: 'usuario'` (`USUARIO.id`), además de la
   fecha y lo que decidió sobre cada versión (§16.8-2, §18.3).

### Detalles no visibles

- **`actividad.ts` es la única capa que escribe en el repositorio.** El guardián valida y le pasa
  el lote; ya no importa el almacén salvo sus tipos. dependency-cruiser lo impone: solo
  `actividad.ts` crea el almacén y solo `guardian.ts` usa `actividad.ts`.
- **Vocabulario de `rol`:** los 7 roles internos de §5.2 (`shared/dominio/roles.ts`). El usuario no
  es un rol: aprueba, y su aprobación va en su propio campo.
- **Vocabulario de `tipo`:** se calcula de las operaciones y la aprobación, en este orden:
  `proyecto` (alta o cambio del proyecto), `aplicacion-sc` (alguna SC pasa a aplicada),
  `aprobacion` (el lote trae la aprobación del usuario), `ficha`, `interesados` (solo esas
  operaciones) y `elementos` (el resto).
- **Entrada y proyecciones en dos pasos.** Primero la entrada, después las proyecciones. Si el
  proceso se corta en medio, la entrada queda y la próxima puesta al día la proyecta: el registro
  es la fuente de verdad (ADR 0001).
- **Sin API para editar ni borrar.** La lectura del registro solo lista entradas y la última
  secuencia. Las lecturas que pidan otras tareas (por fecha, por elemento) las agregan ellas.

## Consecuencias

- `src/backend/repositorio/actividad.ts` y `src/shared/dominio/roles.ts`; el guardián usa
  `crearActividad`.
- E09-T04 (C4, "el registro indica quién aprobó") y E21 (historial) leen `aprobacion.por` y
  `motivo`.
