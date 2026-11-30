import type { MoodValue } from './types';

/**
 * Estado de ánimo (RN-MOOD-01..08). Funciones puras.
 * El ánimo NO cambia Hojas, XP ni HP (RN-MOOD-03): solo el tono del mensaje
 * y la variante de los desafíos pendientes de la jornada abierta.
 */

/** Orden en que se muestran en el selector (RN-MOOD-01). */
export const MOOD_VALUES: readonly MoodValue[] = ['VERY_HAPPY', 'GOOD', 'NEUTRAL', 'DOWN', 'VERY_BAD'];

/** Tono de los mensajes: positivo (RN-MOOD-04), neutral (RN-MOOD-05), bajo (RN-MOOD-06) o sin registro (RN-MOOD-07). */
export type MoodTone = 'POSITIVE' | 'NEUTRAL' | 'LOW' | 'NONE';

export function isMoodValue(value: unknown): value is MoodValue {
  return typeof value === 'string' && (MOOD_VALUES as readonly string[]).includes(value);
}

export function moodTone(mood: MoodValue | null): MoodTone {
  if (mood === null) return 'NONE';
  if (mood === 'VERY_HAPPY' || mood === 'GOOD') return 'POSITIVE';
  if (mood === 'DOWN' || mood === 'VERY_BAD') return 'LOW';
  return 'NEUTRAL';
}

export type SetMoodError = 'DAY_CLOSED';

/**
 * RN-MOOD-02: se puede cambiar sin límite mientras la jornada esté abierta.
 * R-39 (propuesta): tras Día Finalizado la jornada ya está cerrada, su ánimo
 * quedó guardado en el Mapa y la variante está fija (RN-MOOD-08), así que no
 * se registra otro hasta deshacer el cierre o empezar la jornada siguiente.
 */
export function decideSetMood(context: { dayClosed: boolean }): { ok: true } | { ok: false; error: SetMoodError } {
  return context.dayClosed ? { ok: false, error: 'DAY_CLOSED' } : { ok: true };
}

export const SET_MOOD_ERROR_MESSAGES: Record<SetMoodError, string> = {
  DAY_CLOSED: 'La jornada ya está finalizada. Podrás registrar tu ánimo en la siguiente.',
};
