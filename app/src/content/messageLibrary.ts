import { dayCategoryPool, pickVaried, rememberIndex } from '@/domain/messages';
import { moodTone, type MoodTone } from '@/domain/mood';
import type { ChallengeVariant, HabitCategoryId, MoodValue } from '@/domain/types';

import rawMessages from './messages.json';

/**
 * Biblioteca de mensajes (RN-MSG-01, C-33, P-32, R-39). Los textos viven en
 * `messages.json` (contenido propio, CLAUDE.md §9.10); aquí solo se eligen.
 * Contextos: apertura (ánimo + propósito + categoría) y mini desafío.
 * El cierre de jornada y los días anteriores usan `dayTexts.ts`.
 *
 * Variedad (R-39): cada elección es al azar y evita los mensajes de la misma
 * lista que salieron hace poco. El historial vive en memoria mientras la app
 * está abierta; al reiniciarla, el azar ya reparte los mensajes.
 */

export interface MessageLibrary {
  version: number;
  opening: Record<MoodTone, readonly string[]>;
  positiveChallengeReminder: string;
  miniChallenge: readonly string[];
  declinedMini: string;
  moodChanged: Record<ChallengeVariant, string>;
  categories: Record<HabitCategoryId, readonly string[]>;
}

/** El JSON se tipa al importarlo; esta asignación falla al compilar si cambia su forma. */
export const MESSAGES: MessageLibrary = rawMessages;

const FALLBACK_PURPOSE = 'tu meta';

/** Últimos índices mostrados por lista ("opening:LOW", "category:READING", "mini"…). */
const recentByList = new Map<string, number[]>();

/** Elige un mensaje variado de una lista y lo recuerda. `random` en [0, 1). */
function pickFrom(listKey: string, options: readonly string[], random: () => number): string {
  const recent = recentByList.get(listKey) ?? [];
  const index = pickVaried(options.length, recent, random());
  if (index < 0) return '';
  recentByList.set(listKey, rememberIndex(recent, index, options.length));
  return options[index] ?? '';
}

/** Solo para pruebas: olvida el historial. */
export function resetMessageHistory(): void {
  recentByList.clear();
}

/** Sustituye `{purpose}` por el propósito del usuario (o "tu meta"). */
export function withPurpose(template: string, purpose: string | null): string {
  return template.replaceAll('{purpose}', purpose?.trim() || FALLBACK_PURPOSE);
}

export interface OpeningMessage {
  /** Plantilla según el ánimo (RN-MOOD-04..07); se completa con `withPurpose`. */
  moodTemplate: string;
  /** Categoría elegida para la frase (RN-MSG-02). */
  category: HabitCategoryId;
  categoryLine: string;
}

/**
 * Mensaje de apertura (RN-MOOD-02, RN-MSG-03). Cada llamada puede dar otro:
 * la pantalla lo pide al entrar y al cambiar de ánimo, y lo guarda mientras tanto.
 */
export function pickOpeningMessage(
  params: {
    mood: MoodValue | null;
    todayCategories: readonly HabitCategoryId[];
    goalCategories: readonly HabitCategoryId[];
  },
  random: () => number = Math.random,
): OpeningMessage {
  const tone = moodTone(params.mood);
  const pool = dayCategoryPool(params.todayCategories, params.goalCategories);
  const category = pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))]!;
  return {
    moodTemplate: pickFrom(`opening:${tone}`, MESSAGES.opening[tone], random),
    category,
    categoryLine: pickFrom(`category:${category}`, MESSAGES.categories[category], random),
  };
}

/** Aviso de la posible pérdida: solo con ánimo positivo y desafíos pendientes (RN-MOOD-04). */
export function challengeReminder(mood: MoodValue | null, pendingChallenges: number): string | null {
  return moodTone(mood) === 'POSITIVE' && pendingChallenges > 0 ? MESSAGES.positiveChallengeReminder : null;
}

/** Mensaje empático al invocar un mini desafío (RN-MOOD-06, RN-MSG-03). */
export function pickMiniChallengeMessage(random: () => number = Math.random): string {
  return pickFrom('mini', MESSAGES.miniChallenge, random);
}
