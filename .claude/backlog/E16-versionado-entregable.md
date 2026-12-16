# E16 · Versionado, línea base y entregable final

Versiones del documento, cierre con aprobación y el entregable formal en Word y PDF (§16.8–16.10,
§17).

### E16-T01 · Versión del documento y línea base

- estado: pendiente
- depende: E02-T05
- spec: §17.1, §17.2
- aceptacion: —
- flujos: —
- entrega: src/shared/dominio/versiones.ts, src/backend/versiones/documento.ts

Mayor, menor y corrección según §17.1; borradores antes de la 1.0; la línea base contiene solo
elementos confirmados, se conserva la anterior y toda versión publicada se puede regenerar tal
como fue.

Hecho cuando:

- Un tipo de cambio dado produce siempre el mismo salto de versión.
- Ningún supuesto ni elemento por validar entra en la línea base.
- La numeración mayor, menor y corrección de §26.7 es un vocabulario de
  `src/shared/dominio/versiones.ts`.

### E16-T02 · Cierre de una versión

- estado: pendiente
- depende: E16-T01, E12-T03, E10-T02
- spec: §17.3, §17.4
- aceptacion: —
- flujos: VE-1, VE-2, VE-3, VE-4
- entrega: src/backend/versiones/cierre.ts

Revisión de calidad, pendientes fuera de la línea base, resumen para aprobadores, aprobación y
congelamiento; luego registro de cambios y entregable final.

Hecho cuando:

- Hay un test por cada flujo VE.

### E16-T03 · Informe de conflictos y bloqueantes

- estado: pendiente
- depende: E16-T02, E09-T01
- spec: §16.9
- aceptacion: G9
- flujos: —
- entrega: src/backend/vistas/conflictos.ts

Las 11 categorías de §16.9; cada entrada con descripción, elementos, consecuencia, responsable,
fecha límite, días de atraso, opciones y estado; resumen por categoría y severidad; orden por
afectación a la versión, severidad y antigüedad; las 5 más importantes también en el resumen
ejecutivo.

Hecho cuando:

- Sin nada que reportar, el informe aparece igual y lo dice expresamente (G9).

### E16-T04 · Entregable en Word

- estado: pendiente
- depende: E16-T03, E15-T02, E15-T04, E00-T02, E07-T01, E21-T01
- spec: §16.8, §16.10
- aceptacion: —
- flujos: EF-1, EF-3, EF-4, EF-6
- entrega: src/shared/entregable/, src/shared/protocol.ts, src/backend/vistas/entregable/docx.ts

Portada, control del documento, índice, informe de conflictos, documento completo con diagramas en
su sección, prototipos en anexo e anexos de trazabilidad, reglas, glosario y brechas. Cada página
con versión, fecha y confidencialidad. Zip propio en modo _store_ con
WordprocessingML; los diagramas van como SVG con PNG de respaldo que rasteriza la UI (ADR 0003).

Hecho cuando:

- El modelo del entregable se guarda por el guardián como vista emitida y el `.docx` sale de él.
- Cada página lleva "borrador, no aprobado" antes de aprobar (EF-2); cada elemento va en un `w:sdt`
  con su identificador para que EF-3 lo encuentre al volver.
- Con plantilla adjunta (sus partes llegan en bytes y se guardan como material de tipo plantilla)
  se usan sus estilos, encabezado y pie, y numeración (EF-1).
- El `.docx` generado abre en Word (se verifica a mano una vez y su estructura con tests).
- EF-1, EF-3, EF-4 y EF-6 tienen su test.

### E16-T05 · Entregable en PDF

- estado: pendiente
- depende: E16-T04, E21-T01
- spec: §16.8
- aceptacion: G8
- flujos: EF-2, EF-5
- entrega: src/ui/entregable/

Vista imprimible del mismo contenido que el Word, con estilos de impresión (encabezado y pie por
página, saltos por sección); el usuario guarda el PDF con "Imprimir → Guardar como PDF" (ADR 0003).
Renderiza el mismo modelo de `src/shared/entregable/`; la versión aprobada conserva su modelo, así
que reimprimirla da el mismo documento. Al imprimir se oculta el resto de la UI; encabezado y pie por página con `@page` o, si el host no
lo soporta, con `position: fixed`. Los tests renderizan con `renderToStaticMarkup`.

Hecho cuando:

- Una versión aprobada con un conflicto y dos preguntas vencidas genera Word y PDF, el informe lista las 3 entradas con responsable y fecha, y el cuerpo solo tiene confirmados (G8).
- Antes de aprobar, cada página dice "borrador, no aprobado" (EF-2); con firmas, se agrega su página (EF-5).
