import logoClaro from './assets/soher-analyst-claro.svg?raw';
import logoOscuro from './assets/soher-analyst-oscuro.svg?raw';

/**
 * Logo de Soher Analyst. Va incrustado (no como `<img>`) para que funcione su animación de entrada
 * y el efecto al pasar el mouse. La variante clara se ve con el tema claro y la oscura con `.dark`.
 * Ambas respetan `prefers-reduced-motion`. Los SVG son archivos propios del repo, no contenido
 * del usuario.
 */
export function Logo(props: { readonly className?: string }) {
  const svg = 'block h-full [&>svg]:h-full [&>svg]:w-auto';
  return (
    <span className={`inline-block ${props.className ?? 'h-10'}`}>
      <span className={`${svg} dark:hidden`} dangerouslySetInnerHTML={{ __html: logoClaro }} />
      <span
        className={`${svg} hidden dark:block`}
        dangerouslySetInnerHTML={{ __html: logoOscuro }}
      />
    </span>
  );
}
