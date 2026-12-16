# E10 · Aprobaciones

Toda confirmación y todo cambio sobre algo confirmado requiere la aprobación explícita del usuario,
que es la única autoridad (§5.4, §18, ADR 0002).

### E10-T01 · Usuario único e interesados

- estado: pendiente
- depende: E01-T05, E02-T01
- spec: §18.1, §3.1
- aceptacion: —
- flujos: —
- entrega: src/backend/aprobaciones/autoridad.ts

Todo lo que §18.1 asigna a una autoridad, al dueño del documento o a los aprobadores lo aprueba el
usuario. Los interesados se registran como dueños de negocio de reglas o ámbitos y como a quién
consultar, sin poder de aprobación.

Hecho cuando:

- Cada tipo de aprobación de §18.1 resuelve al usuario.
- Un dato atribuido a un interesado queda por validar hasta que el usuario lo confirme.
- Antes de confirmar un elemento cuyo `duenoDeNegocio` (E01-T05) es `ninguna` o `conflicto`, el
  agente se lo muestra al usuario y le pregunta quién es el dueño (§3.1-3); no bloquea la
  confirmación.

### E10-T02 · Puertas de aprobación y validez

- estado: pendiente
- depende: E10-T01, E03-T04
- spec: §5.4, §18.2, §18.3, §18.5
- aceptacion: —
- flujos: AP-5, EX-1
- entrega: src/backend/aprobaciones/puertas.ts

Las seis puertas de §5.4 detienen el proceso. Cada solicitud muestra qué se aprueba, el antes y el
después, el impacto y las opciones. La aprobación solo nace de una acción tipada de la UI que trae
la versión de los elementos. Se registra con fecha y versión, y si los elementos cambiaron antes de
aprobar, se vuelve a pedir. Respuestas: aprobar, aprobar con observaciones, aprobar una parte o
rechazar con motivo.

Hecho cuando:

- Un "ok" en el chat, sin la acción de aprobar, no confirma nada.
- Una aprobación sobre una versión vieja se rechaza y se vuelve a pedir.
- Las condiciones de una aprobación quedan como elementos por validar u observaciones (AP-5).
- Pedir "confirma esto sin revisarlo" explica la regla y ofrece la puerta de aprobación (EX-1).
