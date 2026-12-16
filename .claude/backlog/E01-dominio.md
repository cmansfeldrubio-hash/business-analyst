# E01 · Modelo de dominio del repositorio

Tipos y reglas puras (sin I/O) del repositorio de elementos: la única fuente de verdad (§2,
principio 1).

### E01-T01 · Tipos de elemento y atributos

- estado: pendiente
- depende: E00-T01
- spec: §4, §12.1, §12.2, §12.3
- aceptacion: —
- flujos: —
- entrega: src/shared/dominio/elementos.ts

Los 14 tipos con su prefijo (OBJ, ACT, RF, RNF, RN, SUP, RES, CA, PA, DEC, SC, RIE, BR, HAL), los
atributos comunes con su obligatoriedad y los atributos propios de cada tipo. Unión discriminada por
tipo y validadores de forma.

Hecho cuando:

- El compilador impide crear un elemento sin sus atributos obligatorios.
- Hay un validador en tiempo de ejecución que reporta qué atributo falta (lo usa el guardián).
- "Confirmado por" y "fecha de confirmación" son obligatorios solo si el estado es confirmado.
- El vocabulario de prioridad MoSCoW de §26.7 vive aquí, en `src/shared/dominio/`.

### E01-T02 · Estados y transiciones

- estado: pendiente
- depende: E01-T01
- spec: §12.4, §2
- aceptacion: —
- flujos: —
- entrega: src/shared/dominio/estados.ts, src/backend/dominio/estados.ts

Máquina de estados de §12.4: quién provoca cada transición (rol interno, orquestador, autoridad,
autoridad vía solicitud de cambio) y en qué condición. Obsoleto y rechazado son finales.

Hecho cuando:

- Toda transición de la tabla está permitida y cualquier otra se rechaza con un motivo legible.
- Un rol interno nunca puede producir el estado confirmado.
- Los cinco estados de §26.7 son un vocabulario de `src/shared/dominio/estados.ts`; las
  transiciones viven en el backend.

### E01-T03 · Relaciones con sentido inverso deducido

- estado: pendiente
- depende: E01-T01
- spec: §12.5
- aceptacion: —
- flujos: —
- entrega: src/backend/dominio/relaciones.ts

Las 10 relaciones con nombre. Cada una se guarda una vez y el inverso se deduce ("aplica la regla"
↔ "es aplicada por").

Hecho cuando:

- Hay funciones para obtener relaciones salientes y entrantes de un elemento con su nombre correcto.
- No se puede registrar dos veces la misma relación.

### E01-T04 · Versiones de elemento y vigencia de reglas

- estado: pendiente
- depende: E01-T01
- spec: §10.6, §12.6
- aceptacion: —
- flujos: —
- entrega: src/backend/dominio/versiones.ts

Cada elemento tiene versión propia, "reemplaza / reemplazado por" y fechas. Las reglas tienen
vigencia desde/hasta y dos versiones de la misma regla no pueden estar vigentes en las mismas
fechas (regla de integridad 8). Consulta "qué regla aplicaba en la fecha X".

Hecho cuando:

- Detecta superposiciones y huecos de vigencia.
- Devuelve la versión vigente de una regla en cualquier fecha.

### E01-T05 · Usuario e interesados

- estado: pendiente
- depende: E01-T01
- spec: §3, §3.1
- aceptacion: —
- flujos: —
- entrega: src/shared/dominio/personas.ts

El usuario tiene todos los roles de §3 (ADR 0002). Los interesados (gerentes, áreas, expertos) son
datos: nombre, área, de qué reglas o ámbitos son dueños de negocio y qué aportaron.

Hecho cuando:

- Un dato traído de un interesado sin confirmar queda "por validar" con el nombre de ese
  interesado (R2).
- Dado un elemento, se sabe qué interesado es su dueño de negocio y a quién consultarlo.
