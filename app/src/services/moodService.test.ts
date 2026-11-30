import { findChallenge, listActiveChallenges } from '@/database/repositories/challengesRepository';
import { findSummary } from '@/database/repositories/dailySummariesRepository';
import { getLastMood } from '@/database/repositories/moodRepository';
import { getPlayerProfile } from '@/database/repositories/playerProfilesRepository';
import type { SqlDatabase } from '@/database/types';
import { ALL_WEEKDAYS_MASK } from '@/domain/schedule';

import { registerUser } from './authService';
import { changeChallengeVariant, completeChallenge, reconcileChallenges } from './challengeService';
import { closeGameDay } from './dayCloseService';
import { createHabit } from './habitService';
import { setMood } from './moodService';
import { loadToday, markOccurrence } from './occurrenceService';
import { createTestDeps } from './testing/createTestDeps';

const FRIDAY_10AM = new Date(2026, 10, 27, 10, 0, 0);
const FRIDAY = '2026-11-27';
const HOUR_S = 60 * 60;
const EVERY_DAY = { type: 'WEEKLY' as const, weekdays: ALL_WEEKDAYS_MASK };
const STUDY = { name: 'Estudiar', categoryId: 'STUDY', targetQuantity: 60, unit: 'MINUTES', mateLeavesReward: 10, xpReward: 20 };

type Deps = Awaited<ReturnType<typeof createTestDeps>>;

async function setup() {
  const deps = await createTestDeps();
  deps.clock.set(FRIDAY_10AM);
  const result = await registerUser(
    deps,
    { username: 'Ana_92', email: 'ana@example.com', password: 'secreto1', privacyAccepted: true },
    { purpose: 'Ser constante', goals: [{ text: 'Aprender a programar', categoryId: 'STUDY' }] },
  );
  if (!result.ok) throw new Error('registro fallido');
  const created = await createHabit(deps, result.user.id, STUDY, EVERY_DAY);
  if (!created.ok) throw new Error('alta fallida');
  return { deps, userId: result.user.id };
}

/** Marca "No cumplido" el hábito de hoy y devuelve su desafío. */
async function missToday(deps: Deps, userId: string) {
  const occurrence = (await loadToday(deps, userId)).occurrences[0];
  if (!occurrence) throw new Error('sin ocurrencia');
  expect(await markOccurrence(deps, userId, occurrence.id, 'MISSED')).toEqual({ ok: true });
  const challenge = (await listActiveChallenges(deps.db, userId)).find((c) => c.sourceOccurrenceId === occurrence.id);
  if (!challenge) throw new Error('sin desafío');
  return challenge;
}

async function countChallenges(db: SqlDatabase): Promise<number> {
  const row = await db.getFirstAsync<{ total: number }>('SELECT COUNT(*) AS total FROM challenges', []);
  return row?.total ?? 0;
}

describe('setMood (RN-MOOD-02, RN-MOOD-03, RN-MOOD-08)', () => {
  it('ESC-25: incumple con "Muy mal" (mini) y luego "Bien": el MISMO desafío pasa a normal y el Mapa guarda "Bien"', async () => {
    const { deps, userId } = await setup();
    expect(await setMood(deps, userId, 'VERY_BAD')).toEqual({ ok: true, changedChallenges: 0 });
    const mini = await missToday(deps, userId);
    expect(mini).toMatchObject({ variant: 'MINI', targetQuantity: 6, title: 'Estudiar: 6 minutos' });

    deps.clock.advanceSeconds(60);
    expect(await setMood(deps, userId, 'GOOD')).toEqual({ ok: true, changedChallenges: 1 });
    const normal = await findChallenge(deps.db, userId, mini.id);
    expect(normal).toMatchObject({
      id: mini.id,
      variant: 'NORMAL',
      status: 'PENDING',
      targetQuantity: 30,
      title: 'Estudiar: 30 minutos',
      mateLeavesReward: mini.mateLeavesReward, // RN-DES-06: misma recompensa
      xpReward: mini.xpReward,
      deadlineAt: mini.deadlineAt, // el plazo no cambia
    });
    expect(await countChallenges(deps.db)).toBe(1); // RN-DES-05, INT-06

    expect((await closeGameDay(deps, userId)).ok).toBe(true);
    expect((await findSummary(deps.db, userId, FRIDAY))?.lastMood).toBe('GOOD'); // RN-MAP-08
  });

  it('con un desafío normal, pasar a "Desanimado" lo convierte en mini; el ánimo no toca Hojas, XP ni HP', async () => {
    const { deps, userId } = await setup();
    const normal = await missToday(deps, userId);
    const before = await getPlayerProfile(deps.db, userId);
    expect(await setMood(deps, userId, 'DOWN')).toEqual({ ok: true, changedChallenges: 1 });
    expect(await findChallenge(deps.db, userId, normal.id)).toMatchObject({ variant: 'MINI', targetQuantity: 6 });
    expect(await getPlayerProfile(deps.db, userId)).toEqual(before); // RN-MOOD-03
  });

  it('se puede cambiar sin límite; repetir el mismo ánimo no cambia nada más (idempotente)', async () => {
    const { deps, userId } = await setup();
    await missToday(deps, userId);
    expect(await setMood(deps, userId, 'VERY_BAD')).toEqual({ ok: true, changedChallenges: 1 });
    deps.clock.advanceSeconds(1);
    expect(await setMood(deps, userId, 'VERY_BAD')).toEqual({ ok: true, changedChallenges: 0 });
    deps.clock.advanceSeconds(1);
    expect(await setMood(deps, userId, 'NEUTRAL')).toEqual({ ok: true, changedChallenges: 1 });
    expect(await getLastMood(deps.db, userId, FRIDAY)).toBe('NEUTRAL');
    expect(await countChallenges(deps.db)).toBe(1);
  });

  it('tras Día Finalizado no se registra y la variante queda fija (R-39)', async () => {
    const { deps, userId } = await setup();
    const challenge = await missToday(deps, userId);
    expect((await closeGameDay(deps, userId)).ok).toBe(true);
    const result = await setMood(deps, userId, 'VERY_BAD');
    expect(result.ok).toBe(false);
    expect(await getLastMood(deps.db, userId, FRIDAY)).toBeNull();
    expect(await findChallenge(deps.db, userId, challenge.id)).toMatchObject({ variant: 'NORMAL' });
  });

  it('el ánimo de hoy no cambia los desafíos de jornadas ya cerradas', async () => {
    const { deps, userId } = await setup();
    const yesterday = await missToday(deps, userId);
    deps.clock.set(new Date(2026, 10, 28, 10, 0, 0)); // sábado: el viernes ya terminó
    expect(await setMood(deps, userId, 'VERY_BAD')).toEqual({ ok: true, changedChallenges: 0 });
    expect(await findChallenge(deps.db, userId, yesterday.id)).toMatchObject({ variant: 'NORMAL', targetQuantity: 30 });
  });
});

describe('rechazar el mini (RN-MOOD-06, RN-DES-14)', () => {
  async function miniChallenge() {
    const { deps, userId } = await setup();
    await setMood(deps, userId, 'VERY_BAD');
    const challenge = await missToday(deps, userId);
    expect(challenge.variant).toBe('MINI');
    return { deps, userId, challenge };
  }

  it('ESC-10: mini rechazado y después normal completado en plazo → sin pérdida, un solo desafío', async () => {
    const { deps, userId, challenge } = await miniChallenge();
    expect(await changeChallengeVariant(deps, userId, challenge.id, 'DECLINE_MINI')).toEqual({ ok: true });
    expect(await findChallenge(deps.db, userId, challenge.id)).toMatchObject({ status: 'DECLINED', variant: 'MINI' });

    expect(await changeChallengeVariant(deps, userId, challenge.id, 'SWITCH_TO_NORMAL')).toEqual({ ok: true });
    expect(await findChallenge(deps.db, userId, challenge.id)).toMatchObject({
      status: 'PENDING',
      variant: 'NORMAL',
      targetQuantity: 30,
      title: 'Estudiar: 30 minutos',
    });

    expect(await completeChallenge(deps, userId, challenge.id)).toEqual({ ok: true });
    deps.clock.advanceSeconds(80 * HOUR_S);
    await reconcileChallenges(deps, userId, { appOpened: false });
    const profile = await getPlayerProfile(deps.db, userId);
    expect(profile).toMatchObject({ hpHalfUnits: 20, mateLeavesBalance: 5, xpTotal: 4 });
    expect(await countChallenges(deps.db)).toBe(1);
  });

  it('rechazar dos veces: la segunda falla y no cambia nada (idempotencia)', async () => {
    const { deps, userId, challenge } = await miniChallenge();
    expect(await changeChallengeVariant(deps, userId, challenge.id, 'DECLINE_MINI')).toEqual({ ok: true });
    expect((await changeChallengeVariant(deps, userId, challenge.id, 'DECLINE_MINI')).ok).toBe(false);
    expect(await findChallenge(deps.db, userId, challenge.id)).toMatchObject({ status: 'DECLINED', variant: 'MINI' });
  });

  it('deshacer el rechazo vuelve al mini pendiente, que se puede completar', async () => {
    const { deps, userId, challenge } = await miniChallenge();
    await changeChallengeVariant(deps, userId, challenge.id, 'DECLINE_MINI');
    expect(await changeChallengeVariant(deps, userId, challenge.id, 'UNDO_DECLINE')).toEqual({ ok: true });
    expect(await findChallenge(deps.db, userId, challenge.id)).toMatchObject({ status: 'PENDING', variant: 'MINI', targetQuantity: 6 });
    expect(await completeChallenge(deps, userId, challenge.id)).toEqual({ ok: true });
  });

  it('un desafío rechazado no se completa con "Lo hice" sin pasarlo antes al normal o deshacer', async () => {
    const { deps, userId, challenge } = await miniChallenge();
    await changeChallengeVariant(deps, userId, challenge.id, 'DECLINE_MINI');
    expect((await completeChallenge(deps, userId, challenge.id)).ok).toBe(false);
  });

  it('el mini rechazado que vence sin completarse pierde 1 unidad UNA vez y crea su recuperación (INT-02, INT-12)', async () => {
    const { deps, userId, challenge } = await miniChallenge();
    await changeChallengeVariant(deps, userId, challenge.id, 'DECLINE_MINI');
    deps.clock.advanceSeconds(72 * HOUR_S);
    expect((await changeChallengeVariant(deps, userId, challenge.id, 'SWITCH_TO_NORMAL')).ok).toBe(false); // vencido

    await reconcileChallenges(deps, userId, { appOpened: false });
    await reconcileChallenges(deps, userId, { appOpened: false });
    expect((await getPlayerProfile(deps.db, userId))?.hpHalfUnits).toBe(19);
    expect(await findChallenge(deps.db, userId, challenge.id)).toMatchObject({ status: 'EXPIRED' });
    const active = await listActiveChallenges(deps.db, userId);
    expect(active.filter((c) => c.kind === 'RECOVERY')).toHaveLength(1);
  });

  it('el ánimo positivo no reactiva un mini rechazado (solo cambia los pendientes)', async () => {
    const { deps, userId, challenge } = await miniChallenge();
    await changeChallengeVariant(deps, userId, challenge.id, 'DECLINE_MINI');
    expect(await setMood(deps, userId, 'GOOD')).toEqual({ ok: true, changedChallenges: 0 });
    expect(await findChallenge(deps.db, userId, challenge.id)).toMatchObject({ status: 'DECLINED', variant: 'MINI' });
  });
});
