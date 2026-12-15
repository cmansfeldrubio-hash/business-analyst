# Soher Analyst

Agente de la Suite de Agentes, creado con `create-suite-agent`. Este README es la guía paso a paso
para desarrollarlo, probarlo en el dashboard y publicarlo.

## Qué hay en el repo

| Ruta                      | Qué es                                                           |
| ------------------------- | ---------------------------------------------------------------- |
| `manifest.json`           | Id, nombre, versión, capacidades y métricas del agente           |
| `src/backend/`            | Lógica del agente: corre en su propio proceso, con `context`     |
| `src/ui/`                 | Pantalla del agente (React y los componentes de `@suite/ui-kit`) |
| `src/shared/protocol.ts`  | Mensajes entre la UI y el backend                                |
| `.dependency-cruiser.cjs` | Reglas de dependencia: solo el SDK; backend y UI no se importan  |
| `.github/workflows/`      | CI (`check`) y release (al crear un tag `vX.Y.Z`)                |

El agente solo usa el SDK de la suite: `@suite/contract` (tipos y manifiesto),
`@suite/agent-runtime` (`defineAgent`, `connectAgentUi`) y `@suite/ui-kit` (componentes). La
referencia del SDK está en `docs/referencia/` del repo de la suite.

## 1. Preparar el equipo

1. Node 24 y pnpm 12 (`corepack enable`).
2. **Token para el SDK.** El SDK está en GitHub Packages, que pide un token aunque el paquete sea
   público. Crea un token de GitHub (classic) con el permiso `read:packages` y guárdalo en la
   variable de entorno `NODE_AUTH_TOKEN` (en PowerShell:
   `[Environment]::SetEnvironmentVariable('NODE_AUTH_TOKEN', '<token>', 'User')`).
3. Agrega esta línea a tu `.npmrc` **de usuario** (`~/.npmrc`, en Windows
   `%USERPROFILE%\.npmrc`), una sola vez para todos tus agentes:

   ```
   //npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
   ```

   El `.npmrc` del repo solo dice dónde está el SDK: pnpm ignora los tokens en archivos del repo,
   para que un repo ajeno no pueda mandar tus credenciales a otro registro. **Nunca** escribas el
   token en un archivo del repo.

4. `pnpm install`. Commitea el `pnpm-lock.yaml` que se crea.

## 2. Desarrollar

- `pnpm check`: typecheck, lint, tests y reglas de dependencia. Tiene que estar en verde antes de
  cada commit.
- `pnpm format`: formatea con Prettier.
- Cambia el comportamiento en `src/backend/asistente.ts` (con sus tests) y la pantalla en
  `src/ui/App.tsx`. Si UI y backend necesitan otro mensaje, agrégalo en `src/shared/protocol.ts`.
- **Capacidades.** `manifest.json` declara lo que el agente puede usar (`llm`, `storage`,
  `core:read`, …). Al agregar una, súmala también en `defineAgent<'llm' | 'storage'>` y en
  `connectAgentUi<…>`: sin la capacidad, el servicio no existe ni en los tipos. El usuario la
  aprueba al instalar el agente.
- **Base de datos propia.** Agrega la capacidad `storage` y en el manifiesto
  `"storage": { "migrations": "migrations" }`, con archivos `migrations/0001_<nombre>.sql`.

## 3. Probarlo en el dashboard

`pnpm dev` compila el agente en `.suite-dev/` en modo watch y lo abre en el dashboard local, sin
instalarlo. Necesita una copia del monorepo de la suite:

1. Define `SUITE_DASHBOARD_DIR` con la ruta del monorepo (una vez).
2. `pnpm dev`. El agente aparece en el dashboard como “en desarrollo”.
3. Tras cada cambio, Vite recompila solo; cierra y vuelve a abrir el agente para verlo. Si cambias
   `manifest.json`, reinicia `pnpm dev`.

Sin `SUITE_DASHBOARD_DIR`, `pnpm dev` solo compila e indica cómo abrir el dashboard a mano: con la
variable `SUITE_DEV_AGENTS` apuntando a `.suite-dev` de este repo. Solo el dashboard sin empaquetar
lee esa variable; la app instalada carga únicamente agentes importados y firmados.

## 4. Empaquetar y firmar

El dashboard solo instala paquetes `.suiteagent` firmados con una clave en la que confía.

1. La clave privada vive **fuera del repo** (por ejemplo en `~/.suite-agentes/`). Si aún no la
   tienes: `pnpm exec suite-agent clave <ruta fuera del repo>.pem`. Pon la clave pública que
   imprime en `TRUSTED_AGENT_KEYS` del dashboard.
2. `pnpm pack:agent --clave <ruta>.pem` (o con la ruta en la variable `SUITE_AGENT_SIGNING_KEY`):
   compila, empaqueta y firma en `out/<id>-<versión>.suiteagent`.
3. Instálalo desde la pantalla **Agentes** del dashboard (botón o arrastrando el archivo).

## 5. Publicar una versión

1. Una vez por repo, en GitHub → Settings → Secrets and variables → Actions:
   - `SUITE_AGENT_SIGNING_KEY_PEM`: el contenido del `.pem` de la clave privada. Mejor como
     secreto del environment `release` (Settings → Environments), con revisores obligatorios.
   - `SUITE_PACKAGES_TOKEN`: un token con `read:packages`, si el `GITHUB_TOKEN` de Actions no
     puede leer el SDK (pasa cuando el paquete no le dio acceso a este repo).
2. Sube `version` en `manifest.json` (y en `package.json`), commitea y mergea a `main`.
3. Crea y sube el tag: `git tag v0.2.0` y `git push origin v0.2.0`.
4. El workflow **Release** corre `pnpm check`, comprueba que el tag sea la versión del manifiesto,
   firma el paquete y lo adjunta a la release `v0.2.0`.

## Reglas del contrato

El manifiesto declara `contractVersion`. El dashboard acepta agentes de su misma versión mayor:
un agente para `1.x` funciona con cualquier dashboard `1.x`. Si la suite publica un contrato `2.0`,
hay que actualizar el SDK y adaptar el agente.
