import type { AgentUiContext } from '@suite/agent-runtime';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Textarea,
} from '@suite/ui-kit';
import { useEffect, useState, type SubmitEvent } from 'react';

import { MAX_CARACTERES, esParaUi, type ParaBackend } from '../shared/protocol.js';
import { Inicio } from './inicio/Inicio.js';
import { Logo } from './Logo.js';

/** Abre en la pantalla de inicio; "Empezar un proyecto" lleva al espacio de trabajo. */
export function App(props: { readonly host: AgentUiContext<'llm' | 'storage'> }) {
  const [pantalla, setPantalla] = useState<'inicio' | 'trabajo'>('inicio');
  // Las dos quedan montadas: volver a Inicio no pierde lo que había en el espacio de trabajo.
  return (
    <>
      <div hidden={pantalla !== 'inicio'}>
        <Inicio
          onEmpezar={() => {
            setPantalla('trabajo');
            window.scrollTo({ top: 0 });
          }}
        />
      </div>
      <div hidden={pantalla !== 'trabajo'}>
        <Trabajo
          host={props.host}
          onInicio={() => {
            setPantalla('inicio');
            window.scrollTo({ top: 0 });
          }}
        />
      </div>
    </>
  );
}

/** Pregunta y respuesta: la UI solo dibuja; el backend habla con el modelo. */
function Trabajo(props: {
  readonly host: AgentUiContext<'llm' | 'storage'>;
  readonly onInicio: () => void;
}) {
  const { backend } = props.host;
  const [pregunta, setPregunta] = useState('');
  const [respuesta, setRespuesta] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [esperando, setEsperando] = useState(false);

  useEffect(
    () =>
      backend.onMessage((message) => {
        if (!esParaUi(message)) return;
        setEsperando(false);
        if (message.type === 'respuesta') {
          setRespuesta(message.texto);
          setError(null);
        } else {
          setError(message.mensaje);
        }
      }),
    [backend],
  );

  const preguntar = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const mensaje: ParaBackend = { type: 'preguntar', texto: pregunta };
    setEsperando(true);
    setError(null);
    backend.postMessage(mensaje);
  };

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 p-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between gap-3">
            <Logo className="h-12" />
            <Button variant="ghost" size="sm" onClick={props.onInicio}>
              Inicio
            </Button>
          </CardTitle>
          <CardDescription>Haz una pregunta y el modelo responde.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="flex flex-col gap-3" onSubmit={preguntar}>
            <Textarea
              aria-label="Pregunta"
              maxLength={MAX_CARACTERES}
              placeholder="Escribe tu pregunta…"
              value={pregunta}
              onChange={(event) => {
                setPregunta(event.target.value);
              }}
            />
            <Button type="submit" disabled={esperando || pregunta.trim().length === 0}>
              {esperando ? 'Esperando…' : 'Preguntar'}
            </Button>
          </form>
        </CardContent>
      </Card>
      {error === null ? null : (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {respuesta === null ? null : (
        <Card>
          <CardContent className="whitespace-pre-wrap">{respuesta}</CardContent>
        </Card>
      )}
    </main>
  );
}

export function SinConexion(props: { readonly mensaje: string }) {
  return (
    <p role="alert" className="p-4 text-sm text-destructive">
      {props.mensaje}
    </p>
  );
}
