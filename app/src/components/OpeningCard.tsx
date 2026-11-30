import { StyleSheet, Text, View } from 'react-native';

import { border, colors, spacing } from '@/config/theme';
import { MOOD_LABELS, MOOD_OPTION_LABELS } from '@/content/dayTexts';
import { MOOD_VALUES } from '@/domain/mood';
import type { MoodValue } from '@/domain/types';

import { ChoiceChips } from './ChoiceChips';

interface OpeningCardProps {
  /** Frase según el ánimo, ya con el propósito. */
  moodLine: string;
  /** Aviso de la posible pérdida (RN-MOOD-04), o null. */
  reminder: string | null;
  /** Nombre visible de la categoría y su frase. */
  categoryName: string;
  categoryLine: string;
  mood: MoodValue | null;
  /** Motivo por el que no se puede cambiar el ánimo (jornada finalizada), o undefined. */
  disabledReason?: string;
  busy?: boolean;
  onSelectMood: (mood: MoodValue) => void;
}

const MOOD_OPTIONS = MOOD_VALUES.map((value) => ({ value, label: MOOD_OPTION_LABELS[value] }));

/**
 * Mensaje de apertura y, debajo, el selector de ánimo (RN-MOOD-02).
 * Presentacional: los textos ya vienen elegidos por `messageLibrary`.
 */
export function OpeningCard({
  moodLine,
  reminder,
  categoryName,
  categoryLine,
  mood,
  disabledReason,
  busy = false,
  onSelectMood,
}: OpeningCardProps) {
  return (
    <View style={styles.card}>
      <Text style={styles.moodLine}>{moodLine}</Text>
      {reminder ? <Text style={styles.reminder}>♥ {reminder}</Text> : null}
      <Text style={styles.tip}>
        {categoryName ? <Text style={styles.tipCategory}>{categoryName}: </Text> : null}
        {categoryLine}
      </Text>

      <Text style={styles.question} accessibilityRole="header">
        ¿Cómo te sientes hoy?
      </Text>
      {disabledReason ? (
        <Text style={styles.hint}>
          {mood ? `Ánimo de hoy: ${MOOD_LABELS[mood]}. ` : ''}
          {disabledReason}
        </Text>
      ) : (
        <View style={busy ? styles.busy : undefined} pointerEvents={busy ? 'none' : 'auto'}>
          <ChoiceChips
            options={MOOD_OPTIONS}
            selected={mood ? [mood] : []}
            onToggle={onSelectMood}
            accessibilityLabel="Estado de ánimo de hoy"
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.navy,
    borderWidth: border.width,
    padding: spacing.md,
    gap: spacing.sm,
  },
  moodLine: { color: colors.navy, fontSize: 16, fontWeight: 'bold', lineHeight: 22 },
  reminder: { color: colors.heart, fontSize: 13, fontWeight: 'bold', lineHeight: 18 },
  tip: { color: colors.text, fontSize: 14, lineHeight: 20 },
  tipCategory: { fontWeight: 'bold', color: colors.gourd },
  question: { color: colors.navy, fontSize: 14, fontWeight: 'bold', marginTop: spacing.xs },
  hint: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  busy: { opacity: 0.6 },
});
