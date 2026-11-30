import { create } from 'zustand';

import type { DailyMission, DailySummary, GameDate, MoodValue } from '@/domain/types';

/**
 * Misiones del día (RN-DAY-08): proyección de las ocurrencias de la jornada
 * actual. SQLite es la fuente de verdad; los servicios recargan este store.
 */
interface HabitsState {
  gameDate: GameDate | null;
  todayOccurrences: DailyMission[];
  /** Resumen de la jornada actual si ya se pulsó Día Finalizado (RN-CLOSE-06). */
  todaySummary: DailySummary | null;
  /** Último ánimo registrado en la jornada actual (RN-MOOD-08), o null. */
  todayMood: MoodValue | null;
  setToday: (
    gameDate: GameDate,
    occurrences: DailyMission[],
    summary: DailySummary | null,
    mood: MoodValue | null,
  ) => void;
  clear: () => void;
}

export const useHabitsStore = create<HabitsState>()((set) => ({
  gameDate: null,
  todayOccurrences: [],
  todaySummary: null,
  todayMood: null,
  setToday: (gameDate, todayOccurrences, todaySummary, todayMood) =>
    set({ gameDate, todayOccurrences, todaySummary, todayMood }),
  clear: () => set({ gameDate: null, todayOccurrences: [], todaySummary: null, todayMood: null }),
}));
