# E13 · Perfil del proyecto y diagramas

El perfil decide qué se genera; cada diagrama tiene su condición de activación (§13).

### E13-T01 · Perfil del proyecto

- estado: pendiente
- depende: E04-T01, E10-T02
- spec: §13.1, §13.3
- aceptacion: —
- flujos: DG-1
- entrega: src/backend/artefactos/perfil.ts

Los seis componentes, inferidos de la conversación y confirmados. Cambiar el perfil pasa por la
puerta de aprobación y activa o desactiva secciones, diagramas y prototipos.

Hecho cuando:

- "Un motor que recibe una solicitud y responde si se aprueba" da servicios + motor, sin interfaz.
- Un cambio de perfil a mitad de proyecto actualiza la ficha y activa lo nuevo (DG-1).

### E13-T02 · Condiciones de activación

- estado: pendiente
- depende: E13-T01, E02-T05
- spec: §13.2
- aceptacion: G3
- flujos: —
- entrega: src/backend/artefactos/activacion.ts

Función pura que, dado el repositorio y el perfil, devuelve qué diagramas deben existir según la
tabla de §13.2 (el de contexto siempre).

Hecho cuando:

- Una entidad con 4 estados activa su diagrama de estados (G3).
- Hay un test por fila de la tabla.

### E13-T03 · Generación, trazabilidad y exportación

- estado: pendiente
- depende: E13-T02, E00-T02, E21-T01
- spec: §13.4
- aceptacion: G5
- flujos: DG-5
- entrega: src/shared/diagramas/, src/backend/artefactos/diagramas/

Modelo intermedio de diagrama generado solo desde el repositorio; cada parte cita su elemento; más
de 12 partes se divide en general y detalle; el modelo es tipado por clase
de diagrama y de él salen un SVG propio con diseño determinista y el texto Mermaid según la tabla
de correspondencias del ADR 0003; lo cambiado va marcado en ambos. Un cambio en un elemento deja desactualizados sus diagramas,
que se regeneran resaltando el cambio.

Hecho cuando:

- Un diagrama nunca contiene algo que no esté en el repositorio.
- Hay un test por clase de §13.2 que genera su SVG y su Mermaid (o tabla Markdown).
- DG-5: se exportan SVG y Mermaid; si la herramienta no acepta ninguno, se informa la limitación.
- Una regla que cambia regenera sus diagramas con el cambio resaltado (G5).

### E13-T04 · Pedidos y correcciones de diagramas

- estado: pendiente
- depende: E13-T03
- spec: §13.5
- aceptacion: —
- flujos: DG-2, DG-3, DG-4
- entrega: src/backend/artefactos/diagramas/

Diagramas pedidos aunque no se activen, diagramas existentes del modo B como referencia, y
correcciones del usuario que van al repositorio (con SC si tocan algo confirmado) antes de
regenerar.

Hecho cuando:

- Una corrección sobre el dibujo nunca cambia solo el dibujo (DG-4).
