---
name: req-revisar
description: Revisa de forma independiente si una tarea del backlog (hecha o en curso) cumple la especificación del agente, con el subagente revisor-cumplimiento. Úsalo cuando el usuario pida auditar, revisar o verificar un requisito ya implementado.
---

# Revisar el cumplimiento de una tarea

1. Tarea: el ID que el usuario escribió después del comando (p. ej. `/req-revisar E09-T04`) o mencionó en su mensaje. Si no viene, pregunta cuál (o usa la que está `en-curso`).
2. Reúne los archivos de la tarea: el campo `entrega` de
   `node .kiro/scripts/backlog.mjs mostrar <ID>`, los tests con sus etiquetas
   (Grep `\[(CÓDIGOS de la tarea)\]` en `src/`) y, si hay cambios sin commit, `git status`.
3. Lanza el subagente **revisor-cumplimiento** con el ID y esa lista de archivos. No le pases tu
   propia opinión sobre el código.
4. Presenta su informe tal cual, agrupado por severidad. Si hay hallazgos críticos en una tarea
   marcada `hecha`, propone reabrirla (`marcar <ID> en-curso`) y pregunta antes de hacerlo.
