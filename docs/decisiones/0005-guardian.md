# 0005. Guardián: propuestas, numeración, permisos y rechazos

- Estado: aceptada
- Fecha: 2026-12-16
- Decide: usuario (Camilo), en conversación; los detalles no visibles, el agente de desarrollo con
  la opción más conservadora
- Tarea: E02-T02
- Especificación: §5.2, §12.4, §12.5, §12.6, §18.3, C6, R-6

## Contexto

El guardián es el único que escribe en el repositorio (ADR 0001). §12.6 da 9 reglas de
integridad y §5.2 una tabla de permisos por rol, pero la especificación no dice quién numera los
elementos, cómo se representan las "discrepancias", hasta dónde llega la regla 7 ni cómo se
corrige el nombre de un interesado. El usuario eligió las opciones recomendadas en cada punto.

## Decisión

### Lo que decidió el usuario

1. **Numeración.** El guardián asigna el identificador visible: el siguiente número libre del
   prefijo, con tres dígitos o más, contando también obsoletos y rechazados, así que nunca se
   reutiliza (§12.6-1). Un elemento nuevo llega con una clave local (`#…`); las referencias del
   mismo lote usan esa clave. Un identificador propuesto (modo D, importación) se acepta solo si
   nunca se usó.
2. **Orquestador.** Propone la ficha y preguntas abiertas (§5.2), pasa un supuesto a por validar
   sin tocar su contenido (§12.4) y transmite las aprobaciones del usuario.
3. **Discrepancias** del analista de fuentes: una relación `conflicto` entre los elementos y, si
   hace falta, una pregunta abierta.
4. **Regla 7, solo estructural.** Un requisito con atributos propios de una regla se rechaza, y sus
   referencias a reglas deben existir. Detectar una regla escrita en el texto libre queda para el
   entrevistador y el revisor de calidad: el guardián no interpreta.
5. **Regla 3, todas las referencias.** Todo atributo que referencia un elemento (no solo las
   relaciones de §12.5) apunta a uno que existe. Un obsoleto o rechazado cuenta como existente.
6. **Versiones nuevas** de un elemento no confirmado: las propone cualquier rol que pueda proponer
   ese tipo, sin aprobación.
7. **Cerrar una relación** cuyo origen está confirmado exige una solicitud de cambio aprobada que
   se aplica en el mismo lote y que lista ese origen entre sus afectados (§12.6-5). Abrir una
   también, porque le agrega algo al confirmado. La excepción es un `conflicto`: registrar una
   contradicción no cambia el elemento y nunca se esconde (§2-9).
8. **Interesados.** Registrar falla si el nombre ya existe; actualizar falla si no existe. Para
   corregir un nombre mal escrito, la fila vieja queda con `corregidoA` y el nombre bueno; las
   búsquedas siguen esa marca y nada se borra.
9. **Rechazos.** Se devuelven todos los del lote, en orden, cada uno con su regla, su rol y su
   motivo. Si hay alguno, no se escribe nada (R-6).

### Detalles no visibles (opción conservadora)

- **Un lote, un rol, una entrada.** `aplicar` recibe las propuestas de un solo rol interno y, si
  las acepta, escribe una sola entrada en el registro con todas las operaciones en la carga
  (ADR 0001). Antes de validar, pone al día las proyecciones desde `proyeccion_hasta`.
- **Lo que fija el guardián:** `id`, `tipo`, `version`, `creado`, `actualizado`, `propuestoPor`,
  `confirmadoPor` y `fechaConfirmacion`. Si una propuesta los trae, se rechaza; `confirmadoPor` y
  `fechaConfirmacion` cuentan como intento de confirmar (regla 4).
- **Cada cambio aceptado es una fila nueva** con `version + 1`, también un cambio de estado. Para
  §12.4, "nueva versión" significa que cambió el contenido (todo salvo los atributos de certeza,
  `modificadoPor` y los que fija el guardián).
- **Lectura vieja.** Un cambio declara la versión que leyó; si ya no es la actual, se rechaza.
- **Aprobación humana.** Es un tipo opaco (`repositorio/aprobacion.ts`) con la fecha y, por cada
  versión, lo que decidió el usuario: aprobar o rechazar (§18.2, §18.3). El guardián aplica esa
  decisión y no otra: con "aprobar" no se puede rechazar, y al revés. Las respuestas "con
  observaciones" y "una parte" las agrega E10-T02. Solo la crean el orquestador y las aprobaciones (E10-T02), cosa que
  impone dependency-cruiser. Si alguna versión aprobada ya no es la actual, se rechaza el lote.
  Con ella, el orquestador confirma o rechaza esos elementos sin cambiar su contenido, y el
  guardián pone `confirmadoPor` (el usuario) y `fechaConfirmacion` (la de la aprobación).
- **Solicitudes de cambio, lo mínimo para la regla 5.** Una SC nace recibida, analizada o
  propuesta, nunca decidida. Una SC aprobada no se edita: solo se aplica o vuelve a propuesta, y al
  aplicarla cuentan los afectados de la versión aprobada. Pasar una SC a aprobada, aprobada en parte
  o rechazada exige la aprobación del usuario sobre esa SC. Pasarla a aplicada exige que esté
  aprobada. Un cambio sobre un elemento confirmado vale solo si su `modificadoPor` es una SC que
  pasa a aplicada en el mismo lote y que lo lista entre sus afectados. El resto del ciclo lo
  completa E09-T01.
- **Relaciones.** Las de los atributos salen de los elementos y no se registran otra vez, pero
  pasan por las mismas reglas: `agregarRelacion` y, si su origen está confirmado, la regla 5. Las
  registradas se abren y cierran con propuestas propias; un lote no abre y cierra la misma. Las
  registran el entrevistador y el analista de fuentes; el analista de impacto, solo al aplicar una
  SC sobre el origen.
- **Interesados.** Los registra, actualiza y corrige el orquestador: vienen de la ficha y de la
  conversación con el usuario. El registro de un nombre corregido no se actualiza.
- **Un confirmado que cambia por una SC** conserva su `confirmadoPor` y `fechaConfirmacion`
  originales; la aprobación de la SC queda en el registro y `modificadoPor` la nombra.
- **La aprobación es de un proyecto.** Los identificadores se numeran por proyecto, así que una
  aprobación de otro proyecto se rechaza.
- **Orden estable de las claves.** El guardián ordena las claves de cada elemento antes de
  guardarlo, porque el almacén compara el JSON tal cual.

## Consecuencias

- `src/backend/repositorio/guardian.ts` y `aprobacion.ts`; `referenciasDe` y `atributosPropios`
  en `shared/dominio/elementos.ts`; `corregidoA` en `shared/dominio/personas.ts`.
- dependency-cruiser: solo `guardian.ts` y `actividad.ts` importan el almacén (salvo tipos), y
  solo el orquestador y las aprobaciones crean una `AprobacionHumana`.
- E09-T01 completa el ciclo de la solicitud de cambio. E10-T02 crea la aprobación desde la UI.
  E02-T03 mueve la escritura de la entrada a `actividad.ts` y fija el vocabulario de `rol` y
  `tipo` del registro.
