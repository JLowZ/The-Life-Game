import { isDayClosed } from '@/database/repositories/dailySummariesRepository';
import { insertMood } from '@/database/repositories/moodRepository';
import { runInTransaction } from '@/database/transaction';
import { getGameDate } from '@/domain/gameDay';
import { decideSetMood, SET_MOOD_ERROR_MESSAGES } from '@/domain/mood';
import type { MoodValue } from '@/domain/types';

import { applyMoodToOpenDayChallenges } from './challengeService';
import type { AppDeps } from './deps';

export type SetMoodResult = { ok: true; changedChallenges: number } | { ok: false; error: string };

/**
 * Registra el ánimo de la jornada abierta (RN-MOOD-02, sin límite) y cambia la
 * variante de sus desafíos pendientes (RN-MOOD-08, ESC-25). Una transacción.
 * El ánimo no toca Hojas, XP ni HP (RN-MOOD-03). Quien llama refresca los stores.
 */
export async function setMood(deps: AppDeps, userId: string, mood: MoodValue): Promise<SetMoodResult> {
  const now = deps.now();
  const gameDate = getGameDate(now);
  return runInTransaction(deps.db, async (): Promise<SetMoodResult> => {
    const decision = decideSetMood({ dayClosed: await isDayClosed(deps.db, userId, gameDate) });
    if (!decision.ok) return { ok: false, error: SET_MOOD_ERROR_MESSAGES[decision.error] };
    await insertMood(deps.db, { id: deps.crypto.randomUUID(), userId, gameDate, mood, recordedAt: now.toISOString() });
    const changedChallenges = await applyMoodToOpenDayChallenges(deps, userId, mood, gameDate);
    return { ok: true, changedChallenges };
  });
}
