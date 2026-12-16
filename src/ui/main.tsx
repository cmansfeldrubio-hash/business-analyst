/**
 * UI del agente con los componentes de la suite (`@suite/ui-kit`). Se conecta con el dashboard
 * con `connectAgentUi`; si se abre fuera de la suite, muestra el error.
 */
import './styles.css';

import { connectAgentUi } from '@suite/agent-runtime';
import { followSystemTheme } from '@suite/ui-kit';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App, SinConexion } from './App.js';

const container = document.getElementById('root');
if (container === null) throw new Error('Falta #root en index.html');

followSystemTheme(document.documentElement, window.matchMedia('(prefers-color-scheme: dark)'));
const root = createRoot(container);

try {
  const host = await connectAgentUi<'llm' | 'storage'>();
  root.render(
    <StrictMode>
      <App host={host} />
    </StrictMode>,
  );
} catch (error: unknown) {
  root.render(
    <SinConexion
      mensaje={error instanceof Error ? error.message : 'No se pudo conectar con la suite.'}
    />,
  );
}
