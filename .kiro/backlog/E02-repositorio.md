# E02 · Repositorio y guardián

Persistencia en `agent.db` y el guardián: el único camino de escritura, con reglas fijas y sin
interpretación (§5.1).

### E02-T01 · Esquema de persistencia

- estado: hecha
- depende: E01-T02, E01-T03, E01-T04, E01-T05, E00-T03, E00-T04
- spec: §12, §20.2
- aceptacion: —
- flujos: —
- entrega: migrations/0001_repositorio.sql, src/backend/repositorio/almacen.ts, src/backend/pruebas/storage-memoria.ts

Tablas de proyectos, ficha, interesados, elementos (una fila por versión), relaciones y registro de
actividad. Todo lo conversado queda en la base: nada depende de la memoria de la conversación.
Todas las consultas filtran por proyecto.

Hecho cuando:

- Las migraciones se aplican en una base vacía y el almacén pasa sus tests con un `storage` en memoria.
- No existe ninguna operación SQL `DELETE` sobre elementos o relaciones.

### E02-T02 · Guardián: reglas de integridad y permisos

- estado: hecha
- depende: E02-T01
- spec: §12.6, §5.2
- aceptacion: C6
- flujos: R-6
- entrega: src/backend/repositorio/guardian.ts

Valida cada propuesta contra las 9 reglas de integridad y la tabla de permisos por rol interno. Si
la rechaza, devuelve la regla incumplida al rol que la propuso. Misma propuesta, misma respuesta.
La forma de cada elemento ya la valida `validarElemento` (E01-T01); aquí van los permisos por rol (por ejemplo, solo el
revisor de calidad propone hallazgos y solo propone hallazgos). Para las transiciones de estado usa
`validarTransicion` (E01-T02); el causante `usuario-via-sc` solo vale si la solicitud existe, está aprobada y aplicada.
Las relaciones (E01-T03) pasan por `agregarRelacion`, también las que salen de atributos (`unirRelaciones`), y
`reemplazadoPor` debe coincidir con el inverso de `reemplaza`. Para la regla 8 usa `revisarVigencias` (E01-T04) después de
`revisarReemplazos`. Un requisito que aplica una regla reemplazada sigue apuntando a ella: la versión que rige en una
fecha se resuelve con `reglaVigente` sobre su familia.
Los interesados (E01-T05) se validan con `validarInteresado` y `validarInteresados`. Que
`origen.nombre`, `responsable`, `RN.autoridad` y `SUP.validarCon` nombren a un interesado registrado
no es regla de integridad de §12.6: si no está, el orquestador o el revisor de calidad lo plantean al
usuario, sin rechazar la propuesta.
Los interesados se guardan por nombre normalizado y nada se borra: corregir un nombre mal escrito
deja la fila anterior. Decidir cómo se corrige (por ejemplo, un atributo de baja o un alias) antes
de que E04 o E06 registren interesados.
Escribe con `EscrituraAlmacen` (`repositorio/almacen.ts`, E02-T01): primero `agregarEntrada` y después
las proyecciones con la secuencia de esa entrada; antes de validar, pone al día lo que falte desde
`proyeccionHasta`. En una misma entrada no abre y cierra la misma relación; si la cierra y la
reabre, lo hace en ese orden (`cerrarRelacion` solo cierra lo abierto antes). Arma cada elemento
siempre con las claves en el mismo orden: `guardarVersion` compara el JSON tal cual. Agrega una regla de
dependency-cruiser: solo `guardian.ts` y `actividad.ts`
importan `crearAlmacen`; el resto del backend recibe `LecturaAlmacen` (ADR 0004).

Hecho cuando:

- Hay un test por cada regla de integridad y por cada fila de la tabla de permisos.
- Un rol interno que propone confirmar un elemento es rechazado (C6).
- El rechazo nombra la regla y el rol; el orquestador puede plantearlo al usuario (R-6).

### E02-T03 · Registro de actividad inmutable

- estado: pendiente
- depende: E02-T02
- spec: §5.5
- aceptacion: —
- flujos: —
- entrega: src/backend/repositorio/actividad.ts

Cada cambio guarda qué rol lo propuso, si lo aprobó el usuario, cuándo y por qué solicitud de cambio
o decisión. Solo se agrega; nunca se modifica.
Hoy el guardián (E02-T02) escribe la entrada directamente con `agregarEntrada`, con `rol` = el rol
del lote, `tipo` = `lote` y la carga `{ operaciones }`. Esta tarea mueve esa escritura a
`actividad.ts` y fija el vocabulario de `rol` y `tipo` (ADR 0005).

Hecho cuando:

- El guardián no puede aplicar un cambio sin dejar su entrada.
- No hay API para editar ni borrar entradas.

### E02-T04 · Operaciones especiales del repositorio

- estado: pendiente
- depende: E02-T03
- spec: §12.7, §22
- aceptacion: —
- flujos: R-1, R-2, R-3, R-5, EX-2
- entrega: src/backend/repositorio/operaciones.ts

Fusión de duplicados, división de elementos compuestos (los nuevos refinan al original),
corrección de identificador mal asignado, importación masiva desde otra herramienta (identificador
original como etiqueta, todo por validar) y "borrar" como paso a obsoleto o rechazado con motivo.

Hecho cuando:

- Cada operación se expresa como propuestas que pasan por el guardián.
- Ningún identificador se renombra ni se reutiliza.

### E02-T05 · Consultas: radio de impacto e historia

- estado: pendiente
- depende: E02-T03
- spec: §12.5, §17.2
- aceptacion: —
- flujos: —
- entrega: src/backend/repositorio/consultas.ts

Radio de impacto (directos e indirectos recorriendo relaciones), el repositorio tal como estaba en
una fecha, la línea base vigente y búsquedas por tipo, estado, etiqueta, fase y confidencialidad.

Hecho cuando:

- El radio de impacto distingue directos e indirectos y no entra en ciclos.
- El repositorio en una fecha usa las versiones de `elementos` y la vigencia de `relaciones`
  (`desde_secuencia`, `hasta_secuencia`), según el ADR 0004.
- La consulta histórica reproduce exactamente un estado pasado.
