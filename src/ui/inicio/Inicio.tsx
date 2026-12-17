import { Button, cn } from '@suite/ui-kit';
import { useId, useRef, useState, type ReactNode } from 'react';

import icono from '../assets/soher-icono.svg?raw';
import { Aparecer } from './Aparecer.js';
import {
  ANTETITULO,
  CERTEZA,
  CIERRE,
  CIFRAS,
  DIAPOSITIVAS,
  ELEMENTOS,
  GUIAS,
  MODOS_TRABAJO,
  PASOS,
  PESTANAS_CERTEZA,
  QUE_ES,
  TITULO_ELEMENTOS,
} from './contenido.js';
import { Flecha, IconoCierre, IconoDeModo, IconoPrincipio } from './Iconos.js';

/** Resalta el final de un título con un subrayado lima que se dibuja al aparecer. */
function Resalte(props: { readonly children: ReactNode }) {
  return <em className="inicio-resalte not-italic">{props.children}</em>;
}

function BotonEmpezar(props: { readonly onEmpezar: () => void; readonly children: ReactNode }) {
  return (
    <Button
      className="inicio-cta rounded-full bg-brand-lime px-5 text-brand-black hover:bg-brand-lime/90"
      onClick={props.onEmpezar}
    >
      {props.children}
      <Flecha />
    </Button>
  );
}

/**
 * Pantalla de inicio del agente: explica qué hace Soher Analyst con la misma estructura y
 * animaciones que la pantalla de inicio de la suite (carrusel, cómo funciona, cifras, qué es,
 * modos, certeza, primeros pasos, marquesina y cierre), sin repetir lo que la suite ya explica.
 */
export function Inicio(props: { readonly onEmpezar: () => void }) {
  const [diapositiva, setDiapositiva] = useState(0);
  const [pestana, setPestana] = useState(0);
  const comoRef = useRef<HTMLElement>(null);
  const pestanasId = useId();
  const actual = DIAPOSITIVAS[diapositiva] ?? DIAPOSITIVAS[0];
  const ejemplo = PESTANAS_CERTEZA[pestana] ?? PESTANAS_CERTEZA[0];
  const ir = (indice: number) => {
    setDiapositiva((indice + DIAPOSITIVAS.length) % DIAPOSITIVAS.length);
  };

  return (
    <div className="flex flex-col">
      {/* Carrusel principal, siempre en negro. */}
      <section
        aria-roledescription="carrusel"
        aria-label="Lo principal"
        className="relative overflow-hidden bg-brand-black text-white"
      >
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-6 py-16 md:px-10 md:py-20 lg:grid-cols-[1fr_auto]">
          <div className="flex flex-col gap-7">
            <p className="font-mono text-sm text-white/60">
              {`0${String(diapositiva + 1)} / 0${String(DIAPOSITIVAS.length)}`} · {ANTETITULO}
            </p>
            <div key={diapositiva} className="inicio-sube flex flex-col gap-6" aria-live="polite">
              <h1 className="max-w-[15ch] text-[clamp(2.5rem,6vw,5rem)] leading-[0.95] font-extrabold tracking-[-0.04em]">
                {actual?.titulo}
                <br />
                <em className="text-brand-lime not-italic">{actual?.resalte}</em>
              </h1>
              <p className="max-w-xl text-lg text-white/70">{actual?.texto}</p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-6">
              <div className="flex flex-wrap gap-3">
                <Button
                  variant="outline"
                  className="rounded-full border-white/30 bg-transparent px-5 text-white hover:bg-white/10 hover:text-white"
                  onClick={() => {
                    comoRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                >
                  Ver cómo funciona
                </Button>
                <BotonEmpezar onEmpezar={props.onEmpezar}>{CIERRE.boton}</BotonEmpezar>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Mensaje anterior"
                  className="inicio-boton-redondo"
                  onClick={() => {
                    ir(diapositiva - 1);
                  }}
                >
                  <Flecha direccion="izquierda" />
                </button>
                {DIAPOSITIVAS.map((item, indice) => (
                  <button
                    key={item.titulo}
                    type="button"
                    aria-label={`Mensaje ${String(indice + 1)} de ${String(DIAPOSITIVAS.length)}`}
                    aria-current={indice === diapositiva}
                    className="flex h-6 items-center"
                    onClick={() => {
                      ir(indice);
                    }}
                  >
                    <span
                      className={cn(
                        'block h-1.5 rounded-full transition-all duration-300',
                        indice === diapositiva ? 'w-6 bg-brand-lime' : 'w-2.5 bg-white/30',
                      )}
                    />
                  </button>
                ))}
                <button
                  type="button"
                  aria-label="Mensaje siguiente"
                  className="inicio-boton-redondo"
                  onClick={() => {
                    ir(diapositiva + 1);
                  }}
                >
                  <Flecha direccion="derecha" />
                </button>
              </div>
            </div>
          </div>
          <div
            className="inicio-halo hidden justify-self-center lg:block [&>svg]:size-60"
            dangerouslySetInnerHTML={{ __html: icono }}
          />
        </div>
      </section>

      {/* Cómo funciona: tres pasos numerados. */}
      <section ref={comoRef} aria-label="Cómo funciona" className="flex scroll-mt-4 flex-col">
        {PASOS.map((paso) => (
          <div key={paso.antetitulo} className="border-b">
            <Aparecer className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-14 md:px-10">
              <p className="font-mono text-sm text-muted-foreground">{paso.antetitulo}</p>
              <h2 className="text-[clamp(2rem,4vw,3.25rem)] leading-[1.02] font-extrabold tracking-[-0.03em]">
                {paso.titulo}
                <br />
                <Resalte>{paso.resalte}</Resalte>
              </h2>
              <p className="max-w-2xl text-lg text-muted-foreground">{paso.texto}</p>
            </Aparecer>
          </div>
        ))}
      </section>

      {/* Cifras, en negro. */}
      <section
        aria-label="Soher Analyst en cifras"
        className="bg-brand-black text-white dark:border-y dark:border-brand-lime/20"
      >
        <Aparecer className="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-10 px-6 py-16 md:grid-cols-3 md:px-10">
          {CIFRAS.map((cifra, indice) => (
            <div key={cifra.texto} className="flex flex-col gap-2 border-l border-white/15 pl-5">
              <p
                className="inicio-cifra text-[clamp(2rem,3.5vw,3rem)] font-extrabold tracking-tight text-brand-lime"
                style={{ animationDelay: `${String(150 + indice * 90)}ms` }}
              >
                {cifra.valor}
              </p>
              <p className="text-sm text-white/65">{cifra.texto}</p>
            </div>
          ))}
        </Aparecer>
      </section>

      {/* Qué es. */}
      <section aria-labelledby="inicio-que-es" className="px-6 py-24 md:px-10">
        <Aparecer className="mx-auto flex max-w-3xl flex-col items-center gap-5 text-center">
          <p className="font-mono text-sm text-muted-foreground">{QUE_ES.antetitulo}</p>
          <h2
            id="inicio-que-es"
            className="text-[clamp(2.25rem,5vw,3.75rem)] leading-none font-extrabold tracking-[-0.03em]"
          >
            {QUE_ES.titulo} <Resalte>{QUE_ES.resalte}</Resalte>
          </h2>
          <p className="text-lg text-muted-foreground">{QUE_ES.texto}</p>
        </Aparecer>
      </section>

      {/* Los cuatro modos. */}
      <section
        aria-label="Modos de trabajo"
        className="mx-auto grid w-full max-w-6xl gap-5 px-6 pb-24 sm:grid-cols-2 md:px-10 xl:grid-cols-4"
      >
        {MODOS_TRABAJO.map((modo, indice) => (
          <Aparecer key={modo.letra} retraso={indice * 120}>
            <article className="inicio-tarjeta flex h-full flex-col gap-4 rounded-2xl border bg-card p-6">
              <div className="flex items-center justify-between">
                <div className="flex size-14 items-center justify-center rounded-xl bg-brand-black">
                  <IconoDeModo icono={modo.icono} />
                </div>
                <span className="font-mono text-3xl font-extrabold text-muted-foreground/40">
                  {modo.letra}
                </span>
              </div>
              <h3 className="text-2xl font-extrabold tracking-tight">{modo.titulo}</h3>
              <p className="text-sm font-medium">{modo.cuando}</p>
              <p className="flex-1 text-muted-foreground">{modo.resultado}</p>
            </article>
          </Aparecer>
        ))}
      </section>

      {/* Certeza: principios y ejemplo con pestañas. */}
      <section
        aria-labelledby="inicio-certeza"
        className="mx-auto flex w-full max-w-6xl flex-col gap-10 border-t px-6 py-24 md:px-10"
      >
        <Aparecer className="flex flex-wrap items-end gap-6">
          <h2
            id="inicio-certeza"
            className="flex-[1_1_380px] text-[clamp(2.25rem,5vw,4rem)] leading-none font-extrabold tracking-[-0.03em]"
          >
            {CERTEZA.titulo} <Resalte>{CERTEZA.resalte}</Resalte>
          </h2>
          <p className="flex-[1_1_380px] text-lg text-muted-foreground">
            {CERTEZA.texto} <strong className="text-foreground">{CERTEZA.pregunta}</strong>
          </p>
        </Aparecer>
        <div className="grid gap-6 md:grid-cols-3">
          {CERTEZA.principios.map((principio, indice) => (
            <Aparecer key={principio.titulo} retraso={indice * 120} className="flex gap-4">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-black">
                <IconoPrincipio />
              </div>
              <div>
                <h3 className="mb-1 text-lg font-bold">{principio.titulo}</h3>
                <p className="text-muted-foreground">{principio.texto}</p>
              </div>
            </Aparecer>
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <div role="tablist" aria-label="Vida de un elemento" className="flex flex-col gap-3">
            {PESTANAS_CERTEZA.map((item, indice) => (
              <button
                key={item.antetitulo}
                type="button"
                role="tab"
                id={`${pestanasId}-pestana-${String(indice)}`}
                aria-selected={indice === pestana}
                aria-controls={`${pestanasId}-panel`}
                className={cn(
                  'flex flex-col gap-1 rounded-xl border-2 px-5 py-4 text-left transition-colors',
                  indice === pestana
                    ? 'border-brand-lime bg-brand-lime/10'
                    : 'border-border hover:border-brand-lime/50',
                )}
                onClick={() => {
                  setPestana(indice);
                }}
              >
                <span className="font-mono text-xs text-muted-foreground">{item.antetitulo}</span>
                <span className="text-lg font-bold">{item.titulo}</span>
                <span className="text-sm text-muted-foreground">{item.pista}</span>
              </button>
            ))}
          </div>
          <div
            role="tabpanel"
            id={`${pestanasId}-panel`}
            aria-labelledby={`${pestanasId}-pestana-${String(pestana)}`}
            className="flex flex-col gap-4 rounded-2xl bg-brand-black p-7 text-white dark:border dark:border-white/10"
          >
            <p className="font-mono text-xs text-white/50">
              {ejemplo?.titulo} · ejemplo con datos ficticios
            </p>
            <pre
              key={pestana}
              className="inicio-sube font-mono text-sm leading-relaxed whitespace-pre-wrap text-brand-lime"
            >
              {ejemplo?.ejemplo}
            </pre>
          </div>
        </div>
      </section>

      {/* Primeros pasos. */}
      <section aria-labelledby="inicio-guias" className="border-t bg-muted/40">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-6 py-20 md:px-10">
          <Aparecer>
            <h2
              id="inicio-guias"
              className="text-[clamp(2rem,4vw,3rem)] font-extrabold tracking-[-0.03em]"
            >
              Primeros pasos
            </h2>
          </Aparecer>
          <div className="grid gap-5 md:grid-cols-3">
            {GUIAS.map((guia, indice) => (
              <Aparecer key={guia.titulo} retraso={indice * 120}>
                <article className="inicio-tarjeta flex h-full flex-col gap-3 rounded-2xl border bg-card p-6">
                  <span className="self-start rounded-full bg-brand-black px-3 py-1 font-mono text-xs text-brand-lime">
                    {guia.antetitulo}
                  </span>
                  <h3 className="text-xl font-bold">{guia.titulo}</h3>
                  <p className="flex-1 text-muted-foreground">{guia.texto}</p>
                </article>
              </Aparecer>
            ))}
          </div>
        </div>
      </section>

      {/* Tipos de elemento: marquesina. */}
      <section
        aria-labelledby="inicio-elementos"
        className="flex flex-col gap-5 overflow-hidden border-y py-10"
      >
        <h2
          id="inicio-elementos"
          className="mx-auto w-full max-w-6xl px-6 font-mono text-sm font-medium text-muted-foreground md:px-10"
        >
          {TITULO_ELEMENTOS}
        </h2>
        <div className="inicio-marquesina" aria-hidden="true">
          {[...ELEMENTOS, ...ELEMENTOS].map((elemento, indice) => (
            <span
              key={`${elemento}-${String(indice)}`}
              className="text-[clamp(1.5rem,3vw,2.25rem)] font-extrabold tracking-tight whitespace-nowrap"
            >
              {elemento} <span className="text-brand-lime">·</span>
            </span>
          ))}
        </div>
        <p className="sr-only">{ELEMENTOS.join(', ')}.</p>
      </section>

      {/* Cierre, en negro. */}
      <section aria-labelledby="inicio-cierre" className="bg-brand-black text-white">
        <Aparecer className="mx-auto flex max-w-3xl flex-col items-center gap-7 px-6 py-24 text-center">
          <IconoCierre />
          <h2
            id="inicio-cierre"
            className="text-[clamp(2.5rem,6vw,4.5rem)] leading-[0.98] font-extrabold tracking-[-0.04em]"
          >
            {CIERRE.titulo} <em className="text-brand-lime not-italic">{CIERRE.resalte}</em>{' '}
            {CIERRE.resto}
          </h2>
          <BotonEmpezar onEmpezar={props.onEmpezar}>{CIERRE.boton}</BotonEmpezar>
        </Aparecer>
        <footer className="border-t border-white/10">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-6 text-sm text-white/50 md:px-10">
            <p>Soher Analyst · El agente propone, tú decides.</p>
            <p className="font-mono text-xs">Agente de SDLC Accelerator</p>
          </div>
        </footer>
      </section>
    </div>
  );
}
