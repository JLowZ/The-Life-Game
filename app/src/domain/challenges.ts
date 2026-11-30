import {
  CHALLENGE_DURATION_HOURS,
  CHALLENGE_LEAVES_DIVISOR,
  CHALLENGE_XP_PERCENT,
  GRACE_HOURS,
  MAX_HP_HALF_UNITS,
  MINI_CHALLENGE_PERCENT,
  MIN_HP_HALF_UNITS,
  NORMAL_CHALLENGE_PERCENT,
  PENALTY_HP_HALF_UNITS,
  RECOVERY_HP_HALF_UNITS,
} from '@/config/game';

import type { Challenge, ChallengeStatus, ChallengeVariant, GameDate, HpHalfUnits, MoodValue } from './types';

/**
 * Desafíos (RN-DES-xx, RN-HP-03..10). Funciones puras: deciden y devuelven
 * efectos; los servicios los aplican en una transacción.
 */

const HOUR_MS = 60 * 60 * 1000;
const PERCENT = 100;

/** RN-DES-15: normal 50 %, mini 10 %, hacia arriba y mínimo 1. Aritmética entera. */
export function challengeSize(targetQuantity: number, variant: ChallengeVariant): number {
  const percent = variant === 'MINI' ? MINI_CHALLENGE_PERCENT : NORMAL_CHALLENGE_PERCENT;
  return Math.max(1, Math.ceil((targetQuantity * percent) / PERCENT));
}

/** RN-DES-06: ½ de las Hojas (hacia abajo) y 20 % de la XP. 25 Hojas → 12; 30 XP → 6. */
export function challengeRewards(leaves: number, xp: number): { leaves: number; xp: number } {
  return {
    leaves: Math.floor(leaves / CHALLENGE_LEAVES_DIVISOR),
    xp: Math.floor((xp * CHALLENGE_XP_PERCENT) / PERCENT),
  };
}

/** RN-MOOD-04..07: Desanimado / Muy mal → mini; el resto o sin registro → normal. */
export function variantForMood(lastMood: MoodValue | null): ChallengeVariant {
  return lastMood === 'DOWN' || lastMood === 'VERY_BAD' ? 'MINI' : 'NORMAL';
}

/** RN-DES-10: plazo = creación + 72 h. */
export function challengeDeadline(createdAt: Date): Date {
  return new Date(createdAt.getTime() + CHALLENGE_DURATION_HOURS * HOUR_MS);
}

/** HP siempre entre 0 y 20 (INT-03). */
export function clampHp(units: number): HpHalfUnits {
  return Math.min(MAX_HP_HALF_UNITS, Math.max(MIN_HP_HALF_UNITS, units));
}

/** RN-DES-08: vencido si now ≥ deadline (aunque aún no se haya procesado). */
export function isOverdue(challenge: Pick<Challenge, 'deadlineAt'>, now: Date): boolean {
  return challenge.deadlineAt !== null && now.getTime() >= new Date(challenge.deadlineAt).getTime();
}

/** Milisegundos que faltan para el plazo (0 si venció; null si no tiene plazo). RN-DES-16. */
export function timeLeftMs(challenge: Pick<Challenge, 'deadlineAt'>, now: Date): number | null {
  if (challenge.deadlineAt === null) return null;
  return Math.max(0, new Date(challenge.deadlineAt).getTime() - now.getTime());
}

// ---------------------------------------------------------------------------
// Completar
// ---------------------------------------------------------------------------

export type CompleteChallengeError = 'NOT_PENDING' | 'OVERDUE' | 'NOT_COMPLETABLE';

export interface CompleteChallengeEffects {
  leavesDelta: number;
  xpDelta: number;
  /** challenge-reward:<challengeId> (DATA_MODEL.md §5). */
  rewardKey: string;
  /** Unidades de HP a sumar (0 si no corresponde). */
  hpDelta: number;
  hpReason: 'RECOVERY' | 'ZERO_HP_RECOVERY' | null;
  hpKey: string | null;
  /** RN-HP-10: a 0 HP, recuperar por otra vía cancela el Superdesafío. */
  cancelSuper: boolean;
}

export type CompleteChallengeDecision =
  | { ok: true; effects: CompleteChallengeEffects }
  | { ok: false; error: CompleteChallengeError };

export function decideCompleteChallenge(context: {
  challenge: Challenge;
  now: Date;
  hpHalfUnits: HpHalfUnits;
}): CompleteChallengeDecision {
  const { challenge, now, hpHalfUnits } = context;
  if (challenge.kind === 'SUPER') return { ok: false, error: 'NOT_COMPLETABLE' }; // se completa por tareas
  if (challenge.status !== 'PENDING') return { ok: false, error: 'NOT_PENDING' }; // INT-01
  if (isOverdue(challenge, now)) return { ok: false, error: 'OVERDUE' }; // RN-DES-08, INT-07

  const atZeroHp = hpHalfUnits <= MIN_HP_HALF_UNITS;
  let hpDelta = 0;
  let hpReason: CompleteChallengeEffects['hpReason'] = null;
  let hpKey: string | null = null;
  if (challenge.kind === 'RECOVERY') {
    hpDelta = RECOVERY_HP_HALF_UNITS; // RN-HP-06
    hpReason = atZeroHp ? 'ZERO_HP_RECOVERY' : 'RECOVERY';
    hpKey = `hp-recovery:${challenge.id}`;
  } else if (atZeroHp) {
    hpDelta = RECOVERY_HP_HALF_UNITS; // RN-HP-10: a 0 HP, cualquier desafío devuelve 1 unidad
    hpReason = 'ZERO_HP_RECOVERY';
    hpKey = `hp-zero-recovery:${challenge.id}`;
  }
  return {
    ok: true,
    effects: {
      leavesDelta: challenge.mateLeavesReward,
      xpDelta: challenge.xpReward,
      rewardKey: `challenge-reward:${challenge.id}`,
      hpDelta,
      hpReason,
      hpKey,
      cancelSuper: atZeroHp && hpDelta > 0,
    },
  };
}

// ---------------------------------------------------------------------------
// Gracia y vencimiento
// ---------------------------------------------------------------------------

/**
 * RN-DES-10, INT-18: si el plazo venció con la app cerrada y aún no tuvo
 * gracia, el nuevo plazo es now + 12 h (una sola vez). Devuelve el nuevo
 * plazo o null si no corresponde.
 */
export function decideGrace(challenge: Challenge, now: Date): Date | null {
  if (challenge.kind !== 'MISSED_HABIT') return null;
  if (challenge.status !== 'PENDING' && challenge.status !== 'DECLINED') return null;
  if (challenge.graceApplied || !isOverdue(challenge, now)) return null;
  return new Date(now.getTime() + GRACE_HOURS * HOUR_MS);
}

export interface ExpiryEffects {
  /** hp-penalty:<occurrenceId>: una sola pérdida por ocurrencia (RN-HP-05, INT-02). */
  penaltyKey: string;
  deltaRequested: number;
  /** R-25: 0 si ya estaba a 0 HP. */
  deltaApplied: number;
  hpAfter: HpHalfUnits;
  /** RN-HP-06: solo si se perdió una vida de verdad. */
  createRecovery: boolean;
}

/** RN-DES-07, RN-HP-03: un desafío vencido sin completar resta 1 unidad, una vez. */
export function decideExpiry(challenge: Challenge, now: Date, hpHalfUnits: HpHalfUnits): ExpiryEffects | null {
  if (challenge.kind !== 'MISSED_HABIT' || challenge.sourceOccurrenceId === null) return null;
  if (challenge.status !== 'PENDING' && challenge.status !== 'DECLINED') return null;
  if (!isOverdue(challenge, now)) return null;
  const hpAfter = clampHp(hpHalfUnits - PENALTY_HP_HALF_UNITS);
  const deltaApplied = hpAfter - hpHalfUnits;
  return {
    penaltyKey: `hp-penalty:${challenge.sourceOccurrenceId}`,
    deltaRequested: -PENALTY_HP_HALF_UNITS,
    deltaApplied,
    hpAfter,
    createRecovery: deltaApplied < 0,
  };
}

// ---------------------------------------------------------------------------
// Variante: ánimo, rechazar el mini, pasar al normal, deshacer el rechazo
// ---------------------------------------------------------------------------

/** Nuevo estado y variante de un desafío. El servicio recalcula tamaño y título (RN-DES-15). */
export interface VariantChangeEffects {
  from: ChallengeStatus;
  to: ChallengeStatus;
  variant: ChallengeVariant;
}

/**
 * RN-MOOD-08, RN-DES-05, ESC-25: el último ánimo define la variante del MISMO
 * desafío mientras su jornada de origen siga abierta y él esté pendiente.
 * Devuelve null si no hay cambio (otra jornada, otro estado o misma variante).
 * Nunca crea otro desafío ni cambia las recompensas.
 */
export function decideMoodVariant(
  challenge: Challenge,
  lastMood: MoodValue | null,
  openGameDate: GameDate,
  now: Date,
): VariantChangeEffects | null {
  if (challenge.kind !== 'MISSED_HABIT' || challenge.status !== 'PENDING') return null;
  if (challenge.sourceGameDate !== openGameDate || isOverdue(challenge, now)) return null;
  const variant = variantForMood(lastMood);
  if (variant === challenge.variant) return null;
  return { from: 'PENDING', to: 'PENDING', variant };
}

export type VariantActionError = 'NOT_MINI' | 'NOT_DECLINED' | 'OVERDUE' | 'NOT_MISSED_HABIT';
export type VariantAction = 'DECLINE_MINI' | 'SWITCH_TO_NORMAL' | 'UNDO_DECLINE';

export type VariantActionDecision =
  | { ok: true; effects: VariantChangeEffects }
  | { ok: false; error: VariantActionError };

/**
 * Máquina de estados de BUSINESS_RULES.md §16 (RN-MOOD-06 punto 8, RN-DES-14, C-12):
 *   PENDING (MINI) ──rechazar──▶ DECLINED (MINI)
 *   DECLINED ──deshacer rechazo; en plazo──▶ PENDING (MINI)
 *   DECLINED ──pasar al normal; en plazo──▶ PENDING (NORMAL)
 * Un DECLINED que vence sin completarse pierde 1 unidad (decideExpiry).
 */
export function decideVariantAction(challenge: Challenge, action: VariantAction, now: Date): VariantActionDecision {
  if (challenge.kind !== 'MISSED_HABIT') return { ok: false, error: 'NOT_MISSED_HABIT' };
  if (isOverdue(challenge, now)) return { ok: false, error: 'OVERDUE' }; // INT-07
  if (action === 'DECLINE_MINI') {
    if (challenge.status !== 'PENDING' || challenge.variant !== 'MINI') return { ok: false, error: 'NOT_MINI' };
    return { ok: true, effects: { from: 'PENDING', to: 'DECLINED', variant: 'MINI' } };
  }
  if (challenge.status !== 'DECLINED') return { ok: false, error: 'NOT_DECLINED' };
  return {
    ok: true,
    effects: { from: 'DECLINED', to: 'PENDING', variant: action === 'SWITCH_TO_NORMAL' ? 'NORMAL' : 'MINI' },
  };
}

export const VARIANT_ACTION_ERROR_MESSAGES: Record<VariantActionError, string> = {
  NOT_MINI: 'Solo se puede rechazar un mini desafío pendiente.',
  NOT_DECLINED: 'Este desafío no está rechazado.',
  OVERDUE: 'El plazo de este desafío ya terminó.',
  NOT_MISSED_HABIT: 'Este desafío no tiene variante.',
};

export const CHALLENGE_ERROR_MESSAGES: Record<CompleteChallengeError, string> = {
  NOT_PENDING: 'Este desafío ya no está activo.',
  OVERDUE: 'El plazo de este desafío ya terminó.',
  NOT_COMPLETABLE: 'Este desafío se completa reto por reto.',
};
