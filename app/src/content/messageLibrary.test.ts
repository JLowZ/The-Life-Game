import { HABIT_CATEGORY_IDS } from '@/domain/categories';
import type { HabitCategoryId } from '@/domain/types';

import { MOOD_LABELS, MOOD_OPTION_LABELS } from './dayTexts';
import {
  challengeReminder,
  MESSAGES,
  pickMiniChallengeMessage,
  pickOpeningMessage,
  resetMessageHistory,
  withPurpose,
} from './messageLibrary';

const READING_TODAY = { todayCategories: ['READING'] as HabitCategoryId[], goalCategories: [] as HabitCategoryId[] };

function allTexts(): string[] {
  return [
    ...Object.values(MESSAGES.opening).flat(),
    MESSAGES.positiveChallengeReminder,
    ...MESSAGES.miniChallenge,
    MESSAGES.declinedMini,
    ...Object.values(MESSAGES.moodChanged),
    ...Object.values(MESSAGES.categories).flat(),
  ];
}

beforeEach(() => resetMessageHistory());

describe('repositorio de mensajes (C-33, RN-MSG-01..05)', () => {
  it.each(HABIT_CATEGORY_IDS)('la categoría %s tiene al menos 10 mensajes distintos', (category) => {
    const list = MESSAGES.categories[category];
    expect(list.length).toBeGreaterThanOrEqual(10);
    expect(new Set(list).size).toBe(list.length);
  });

  it('hay mensajes de apertura para cada tono y mensajes empáticos del mini', () => {
    for (const tone of ['POSITIVE', 'NEUTRAL', 'LOW', 'NONE'] as const) {
      expect(MESSAGES.opening[tone].length).toBeGreaterThan(1);
    }
    expect(MESSAGES.miniChallenge.length).toBeGreaterThan(1);
  });

  it('terminología: nunca "castigo" ni textos vacíos (business-logic.md §5)', () => {
    for (const text of allTexts()) {
      expect(text.trim().length).toBeGreaterThan(0);
      expect(text.toLowerCase()).not.toContain('castigo');
    }
  });

  it('cada ánimo tiene etiqueta corta y frase del selector (R-39)', () => {
    expect(Object.keys(MOOD_LABELS)).toHaveLength(5);
    expect(Object.keys(MOOD_OPTION_LABELS)).toHaveLength(5);
  });
});

describe('mensaje de apertura (RN-MOOD-02..07, RN-MSG-03, R-39)', () => {
  it('elige del tono del ánimo: positivo, neutral, bajo o sin registro', () => {
    expect(MESSAGES.opening.POSITIVE).toContain(pickOpeningMessage({ mood: 'GOOD', ...READING_TODAY }).moodTemplate);
    expect(MESSAGES.opening.NEUTRAL).toContain(pickOpeningMessage({ mood: 'NEUTRAL', ...READING_TODAY }).moodTemplate);
    expect(MESSAGES.opening.LOW).toContain(pickOpeningMessage({ mood: 'VERY_BAD', ...READING_TODAY }).moodTemplate);
    expect(MESSAGES.opening.LOW).toContain(pickOpeningMessage({ mood: 'DOWN', ...READING_TODAY }).moodTemplate);
    expect(MESSAGES.opening.NONE).toContain(pickOpeningMessage({ mood: null, ...READING_TODAY }).moodTemplate);
  });

  it('varía: dos aperturas seguidas con el mismo ánimo no repiten mensaje', () => {
    let previous = '';
    for (let i = 0; i < 30; i += 1) {
      const message = pickOpeningMessage({ mood: 'VERY_BAD', ...READING_TODAY });
      expect(message.moodTemplate).not.toBe(previous);
      expect(MESSAGES.categories.READING).toContain(message.categoryLine);
      previous = message.moodTemplate;
    }
  });

  it('la frase de categoría tampoco se repite seguida', () => {
    let previous = '';
    for (let i = 0; i < 30; i += 1) {
      const line = pickOpeningMessage({ mood: null, ...READING_TODAY }).categoryLine;
      expect(line).not.toBe(previous);
      previous = line;
    }
  });

  it('la categoría sale de los hábitos de hoy', () => {
    expect(pickOpeningMessage({ mood: null, ...READING_TODAY }).category).toBe('READING');
    expect(pickOpeningMessage({ mood: null, todayCategories: [], goalCategories: ['ART'] }).category).toBe('ART');
  });

  it('withPurpose pone el propósito o "tu meta"; nunca deja "{purpose}" a la vista', () => {
    expect(withPurpose('Hacia «{purpose}».', 'Ser constante')).toBe('Hacia «Ser constante».');
    expect(withPurpose('Hacia «{purpose}».', null)).toBe('Hacia «tu meta».');
    for (const template of Object.values(MESSAGES.opening).flat()) {
      expect(withPurpose(template, '  ')).not.toContain('{purpose}');
    }
  });

  it('solo el ánimo positivo con desafíos pendientes avisa de la posible pérdida (RN-MOOD-04)', () => {
    expect(challengeReminder('VERY_HAPPY', 1)).toBe(MESSAGES.positiveChallengeReminder);
    expect(challengeReminder('GOOD', 1)).toBe(MESSAGES.positiveChallengeReminder);
    expect(challengeReminder('VERY_HAPPY', 0)).toBeNull();
    expect(challengeReminder('DOWN', 2)).toBeNull();
    expect(challengeReminder('NEUTRAL', 2)).toBeNull();
    expect(challengeReminder(null, 2)).toBeNull();
  });

  it('el mensaje del mini desafío sale de los empáticos y varía', () => {
    const first = pickMiniChallengeMessage();
    const second = pickMiniChallengeMessage();
    expect(MESSAGES.miniChallenge).toContain(first);
    expect(second).not.toBe(first);
  });
});
