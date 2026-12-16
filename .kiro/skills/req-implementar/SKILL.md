---
name: req-implementar
description: Implementa una tarea del backlog de requisitos (por ejemplo E05-T01) de punta a punta - lectura de la especificación, tests etiquetados primero, implementación, verificación y revisión independiente. Úsalo cuando el usuario pida implementar, construir o avanzar un requisito o una tarea del backlog del agente.
---

# Implementar una tarea del backlog

Tarea: el ID que el usuario escribió después del comando (p. ej. `/req-implementar E05-T01`) o mencionó en su mensaje. Si no viene, usa la que devuelve `node .kiro/scripts/backlog.mjs siguiente`.

Trabaja **una sola tarea**. Mantén informado al usuario con una línea por paso.

## 1. Preparar

1. `node .kiro/scripts/backlog.mjs mostrar <ID>`. Si alguna dependencia no está `hecha`, detente
   y dilo: propone hacer primero la dependencia.
2. Si la tarea está `bloqueada`, explica el bloqueo y pregunta cómo seguir. No la desbloquees solo.
3. `node .kiro/scripts/backlog.mjs marcar <ID> en-curso`.

## 2. Entender

Lanza el subagente **lector-spec** con el ID. Lee su resumen completo.

- Si la tarea tiene `decide: humano` o el resumen trae ambigüedades que cambian el comportamiento,
  pregunta al usuario y espera su respuesta (opciones con consecuencias, la recomendada primero).
  Registra la decisión como ADR en `docs/decisiones/NNNN-titulo.md` (formato en
  `docs/decisiones/README.md`).
- Las ambigüedades menores se resuelven con la opción más conservadora (la que no confirma, no
  publica y no borra nada) y se anotan en el ADR o en un comentario del código con su referencia §.

## 3. Tests primero

Lanza el subagente **disenador-pruebas** con el ID y el resumen de lector-spec. Comprueba que hay al
menos un test `[CÓDIGO]` por cada flujo y criterio de la tarea y que fallan por falta de
implementación.

## 4. Implementar

- Sigue la arquitectura del ADR 0001 y las reglas del steering `.kiro/steering/proyecto.md`.
- Toda escritura al repositorio de elementos pasa por el guardián. El modelo propone; nunca
  confirma.
- Los valores de §26.7 salen de `src/backend/parametros.ts`.
- Cita la sección de la especificación en el comentario de cada función pública (`/** … (§10.3) */`).
- Si descubres que falta algo fuera del alcance de la tarea, no lo hagas: agrégalo como tarea nueva
  al backlog en su épica (formato de `.kiro/backlog/README.md`) y dilo.

## 5. Verificar

Ejecuta y deja en verde, corrigiendo hasta que pase:

```bash
pnpm check
pnpm format:check   # si falla: pnpm format
node .kiro/scripts/backlog.mjs validar
```

## 6. Revisión independiente

Lanza el subagente **revisor-cumplimiento** pasándole **solo** el ID y la lista de archivos
cambiados (nunca tu razonamiento). Corrige los hallazgos críticos e importantes y vuelve a
revisar. Máximo 3 ciclos; si quedan hallazgos, informa al usuario y no marques la tarea como hecha.

## 7. Cerrar

1. `node .kiro/scripts/backlog.mjs marcar <ID> hecha` (falla si faltan tests etiquetados).
2. `node .kiro/scripts/backlog.mjs resumen`.
3. Abre el PR de la tarea según "Un PR por tarea completa" en
   `.kiro/steering/notas-de-trabajo.md`: rama propia, un commit, push y `gh pr create`. No lo
   mergees.
4. Informa al usuario: qué se construyó, qué tests lo cubren, decisiones tomadas, tareas nuevas
   agregadas, el enlace del PR y cuál es la siguiente tarea.
