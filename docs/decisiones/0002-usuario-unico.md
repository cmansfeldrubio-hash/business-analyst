# 0002. Un solo usuario: quien desarrolla el informe

- Estado: aceptada
- Fecha: 2026-12-15
- Decide: dueño del repositorio (Camilo), en conversación
- Tarea: E00-T01
- Especificación: §3, §5.4, §18, §19, §20, §21

## Contexto

La especificación describe un agente que trabaja con varias personas: informantes, autoridades,
validadores, lectores y un dueño del documento (§3). Pide aprobaciones a cada autoridad, delega,
manda recordatorios y escala lo vencido (§18.4), comunica a cada público (§19) y filtra lo que ve
cada persona (§20.3, §21).

El agente corre en el dashboard local de la suite. No está en línea, no identifica usuarios y no
envía mensajes. **Lo usa una sola persona: quien desarrolla el informe de requerimientos.**

## Opciones

1. **Implementar la especificación multipersona tal cual.** Exige identidad, verificación de quién
   aprueba (PIN o similar), canales de envío y tareas en segundo plano. Nada de eso existe en el
   host y no aporta nada si hay una sola persona.
2. **Usuario único (elegida).** El usuario tiene todos los roles de §3. Las demás personas
   (gerentes, áreas, expertos) son **interesados**: datos del informe, no usuarios del agente.

## Decisión

### Regla de lectura de la especificación

Donde la especificación dice **autoridad**, **dueño del documento**, **aprobador** o **validador**
como alguien que decide en el agente, se lee **el usuario**. Cuando "autoridad" nombra a quien debe
validar un dato o es dueño de negocio de una regla, se lee **el interesado**. Así:

- "Pedir la decisión o la aprobación a la autoridad" significa presentársela al usuario en una
  puerta de aprobación.
- "Escalar al dueño del documento" significa informarle al usuario.

Los **interesados** se registran como dato:

- quién aportó una información (fuente);
- de quién es una regla o un ámbito (dueño de negocio);
- a quién hay que consultar algo.

Un dato que el usuario trae de un interesado sin confirmar queda **por validar**, con el nombre de
ese interesado (R2, AR-4, SE-4). El usuario lo confirma cuando lo haya validado fuera del agente.

### Lo que se mantiene

- **"El modelo propone, la persona aprueba"** (§2.3) y las seis puertas de §5.4. Nada queda
  confirmado sin una acción explícita del usuario en la UI: un mensaje tipado con la versión de los
  elementos, nunca texto libre (§18.3).
- Las aprobaciones parciales y con condiciones (C3, AP-5).
- El registro inmutable de cada cambio, ahora con "aprobado por el usuario".
- La agenda de validación (§19.2). Agrupa los pendientes por interesado a consultar, para que el
  usuario lleve las preguntas a sus reuniones.
- Los niveles de confidencialidad (§21). Deciden qué entra en cada vista, sobre todo en la versión
  para externos (G6). No hay visibilidad por persona.
- Los registros de cambios por público (construcción, pruebas, negocio). Son vistas que el usuario
  entrega por su cuenta.

### Lo que queda fuera del alcance

Queda en `.claude/backlog/exclusiones.md`, que `backlog.mjs validar` reconoce como cubierto por
esta decisión:

- Identidad, autoridad por persona y delegaciones (AP-1 a AP-4, C-4, C-15, AR-10).
- Plazos, recordatorios y escalamiento (§18.4, C-14, C5), incluido el plazo de 1 día hábil y el
  recordatorio a las 4 horas de los cambios urgentes (C-7 se mantiene sin ellos). Las preguntas pueden tener una fecha
  informativa que el usuario fija, pero sin avisos.
- Comunicaciones a destinatarios (§19.1, §19.3, §19.4, CO-1 a CO-4), incluido el envío del
  entregable a los lectores (§16.8-7).
- Varios participantes (§20.3, SE-2, EX-6) y acceso según la persona (CF-1).

### Parámetros de §26.7

| Fila de §26.7                                  | Lectura                                                                   |
| ---------------------------------------------- | ------------------------------------------------------------------------- |
| Quiénes conversan con el agente                | Solo el usuario                                                           |
| Envío de comunicaciones                        | No se envía nada; los registros de cambios son vistas                     |
| Plazo de respuesta, recordatorio, escalamiento | No aplican                                                                |
| Cambios urgentes                               | Impacto reducido y revisión completa posterior, sin plazo ni recordatorio |
| Entregable final "a pedido del dueño"          | A pedido del usuario                                                      |

El resto de los parámetros sigue vigente.

## Consecuencias

- Se resuelve el hallazgo de identidad de la revisión del ADR 0001: no hay a quién suplantar.
- E01-T05 modela usuario e interesados. E10-T01 queda como "Usuario único e interesados". E10-T03 y
  E17-T01 se eliminan. E00-T04 queda solo como reloj inyectable, sin calendario de días hábiles.
- El ADR 0003 (límites de plataforma) ya no decide canales de comunicación.
- La especificación no se modifica: esta decisión dice cómo se lee. Si el agente vuelve a ser
  multipersona, basta con revertir las exclusiones y restaurar las tareas.
