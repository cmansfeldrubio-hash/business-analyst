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
import { Logo } from './Logo.js';

/** Pregunta y respuesta: la UI solo dibuja; el backend habla con el modelo. */
export function App(props: { readonly host: AgentUiContext<'llm' | 'storage'> }) {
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
          <CardTitle>
            <Logo className="h-12" />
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
