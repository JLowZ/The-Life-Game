import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { DaySummaryCard } from '@/components/DaySummaryCard';
import { OccurrenceCard } from '@/components/OccurrenceCard';
import { OpeningCard } from '@/components/OpeningCard';
import { PixelButton } from '@/components/PixelButton';
import { UndoBar } from '@/components/UndoBar';
import { UNDO_WINDOW_SECONDS } from '@/config/game';
import { border, colors, spacing } from '@/config/theme';
import { formatTimeLeft } from '@/content/challengeTexts';
import { formatGameDateShort } from '@/content/habitTexts';
import { challengeReminder, MESSAGES, pickOpeningMessage, withPurpose } from '@/content/messageLibrary';
import type { MarkOutcome } from '@/domain/habitMarking';
import { timeLeftMs, variantForMood } from '@/domain/challenges';
import type { HabitCategory, HabitCategoryId, MoodValue } from '@/domain/types';
import { closeGameDay, undoDayClose } from '@/services/dayCloseService';
import { listHabitCategories } from '@/services/onboardingService';
import { markOccurrence, undoMark } from '@/services/occurrenceService';
import { setMood } from '@/services/moodService';
import { loadGoalCategories, loadPurpose } from '@/services/profileService';
import { reconcile } from '@/services/reconciliationService';
import { useAppDeps } from '@/services/useAppDeps';
import { useChallengesStore } from '@/state/useChallengesStore';
import { useHabitsStore } from '@/state/useHabitsStore';
import { usePlayerStore } from '@/state/usePlayerStore';
import { useSessionStore } from '@/state/useSessionStore';

const TICK_MS = 500;
const ZERO_HP_REASON = 'Sin vidas no puedes marcar hábitos. Completa un desafío de recuperación.';
const MOOD_DAY_FINISHED_REASON = 'La jornada está finalizada; podrás registrar tu ánimo en la siguiente.';
const DAY_FINISHED_REASON = 'Jornada finalizada. Si te equivocaste, puedes deshacerlo hasta las 04:00.';

/**
 * Inicio: Misiones del día (RN-DAY-08) con marcado y deshacer en 10 s (RN-DAY-07)
 * y Día Finalizado con su mensaje de cierre y deshacer hasta las 04:00 (RN-CLOSE-06, RN-CLOSE-09).
 */
export function HomeScreen() {
  const deps = useAppDeps();
  const userId = useSessionStore((s) => s.user?.id);
  const gameDate = useHabitsStore((s) => s.gameDate);
  const occurrences = useHabitsStore((s) => s.todayOccurrences);
  const todaySummary = useHabitsStore((s) => s.todaySummary);
  const hpHalfUnits = usePlayerStore((s) => s.profile?.hpHalfUnits);
  const activeChallenges = useChallengesStore((s) => s.active);
  const todayMood = useHabitsStore((s) => s.todayMood);

  const [categories, setCategories] = useState<HabitCategory[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [lastMarkedId, setLastMarkedId] = useState<string | null>(null);
  const [undoing, setUndoing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmingClose, setConfirmingClose] = useState(false);
  const [closing, setClosing] = useState(false);
  const [undoCloseError, setUndoCloseError] = useState<string | null>(null);
  const [purpose, setPurpose] = useState<string | null>(null);
  const [goalCategories, setGoalCategories] = useState<HabitCategoryId[]>([]);
  const [savingMood, setSavingMood] = useState(false);
  const [moodNotice, setMoodNotice] = useState<string | null>(null);
  const [openingVisit, setOpeningVisit] = useState(0);
  const [, setTick] = useState(0);

  // Recarga al entrar en la pestaña: si pasaron las 04:00, cambia la jornada.
  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      reconcile(deps, userId, { appOpened: false }).catch(() => setError('No se pudieron cargar tus misiones.'));
      setOpeningVisit((visit) => visit + 1); // R-39: un mensaje nuevo en cada visita
    }, [deps, userId]),
  );

  useEffect(() => {
    listHabitCategories(deps.db).then(setCategories).catch(() => undefined);
  }, [deps.db]);

  useEffect(() => {
    if (!userId) return;
    loadPurpose(deps.db, userId).then(setPurpose).catch(() => undefined);
    loadGoalCategories(deps.db, userId).then(setGoalCategories).catch(() => undefined);
  }, [deps.db, userId]);

  // Cuenta atrás del aviso de deshacer.
  const lastMarked = occurrences.find((o) => o.id === lastMarkedId && o.status !== 'PENDING');
  const elapsedSeconds = lastMarked?.resolvedAt
    ? (deps.now().getTime() - new Date(lastMarked.resolvedAt).getTime()) / 1000
    : Infinity;
  const secondsLeft = Math.ceil(UNDO_WINDOW_SECONDS - elapsedSeconds);
  const showUndo = lastMarked !== undefined && secondsLeft > 0;

  useEffect(() => {
    if (!showUndo) return;
    const timer = setInterval(() => setTick((t) => t + 1), TICK_MS);
    return () => clearInterval(timer);
  }, [showUndo]);

  // R-39: el mensaje cambia al entrar en Inicio, al cambiar de ánimo o de hábitos,
  // pero no en cada render (la cuenta atrás re-renderiza cada medio segundo).
  const todayCategoriesKey = [...new Set(occurrences.map((o) => o.categoryId))].sort().join(',');
  const goalCategoriesKey = goalCategories.join(',');
  const opening = useMemo(
    () =>
      openingVisit > 0
        ? pickOpeningMessage({
            mood: todayMood,
            todayCategories: todayCategoriesKey ? (todayCategoriesKey.split(',') as HabitCategoryId[]) : [],
            goalCategories: goalCategoriesKey ? (goalCategoriesKey.split(',') as HabitCategoryId[]) : [],
          })
        : null,
    [openingVisit, todayMood, todayCategoriesKey, goalCategoriesKey],
  );

  if (!userId) return null;
  const currentUserId = userId;

  async function handleMark(occurrenceId: string, outcome: MarkOutcome) {
    setBusyId(occurrenceId);
    setError(null);
    try {
      const result = await markOccurrence(deps, currentUserId, occurrenceId, outcome);
      if (result.ok) setLastMarkedId(occurrenceId);
      else setError(result.error);
      await reconcile(deps, currentUserId, { appOpened: false });
    } catch {
      setError('No se pudo guardar. Inténtalo de nuevo.');
    } finally {
      setBusyId(null);
    }
  }

  // RN-MOOD-02 y RN-MOOD-08: registrar el ánimo cambia la variante de los desafíos pendientes de hoy.
  async function handleSelectMood(mood: MoodValue) {
    if (mood === todayMood) return;
    setSavingMood(true);
    setError(null);
    setMoodNotice(null);
    try {
      const result = await setMood(deps, currentUserId, mood);
      if (!result.ok) setError(result.error);
      else if (result.changedChallenges > 0) setMoodNotice(MESSAGES.moodChanged[variantForMood(mood)]);
      await reconcile(deps, currentUserId, { appOpened: false });
    } catch {
      setError('No se pudo guardar tu ánimo. Inténtalo de nuevo.');
    } finally {
      setSavingMood(false);
    }
  }

  async function handleUndo() {
    if (!lastMarked) return;
    setUndoing(true);
    try {
      const result = await undoMark(deps, currentUserId, lastMarked.id);
      if (!result.ok) setError(result.error);
      setLastMarkedId(null);
      await reconcile(deps, currentUserId, { appOpened: false });
    } catch {
      setError('No se pudo deshacer. Inténtalo de nuevo.');
    } finally {
      setUndoing(false);
    }
  }

  async function handleCloseDay() {
    setClosing(true);
    setError(null);
    try {
      const result = await closeGameDay(deps, currentUserId);
      if (!result.ok) setError(result.error);
      setConfirmingClose(false);
      setLastMarkedId(null);
      await reconcile(deps, currentUserId, { appOpened: false });
    } catch {
      setError('No se pudo finalizar la jornada. Inténtalo de nuevo.');
    } finally {
      setClosing(false);
    }
  }

  // El error se muestra junto al botón: arriba de la pantalla no se veía.
  async function handleUndoClose() {
    setClosing(true);
    setError(null);
    setUndoCloseError(null);
    let undone = false;
    try {
      const result = await undoDayClose(deps, currentUserId);
      if (!result.ok) setUndoCloseError(result.error);
      undone = result.ok;
    } catch (e) {
      console.warn('[undoDayClose]', e);
      setUndoCloseError(
        `No se pudo deshacer el cierre. Inténtalo de nuevo.${__DEV__ ? ` (${e instanceof Error ? e.message : String(e)})` : ''}`,
      );
    }
    try {
      await reconcile(deps, currentUserId, { appOpened: false });
    } catch (e) {
      console.warn('[reconcile tras deshacer]', e);
      if (undone) setError('Se deshizo el cierre, pero no se pudo recargar. Vuelve a entrar en Inicio.');
    } finally {
      setClosing(false);
    }
  }

  const categoryName = (id: string) => categories.find((c) => c.id === id)?.name ?? '';
  const disabledReason = todaySummary ? DAY_FINISHED_REASON : hpHalfUnits === 0 ? ZERO_HP_REASON : undefined;
  const pendingCount = occurrences.filter((o) => o.status === 'PENDING').length;
  const done = occurrences.filter((o) => o.status === 'COMPLETED').length;
  // RN-DES-16: Inicio también muestra el tiempo restante del desafío más próximo.
  const withDeadline = activeChallenges.filter((c) => c.deadlineAt !== null);
  const nextLeft = withDeadline.length > 0 ? timeLeftMs(withDeadline[0]!, deps.now()) : null;
  const recoveries = activeChallenges.filter((c) => c.kind === 'RECOVERY').length;

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.titleRow}>
          <View style={styles.flex}>
            <Text style={styles.title} accessibilityRole="header">
              Misiones del día
            </Text>
            {gameDate ? (
              <Text style={styles.subtitle}>
                {formatGameDateShort(gameDate)}
                {occurrences.length > 0 ? ` · ${done} de ${occurrences.length} cumplidas` : ''}
              </Text>
            ) : null}
          </View>
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        {opening && gameDate ? (
          <OpeningCard
            moodLine={withPurpose(opening.moodTemplate, purpose)}
            reminder={challengeReminder(todayMood, withDeadline.length)}
            categoryName={categoryName(opening.category)}
            categoryLine={opening.categoryLine}
            mood={todayMood}
            disabledReason={todaySummary ? MOOD_DAY_FINISHED_REASON : undefined}
            busy={savingMood}
            onSelectMood={handleSelectMood}
          />
        ) : null}
        {moodNotice ? <Text style={styles.notice}>{moodNotice}</Text> : null}

        {todaySummary ? (
          <View style={styles.closeBlock}>
            <DaySummaryCard summary={todaySummary} purpose={purpose} title="Día Finalizado" />
            {todaySummary.closeSource === 'MANUAL' ? (
              <PixelButton
                label="Deshacer Día Finalizado"
                variant="secondary"
                onPress={handleUndoClose}
                loading={closing}
                accessibilityHint="Reabre la jornada; puedes hacerlo hasta las 04:00"
              />
            ) : null}
            {undoCloseError ? <Text style={styles.error}>{undoCloseError}</Text> : null}
          </View>
        ) : null}

        {activeChallenges.length > 0 ? (
          <View style={styles.challengesCard}>
            <Text style={styles.challengesText}>
              {withDeadline.length > 0
                ? `⏳ ${withDeadline.length} ${withDeadline.length === 1 ? 'desafío' : 'desafíos'} · el próximo vence en ${formatTimeLeft(nextLeft ?? 0)}`
                : ''}
              {withDeadline.length > 0 && recoveries > 0 ? '\n' : ''}
              {recoveries > 0 ? `♥ ${recoveries} ${recoveries === 1 ? 'desafío' : 'desafíos'} de recuperación` : ''}
            </Text>
            <PixelButton label="Ver desafíos" variant="secondary" onPress={() => router.push('/challenges')} />
          </View>
        ) : null}

        {occurrences.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.empty}>Sin actividades programadas</Text>
            <Text style={styles.hint}>Crea tus hábitos y asígnalos a días en el Mapa.</Text>
            <PixelButton label="Ir al Mapa" onPress={() => router.push('/map')} />
          </View>
        ) : (
          occurrences.map((occurrence) => (
            <OccurrenceCard
              key={occurrence.id}
              occurrence={occurrence}
              categoryName={categoryName(occurrence.categoryId)}
              disabledReason={disabledReason}
              busy={busyId === occurrence.id}
              onComplete={() => handleMark(occurrence.id, 'COMPLETED')}
              onMiss={() => handleMark(occurrence.id, 'MISSED')}
            />
          ))
        )}

        {!todaySummary ? (
          confirmingClose ? (
            <View style={styles.confirmCard}>
              <Text style={styles.challengesText}>
                {pendingCount > 0
                  ? `¿Finalizar la jornada? ${pendingCount} ${pendingCount === 1 ? 'hábito pendiente quedará' : 'hábitos pendientes quedarán'} como no ${pendingCount === 1 ? 'cumplido' : 'cumplidos'} y ${pendingCount === 1 ? 'generará su desafío' : 'generarán sus desafíos'}.`
                  : '¿Finalizar la jornada? Podrás deshacerlo hasta las 04:00.'}
              </Text>
              <View style={styles.confirmActions}>
                <View style={styles.flex}>
                  <PixelButton label="Finalizar" onPress={handleCloseDay} loading={closing} />
                </View>
                <View style={styles.flex}>
                  <PixelButton label="Cancelar" variant="secondary" onPress={() => setConfirmingClose(false)} disabled={closing} />
                </View>
              </View>
            </View>
          ) : (
            <PixelButton
              label="Día Finalizado"
              variant="secondary"
              onPress={() => setConfirmingClose(true)}
              accessibilityHint="Cierra la jornada de hoy y muestra tu resumen"
            />
          )
        ) : null}
      </ScrollView>

      {showUndo && lastMarked ? (
        <View style={styles.undoWrapper}>
          <UndoBar
            message={
              lastMarked.status === 'COMPLETED'
                ? `¡${lastMarked.habitName} cumplido! +${lastMarked.mateLeavesReward} Hojas +${lastMarked.xpReward} XP`
                : `${lastMarked.habitName}: no cumplido`
            }
            secondsLeft={secondsLeft}
            onUndo={handleUndo}
            busy={undoing}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl * 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  title: { color: colors.navy, fontSize: 20, fontWeight: 'bold' },
  subtitle: { color: colors.textMuted, fontSize: 13 },
  emptyCard: {
    backgroundColor: colors.surface,
    borderColor: colors.navy,
    borderWidth: border.width,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  empty: { color: colors.text, fontSize: 16, fontWeight: 'bold' },
  hint: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  error: { color: colors.error, fontSize: 14, fontWeight: 'bold' },
  notice: { color: colors.leaf, fontSize: 14, fontWeight: 'bold', lineHeight: 20 },
  challengesCard: {
    backgroundColor: colors.cream,
    borderColor: colors.gold,
    borderWidth: border.width,
    padding: spacing.md,
    gap: spacing.sm,
  },
  challengesText: { color: colors.navy, fontSize: 14, fontWeight: 'bold', lineHeight: 20 },
  closeBlock: { gap: spacing.sm },
  confirmCard: {
    backgroundColor: colors.surface,
    borderColor: colors.navy,
    borderWidth: border.width,
    padding: spacing.md,
    gap: spacing.sm,
  },
  confirmActions: { flexDirection: 'row', gap: spacing.sm },
  undoWrapper: { position: 'absolute', left: spacing.md, right: spacing.md, bottom: spacing.md },
});
