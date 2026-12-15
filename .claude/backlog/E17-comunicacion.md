# E17 · Comunicación y seguimiento

Cada persona recibe solo lo que le toca, con una acción clara, por los canales que autorizó el
dueño (§19).

### E17-T01 · Comunicaciones por destinatario

- estado: pendiente
- depende: E10-T03, E00-T02
- spec: §19.1, §19.3, §19.4
- aceptacion: —
- flujos: CO-1, CO-2, CO-3, CO-4
- entrega: src/backend/comunicacion/

Mensajes de los momentos de §19.1 (pregunta abierta, aprobación, vencimiento, cambio aplicado por
público, cierre de versión, conflicto). Un mensaje, una acción; recordatorios agrupados por persona
y día; respeto de la confidencialidad; solo canales autorizados; todo queda registrado. El envío
real sigue lo decidido en el ADR 0002.

Hecho cuando:

- Una persona nunca recibe dos mensajes del mismo tema el mismo día.
- Hay un test por cada flujo CO.

### E17-T02 · Agenda de validación

- estado: pendiente
- depende: E17-T01, E15-T03
- spec: §19.2, §16.6
- aceptacion: —
- flujos: —
- entrega: src/backend/vistas/agenda.ts

Pendientes agrupados por persona, ordenados: vencido, luego lo que bloquea y luego lo demás. Se
genera antes de cada reunión o cuando la pide el dueño.

Hecho cuando:

- La agenda del ejemplo de §16.6 se reproduce con un repositorio de prueba.
