# E15 · Vistas y documentos generados

Catorce vistas generadas desde el repositorio, nunca editadas a mano (§16.1–16.7).

### E15-T01 · Motor de vistas

- estado: pendiente
- depende: E02-T05, E12-T03
- spec: §16.5
- aceptacion: —
- flujos: V-2, V-4
- entrega: src/backend/vistas/motor.ts

Sello con versión del repositorio, fecha y filtros; filtros por versión, módulo, fase, público y
fecha; incertidumbre siempre marcada; confidencialidad por elemento; plantilla obligatoria;
hallazgos críticos abiertos al inicio.

Hecho cuando:

- Una vista con muchos supuestos lleva el porcentaje sin confirmar al inicio (V-2).
- Con plantilla obligatoria se indican las partes vacías de la plantilla (V-4).

### E15-T02 · Documento completo

- estado: pendiente
- depende: E15-T01, E13-T01
- spec: §16.2, §16.3, §16.4
- aceptacion: G1, G4
- flujos: —
- entrega: src/backend/vistas/documento-completo.ts

Las 16 secciones base y las condicionales del perfil, con la correspondencia a los 10 puntos
recomendados y la profundidad según el uso. Una sección vacía nunca se omite: aparece pendiente con
su pregunta abierta.

Hecho cuando:

- Servicios + motor sin interfaz incluye contrato, tablas y casos de prueba, sin bocetos (G1).
- Los 10 puntos tienen contenido o están marcados pendientes con su pregunta (G4).

### E15-T03 · Catálogo de vistas

- estado: pendiente
- depende: E15-T01
- spec: §16.1, §16.6
- aceptacion: —
- flujos: V-5
- entrega: src/backend/vistas/

Resumen ejecutivo, informe de impacto, lista de trabajo, catálogo de reglas, diagramas y
prototipos, agenda de validación, criterios y pruebas, matriz de brechas, registro de cambios,
matriz de trazabilidad, vista histórica y estado del repositorio.

Hecho cuando:

- Cada vista del catálogo tiene un test de contenido mínimo.
- Una vista que no está en el catálogo se genera con el mismo sello y reglas (V-5).

### E15-T04 · Versión para externos y ediciones manuales

- estado: pendiente
- depende: E15-T02, E10-T02, E19-T01
- spec: §16.7, §22
- aceptacion: G6
- flujos: V-1, V-3, EX-3
- entrega: src/backend/vistas/externos.ts

Documento sin elementos internos ni restringidos, con aprobación previa mostrando qué se excluirá.
Las ediciones manuales de un documento generado se comparan y se proponen como cambios al
repositorio.

Hecho cuando:

- Lo restringido no aparece y se pidió aprobación antes (G6); lo no clasificado se trata como interno (V-3).
- Una edición manual se detecta y se lleva al repositorio, con SC si toca algo confirmado (V-1, EX-3).
