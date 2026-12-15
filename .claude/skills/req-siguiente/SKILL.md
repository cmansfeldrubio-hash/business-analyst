---
name: req-siguiente
description: Toma la siguiente tarea disponible del backlog de requisitos del agente (la que está en curso o la primera pendiente con sus dependencias hechas) y la implementa con el flujo de req-implementar. Úsalo cuando el usuario diga "sigue", "la siguiente tarea" o "continúa con el backlog".
---

# Siguiente tarea del backlog

1. Ejecuta `node .claude/scripts/backlog.mjs siguiente`.
2. Si no hay tareas disponibles, ejecuta `node .claude/scripts/backlog.mjs estado`, explica qué
   está bloqueado y por qué, y pregunta al usuario cómo desbloquearlo. Termina ahí.
3. Si hay una tarea, di en una línea cuál es y por qué es la siguiente, y sigue al pie de la letra
   la skill **req-implementar** con su ID.
