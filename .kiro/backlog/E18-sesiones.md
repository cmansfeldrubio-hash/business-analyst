# E18 · Sesiones y continuidad

Retomar cualquier conversación sin perder contexto (§20). Hay un solo usuario (ADR 0002).

### E18-T01 · Inicio y cierre de sesión

- estado: pendiente
- depende: E17-T02, E10-T02
- spec: §20.1, §20.2
- aceptacion: Q3
- flujos: SE-1, SE-3
- entrega: src/backend/sesiones.ts

Al empezar: resumir dónde quedó el trabajo, mostrar los pendientes del usuario (preguntas,
validaciones con interesados, aprobaciones), los cambios desde la última sesión y proponer el
siguiente paso. Al cerrar: lo registrado, lo pendiente y a qué interesado hay que consultar qué.

Hecho cuando:

- Al volver tras una semana, el usuario recibe resumen, pendientes y cambios (Q3).
- Tras mucho tiempo se verifica que la ficha siga vigente (SE-1); una sesión cortada indica el paso donde quedó (SE-3).

### E18-T02 · Proyectos: cambio, división y fusión

- estado: pendiente
- depende: E18-T01, E19-T01
- spec: §20.5
- aceptacion: —
- flujos: SE-5, EX-7, EX-8
- entrega: src/backend/proyectos.ts

Cambio explícito de proyecto, división y fusión de proyectos. Nunca se mezcla información entre
proyectos.

Hecho cuando:

- Cambiar de proyecto es explícito y un test demuestra que no hay fuga de elementos (SE-5).
- EX-7 y EX-8 tienen su test.
