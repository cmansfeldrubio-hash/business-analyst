---
inclusion: always
---

# Notas de trabajo

Lo que se aprendió trabajando en el repo y no está en otro archivo. Complementa `proyecto.md`.

## Seguridad

- **No leer** archivos `*.pem`, `.env` ni `.env.*` (en `.claude/settings.json` era una prohibición
  del agente). La clave privada de firma nunca entra al repo ni se imprime; el token del SDK va en
  `NODE_AUTH_TOKEN` y los secretos de CI los configura el usuario, nunca se pegan en el chat.
- El repositorio es **público**. Fuera del cierre de una tarea, commit y push solo cuando el usuario
  lo pide.

## Un PR por tarea completa

Cada tarea del backlog que queda `hecha` se entrega en su propio PR (lo pidió el usuario):

- Rama `<tema>-<id>` en minúsculas (por ejemplo `personas-e01-t05`), creada desde `main` al día. Si
  el PR de la tarea anterior todavía no está mergeado y la nueva depende de él, la rama sale de la
  rama anterior y el PR lo dice.
- Un commit con los archivos de la tarea, incluidas las notas que dejó en otras tareas del backlog.
  Mensaje en español: `Título de la tarea (ID)`. Antes de hacerlo, `git status` para no incluir
  cambios ajenos ni archivos `.env` o `*.pem`.
- `git push -u origin <rama>` y `gh pr create --base main`. El cuerpo dice qué se construyó, qué
  tests lo cubren, las decisiones tomadas y las notas agregadas a otras tareas.
- El PR **no se mergea**: lo revisa y lo mergea el usuario. Se le pasa el enlace.
- La tarea siguiente empieza en una rama nueva, nunca encima de `main` con cambios sin commitear.

## Comandos que se corren sin preguntar

`pnpm check`, `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm arch:check`, `pnpm format`,
`pnpm format:check`, `pnpm build`, `pnpm exec vitest …` y `node .kiro/scripts/backlog.mjs …`.

## Pendientes que decide el usuario

- **Plantilla Word de la organización (ADR 0003).** Decisión tomada sin confirmar: la plantilla
  aporta estilos, encabezado, pie y numeración; si no tiene un lugar para el informe de conflictos,
  este va como primer anexo. Confirmarlo antes de E16.
- **Logo:** revisar que se lea bien a 16 y 32 px.
- **Prueba manual en la suite** de descarga de archivos (Blob), impresión y canvas: está en
  E21-T01, con sus alternativas si el host no lo permite.

## Trampas conocidas

- **`@ts-expect-error` en objetos de varias líneas:** después de Prettier, `tsc` reporta el error en
  la propiedad que falla, no en el `const`. El comentario va justo encima de esa propiedad; si no,
  falla como "directiva sin usar".
- **Editar archivos con scripts de Node:** no usar `String.prototype.replace` con un texto de
  reemplazo que contenga `$'`, `$&` o `` $` `` (por ejemplo, la regex `tsx?$'`): se interpretan como
  patrones e insertan el resto del archivo. Así se corrompió `.dependency-cruiser.cjs` dos veces.
  Usar `split(a).join(b)` o una edición directa.
- **Editar archivos con PowerShell:** no usar `$t.Split('texto') -join …`. En Windows PowerShell,
  `String.Split` con un texto lo toma como lista de caracteres y corta en cada uno, así que el
  archivo crece y queda destrozado (pasó con el backlog y con `almacen.ts`). Tampoco pasar
  here-strings con tildes: la consola los lee con otra codificación. Editar con la herramienta de
  reemplazo del IDE.
- **`src/backend/lint.test.ts`** crea carpetas temporales `src/{ui,shared,backend}/__prueba_lint_<pid>__/`
  y las borra al terminar (están en `.gitignore`). Si una ejecución se corta, quedan y hay que
  borrarlas a mano, porque `tsc` y ESLint las verían.
- **dependency-cruiser:** el ejecutable es `node_modules/dependency-cruiser/bin/dependency-cruiser.mjs`.
- **Hook de formato:** cada archivo que se guarda pasa por Prettier. Después de guardar, el texto
  puede haber cambiado de forma (saltos de línea): volver a leerlo antes de editarlo por texto exacto.

## Flujo de cada tarea

- El revisor de cumplimiento recibe **solo** el ID de la tarea y la lista de archivos, nunca el
  razonamiento de quien la implementó. Máximo 3 ciclos de corrección.
- Los hallazgos que corresponden a otra tarea no se resuelven aquí: se anotan en esa tarea del
  backlog (así se hizo con E02-T02 y E09-T01).
- Las interpretaciones de la especificación se dejan en un comentario del código y, si afectan a
  otras tareas, también en el backlog o en un ADR.
