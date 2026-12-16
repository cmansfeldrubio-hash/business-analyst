# 0003. Límites de plataforma: Word/PDF, diagramas y material

- Estado: aceptada
- Fecha: 2026-12-15
- Decide: dueño del repositorio (Camilo), en conversación (las tres elecciones). Los detalles
  técnicos de implementación los fija Claude.
- Tarea: E00-T02
- Especificación: §9.1, §13.2, §13.4, §16.8, §26.7
- Relacionado: [ADR 0001](0001-arquitectura.md), [ADR 0002](0002-usuario-unico.md)

## Contexto

Solo se pueden usar `@suite/*` y React (`pnpm arch:check`). No hay librerías para escribir
Word o PDF, dibujar diagramas ni leer adjuntos, y el backend no tiene servicio de archivos (ADR
0001).

- La UI y el backend tienen las API web estándar: `TextDecoder`, `TextEncoder`,
  `DecompressionStream` y `CompressionStream`, que existen en Chromium y en Node 24.
- Solo la UI tiene `canvas`, `Blob` con descarga y `window.print()`.
- `src/shared/` corre en ambos lados y en los tests de Vitest, que usan Node sin DOM. Por eso no usa
  Node **ni el DOM** (`DOMParser`, `XMLSerializer`; lo comprueba `tsconfig.shared.json`, sin la librería del DOM): el XML y el SVG se leen y escriben como texto
  con un tokenizador propio.

## Opciones y decisión

### 1. Entregable final en Word y PDF (§16.8)

| Opción                            | Consecuencia                                                          |
| --------------------------------- | --------------------------------------------------------------------- |
| **Word propio + PDF al imprimir** | **Elegida.** Poco código y buen resultado; el PDF requiere un clic    |
| Word y PDF propios                | Un escritor de PDF propio es mucho código y da un resultado más pobre |
| Solo Word                         | No cumple G8, que pide ambos                                          |

**Un solo modelo del entregable.** `src/shared/entregable/` define el modelo: portada, control del
documento, índice, informe de conflictos y bloqueantes, cuerpo, diagramas, prototipos y anexos, con
su marca de estado (borrador o aprobada).

- El backend arma el modelo desde el repositorio y lo guarda con el guardián como vista emitida
  (ADR 0001). Eso cumple tres cosas:
  - el entregable congelado (§16.8-4) se puede volver a generar tal como fue;
  - el revisor de calidad lo compara con el repositorio (§16.8-6);
  - la vista imprimible tiene exactamente el contenido del Word.
- **Word.** El backend serializa el modelo a WordprocessingML y lo empaqueta en un zip propio:
  - Modo _store_ (sin compresión), CRC-32 propio y fechas tomadas de la fecha de la versión, nunca
    de `Date.now()`.
  - Encabezado y pie con versión, fecha y confidencialidad, y "borrador, no aprobado" en todas las
    páginas cuando corresponde (EF-2).
  - Una sección horizontal (`w:sectPr`/`w:orient`) para los diagramas que no caben (EF-4).
  - Cada elemento va envuelto en un control de contenido (`w:sdt`) con su identificador como
    etiqueta. Así, un Word editado fuera y devuelto se puede comparar con el repositorio (EF-3, V-1).
  - El índice es un campo TOC con sus entradas ya escritas y vínculos internos, sin números de
    página: Word los completa al actualizar campos.
  - La UI recibe los bytes por el canal y los descarga con un `Blob`.
- **PDF.** La UI renderiza el mismo modelo como HTML imprimible:
  - `@page` con encabezado y pie, una página con nombre para los anexos horizontales y saltos de
    página por sección.
  - El índice lleva vínculos, sin números de página, porque Chromium no tiene `target-counter`.
  - El usuario imprime y guarda el PDF: "Guardar como PDF" en la vista previa o "Microsoft Print to
    PDF" en Windows, según cómo el host muestre el diálogo.
- **Plantilla de la organización (§16.8-1, EF-1).** Si el usuario adjunta una plantilla
  `.docx`/`.dotx`, el Word toma de ella los estilos, el encabezado y el pie y la numeración
  (`styles.xml`, `header*.xml`, `footer*.xml`, `numbering.xml`) con el lector zip, más sus relaciones
  (`*.xml.rels`) y medios (`word/media/*`), y la correspondencia de estilos traducidos (por ejemplo
  "Título1" con "Heading1"). La UI envía las partes de la plantilla tal cual vienen (bytes) y el
  guardián las guarda como material de tipo plantilla, para poder regenerar el entregable
  congelado. El contenido y su orden siguen el modelo. Si la plantilla no tiene lugar para el informe de conflictos, el informe
  va como primer anexo y se avisa al usuario (EF-1). El PDF usa el estilo propio del agente y lo
  indica.
- "Congelado" significa **mismo contenido**. Los bytes del `.docx` pueden variar porque los PNG de
  respaldo los genera el `canvas` de cada máquina.
- §16.8-7 (enviar el entregable a los lectores) no aplica (ADR 0002).
- **Impresión aislada.** Al imprimir se oculta el resto de la UI (`@media print`); solo sale el
  entregable. Si el host no soporta las cajas de margen de `@page` (Chromium 131 o posterior), el
  encabezado y el pie se dibujan con elementos `position: fixed`, que Chromium repite en cada
  página impresa.

### 2. Diagramas (§13.2, §13.4, DG-5)

| Opción                         | Consecuencia                                                            |
| ------------------------------ | ----------------------------------------------------------------------- |
| **SVG propio + texto Mermaid** | **Elegida.** Se ve en la UI y en el entregable, y se puede editar fuera |
| Solo SVG                       | No hay formato editable en otras herramientas                           |
| Solo Mermaid/PlantUML          | La UI y el entregable no tendrían imágenes                              |

- **Modelo intermedio tipado por clase de diagrama**, en `src/shared/diagramas/`. Cada parte cita
  su elemento y puede venir marcada como "cambiada" (§13.4-4, G5).

  | Clase de §13.2                               | Estructura                                         | Mermaid                                                   |
  | -------------------------------------------- | -------------------------------------------------- | --------------------------------------------------------- |
  | Contexto, flujo de datos, mapa de navegación | Nodos y aristas                                    | `flowchart`                                               |
  | Actividad o flujo                            | Nodos, decisiones y aristas                        | `flowchart`                                               |
  | Proceso con carriles                         | Nodos agrupados en carriles                        | `flowchart` con un `subgraph` por carril (aproximación)   |
  | Estado actual y futuro                       | Dos grupos con la misma estructura                 | `flowchart` con dos `subgraph`                            |
  | Secuencia                                    | Participantes y mensajes ordenados                 | `sequenceDiagram`                                         |
  | Estados                                      | Estados y transiciones                             | `stateDiagram-v2`                                         |
  | Modelo de información                        | Entidades, atributos y relaciones con cardinalidad | `erDiagram`                                               |
  | Casos de uso                                 | Actores, casos y asociaciones                      | `flowchart` con actores y casos (aproximación)            |
  | Tabla o árbol de decisión                    | Tabla de condiciones y resultados                  | No es Mermaid: tabla Markdown; el árbol, como `flowchart` |

- **Tamaño:** un diagrama con más de 12 partes (§13.4-3, "10 a 12": se usa el extremo superior,
  `PARAMETROS.diagramas.partesMaximas`) se divide en general y detalle.
- **SVG** con diseño automático determinista: capas y orden, carriles o columnas según la clase.
  - Sin `foreignObject`: Word no lo dibuja y ensucia el `canvas`.
  - Las cajas se dimensionan estimando el ancho del texto por número de caracteres, porque el
    backend no puede medirlo.
- **En el `.docx`**, cada diagrama va como PNG (`a:blip`) con el SVG en la extensión
  `asvg:svgBlip`. Al pedir la descarga, la UI rasteriza cada SVG a PNG con `canvas` y se lo envía
  al backend.
- **Exportación (DG-5):** se exportan el SVG y el texto Mermaid. Si la herramienta del usuario no
  acepta ninguno de los dos (BPMN, Visio, PlantUML), se le informa la limitación y el repositorio
  sigue siendo la fuente.

### 3. Material legible (§9.1, EX-4)

| Opción                                       | Consecuencia                                                              |
| -------------------------------------------- | ------------------------------------------------------------------------- |
| Solo `.txt` y `.md`                          | Casi nada de código, pero obliga a convertir todo; EX-4 sería lo habitual |
| + `.docx`                                    | Cubre la mayoría de los documentos de requerimientos; costo moderado      |
| + `.pdf` con texto                           | Cubre manuales y normativas; es el lector más costoso y de mejor esfuerzo |
| + `.csv` y `.xlsx`                           | Cubre planillas, donde suelen esconderse reglas y parámetros (§9.1-3)     |
| **txt, md, docx, pdf con texto, csv y xlsx** | **Elegida.** Máxima cobertura a cambio de más código propio               |

| Formato          | Cómo se lee                                                                                                                                                                          |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `.txt`, `.md`    | Texto UTF-8; si no lo es, se informa                                                                                                                                                 |
| `.docx`          | Zip con `DecompressionStream('deflate-raw')`, y `word/document.xml`: párrafos, títulos, tablas y las etiquetas de los controles `w:sdt` (identificador de cada elemento, para EF-3)  |
| `.pdf` con texto | xref clásica y en flujo, flujos de objetos (`/ObjStm`), filtro `FlateDecode`, fuentes simples e Identity-H, operadores de texto (`Tj`, `TJ`, `'`, `"`) y `ToUnicode` cuando exista   |
| `.csv`           | Separador detectado (coma, punto y coma o tabulación) y comillas                                                                                                                     |
| `.xlsx`          | Hojas y nombres vía `workbook.xml` y sus relaciones, `sharedStrings`, `inlineStr` y el valor en caché de las fórmulas. Las fechas se convierten leyendo los formatos de `styles.xml` |

- **No legibles:** PDFs escaneados, cifrados o con filtros no soportados (LZW, ASCII85, otros), fuentes sin `ToUnicode` que dan texto ilegible, documentos
  protegidos, imágenes, `.doc`, `.xls`, otros formatos y archivos por encima del tamaño máximo.
  También cuando el texto extraído sale vacío o por debajo del umbral de legibilidad.
- En todos esos casos se aplica EX-4: se indica el archivo y el motivo, y se pide otra versión o un
  resumen.
- **Contenido oculto:** el texto oculto de Word (`w:vanish`) y el texto invisible de un PDF se
  extraen marcados como ocultos. Siguen siendo dato (§21.2), y si contienen instrucciones se citan
  al usuario (CF-4).
- Los lectores son funciones puras en `src/shared/lectores/`.
  - La UI los ejecuta al adjuntar y envía al backend el texto con su estructura (partes, títulos,
    tablas) y los metadatos (nombre, tipo, tamaño).
  - El backend trata todo como dato, nunca como instrucción (§21.2).
- El tamaño máximo de un adjunto y el umbral de legibilidad son parámetros de `parametros.ts` que
  crea E07-T01.

## Riesgo: lo que el host permite en la UI

El contrato del SDK no documenta si la vista de la UI permite tres cosas:

- descargar un `Blob`;
- llamar a `window.print()`;
- dibujar un SVG desde una URL `blob:` o `data:` en un `canvas`.

Un host Electron puede bloquear las descargas, y una CSP puede bloquear `img-src`.

- **Verificación:** antes de E13-T03 y E16-T04, una prueba manual en el dashboard real (E21-T01)
  comprueba:
  - las tres cosas anteriores;
  - que un documento de dos páginas imprime encabezado y pie en cada una y una página horizontal
    con nombre;
  - que un mensaje de varios MB (un `.docx` con imágenes) cruza el canal UI↔backend.
- **Si alguna falla:**
  - la descarga se reemplaza por la capacidad `fs:write` (existe en `AGENT_CAPABILITIES`), con un
    ADR nuevo;
  - la impresión se reemplaza por un escritor de PDF propio, también con un ADR nuevo; si solo
    fallan las cajas de margen, se usa `position: fixed`;
  - un mensaje demasiado grande se parte en trozos numerados;
  - el rasterizado se reemplaza por un Word solo con el SVG, que Office 2016 o posterior muestra.

## Consecuencias

`src/shared/` incorpora:

| Carpeta       | Contenido                                      | Tarea   |
| ------------- | ---------------------------------------------- | ------- |
| `zip/`        | Lectura deflate y escritura _store_ con CRC-32 | E07-T01 |
| `lectores/`   | txt, md, docx, pdf, csv y xlsx                 | E07-T01 |
| `diagramas/`  | Modelo tipado, SVG y Mermaid                   | E13-T03 |
| `entregable/` | Modelo del entregable                          | E16-T04 |

- Todo es código propio con tests. No se agregan dependencias ni capacidades.
- El protocolo UI↔backend (`src/shared/protocol.ts`) suma cinco mensajes:
  - el material leído, con sus etiquetas `w:sdt` si las tiene (E07-T01);
  - las partes de una plantilla de Word (E16-T04);
  - el pedido del entregable con los PNG de respaldo (E16-T04);
  - los bytes del `.docx` (E16-T04);
  - el modelo del entregable para imprimir (E16-T05).
- Tareas afectadas:
  - E07-T01 lee los formatos de la sección 3.
  - E13-T03 genera el modelo tipado, el SVG y el Mermaid.
  - E16-T04 arma el modelo del entregable y el `.docx`. Depende de E07-T01 (zip y lector docx) y
    de E15-T04 (V-1, para EF-3). Sus tests usan PNG de prueba; el PNG real lo produce E21-T05.
  - E16-T05 es la vista imprimible.
  - E21-T02 ejecuta los lectores al adjuntar.
  - E21-T05 se encarga de la descarga, la impresión y el rasterizado.
  - E21-T01 hace la prueba manual del host.
- La regla "`shared` sin DOM" la hace cumplir una regla de lint (`no-restricted-globals` en
  `src/shared/`: `DOMParser`, `XMLSerializer`, `document`, `window`) que agrega E00-T03.
- Los lectores y el zip son funciones asíncronas (por `DecompressionStream`), pero deterministas.
- Los tests construyen archivos mínimos (docx, pdf y xlsx) con el propio código o los guardan
  como fixtures pequeños en `src/**/__fixtures__/`.
