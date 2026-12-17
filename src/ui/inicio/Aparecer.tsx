import { cn } from '@suite/ui-kit';
import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Aparece al entrar en pantalla, como en la pantalla de inicio de la suite: marca
 * `data-visible="true"` y `inicio.css` lo sube y lo funde; las animaciones de adentro (trazos,
 * barras, cifras) arrancan entonces. Sin `IntersectionObserver` (tests) se muestra de entrada.
 */
export function Aparecer(props: {
  readonly children: ReactNode;
  readonly className?: string;
  /** Retraso de la entrada, en ms, para escalonar elementos vecinos. */
  readonly retraso?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(() => typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    const elemento = ref.current;
    if (elemento === null || visible) return;
    const observador = new IntersectionObserver(
      (entradas) => {
        if (entradas.some((entrada) => entrada.isIntersecting)) {
          setVisible(true);
          observador.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    observador.observe(elemento);
    return () => {
      observador.disconnect();
    };
  }, [visible]);

  return (
    <div
      ref={ref}
      data-visible={visible}
      className={cn('inicio-aparecer', props.className)}
      style={
        props.retraso === undefined ? undefined : { transitionDelay: `${String(props.retraso)}ms` }
      }
    >
      {props.children}
    </div>
  );
}
