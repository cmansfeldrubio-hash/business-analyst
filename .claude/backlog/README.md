# Backlog de requisitos

Cada requisito de [la especificación](../../docs/especificacion.md) se implementa como una tarea de
este backlog. Las épicas (`E00-…md` a `E22-…md`) están en orden de construcción: cada una se apoya
en las anteriores.

**Alcance:** el agente tiene un solo usuario ([ADR 0002](../../docs/decisiones/0002-usuario-unico.md)).
Donde una tarea o la especificación dicen autoridad, dueño del documento o aprobador **como
quien decide en el agente**, se lee "el usuario". Cuando "autoridad" nombra a quien debe validar un
dato o es dueño de una regla, se lee "el interesado" (un dato, sin poder de aprobación). Lo excluido por decisión está en `exclusiones.md`.

## Formato de una tarea

```markdown
### E05-T01 · Título corto

- estado: pendiente
- depende: E03-T04, E04-T01
- spec: §7.1, §7.2
- aceptacion: T1, T3
- flujos: TR-2, TR-6
- decide: humano
- bloqueo: motivo (solo si está bloqueada)
- entrega: archivos o módulos que se crean

Qué hay que construir y por qué.

Hecho cuando:

- Condiciones verificables.
```

| Campo        | Significado                                                                           |
| ------------ | ------------------------------------------------------------------------------------- |
| `estado`     | `pendiente`, `en-curso`, `hecha` o `bloqueada`                                        |
| `depende`    | Tareas que deben estar `hecha` antes de empezar (`—` si ninguna)                      |
| `spec`       | Secciones de la especificación que implementa (`§7` cubre todas sus subsecciones)     |
| `aceptacion` | Escenarios de la sección 24 (T1…Q4) que esta tarea deja pasando                       |
| `flujos`     | Flujos alternativos (AR-1, C-7, …) que esta tarea implementa                          |
| `decide`     | `humano` si la tarea necesita una decisión del dueño antes de programar (se pregunta) |
| `entrega`    | Dónde queda el resultado                                                              |

## Reglas

1. **Una tarea por vez.** Se marca `en-curso` al empezar y `hecha` solo con `pnpm check` en verde,
   `pnpm format:check` limpio y la revisión de cumplimiento aprobada.
2. **Tests etiquetados.** Cada criterio de aceptación y cada flujo de una tarea tiene al menos un
   test cuyo nombre lleva el código entre corchetes: `it('[C-7] un cambio urgente queda marcado para revisión completa', …)`.
   `backlog.mjs marcar … hecha` y `backlog.mjs validar` lo comprueban.
3. **Cobertura total.** `backlog.mjs validar` falla si algún flujo, criterio o sección de la
   especificación no tiene tarea. Si la especificación cambia, el backlog se actualiza en el mismo
   cambio.
4. **No se reescribe la historia.** Una tarea hecha no se edita para cambiar su alcance: se agrega
   una tarea nueva que la amplía o la corrige.
5. **Decisiones humanas.** Las tareas con `decide: humano` se resuelven preguntando al dueño con
   opciones y consecuencias; la decisión queda como ADR en `docs/decisiones/`.

## Comandos

```bash
node .claude/scripts/backlog.mjs estado      # avance por épica
node .claude/scripts/backlog.mjs siguiente   # próxima tarea disponible
node .claude/scripts/backlog.mjs mostrar E05-T01
node .claude/scripts/backlog.mjs marcar E05-T01 en-curso
node .claude/scripts/backlog.mjs validar     # formato, dependencias, cobertura y tests
```
