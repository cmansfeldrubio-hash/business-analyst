# E12 · Control de calidad

Revisión independiente del repositorio y de todo lo generado, con hallazgos registrados como
elementos (§15).

### E12-T01 · Chequeos deterministas

- estado: pendiente
- depende: E02-T05, E01-T04
- spec: §15.1
- aceptacion: —
- flujos: R-4
- entrega: src/backend/calidad/chequeos.ts

Los chequeos que no requieren criterio: conflictos registrados, confirmación sin aprobación del usuario,
vigencias inconsistentes, verificabilidad (sin CA, RNF sin métrica), huérfanos, preguntas con fecha informativa vencida,
cobertura de la estructura, diagramas faltantes o desactualizados, prototipos sin trazabilidad y
combinaciones sin resultado. Cada hallazgo con la severidad de la tabla.

Hecho cuando:

- Hay un test por chequeo con un repositorio mínimo que lo dispara y otro que no.
- Un requisito que pierde su objetivo produce un hallazgo y una pregunta abierta (R-4).

### E12-T02 · Chequeos con criterio (modelo)

- estado: pendiente
- depende: E12-T01, E03-T03
- spec: §15.1, §25
- aceptacion: Q1
- flujos: —
- entrega: src/backend/calidad/revisor.ts

Ambigüedad, reglas incrustadas, excepciones faltantes, atomicidad, duplicados, diseño infiltrado,
lenguaje frente al glosario y prototipo contradictorio. El revisor solo ve resultado y repositorio
(§5.3) y propone una redacción para cada hallazgo.

Hecho cuando:

- Un requisito con "rápido" produce un hallazgo de ambigüedad con propuesta de redacción (Q1).

### E12-T03 · Ciclo de corrección y tratamiento

- estado: pendiente
- depende: E12-T02
- spec: §15.2, §15.3, §26.3, §5.3
- aceptacion: Q2
- flujos: QA-1, QA-2, QA-3, QA-4
- entrega: src/backend/calidad/ciclo.ts

El orquestador asigna cada hallazgo al rol responsable o a la persona que decide; el revisor vuelve
a revisar, como máximo 3 ciclos. Los críticos abiertos no bloquean el cierre: aparecen al inicio de
cada vista y en el informe de conflictos.

Hecho cuando:

- Un crítico abierto no impide cerrar la versión y aparece al inicio de las vistas (Q2, QA-1).
- Hay tests para descarte con motivo (QA-2), sin responsable (QA-3) y hallazgo derivado (QA-4).
