/**
 * Roles internos del agente (§5.2). Es un vocabulario del dominio que también usa la UI, por
 * ejemplo para mostrar en el historial quién propuso cada cambio (§5.5).
 */
import type { RolProponente } from './elementos.js';

/** Los roles internos de §5.2: los que proponen elementos más el modelador y el redactor. */
export type RolInterno = RolProponente | 'modelador' | 'redactor';

export const ROLES_INTERNOS: readonly RolInterno[] = [
  'orquestador',
  'entrevistador',
  'analista-fuentes',
  'analista-impacto',
  'modelador',
  'redactor',
  'revisor-calidad',
];

/** Cómo se nombra cada rol ante el usuario. */
export const NOMBRES_ROL: Readonly<Record<RolInterno, string>> = {
  orquestador: 'orquestador',
  entrevistador: 'entrevistador',
  'analista-fuentes': 'analista de fuentes',
  'analista-impacto': 'analista de impacto',
  modelador: 'modelador',
  redactor: 'redactor',
  'revisor-calidad': 'revisor de calidad',
};

export const esRolInterno = (v: unknown): v is RolInterno =>
  typeof v === 'string' && (ROLES_INTERNOS as readonly string[]).includes(v);
