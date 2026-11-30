import { decideSetMood, isMoodValue, MOOD_VALUES, moodTone, type MoodTone } from './mood';
import type { MoodValue } from './types';

describe('estado de ánimo (RN-MOOD-01..07)', () => {
  it('cinco estados, en orden (RN-MOOD-01)', () => {
    expect(MOOD_VALUES).toEqual(['VERY_HAPPY', 'GOOD', 'NEUTRAL', 'DOWN', 'VERY_BAD']);
    expect(isMoodValue('GOOD')).toBe(true);
    expect(isMoodValue('ANGRY')).toBe(false);
  });

  it.each<[MoodValue | null, MoodTone]>([
    ['VERY_HAPPY', 'POSITIVE'],
    ['GOOD', 'POSITIVE'],
    ['NEUTRAL', 'NEUTRAL'],
    ['DOWN', 'LOW'],
    ['VERY_BAD', 'LOW'],
    [null, 'NONE'],
  ])('%s → tono %s', (mood, tone) => {
    expect(moodTone(mood)).toBe(tone);
  });

  it('se registra sin límite con la jornada abierta; no tras Día Finalizado (R-39)', () => {
    expect(decideSetMood({ dayClosed: false })).toEqual({ ok: true });
    expect(decideSetMood({ dayClosed: true })).toEqual({ ok: false, error: 'DAY_CLOSED' });
  });
});
