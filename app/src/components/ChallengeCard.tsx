import { StyleSheet, Text, View } from 'react-native';

import { border, colors, spacing } from '@/config/theme';
import { formatTimeLeft, selfDeclarationLabel } from '@/content/challengeTexts';
import type { Challenge } from '@/domain/types';

import { PixelButton } from './PixelButton';

interface ChallengeCardProps {
  challenge: Challenge;
  /** Tiempo restante ya calculado por el dominio (null = sin plazo). */
  timeLeftMs: number | null;
  /** Mensaje empático del mini desafío (RN-MSG-03), ya elegido por quien renderiza. */
  miniMessage?: string;
  /** Texto que se muestra si el mini está rechazado. */
  declinedMessage?: string;
  busy?: boolean;
  onComplete: () => void;
  /** Mini desafío: rechazar, pasar al normal y deshacer el rechazo (RN-DES-14). */
  onDecline?: () => void;
  onSwitchToNormal?: () => void;
  onUndoDecline?: () => void;
}

const KIND_LABELS = {
  MISSED_HABIT: { NORMAL: 'Desafío', MINI: 'Mini desafío' },
  RECOVERY: 'Desafío de recuperación',
  SUPER: 'Superdesafío',
} as const;

function kindLabel(challenge: Challenge): string {
  if (challenge.kind === 'MISSED_HABIT') {
    const label = KIND_LABELS.MISSED_HABIT[challenge.variant ?? 'NORMAL'];
    return challenge.status === 'DECLINED' ? `${label} · rechazado` : label;
  }
  return KIND_LABELS[challenge.kind];
}

/**
 * Un desafío activo (RN-DES-02: los tipos se distinguen por etiqueta y color).
 * Autodeclaración con "Lo hice" (RN-DES-12) y cuenta atrás (RN-DES-16).
 * Mini desafío: mensaje empático y opción de rechazarlo (RN-MOOD-06).
 */
export function ChallengeCard({
  challenge,
  timeLeftMs,
  miniMessage,
  declinedMessage,
  busy = false,
  onComplete,
  onDecline,
  onSwitchToNormal,
  onUndoDecline,
}: ChallengeCardProps) {
  const isRecovery = challenge.kind === 'RECOVERY';
  const isMini = challenge.kind === 'MISSED_HABIT' && challenge.variant === 'MINI';
  const isDeclined = challenge.status === 'DECLINED';
  const reward = `+${challenge.mateLeavesReward} Hojas · +${challenge.xpReward} XP${isRecovery ? ' · +½ corazón' : ''}`;
  return (
    <View style={[styles.card, isRecovery ? styles.recovery : isMini ? styles.mini : styles.missed, isDeclined && styles.declined]}>
      <Text style={[styles.kind, isRecovery ? styles.kindRecovery : isMini ? styles.kindMini : styles.kindMissed]}>
        {kindLabel(challenge)}
      </Text>
      <Text style={styles.title}>{challenge.title}</Text>
      <Text style={styles.reward}>{reward}</Text>
      {timeLeftMs !== null ? (
        <Text style={styles.timer} accessibilityLabel={`Quedan ${formatTimeLeft(timeLeftMs)}`}>
          ⏳ Quedan {formatTimeLeft(timeLeftMs)}
        </Text>
      ) : (
        <Text style={styles.noDeadline}>Sin plazo: hazlo cuando puedas.</Text>
      )}

      {isDeclined ? (
        <>
          {declinedMessage ? <Text style={styles.message}>{declinedMessage}</Text> : null}
          <View style={styles.row}>
            <View style={styles.flex}>
              <PixelButton
                label="Pasar al normal"
                onPress={() => onSwitchToNormal?.()}
                loading={busy}
                accessibilityHint="Cambia el mini desafío rechazado por el desafío normal"
              />
            </View>
            <View style={styles.flex}>
              <PixelButton
                label="Deshacer rechazo"
                variant="secondary"
                onPress={() => onUndoDecline?.()}
                disabled={busy}
                accessibilityHint="Vuelve a activar el mini desafío"
              />
            </View>
          </View>
        </>
      ) : (
        <>
          {isMini && miniMessage ? <Text style={styles.message}>{miniMessage}</Text> : null}
          {!isRecovery && !isMini ? (
            <Text style={styles.hint}>Si no lo completas a tiempo, perderás medio corazón.</Text>
          ) : null}
          <PixelButton
            label={selfDeclarationLabel(challenge.targetQuantity, challenge.unit)}
            onPress={onComplete}
            loading={busy}
            accessibilityHint="Confirma que cumpliste este desafío"
          />
          {isMini && onDecline ? (
            <PixelButton
              label="Rechazar mini desafío"
              variant="secondary"
              onPress={onDecline}
              disabled={busy}
              accessibilityHint="Podrás pasarte al normal o deshacer el rechazo mientras esté en plazo"
            />
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: border.width, padding: spacing.md, gap: spacing.xs, backgroundColor: colors.surface },
  missed: { borderColor: colors.gold },
  mini: { borderColor: colors.leaf },
  recovery: { borderColor: colors.heart },
  declined: { borderColor: colors.silver, backgroundColor: colors.background },
  kind: { fontSize: 12, fontWeight: 'bold', textTransform: 'uppercase' },
  kindMissed: { color: colors.gourd },
  kindMini: { color: colors.leaf },
  kindRecovery: { color: colors.heart },
  title: { color: colors.navy, fontSize: 17, fontWeight: 'bold' },
  reward: { color: colors.textMuted, fontSize: 13 },
  timer: { color: colors.navy, fontSize: 14, fontWeight: 'bold' },
  noDeadline: { color: colors.textMuted, fontSize: 13 },
  hint: { color: colors.textMuted, fontSize: 12 },
  message: { color: colors.text, fontSize: 13, lineHeight: 18, fontStyle: 'italic' },
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
});
