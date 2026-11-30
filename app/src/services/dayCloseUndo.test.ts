import { listActiveChallenges } from '@/database/repositories/challengesRepository';
import { findSummary } from '@/database/repositories/dailySummariesRepository';
import { ALL_WEEKDAYS_MASK } from '@/domain/schedule';
import { registerUser } from './authService';
import { changeChallengeVariant } from './challengeService';
import { closeGameDay, undoDayClose } from './dayCloseService';
import { createHabit } from './habitService';
import { acceptMission, completeMission } from './missionService';
import { setMood } from './moodService';
import { loadToday, markOccurrence } from './occurrenceService';
import { reconcile } from './reconciliationService';
import { createTestDeps } from './testing/createTestDeps';

const EVERY_DAY = { type: 'WEEKLY' as const, weekdays: ALL_WEEKDAYS_MASK };
const STUDY = { name: 'Estudiar', categoryId: 'STUDY', targetQuantity: 60, unit: 'MINUTES', mateLeavesReward: 10, xpReward: 20 };
const READ = { ...STUDY, name: 'Leer', categoryId: 'READING', targetQuantity: 10, unit: 'PAGES' };

async function setup() {
  const deps = await createTestDeps();
  deps.clock.set(new Date(2026, 10, 27, 10));
  const r = await registerUser(deps, { username: 'Ana_92', email: 'ana@example.com', password: 'secreto1', privacyAccepted: true }, { purpose: 'Ser constante', goals: [{ text: 'Aprender a programar', categoryId: 'STUDY' }] });
  if (!r.ok) throw new Error();
  await createHabit(deps, r.user.id, STUDY, EVERY_DAY);
  await createHabit(deps, r.user.id, READ, EVERY_DAY);
  return { deps, userId: r.user.id };
}

it('RN-CLOSE-09: todo marcado a mano, con ánimo y misión, se deshace y la jornada queda abierta', async () => {
  const { deps, userId } = await setup();
  deps.clock.set(new Date(2026, 10, 29, 20));
  await reconcile(deps, userId, { appOpened: true });
  await setMood(deps, userId, 'GOOD');
  const m = await acceptMission(deps, userId, { categoryId: 'EXERCISE', description: 'c', targetQuantity: 1, unit: 'x' });
  if (m.ok) await completeMission(deps, userId, m.missionId);
  for (const o of (await loadToday(deps, userId)).occurrences) await markOccurrence(deps, userId, o.id, 'COMPLETED');
  deps.clock.set(new Date(2026, 10, 29, 21));
  expect((await closeGameDay(deps, userId)).ok).toBe(true);
  await reconcile(deps, userId, { appOpened: false });
  deps.clock.set(new Date(2026, 10, 29, 22));
  expect(await undoDayClose(deps, userId)).toEqual({ ok: true });
  await reconcile(deps, userId, { appOpened: false });
  expect(await findSummary(deps.db, userId, '2026-11-29')).toBeNull();
});

it('RN-CLOSE-09: con un mini rechazado de un incumplimiento manual también se deshace', async () => {
  const { deps, userId } = await setup();
  deps.clock.set(new Date(2026, 10, 29, 20));
  await reconcile(deps, userId, { appOpened: true });
  const [a, b] = (await loadToday(deps, userId)).occurrences;
  await markOccurrence(deps, userId, a!.id, 'COMPLETED');
  await markOccurrence(deps, userId, b!.id, 'MISSED');
  await setMood(deps, userId, 'DOWN');
  const ch = (await listActiveChallenges(deps.db, userId)).find((c) => c.sourceGameDate === '2026-11-29');
  if (ch) await changeChallengeVariant(deps, userId, ch.id, 'DECLINE_MINI');
  deps.clock.set(new Date(2026, 10, 29, 21));
  expect((await closeGameDay(deps, userId)).ok).toBe(true);
  expect(await undoDayClose(deps, userId)).toEqual({ ok: true });
});
