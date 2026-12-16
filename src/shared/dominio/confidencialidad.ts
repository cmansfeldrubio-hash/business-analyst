/**
 * Niveles de confidencialidad (§21.1, §26.7). Lo no clasificado es interno. La propuesta de nivel,
 * su efecto en las vistas y los cambios de nivel son de E19-T01.
 */
export const NIVELES = ['publico', 'interno', 'restringido'] as const;

export type Nivel = (typeof NIVELES)[number];

/** Nivel de lo que nadie clasificó (§21.1). */
export const NIVEL_POR_DEFECTO: Nivel = 'interno';
