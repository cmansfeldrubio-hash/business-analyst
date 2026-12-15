# Decisiones de arquitectura (ADR)

Cada decisión que condiciona cómo se implementa la especificación queda en un archivo
`NNNN-titulo-en-kebab.md` (0001, 0002, …). Una decisión no se edita después de aceptada: se
reemplaza por otra que la marca como reemplazada.

## Formato

```markdown
# NNNN. Título

- Estado: propuesta | aceptada | reemplazada por NNNN
- Fecha: AAAA-MM-DD
- Decide: nombre y rol
- Tarea: E00-T02
- Especificación: §16.8, §19

## Contexto

Qué problema hay y qué restricciones aplican (SDK, contrato de la suite, especificación).

## Opciones

1. **Opción** — consecuencias a favor y en contra.
2. …

## Decisión

Qué se eligió y por qué.

## Consecuencias

Qué cambia en el código y en el backlog.
```
