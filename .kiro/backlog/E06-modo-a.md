# E06 · Modo A: desde cero

Entrevista de descubrimiento por capas que lleva una idea difusa a requisitos verificables (§8).

### E06-T01 · Mapa de cobertura y profundidad por uso

- estado: pendiente
- depende: E05-T03
- spec: §8.1, §8.3, §8.4
- aceptacion: —
- flujos: A-2
- entrega: src/backend/modos/a/cobertura.ts

Estado de cada capa 0–9 (vacía, parcial, suficiente). Cada dato se registra en su capa aunque
llegue fuera de orden. La siguiente pregunta apunta al vacío más importante para el uso de la ficha
(presupuesto: capas 1–4; construcción: 1–9; licitación: 1–9 con más rigor).

Hecho cuando:

- La elección del siguiente vacío es determinista dado el mapa y el uso.
- Un salto de capa se registra en su capa y se vuelve al vacío más importante (A-2).

### E06-T02 · Entrevistador y banco de preguntas

- estado: pendiente
- depende: E06-T01
- spec: §26.5, §26.6, §8.6
- aceptacion: —
- flujos: A-3, A-12
- entrega: src/backend/roles/entrevistador.ts

Preguntas base y de seguimiento por capa, técnicas de §8.1 (ejemplo concreto, "¿por qué?",
camino normal y luego excepciones, rangos para no funcionales, Dado/Cuando/Entonces, MoSCoW).

Hecho cuando:

- Muchos "no sé" producen supuestos razonables, preguntas abiertas y a quién preguntar (A-3).
- Sin métricas de éxito, propone métricas como supuestos para que el usuario los valide (A-12).

### E06-T03 · Palabras gatillo y reglas candidatas

- estado: pendiente
- depende: E06-T02
- spec: §26.4
- aceptacion: R3
- flujos: —
- entrega: src/backend/modos/a/gatillos.ts

Detección de las expresiones de §26.4 en lo que dice el usuario; cada una crea una regla candidata
separada del requisito, con sus parámetros, que se confirma con el usuario.

Hecho cuando:

- "Solo si el monto supera 100.000" crea una RN con parámetro 100.000 y la confirma (R3).
- El requisito relacionado referencia la regla; no la copia.

### E06-T04 · Ideas, "no sé", alcance y objetivos

- estado: pendiente
- depende: E06-T02
- spec: §8.7
- aceptacion: R1, R2, R4
- flujos: A-1, A-5, A-9, A-11
- entrega: src/backend/modos/a/

Soluciones registradas como idea (no requisito) volviendo al problema; "no sé" como pregunta
abierta con responsable sugerido; datos de interesados sin confirmar quedan por validar; control de crecimiento del
alcance; requisitos sin objetivo; pantallas en proyectos sin interfaz.
Para R2 se usa `aporteDeInteresado(informante, autoridad)` de `shared/dominio/personas.ts`
(E01-T05): la autoridad conocida queda como `responsable` y, si el elemento es una RN, también como
`autoridad`, para que `duenoDeNegocio` la vea. Si no se conoce, se le pregunta al usuario (§3.1-3).

Hecho cuando:

- "Necesitamos una app" queda como idea y se pregunta por el problema (R1, A-1).
- Una regla aportada por un informante queda por validar con el interesado que debe confirmarla (R2).
- "No sé" crea una PA con responsable sugerido y el trabajo sigue (R4).

### E06-T05 · Versiones del descubrimiento

- estado: pendiente
- depende: E06-T01
- spec: §8.5
- aceptacion: —
- flujos: A-8, A-10
- entrega: src/backend/modos/a/hitos.ts

Hitos 0.1 (capas 1–3), 0.5 (capas 4–5) y 1.0 (capas exigidas por el uso, con aprobación).

Hecho cuando:

- "Quiero el documento ya" genera la 0.1 con todo lo inferido como supuesto y las preguntas críticas (A-8).
- Pausa o cancelación congela la versión y genera una vista de estado final (A-10).

### E06-T06 · Artefactos durante el descubrimiento y desvíos

- estado: pendiente
- depende: E06-T04, E13-T02
- spec: §8.2, §8.7
- aceptacion: —
- flujos: A-4, A-6, A-7
- entrega: src/backend/modos/a/

Al completar las capas 2, 4, 5, 6 y 8 se piden al modelador los artefactos del perfil y se muestran
para validar en el mismo turno. Opiniones contradictorias se registran como conflicto; algo
existente pausa A (TR-5); una contradicción con lo confirmado pasa a modo C.

Hecho cuando:

- Completar la capa 2 genera el diagrama de contexto en ese turno.
- A-4, A-6 y A-7 tienen su test.
