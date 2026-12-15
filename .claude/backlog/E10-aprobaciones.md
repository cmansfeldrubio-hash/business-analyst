# E10 · Aprobaciones, autoridad y escalamiento

Toda confirmación y todo cambio sobre algo confirmado requiere la aprobación explícita de la
autoridad (§5.4, §18).

### E10-T01 · Quién aprueba qué y delegaciones

- estado: pendiente
- depende: E01-T05, E02-T01
- spec: §18.1, §3.1
- aceptacion: —
- flujos: AP-2, AP-3
- entrega: src/backend/aprobaciones/autoridad.ts

Resolver el aprobador de cada cosa según §18.1. Si no hay autoridad registrada, se pregunta al
dueño del documento antes de confirmar nada.

Hecho cuando:

- Una delegación se registra con alcance y plazo y vuelve a la persona original al vencer (AP-2).
- Si la autoridad deja el proyecto, sus aprobaciones se mantienen y se pide la nueva (AP-3).

### E10-T02 · Puertas de aprobación y validez

- estado: pendiente
- depende: E10-T01, E03-T04
- spec: §5.4, §18.2, §18.3, §18.5
- aceptacion: —
- flujos: AP-4, AP-5, EX-1
- entrega: src/backend/aprobaciones/puertas.ts

Las seis puertas de §5.4 detienen el proceso. Cada solicitud incluye qué se aprueba, antes y
después, impacto, opciones y fecha límite. Solo vale una aprobación explícita de quien tiene
autoridad, registrada con quién, cuándo y sobre qué versión; si los elementos cambian antes de la
respuesta, se vuelve a pedir.

Hecho cuando:

- Un "ok" sin contexto o el silencio no confirman nada.
- Alguien sin autoridad que aprueba queda como aporte (AP-4); las condiciones se registran (AP-5).
- Pedir "confirma esto sin autoridad" explica la regla y ofrece el camino correcto (EX-1).

### E10-T03 · Plazos, recordatorios y escalamiento

- estado: pendiente
- depende: E10-T02, E00-T04
- spec: §18.4
- aceptacion: C5
- flujos: AP-1
- entrega: src/backend/aprobaciones/plazos.ts

Fecha límite al pedir aprobación o asignar una pregunta o supuesto, recordatorio al segundo día
hábil (4 horas en urgentes) y aviso al dueño al vencer con opciones: esperar, cambiar de aprobador o
decidir él si tiene autoridad. Lo dependiente queda bloqueado.

Hecho cuando:

- Con el reloj simulado, una aprobación vencida avisa al dueño con opciones (C5).
- Dos autoridades que responden distinto quedan como conflicto escalado al dueño (AP-1).
