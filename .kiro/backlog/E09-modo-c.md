# E09 · Modo C: solicitudes de cambio

Cambios sobre la línea base: se reciben, se analizan, se proponen y solo se aplica lo que la
autoridad aprueba (§10).

### E09-T01 · Solicitud de cambio y su ciclo de vida

- estado: pendiente
- depende: E02-T05, E10-T01
- spec: §10.1, §10.4, §26.2
- aceptacion: —
- flujos: —
- entrega: src/backend/cambios/solicitud.ts

Recepción y precisión (qué cambia hoy y propuesto, por qué, vigencia, casos en curso, solicitante y
interesado que lo origina, como dato), los campos de §26.2 y los estados recibida → analizada → propuesta → aprobada /
aprobada parcialmente / rechazada → aplicada → comunicada (o revertida). "Comunicada" = el usuario marcó entregado el
registro de cambios; el agente no envía nada (ADR 0002). Completa el tipo SC de `shared/dominio/elementos.ts`
(E01-T01): impacto con criterios, diagramas y prototipos, e información, reportes y conexiones; decisiones pendientes con
sus opciones estructuradas (sin elegir ninguna, §2). Versiones de regla (E01-T04): un cambio con fecha de corte crea
una regla nueva que "reemplaza" a la anterior, y se crea al aplicar la solicitud, en la misma operación que cierra la
vigencia de la anterior. Así una propuesta por validar no choca con la regla 8. Una aclaración es una nueva versión
propia, con el mismo id.
El guardián (E02-T02, ADR 0005) ya exige lo mínimo de la regla 5: pasar una SC a aprobada, aprobada
en parte o rechazada necesita la aprobación del usuario; a aplicada, que esté aprobada; y un
confirmado cambia solo si su `modificadoPor` es una SC que pasa a aplicada en el mismo lote y lo lista
en `afectados`. Esta tarea completa el resto del ciclo (comunicada, revertida, aplicación parcial).
El registro de actividad (E02-T03, ADR 0006) pone en `motivo.solicitudes` las SC que pasan a
aprobada, aprobada en parte, rechazada o aplicada. Al agregar comunicada y revertida, sumarlas a
`SC_MOTIVO` en `actividad.ts` y al ADR, para que el registro diga por qué SC se revirtió algo (§5.5).

Hecho cuando:

- Una transición no permitida se rechaza.

### E09-T02 · Detección de conflictos

- estado: pendiente
- depende: E09-T01
- spec: §10.1
- aceptacion: C2
- flujos: C-2, C-3
- entrega: src/backend/cambios/conflictos.ts

Contra reglas vigentes (contradicción o duplicidad) y contra otras solicitudes pendientes. Las
opciones de resolución se presentan; el agente no elige.

Hecho cuando:

- Un cambio en conflicto con otra regla muestra opciones y no elige (C2, C-2).
- Dos solicitudes contradictorias se presentan juntas con orden o fusión propuestos (C-3).

### E09-T03 · Análisis e informe de impacto

- estado: pendiente
- depende: E09-T02
- spec: §10.2, §10.3, §10.5
- aceptacion: C1
- flujos: C-1, C-10
- entrega: src/backend/roles/analista-impacto.ts

Tipo de cambio, impacto directo e indirecto, criterios que dejan de valer, diagramas y prototipos,
información, reportes, conexiones y transición. Nivel bajo, medio o alto según §10.3, con el costo
según la etapa.

Hecho cuando:

- Una regla usada por 3 requisitos lista los 3, sus criterios y los diagramas afectados (C1).
- Lo no registrado se documenta antes con un B acotado (C-1); un cambio de alcance mayor se señala (C-10).

### E09-T04 · Aprobación y aplicación

- estado: pendiente
- depende: E09-T03, E10-T02
- spec: §10.1
- aceptacion: C3, C4
- flujos: C-5, C-6, C-9
- entrega: src/backend/cambios/aplicacion.ts

El guardián aplica solo lo aprobado, crea versiones nuevas y deja obsoletas las anteriores. Luego
se regeneran artefactos y vistas (incluidos los registros de cambios por público) y se revisa la
calidad.
Hoy el guardián solo comprueba que la SC esté aprobada, se aplique en el mismo lote y liste al
elemento; `operaciones.ts` exige además el `tipoCambio` (ADR 0007). Esta tarea hace que el guardián
verifique que lo aplicado coincide con el "después" de la SC.

Hecho cuando:

- Una aprobación parcial aplica solo esa parte y deja el resto pendiente (C3, C-5).
- Tras aplicar, la versión anterior está obsoleta y consultable, con quién aprobó (C4).
- El rechazo no cambia la línea base (C-6); la reversión es otra SC (C-9).

### E09-T05 · Cambios especiales

- estado: pendiente
- depende: E09-T04
- spec: §10.6, §10.7
- aceptacion: —
- flujos: C-7, C-8, C-11, C-12, C-13, EX-10
- entrega: src/backend/cambios/

Urgentes (impacto reducido a lo crítico, marcados para revisión completa posterior, nunca sin
aprobación del usuario; sin plazos ni recordatorios, ADR 0002), retroactivos, aclaraciones como versión de corrección, parámetro que cambia por
tercera vez, cambios implícitos en la conversación y cambios de normativa externa (EX-10: SC urgente y
registro de cambios para las áreas afectadas, que el usuario entrega).

Hecho cuando:

- Hay un test etiquetado por cada flujo listado.
- Agrupar cambios pendientes en una misma versión revisa los conflictos entre ellos.
