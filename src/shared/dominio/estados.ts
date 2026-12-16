/**
 * Estados de un elemento (§12.4, §26.7). Es un vocabulario del dominio que también usa la UI. Las
 * transiciones permitidas y quién las provoca viven en el backend (`backend/dominio/estados.ts`).
 */
export const ESTADOS = ['supuesto', 'por-validar', 'confirmado', 'obsoleto', 'rechazado'] as const;

export type Estado = (typeof ESTADOS)[number];

/** Cómo se muestra cada estado. */
export const NOMBRES_ESTADO: Readonly<Record<Estado, string>> = {
  supuesto: 'Supuesto',
  'por-validar': 'Por validar',
  confirmado: 'Confirmado',
  obsoleto: 'Obsoleto',
  rechazado: 'Rechazado',
};

/** De estos estados no se sale (§12.4): nada se borra, queda con su historial (§2-7). */
export const ESTADOS_FINALES: readonly Estado[] = ['obsoleto', 'rechazado'];
