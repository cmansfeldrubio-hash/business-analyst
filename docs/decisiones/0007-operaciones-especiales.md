# 0007. Operaciones especiales: fusión, división, corrección, importación y borrado

- Estado: aceptada
- Fecha: 2026-12-16
- Decide: usuario (Camilo), en conversación
- Tarea: E02-T04
- Especificación: §12.4, §12.6, §12.7 (R-1, R-2, R-3, R-5), §22 (EX-2)
- Modifica: la tabla de §12.4 de la especificación (una fila nueva)

## Contexto

Con el guardián de E02-T02 solo salían enteras la división, la importación y el borrado de un
confirmado. La fusión y la corrección de identificador dejan obsoleto algo no confirmado, cosa que
§12.4 no preveía; `reemplaza` no servía para enlazar lo fusionado (un solo valor, mismo tipo, y
entre reglas une familias de vigencia); y el motivo de un rechazo se perdía.

## Decisión

1. **Nueva fila de §12.4:** supuesto o por validar → obsoleto, la provoca el usuario con su
   decisión explícita ("obsoletar", ver los ajustes), cuando se fusionó con otro o se corrigió su
   identificador.
   §12.4 de la especificación se actualiza en el mismo cambio.
2. **"Borrar" (EX-2):** un no confirmado pasa a rechazado con motivo, con la decisión "rechazar"
   del usuario. Un confirmado pasa a obsoleto con una SC de eliminación (`tipoCambio:
'eliminacion'`) aprobada y aplicada.
3. **`sustituidoPor`:** atributo común nuevo en lo que queda obsoleto por una fusión o una
   corrección. Solo un obsoleto lo lleva, nunca apunta a sí mismo, y su destino existe (§12.6-3).
   No une familias de reglas.
4. **`motivoEstado`:** atributo común nuevo con el motivo del paso a rechazado u obsoleto. Lo pone
   el guardián desde el motivo de la propuesta; es obligatorio al rechazar.
5. **Aprobaciones:** la fusión y la corrección de identificador exigen la aprobación del usuario
   (o una SC aprobada si tocan un confirmado). La división no: solo crea elementos nuevos que
   refinan al original, y se muestra en el turno.
6. **Corrección de identificador en un paso:** una propuesta propia, `elemento-corregir-id`, que
   transmite el orquestador. El guardián copia el contenido a un elemento nuevo con el
   identificador correcto (el siguiente libre o uno propuesto que nunca se usó) y deja el anterior
   obsoleto y sustituido por él, en una sola entrada. No se copian la certeza ni `reemplaza`: el
   correcto vuelve a por validar (o queda supuesto) y el usuario lo confirma.
7. **División:** el original queda como está. Las partes reciben el siguiente número libre de su
   tipo, no "21.1", y refinan al original.
8. **Importación:** el identificador de la otra herramienta queda como etiqueta
   `id-original:<id>`. Todo entra por validar, aunque allá estuviera aprobado. Lo obligatorio que
   falte (por ejemplo, el objetivo de un requisito) no se inventa: la importación no se arma y dice
   qué falta.
9. **Lo que apuntaba al obsoleto** no se redirige en el mismo lote: se devuelve como pendiente
   para corregirlo después (por el entrevistador o con una SC, según corresponda).

### Ajustes tras la revisión independiente

- **Decisión propia "obsoletar"** en la aprobación del usuario. Aprobar (confirmar) no sirve para
  dejar obsoleto, y un no confirmado queda obsoleto solo si lo sustituye otro (`sustituidoPor`);
  para descartarlo, se rechaza con motivo.
- **El destino también lo decide el usuario:** con "obsoletar", la aprobación dice en qué elemento
  se fusiona (`sustituidoPor`) o cómo se corrige (`corregidoComo`: el identificador elegido o el
  tipo), y el guardián exige que la propuesta coincida. Lo que sustituye a otro no puede estar
  obsoleto ni rechazado.
- **La importación** quita lo que asigna el guardián o el ciclo de vida (id, fechas, confirmación,
  `motivoEstado`, `sustituidoPor`…). Cada referencia cita a otro importado por su clave o a un
  elemento de aquí que indicó el usuario (`locales`); si no, la importación no se arma y dice
  cuáles faltan. No importa solicitudes de cambio ni hallazgos, que tienen su propio rol.
- **Sin motivo no se arma** una fusión, una corrección ni un borrado (EX-2).
- **Una decisión de corregir** (`corregidoComo`) solo sirve para una corrección de identificador,
  no para un cambio que fusione.
- **La corrección de identificador no cambia contenido:** sus ajustes se limitan a los atributos
  propios que cambian con el tipo, y no crea una SC ni un hallazgo.
- **La SC tiene que ser la que corresponde:** el borrado y la fusión de un confirmado exigen una SC
  aprobada de tipo `eliminacion`; la corrección, de tipo `aclaracion`. Que lo aplicado coincida con
  el "después" de la SC lo verifica E09-T04.
- **Los rechazados de antes** sin `motivoEstado` ya no validan. No hay datos reales todavía.

### Detalle no visible

- El orquestador puede pasar una SC aprobada a aplicada (además del analista de impacto), para que
  la fusión, la corrección o el borrado de un confirmado vayan en un solo lote con la SC.
- `operaciones.ts` son funciones puras que arman los lotes; no aplican ni crean la aprobación.

## Consecuencias

- `estados.ts` tiene 9 transiciones. `elementos.ts` suma `sustituidoPor` y `motivoEstado`.
- El guardián admite `elemento-corregir-id` y guarda el motivo en el elemento.
- E03 (orquestador) y E10 (aprobaciones) usan los lotes preparados; E12 detecta duplicados y
  elementos compuestos, que disparan R-1 y R-2.
