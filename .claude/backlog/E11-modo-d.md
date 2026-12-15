# E11 · Modo D: revisión de un documento

Evaluar un documento escrito, entregar el informe de hallazgos y, si se decide, incorporarlo al
repositorio (§11).

### E11-T01 · Separación en elementos e informe de hallazgos

- estado: pendiente
- depende: E07-T02, E12-T03
- spec: §11.1, §11.2, §26.6
- aceptacion: —
- flujos: D-1, D-2, D-5, D-6, D-8
- entrega: src/backend/modos/d/revision.ts

Confirmar versión y aprobador, dividir en elementos respetando la numeración existente, aplicar
todos los chequeos de §15 más la cobertura de la estructura (§16) e informar: resumen por
severidad y tipo, cobertura, hallazgos con ubicación y propuesta, preguntas sin respuesta y
artefactos que el perfil exige.

Hecho cuando:

- Un documento sin estructura recibe una propuesta de estructura con dónde quedó cada parte (D-1).
- Requisitos, reglas y diseño mezclados se separan con confirmación (D-2).
- D-5, D-6 y D-8 tienen su test.

### E11-T02 · Incorporación y corrección

- estado: pendiente
- depende: E11-T01, E09-T04
- spec: §11.3
- aceptacion: —
- flujos: D-3, D-4, D-7
- entrega: src/backend/modos/d/incorporacion.ts

Solo lo que tiene aprobación demostrable entra confirmado a la línea base; el resto queda por
validar y en el informe de conflictos. Las correcciones aceptadas van por modo C agrupadas por
tema.

Hecho cuando:

- Un documento que no coincide con la realidad sugiere el modo B (D-3).
- Aplicar correcciones crea una SC por grupo (D-4); un hallazgo descartado no vuelve (D-7).
