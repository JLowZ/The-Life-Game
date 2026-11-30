import type { HabitCategoryId } from './types';

/**
 * Elección de mensajes (RN-MSG-01..03, R-39). Funciones puras: el azar llega
 * como un número en [0, 1) inyectado por quien llama, así las pruebas son
 * deterministas. La idea (equipo, 2026-11-29) es que los mensajes VARÍEN y no
 * se repitan seguidos: se elige al azar entre los que no salieron hace poco.
 */

/** Fracción de una lista que se recuerda para no repetirla (la mitad). */
export const RECENT_MEMORY_FRACTION = 0.5;

/** Cuántos índices recientes se evitan en una lista de `length` mensajes. */
export function recentMemorySize(length: number): number {
  return Math.floor(length * RECENT_MEMORY_FRACTION);
}

/**
 * Índice al azar en [0, length) que no esté entre los `recent` (los últimos
 * mostrados). Si todos son recientes, solo evita el último. Con length 0 → -1.
 */
export function pickVaried(length: number, recent: readonly number[], random: number): number {
  if (length <= 0) return -1;
  const memory = new Set(recent.slice(-recentMemorySize(length)));
  let candidates = Array.from({ length }, (_, i) => i).filter((i) => !memory.has(i));
  if (candidates.length === 0) {
    const last = recent[recent.length - 1];
    candidates = Array.from({ length }, (_, i) => i).filter((i) => i !== last || length === 1);
  }
  const position = Math.min(candidates.length - 1, Math.floor(random * candidates.length));
  return candidates[position]!;
}

/** Añade un índice al historial y recorta lo que ya no hace falta recordar. */
export function rememberIndex(recent: readonly number[], index: number, length: number): number[] {
  const size = Math.max(1, recentMemorySize(length));
  return [...recent, index].slice(-size);
}

/**
 * Categoría para la frase del mensaje de apertura (RN-MSG-02: tipo de
 * actividad y categoría de la meta). Fuente: categorías de los hábitos de hoy;
 * si no hay, las de las metas; si tampoco, Desarrollo personal general (P-59).
 */
export function dayCategoryPool(
  todayCategories: readonly HabitCategoryId[],
  goalCategories: readonly HabitCategoryId[],
): HabitCategoryId[] {
  const pool = [...new Set(todayCategories.length > 0 ? todayCategories : goalCategories)].sort();
  return pool.length > 0 ? pool : ['PERSONAL_DEVELOPMENT'];
}
