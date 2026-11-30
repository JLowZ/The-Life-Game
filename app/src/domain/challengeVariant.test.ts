import { challengeDeadline, decideMoodVariant, decideVariantAction } from './challenges';
import type { Challenge, ChallengeVariant, MoodValue } from './types';

const CREATED = new Date('2026-11-27T15:00:00.000Z');
const HOUR = 60 * 60 * 1000;
const OPEN = '2026-11-27';
const NOW = new Date(CREATED.getTime() + HOUR);
const DEADLINE = challengeDeadline(CREATED);
const JUST_BEFORE = new Date(DEADLINE.getTime() - 1);

function challenge(overrides: Partial<Challenge> = {}): Challenge {
  return {
    id: 'ch-1',
    userId: 'u',
    kind: 'MISSED_HABIT',
    variant: 'NORMAL',
    sourceOccurrenceId: 'occ-1',
    sourceGameDate: OPEN,
    sourcePenaltyId: null,
    habitId: 'h',
    title: 'Leer: 5 páginas',
    targetQuantity: 5,
    unit: 'PAGES',
    status: 'PENDING',
    deadlineAt: DEADLINE.toISOString(),
    graceApplied: false,
    mateLeavesReward: 5,
    xpReward: 4,
    createdAt: CREATED.toISOString(),
    ...overrides,
  };
}

describe('variante por ánimo (RN-MOOD-08, RN-DES-05, ESC-25)', () => {
  it('el último ánimo cambia la variante del MISMO desafío pendiente de la jornada abierta', () => {
    expect(decideMoodVariant(challenge({ variant: 'MINI' }), 'GOOD', OPEN, NOW)).toEqual({
      from: 'PENDING',
      to: 'PENDING',
      variant: 'NORMAL',
    });
    expect(decideMoodVariant(challenge(), 'VERY_BAD', OPEN, NOW)).toEqual({ from: 'PENDING', to: 'PENDING', variant: 'MINI' });
  });

  it.each<[MoodValue | null, ChallengeVariant | null]>([
    ['VERY_HAPPY', null],
    ['GOOD', null],
    ['NEUTRAL', null],
    ['DOWN', 'MINI'],
    ['VERY_BAD', 'MINI'],
    [null, null],
  ])('con un desafío normal, ánimo %s → cambio a %s', (mood, expected) => {
    expect(decideMoodVariant(challenge(), mood, OPEN, NOW)?.variant ?? null).toBe(expected);
  });

  it('sin cambio si la jornada de origen ya cerró: la variante queda fija', () => {
    expect(decideMoodVariant(challenge(), 'VERY_BAD', '2026-11-28', NOW)).toBeNull();
  });

  it('sin cambio si no está pendiente, venció o no es por incumplimiento', () => {
    expect(decideMoodVariant(challenge({ status: 'DECLINED', variant: 'MINI' }), 'GOOD', OPEN, NOW)).toBeNull();
    expect(decideMoodVariant(challenge({ status: 'COMPLETED' }), 'VERY_BAD', OPEN, NOW)).toBeNull();
    expect(decideMoodVariant(challenge(), 'VERY_BAD', OPEN, DEADLINE)).toBeNull();
    expect(decideMoodVariant(challenge({ kind: 'RECOVERY', variant: null, deadlineAt: null }), 'VERY_BAD', OPEN, NOW)).toBeNull();
  });
});

describe('rechazar el mini, pasar al normal y deshacer el rechazo (RN-DES-14, C-12, ESC-10)', () => {
  it('PENDING (MINI) → DECLINED', () => {
    expect(decideVariantAction(challenge({ variant: 'MINI' }), 'DECLINE_MINI', NOW)).toEqual({
      ok: true,
      effects: { from: 'PENDING', to: 'DECLINED', variant: 'MINI' },
    });
  });

  it('un desafío normal no se puede rechazar', () => {
    expect(decideVariantAction(challenge(), 'DECLINE_MINI', NOW)).toEqual({ ok: false, error: 'NOT_MINI' });
  });

  it('rechazar dos veces: la segunda falla', () => {
    const declined = challenge({ variant: 'MINI', status: 'DECLINED' });
    expect(decideVariantAction(declined, 'DECLINE_MINI', NOW)).toEqual({ ok: false, error: 'NOT_MINI' });
  });

  it('DECLINED → PENDING (NORMAL) al pasar al normal y → PENDING (MINI) al deshacer, justo antes del plazo', () => {
    const declined = challenge({ variant: 'MINI', status: 'DECLINED' });
    expect(decideVariantAction(declined, 'SWITCH_TO_NORMAL', JUST_BEFORE)).toEqual({
      ok: true,
      effects: { from: 'DECLINED', to: 'PENDING', variant: 'NORMAL' },
    });
    expect(decideVariantAction(declined, 'UNDO_DECLINE', JUST_BEFORE)).toEqual({
      ok: true,
      effects: { from: 'DECLINED', to: 'PENDING', variant: 'MINI' },
    });
  });

  it('a las 72 h exactas ya no se puede (RN-DES-08, INT-07)', () => {
    const declined = challenge({ variant: 'MINI', status: 'DECLINED' });
    expect(decideVariantAction(declined, 'SWITCH_TO_NORMAL', DEADLINE)).toEqual({ ok: false, error: 'OVERDUE' });
    expect(decideVariantAction(declined, 'UNDO_DECLINE', DEADLINE)).toEqual({ ok: false, error: 'OVERDUE' });
    expect(decideVariantAction(challenge({ variant: 'MINI' }), 'DECLINE_MINI', DEADLINE)).toEqual({ ok: false, error: 'OVERDUE' });
  });

  it('pasar al normal o deshacer exige que esté rechazado', () => {
    expect(decideVariantAction(challenge({ variant: 'MINI' }), 'UNDO_DECLINE', NOW)).toEqual({ ok: false, error: 'NOT_DECLINED' });
    expect(decideVariantAction(challenge(), 'SWITCH_TO_NORMAL', NOW)).toEqual({ ok: false, error: 'NOT_DECLINED' });
  });

  it('un desafío de recuperación no tiene variante', () => {
    const recovery = challenge({ kind: 'RECOVERY', variant: null, deadlineAt: null });
    expect(decideVariantAction(recovery, 'DECLINE_MINI', NOW)).toEqual({ ok: false, error: 'NOT_MISSED_HABIT' });
  });
});
