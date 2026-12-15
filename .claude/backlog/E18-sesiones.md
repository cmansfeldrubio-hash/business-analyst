# E18 · Sesiones, continuidad y múltiples participantes

Retomar cualquier conversación sin perder contexto y tratar cada aporte según el rol de quien lo
hace (§20).

### E18-T01 · Inicio y cierre de sesión

- estado: pendiente
- depende: E17-T02, E10-T03
- spec: §20.1, §20.2
- aceptacion: Q3
- flujos: SE-1, SE-3
- entrega: src/backend/sesiones.ts

Al empezar: identificar persona y rol, resumir dónde quedó el trabajo, mostrar sus pendientes, los
cambios que le afectan desde su última sesión y proponer el siguiente paso. Al cerrar: lo
registrado, lo pendiente y quién debe hacer qué.

Hecho cuando:

- Quien vuelve tras una semana recibe resumen, pendientes y cambios que le afectan (Q3).
- Tras mucho tiempo se verifica que la ficha siga vigente (SE-1); una sesión cortada indica el paso donde quedó (SE-3).

### E18-T02 · Participantes y proyectos

- estado: pendiente
- depende: E18-T01, E19-T01
- spec: §20.3, §20.5
- aceptacion: —
- flujos: SE-2, SE-5, EX-6, EX-7, EX-8
- entrega: src/backend/proyectos.ts

Aportes registrados con persona y rol; aportes simultáneos que chocan se tratan como conflicto;
personas nuevas, cambio de dueño, división y fusión de proyectos. Nunca se mezcla información entre
proyectos.

Hecho cuando:

- Cambiar de proyecto es explícito y un test demuestra que no hay fuga de elementos (SE-5).
- SE-2, EX-6, EX-7 y EX-8 tienen su test.
