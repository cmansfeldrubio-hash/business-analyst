---
name: req-estado
description: Muestra el avance del backlog de requisitos del agente - progreso por épica, tareas en curso, bloqueadas y disponibles, y la cobertura de la especificación. Úsalo cuando el usuario pregunte cómo va el agente, qué falta o qué sigue.
---

# Estado del backlog

1. Ejecuta `node .claude/scripts/backlog.mjs estado` y `node .claude/scripts/backlog.mjs validar`.
2. Resume para el usuario, en pocas líneas:
   - avance total y por épica (solo las que tienen avance o están en curso);
   - tareas bloqueadas con su motivo y qué se necesita del usuario;
   - cobertura de la especificación (flujos, criterios y secciones) y errores de validación;
   - las próximas 3 tareas disponibles.
3. Si `validar` falla, explica cada error y propone la corrección. No marques tareas ni edites el
   backlog sin que el usuario lo pida.
