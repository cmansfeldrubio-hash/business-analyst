import type { IconoModo } from './contenido.js';

/**
 * Iconos de la pantalla de inicio, en lima: los trazos se dibujan al aparecer (`inicio-trazo`),
 * las barras crecen (`inicio-crece`) y los puntos saltan (`inicio-salta`). Estilos en `inicio.css`.
 */
export function IconoDeModo(props: { readonly icono: IconoModo }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-9 fill-none stroke-brand-lime"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {props.icono === 'cero' && (
        <>
          <path className="inicio-trazo" pathLength={1} d="M6 3h8l4 4v14H6z" />
          <path className="inicio-trazo" pathLength={1} d="M12 10v6M9 13h6" />
          <circle className="inicio-salta fill-brand-lime" cx="14" cy="3.5" r="1.2" />
        </>
      )}
      {props.icono === 'existente' && (
        <>
          <rect className="inicio-trazo" pathLength={1} x="3" y="4" width="18" height="12" rx="2" />
          <path className="inicio-trazo" pathLength={1} d="M8 20h8M12 16v4" />
          <rect className="inicio-crece fill-brand-lime" x="7" y="9" width="2.5" height="4" />
          <rect className="inicio-crece fill-brand-lime" x="11" y="7" width="2.5" height="6" />
          <rect className="inicio-crece fill-brand-lime" x="15" y="10" width="2.5" height="3" />
        </>
      )}
      {props.icono === 'cambio' && (
        <>
          <path className="inicio-trazo" pathLength={1} d="M4 8h13l-3-3M20 16H7l3 3" />
          <circle className="inicio-salta fill-brand-lime" cx="4" cy="16" r="1.4" />
          <circle className="inicio-salta fill-brand-lime" cx="20" cy="8" r="1.4" />
        </>
      )}
      {props.icono === 'revision' && (
        <>
          <circle className="inicio-trazo" pathLength={1} cx="10.5" cy="10.5" r="6" />
          <path className="inicio-trazo" pathLength={1} d="M15 15l5 5" />
          <path className="inicio-trazo inicio-trazo-tarde" pathLength={1} d="M8 10.5l2 2 3.5-4" />
        </>
      )}
    </svg>
  );
}

/** Escudo con visto, para los principios. */
export function IconoPrincipio() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-6 fill-none stroke-brand-lime"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        className="inicio-trazo"
        pathLength={1}
        d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"
      />
      <path className="inicio-trazo inicio-trazo-tarde" pathLength={1} d="M8.5 12l2.5 2.5 4.5-5" />
    </svg>
  );
}

/** Documento con visto del cierre: se dibuja y después "sella". */
export function IconoCierre() {
  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      className="inicio-sello size-24 fill-none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        className="inicio-trazo stroke-current"
        pathLength={1}
        d="M20 12h40l20 20v56H20z"
        strokeWidth="9"
      />
      <path
        className="inicio-trazo inicio-trazo-tarde stroke-brand-lime"
        pathLength={1}
        d="M34 56l14 14 30-38"
        strokeWidth="12"
      />
    </svg>
  );
}

export function Flecha(props: { readonly direccion?: 'izquierda' | 'derecha' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-4 fill-none stroke-current"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {props.direccion === 'izquierda' ? (
        <path d="M15 18l-6-6 6-6" />
      ) : props.direccion === 'derecha' ? (
        <path d="M9 18l6-6-6-6" />
      ) : (
        <path d="M5 12h14M13 6l6 6-6 6" />
      )}
    </svg>
  );
}
