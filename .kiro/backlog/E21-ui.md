# E21 · Pantalla del agente

La UI solo dibuja y envía mensajes; toda la lógica vive en el backend. Usa `@suite/ui-kit`.

### E21-T01 · Estructura y navegación

- estado: pendiente
- depende: E03-T01
- spec: §1.2, §20.1
- aceptacion: —
- flujos: —
- entrega: src/ui/

Barra lateral con proyecto activo y secciones: conversación, ficha, repositorio, aprobaciones y
agenda, vistas y artefactos. Estados de carga y de "sin conexión". Prueba manual del host (ADR
0003): en el dashboard real se comprueba que la UI puede descargar un `Blob`, llamar a
`window.print()` y rasterizar un SVG en `canvas`, que un
documento de dos páginas imprime encabezado y pie en cada una (y una página horizontal), y que un
mensaje de varios MB cruza el canal. También que el SQLite del host trae JSON1 (`json_valid` en los
`CHECK` de `0001_repositorio.sql`, ADR 0004).

Hecho cuando:

- La navegación funciona sin backend (estados vacíos) y con backend simulado en tests.
- El resultado de la prueba manual del host queda anotado en el ADR 0003; si algo falla, se abre
  el ADR alternativo antes de E13-T03 y E16-T04.

### E21-T02 · Conversación

- estado: pendiente
- depende: E21-T01, E03-T04, E07-T01
- spec: §2.1, §23
- aceptacion: —
- flujos: —
- entrega: src/ui/conversacion/

Mensajes con avance en vivo, opciones como botones, bloque "registré / supuse / queda pendiente" en
cada turno y adjuntar material: la UI ejecuta los lectores de `src/shared/lectores/` y envía el
material leído, o el motivo de que no sea legible (ADR 0003).

Hecho cuando:

- Las opciones que ofrece el agente se eligen con un clic y viajan como respuesta.

### E21-T03 · Ficha y explorador del repositorio

- estado: pendiente
- depende: E21-T01, E04-T01, E02-T05
- spec: §12, §26.1
- aceptacion: —
- flujos: —
- entrega: src/ui/repositorio/

Ficha editable solo mediante propuestas, tabla de elementos con filtros por tipo, estado, fase y
etiqueta, detalle con relaciones e historial.

Hecho cuando:

- El estado de cada elemento se ve siempre (la incertidumbre es explícita).

### E21-T04 · Aprobaciones y agenda

- estado: pendiente
- depende: E21-T01, E10-T02, E17-T02
- spec: §5.4, §18.2, §19.2
- aceptacion: —
- flujos: —
- entrega: src/ui/aprobaciones/

Bandeja de aprobaciones pendientes con lo de §18.2 y las respuestas posibles (aprobar, con
observaciones, parcial, rechazar con motivo), y agenda de validación.

Hecho cuando:

- Rechazar exige un motivo; aprobar parcialmente exige elegir la parte.

### E21-T05 · Vistas, artefactos y descargas

- estado: pendiente
- depende: E21-T01, E15-T03, E13-T03, E16-T05
- spec: §16.1, §16.8
- aceptacion: —
- flujos: —
- entrega: src/ui/vistas/

Visor de vistas con su sello y filtros y visor de diagramas y prototipos. Entregable (ADR 0003):
al pedir el Word, la UI rasteriza cada SVG a PNG con `canvas`, lo envía y descarga el `.docx` con
un `Blob`; el PDF se obtiene imprimiendo la vista imprimible (E16-T05). Descarga de cada diagrama
en SVG y Mermaid. Adjuntar una plantilla de Word envía sus partes tal cual.

Hecho cuando:

- Cada vista del catálogo se puede abrir, filtrar y descargar.
- El rasterizado SVG→PNG produce un PNG por diagrama del entregable.

### E21-T06 · Logo e identidad del agente

- estado: hecha
- depende: —
- spec: §1.1
- aceptacion: —
- flujos: —
- entrega: src/ui/assets/soher-*.svg, src/ui/Logo.tsx, src/ui/index.html

Incorporar el logo (SVG del dueño) en la cabecera de la UI y como favicon de `index.html`,
optimizado y con su versión para tema oscuro si el SVG lo requiere. Revisar si el contrato de la
suite admite un ícono en el manifiesto; si no, dejarlo anotado como pedido para la suite.

Hecho cuando:

- El logo se ve nítido en 16 px, 32 px y en la cabecera, en tema claro y oscuro.
