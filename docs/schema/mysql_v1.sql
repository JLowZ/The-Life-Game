-- =====================================================================
-- The Life Game · Base de datos v1 (Entrega 1) · versión MySQL / MariaDB
-- Equipo TechPhic · 2026-11-29
--
-- Para importar en XAMPP / phpMyAdmin (pestaña "Importar") o con:
--   mysql -u root < mysql_v1.sql
-- Probado con MariaDB 10.4 (XAMPP). Compatible con MySQL 8.
--
-- IMPORTANTE (decisión P-57): en la Entrega 1 la app funciona SIN servidor.
-- La base de datos real vive en el teléfono, en SQLite
-- (docs/schema/sqlite_v1.sql, migraciones en app/src/database/migrations/).
-- Este archivo es la MISMA estructura traducida a MySQL, lista para la
-- Fase 2 (backend con Express + MySQL). Incluye:
--   1. la estructura completa (17 tablas);
--   2. la semilla de las 17 categorías de hábitos;
--   3. un usuario de ejemplo ("Demo") con dos jornadas, para ver datos reales.
--      Ese usuario NO sirve para iniciar sesión en la app: las cuentas se
--      crean en el teléfono.
--
-- Traducción desde SQLite (DATA_MODEL.md §1):
--   * IDs UUID v4: CHAR(36).        * Marcas de tiempo UTC: DATETIME(3).
--   * game_date: DATE.              * Booleanos: TINYINT(1) con CHECK 0/1.
--   * Enumeraciones: VARCHAR + CHECK (sin ENUM, por portabilidad).
--   * Claves foráneas declaradas a nivel de tabla (MySQL ignora las
--     REFERENCES escritas dentro de la columna).
--   * El índice único parcial "un Superdesafío activo por usuario" no existe
--     en MySQL: esa regla (INT-06) la valida el servicio.
-- =====================================================================

CREATE DATABASE IF NOT EXISTS the_life_game
  DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE the_life_game;

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- ---------------------------------------------------------------------
-- 1. Cuenta y perfil
-- ---------------------------------------------------------------------

-- Cuenta. La contraseña se guarda como hash con sal, nunca en claro (RN-AUTH-05).
CREATE TABLE IF NOT EXISTS users (
  id                      CHAR(36)     NOT NULL,
  username                VARCHAR(30)  NOT NULL,                 -- como lo escribió
  username_normalized     VARCHAR(30)  NOT NULL,                 -- minúsculas (RN-AUTH-02)
  email                   VARCHAR(254) NOT NULL,                 -- guardado en minúsculas
  password_hash           VARCHAR(255) NOT NULL,
  password_salt           VARCHAR(255) NOT NULL,
  password_algo           VARCHAR(32)  NOT NULL,                 -- p. ej. 'SHA256_SALT_V1'
  purpose                 VARCHAR(500) NULL,                     -- propósito (onboarding)
  privacy_accepted_at     DATETIME(3)  NOT NULL,                 -- C-25
  onboarding_completed_at DATETIME(3)  NULL,
  created_at              DATETIME(3)  NOT NULL,
  updated_at              DATETIME(3)  NOT NULL,
  version                 INT          NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY ux_users_username (username_normalized),
  UNIQUE KEY ux_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Estado de juego (1:1 con users). Los saldos son una caché verificable de los libros (R-06).
CREATE TABLE IF NOT EXISTS player_profiles (
  user_id                 CHAR(36)     NOT NULL,
  level                   INT          NOT NULL,
  xp_total                INT          NOT NULL,
  mate_leaves_balance     INT          NOT NULL,                 -- Hojas de mate
  hp_half_units           INT          NOT NULL,                 -- 0..20 = 10 corazones
  perfect_streak          INT          NOT NULL,
  avatar_appearance       TEXT         NULL,                     -- JSON; NULL = avatar fijo (E1)
  last_closed_game_date   DATE         NULL,
  updated_at              DATETIME(3)  NOT NULL,
  version                 INT          NOT NULL DEFAULT 1,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_profiles_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT ck_profiles_level   CHECK (level >= 0),
  CONSTRAINT ck_profiles_xp      CHECK (xp_total >= 0),
  CONSTRAINT ck_profiles_leaves  CHECK (mate_leaves_balance >= 0),        -- INT-05
  CONSTRAINT ck_profiles_hp      CHECK (hp_half_units BETWEEN 0 AND 20),  -- INT-03
  CONSTRAINT ck_profiles_streak  CHECK (perfect_streak >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Catálogo fijo de categorías (P-42, P-59). Se siembra abajo.
CREATE TABLE IF NOT EXISTS habit_categories (
  id                      VARCHAR(32)  NOT NULL,                 -- código estable
  name                    VARCHAR(64)  NOT NULL,                 -- nombre en español
  sort_order              INT          NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Metas del onboarding (texto libre + categoría).
CREATE TABLE IF NOT EXISTS user_goals (
  id                      CHAR(36)     NOT NULL,
  user_id                 CHAR(36)     NOT NULL,
  `text`                  VARCHAR(200) NOT NULL,
  category_id             VARCHAR(32)  NOT NULL,
  sort_order              INT          NOT NULL DEFAULT 0,
  archived_at             DATETIME(3)  NULL,
  created_at              DATETIME(3)  NOT NULL,
  updated_at              DATETIME(3)  NOT NULL,
  PRIMARY KEY (id),
  KEY ix_user_goals_user (user_id),
  CONSTRAINT fk_goals_user     FOREIGN KEY (user_id)     REFERENCES users(id),
  CONSTRAINT fk_goals_category FOREIGN KEY (category_id) REFERENCES habit_categories(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 2. Hábitos
-- ---------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS habits (
  id                      CHAR(36)     NOT NULL,
  user_id                 CHAR(36)     NOT NULL,
  origin                  VARCHAR(16)  NOT NULL,
  category_id             VARCHAR(32)  NOT NULL,                 -- RN-HAB-09
  name                    VARCHAR(100) NOT NULL,
  target_quantity         INT          NOT NULL,                 -- RN-HAB-08
  unit                    VARCHAR(32)  NOT NULL,
  mate_leaves_reward      INT          NOT NULL,
  xp_reward               INT          NOT NULL,
  archived_at             DATETIME(3)  NULL,                     -- borrado lógico (R-14)
  created_at              DATETIME(3)  NOT NULL,
  updated_at              DATETIME(3)  NOT NULL,
  version                 INT          NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  KEY ix_habits_user (user_id, archived_at),
  CONSTRAINT fk_habits_user     FOREIGN KEY (user_id)     REFERENCES users(id),
  CONSTRAINT fk_habits_category FOREIGN KEY (category_id) REFERENCES habit_categories(id),
  CONSTRAINT ck_habits_origin   CHECK (origin IN ('RECOMMENDED','CUSTOM')),
  CONSTRAINT ck_habits_quantity CHECK (target_quantity > 0),
  CONSTRAINT ck_habits_leaves   CHECK (mate_leaves_reward IN (0,5,10,15,20,25,30)), -- INT-04
  CONSTRAINT ck_habits_xp       CHECK (xp_reward IN (0,10,20,30,40,50))           -- INT-04
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Programación: semanal (máscara de días) o en una fecha concreta.
-- weekdays: bit 0 = lunes … bit 6 = domingo (1..127).
CREATE TABLE IF NOT EXISTS habit_schedules (
  id                      CHAR(36)     NOT NULL,
  habit_id                CHAR(36)     NOT NULL,
  type                    VARCHAR(16)  NOT NULL,
  weekdays                INT          NULL,
  specific_date           DATE         NULL,
  valid_from              DATE         NOT NULL,
  valid_to                DATE         NULL,                     -- NULL = sin fin
  created_at              DATETIME(3)  NOT NULL,
  updated_at              DATETIME(3)  NOT NULL,
  version                 INT          NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  KEY ix_habit_schedules_habit (habit_id),
  CONSTRAINT fk_schedules_habit FOREIGN KEY (habit_id) REFERENCES habits(id),
  CONSTRAINT ck_schedules_type  CHECK (type IN ('WEEKLY','SPECIFIC_DATE')),
  CONSTRAINT ck_schedules_days  CHECK (weekdays IS NULL OR weekdays BETWEEN 1 AND 127),
  CONSTRAINT ck_schedules_shape CHECK (
    (type = 'WEEKLY'        AND weekdays IS NOT NULL AND specific_date IS NULL) OR
    (type = 'SPECIFIC_DATE' AND weekdays IS NULL     AND specific_date IS NOT NULL)
  ),
  CONSTRAINT ck_schedules_range CHECK (valid_to IS NULL OR valid_to >= valid_from)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Historial de cumplimiento: una fila por hábito y jornada, con copia de los
-- valores del hábito en ese momento (R-13). Inmutable al cerrar la jornada.
CREATE TABLE IF NOT EXISTS habit_occurrences (
  id                          CHAR(36)     NOT NULL,
  user_id                     CHAR(36)     NOT NULL,
  habit_id                    CHAR(36)     NOT NULL,
  game_date                   DATE         NOT NULL,
  status                      VARCHAR(16)  NOT NULL,
  habit_name_snapshot         VARCHAR(100) NOT NULL,
  category_id_snapshot        VARCHAR(32)  NOT NULL,
  target_quantity_snapshot    INT          NOT NULL,
  unit_snapshot               VARCHAR(32)  NOT NULL,
  mate_leaves_reward_snapshot INT          NOT NULL,
  xp_reward_snapshot          INT          NOT NULL,
  resolved_at                 DATETIME(3)  NULL,                 -- hora real (ventana de 10 s)
  resolution_source           VARCHAR(16)  NULL,
  resolution_seq              INT          NOT NULL DEFAULT 0,   -- nº de marcados (idempotencia)
  created_at                  DATETIME(3)  NOT NULL,
  updated_at                  DATETIME(3)  NOT NULL,
  version                     INT          NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY ux_occurrences_habit_date (habit_id, game_date),   -- P-43: una por día
  KEY ix_occurrences_user_date (user_id, game_date),
  CONSTRAINT fk_occurrences_user  FOREIGN KEY (user_id)  REFERENCES users(id),
  CONSTRAINT fk_occurrences_habit FOREIGN KEY (habit_id) REFERENCES habits(id),
  CONSTRAINT ck_occurrences_status   CHECK (status IN ('PENDING','COMPLETED','MISSED','CANCELLED','PAUSED')),
  CONSTRAINT ck_occurrences_quantity CHECK (target_quantity_snapshot > 0),
  CONSTRAINT ck_occurrences_leaves   CHECK (mate_leaves_reward_snapshot IN (0,5,10,15,20,25,30)),
  CONSTRAINT ck_occurrences_xp       CHECK (xp_reward_snapshot IN (0,10,20,30,40,50)),
  CONSTRAINT ck_occurrences_source   CHECK (resolution_source IS NULL OR resolution_source IN ('USER','DAY_CLOSE')),
  CONSTRAINT ck_occurrences_resolved CHECK ((status = 'PENDING') = (resolved_at IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 3. Estado de ánimo
-- ---------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS mood_entries (
  id                      CHAR(36)     NOT NULL,
  user_id                 CHAR(36)     NOT NULL,
  game_date               DATE         NOT NULL,
  mood                    VARCHAR(16)  NOT NULL,
  recorded_at             DATETIME(3)  NOT NULL,                 -- el último de la jornada manda (C-28)
  PRIMARY KEY (id),
  KEY ix_mood_user_date (user_id, game_date, recorded_at),
  CONSTRAINT fk_mood_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT ck_mood_value CHECK (mood IN ('VERY_HAPPY','GOOD','NEUTRAL','DOWN','VERY_BAD'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 4. Libros de movimientos (SOLO INSERT).
--    source_type + source_id son una referencia polimórfica (sin FK).
-- ---------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS currency_transactions (
  id                      CHAR(36)     NOT NULL,
  user_id                 CHAR(36)     NOT NULL,
  amount                  INT          NOT NULL,                 -- con signo
  type                    VARCHAR(24)  NOT NULL,
  source_type             VARCHAR(24)  NOT NULL,
  source_id               CHAR(36)     NOT NULL,
  idempotency_key         VARCHAR(120) NOT NULL,                 -- INT-01, INT-16
  balance_after           INT          NOT NULL,
  created_at              DATETIME(3)  NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY ux_currency_idempotency (idempotency_key),
  KEY ix_currency_user (user_id, created_at),
  CONSTRAINT fk_currency_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT ck_currency_amount  CHECK (amount <> 0),
  CONSTRAINT ck_currency_type    CHECK (type IN ('HABIT_REWARD','CHALLENGE_REWARD','MISSION_REWARD','REWARD_REDEMPTION','COSMETIC_PURCHASE','UNDO_REVERSAL')),
  CONSTRAINT ck_currency_balance CHECK (balance_after >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS xp_transactions (
  id                      CHAR(36)     NOT NULL,
  user_id                 CHAR(36)     NOT NULL,
  amount                  INT          NOT NULL,
  type                    VARCHAR(24)  NOT NULL,
  source_type             VARCHAR(24)  NOT NULL,
  source_id               CHAR(36)     NOT NULL,
  idempotency_key         VARCHAR(120) NOT NULL,
  xp_total_after          INT          NOT NULL,
  created_at              DATETIME(3)  NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY ux_xp_idempotency (idempotency_key),
  KEY ix_xp_user (user_id, created_at),
  CONSTRAINT fk_xp_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT ck_xp_amount CHECK (amount <> 0),
  CONSTRAINT ck_xp_type   CHECK (type IN ('HABIT_REWARD','CHALLENGE_REWARD','MISSION_REWARD','UNDO_REVERSAL')),
  CONSTRAINT ck_xp_total  CHECK (xp_total_after >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hp_ledger_entries (
  id                      CHAR(36)     NOT NULL,
  user_id                 CHAR(36)     NOT NULL,
  reason                  VARCHAR(24)  NOT NULL,
  delta_requested         INT          NOT NULL,
  delta_applied           INT          NOT NULL,                 -- 0 si ya estaba en 0 (R-25)
  source_type             VARCHAR(24)  NOT NULL,
  source_id               CHAR(36)     NOT NULL,
  idempotency_key         VARCHAR(120) NOT NULL,                 -- INT-02
  hp_after                INT          NOT NULL,
  created_at              DATETIME(3)  NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY ux_hp_idempotency (idempotency_key),
  KEY ix_hp_user (user_id, created_at),
  CONSTRAINT fk_hp_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT ck_hp_reason CHECK (reason IN ('MISSED_HABIT_PENALTY','RECOVERY','ZERO_HP_RECOVERY','SUPER_CHALLENGE')),
  CONSTRAINT ck_hp_after  CHECK (hp_after BETWEEN 0 AND 20)      -- INT-03
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 5. Desafíos
-- ---------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS challenges (
  id                      CHAR(36)     NOT NULL,
  user_id                 CHAR(36)     NOT NULL,
  kind                    VARCHAR(16)  NOT NULL,
  variant                 VARCHAR(8)   NULL,                     -- solo MISSED_HABIT
  source_occurrence_id    CHAR(36)     NULL,                     -- INT-06 (R-15)
  source_game_date        DATE         NULL,
  source_penalty_id       CHAR(36)     NULL,                     -- 1 recuperación por vida perdida (P-12)
  habit_id                CHAR(36)     NULL,
  title                   VARCHAR(200) NOT NULL,
  target_quantity         INT          NULL,
  unit                    VARCHAR(32)  NULL,
  status                  VARCHAR(16)  NOT NULL,
  deadline_at             DATETIME(3)  NULL,                     -- created_at + 72 h (solo MISSED_HABIT)
  grace_applied           TINYINT(1)   NOT NULL DEFAULT 0,       -- INT-18
  declined_at             DATETIME(3)  NULL,
  mate_leaves_reward      INT          NOT NULL,                 -- floor(Hojas/2)
  xp_reward               INT          NOT NULL,                 -- 20 % de la XP
  completed_at            DATETIME(3)  NULL,
  resolved_at             DATETIME(3)  NULL,
  created_at              DATETIME(3)  NOT NULL,
  updated_at              DATETIME(3)  NOT NULL,
  version                 INT          NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY ux_challenges_occurrence (source_occurrence_id),
  UNIQUE KEY ux_challenges_penalty (source_penalty_id),
  KEY ix_challenges_user_status (user_id, status, deadline_at),
  CONSTRAINT fk_challenges_user       FOREIGN KEY (user_id)              REFERENCES users(id),
  CONSTRAINT fk_challenges_occurrence FOREIGN KEY (source_occurrence_id) REFERENCES habit_occurrences(id),
  CONSTRAINT fk_challenges_penalty    FOREIGN KEY (source_penalty_id)    REFERENCES hp_ledger_entries(id),
  CONSTRAINT fk_challenges_habit      FOREIGN KEY (habit_id)             REFERENCES habits(id),
  CONSTRAINT ck_challenges_kind     CHECK (kind IN ('MISSED_HABIT','RECOVERY','SUPER')),
  CONSTRAINT ck_challenges_variant  CHECK (variant IS NULL OR variant IN ('NORMAL','MINI')),
  CONSTRAINT ck_challenges_quantity CHECK (target_quantity IS NULL OR target_quantity > 0),
  CONSTRAINT ck_challenges_status   CHECK (status IN ('PENDING','COMPLETED','DECLINED','EXPIRED','CANCELLED')),
  CONSTRAINT ck_challenges_grace    CHECK (grace_applied IN (0,1)),
  CONSTRAINT ck_challenges_rewards  CHECK (mate_leaves_reward >= 0 AND xp_reward >= 0),
  -- Forma de cada tipo de desafío (RN-DES-02):
  CONSTRAINT ck_challenges_shape CHECK (
    (kind = 'MISSED_HABIT'
       AND variant IS NOT NULL AND source_occurrence_id IS NOT NULL
       AND source_game_date IS NOT NULL AND habit_id IS NOT NULL
       AND deadline_at IS NOT NULL AND source_penalty_id IS NULL
       AND target_quantity IS NOT NULL AND unit IS NOT NULL)
    OR
    (kind = 'RECOVERY'
       AND variant IS NULL AND source_occurrence_id IS NULL
       AND source_penalty_id IS NOT NULL AND habit_id IS NOT NULL
       AND deadline_at IS NULL
       AND target_quantity IS NOT NULL AND unit IS NOT NULL)
    OR
    (kind = 'SUPER'
       AND variant IS NULL AND source_occurrence_id IS NULL
       AND source_penalty_id IS NULL AND deadline_at IS NULL
       AND mate_leaves_reward = 0 AND xp_reward = 0)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Retos del Superdesafío: uno por hábito activo.
CREATE TABLE IF NOT EXISTS super_challenge_tasks (
  id                      CHAR(36)     NOT NULL,
  challenge_id            CHAR(36)     NOT NULL,
  habit_id                CHAR(36)     NOT NULL,
  title                   VARCHAR(200) NOT NULL,
  target_quantity         INT          NOT NULL,
  unit                    VARCHAR(32)  NOT NULL,
  status                  VARCHAR(16)  NOT NULL,
  completed_at            DATETIME(3)  NULL,
  PRIMARY KEY (id),
  UNIQUE KEY ux_super_tasks (challenge_id, habit_id),
  CONSTRAINT fk_super_tasks_challenge FOREIGN KEY (challenge_id) REFERENCES challenges(id),
  CONSTRAINT fk_super_tasks_habit     FOREIGN KEY (habit_id)     REFERENCES habits(id),
  CONSTRAINT ck_super_tasks_quantity CHECK (target_quantity > 0),
  CONSTRAINT ck_super_tasks_status   CHECK (status IN ('PENDING','COMPLETED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 6. Misiones secundarias (máximo 3 por jornada: INT-20, en el servicio)
-- ---------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS user_missions (
  id                      CHAR(36)     NOT NULL,
  user_id                 CHAR(36)     NOT NULL,
  game_date               DATE         NOT NULL,
  category_id             VARCHAR(32)  NOT NULL,
  description             VARCHAR(200) NOT NULL,                 -- sugerida y editable (C-31)
  target_quantity         INT          NOT NULL,
  unit                    VARCHAR(32)  NOT NULL,
  mate_leaves_reward      INT          NOT NULL,                 -- copia de 20
  xp_reward               INT          NOT NULL,                 -- copia de 20
  status                  VARCHAR(16)  NOT NULL,
  accepted_at             DATETIME(3)  NOT NULL,
  completed_at            DATETIME(3)  NULL,
  PRIMARY KEY (id),
  KEY ix_missions_user_date (user_id, game_date),
  CONSTRAINT fk_missions_user     FOREIGN KEY (user_id)     REFERENCES users(id),
  CONSTRAINT fk_missions_category FOREIGN KEY (category_id) REFERENCES habit_categories(id),
  CONSTRAINT ck_missions_quantity  CHECK (target_quantity > 0),
  CONSTRAINT ck_missions_rewards   CHECK (mate_leaves_reward >= 0 AND xp_reward >= 0),
  CONSTRAINT ck_missions_status    CHECK (status IN ('ACCEPTED','COMPLETED','ABANDONED')),
  CONSTRAINT ck_missions_completed CHECK ((status = 'COMPLETED') = (completed_at IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 7. Jornadas cerradas (Mapa)
-- ---------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS daily_summaries (
  id                      CHAR(36)     NOT NULL,
  user_id                 CHAR(36)     NOT NULL,
  game_date               DATE         NOT NULL,
  scheduled_count         INT          NOT NULL,
  completed_count         INT          NOT NULL,
  missed_count            INT          NOT NULL,
  classification          VARCHAR(16)  NOT NULL,
  last_mood               VARCHAR(16)  NULL,
  streak_before           INT          NOT NULL,                 -- para deshacer (RN-CLOSE-09)
  streak_after            INT          NOT NULL,
  message_id              VARCHAR(64)  NULL,
  close_source            VARCHAR(8)   NOT NULL,
  closed_at               DATETIME(3)  NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY ux_summaries_user_date (user_id, game_date),        -- INT-09
  CONSTRAINT fk_summaries_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT ck_summaries_counts CHECK (scheduled_count >= 0 AND completed_count >= 0 AND missed_count >= 0
                                        AND completed_count + missed_count <= scheduled_count),
  CONSTRAINT ck_summaries_class  CHECK (classification IN ('PERFECT','VERY_GOOD','PARTIAL','CRITICAL','NO_ACTIVITY','PAUSED')),
  CONSTRAINT ck_summaries_mood   CHECK (last_mood IS NULL OR last_mood IN ('VERY_HAPPY','GOOD','NEUTRAL','DOWN','VERY_BAD')),
  CONSTRAINT ck_summaries_streak CHECK (streak_before >= 0 AND streak_after >= 0),
  CONSTRAINT ck_summaries_source CHECK (close_source IN ('MANUAL','AUTO'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 8. Tienda: recompensas reales
-- ---------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS rewards (
  id                      CHAR(36)     NOT NULL,
  owner_user_id           CHAR(36)     NULL,                     -- NULL = catálogo del equipo
  type                    VARCHAR(16)  NOT NULL,
  name                    VARCHAR(100) NOT NULL,
  description             VARCHAR(500) NULL,
  cost_mate_leaves        INT          NOT NULL,
  min_level               INT          NULL,
  cosmetic_slot           VARCHAR(8)   NULL,
  asset_key               VARCHAR(64)  NULL,
  is_active               TINYINT(1)   NOT NULL DEFAULT 1,
  archived_at             DATETIME(3)  NULL,
  created_at              DATETIME(3)  NOT NULL,
  updated_at              DATETIME(3)  NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT fk_rewards_owner FOREIGN KEY (owner_user_id) REFERENCES users(id),
  CONSTRAINT ck_rewards_type     CHECK (type IN ('REAL_LIFE','COSMETIC')),
  CONSTRAINT ck_rewards_slot     CHECK (cosmetic_slot IS NULL OR cosmetic_slot IN ('HEAD','FACE','NECK','CHEST','HANDS','LEGS','FEET')),
  CONSTRAINT ck_rewards_active   CHECK (is_active IN (0,1)),
  CONSTRAINT ck_rewards_owner    CHECK (type = 'REAL_LIFE' OR owner_user_id IS NULL),
  CONSTRAINT ck_rewards_cosmetic CHECK (type = 'COSMETIC'  OR (min_level IS NULL AND cosmetic_slot IS NULL)),
  CONSTRAINT ck_rewards_cost     CHECK (cost_mate_leaves > 0 AND (type <> 'REAL_LIFE' OR cost_mate_leaves >= 20)) -- C-30
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reward_redemptions (
  id                      CHAR(36)     NOT NULL,                 -- = operationId
  user_id                 CHAR(36)     NOT NULL,
  reward_id               CHAR(36)     NOT NULL,
  name_snapshot           VARCHAR(100) NOT NULL,
  cost_snapshot           INT          NOT NULL,
  currency_transaction_id CHAR(36)     NOT NULL,
  redeemed_at             DATETIME(3)  NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY ux_redemptions_transaction (currency_transaction_id),
  CONSTRAINT fk_redemptions_user        FOREIGN KEY (user_id)                 REFERENCES users(id),
  CONSTRAINT fk_redemptions_reward      FOREIGN KEY (reward_id)               REFERENCES rewards(id),
  CONSTRAINT fk_redemptions_transaction FOREIGN KEY (currency_transaction_id) REFERENCES currency_transactions(id),
  CONSTRAINT ck_redemptions_cost CHECK (cost_snapshot > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 9. Semilla: categorías (P-42 y P-59)
-- ---------------------------------------------------------------------

INSERT IGNORE INTO habit_categories (id, name, sort_order) VALUES
  ('PERSONAL_DEVELOPMENT', 'Desarrollo personal general', 0),
  ('EXERCISE',             'Ejercicio',                   1),
  ('STUDY',                'Estudio',                     2),
  ('READING',              'Lectura',                     3),
  ('ART',                  'Arte y creatividad',          4),
  ('MINDFULNESS',          'Mindfulness',                 5),
  ('HEALTH',               'Salud y alimentación',        6),
  ('SELF_CARE',            'Autocuidado',                 7),
  ('HOME',                 'Hogar y orden',               8),
  ('FINANCE',              'Finanzas personales',         9),
  ('SOCIAL',               'Relaciones y vida social',   10),
  ('WORK',                 'Trabajo y productividad',    11),
  ('SPIRITUALITY',         'Espiritualidad',             12),
  ('DIGITAL_WELLBEING',    'Bienestar digital',          13),
  ('HOBBIES',              'Ocio y hobbies',             14),
  ('COMMUNITY',            'Voluntariado y comunidad',   15),
  ('OTHER',                'Otro',                       16);

-- ---------------------------------------------------------------------
-- 10. Datos de ejemplo (usuario "Demo", jornadas del 27 y 28-nov-2026)
--     Horas en UTC (Colombia = UTC-5: las 04:00 locales son las 09:00 UTC).
--
--     27-nov: cumple sus 2 hábitos → PERFECT, racha 1.
--     28-nov: cumple "Leer", completa una misión secundaria y canjea una
--             recompensa; "Caminar" queda incumplido al cierre automático de
--             las 04:00 → PARTIAL (50 %), racha 0 y un desafío (normal, 50 %).
--     Saldos finales: 15 Hojas, 70 XP (nivel 0), 20 de 20 unidades de HP.
-- ---------------------------------------------------------------------

INSERT IGNORE INTO users (id, username, username_normalized, email, password_hash, password_salt, password_algo,
                          purpose, privacy_accepted_at, onboarding_completed_at, created_at, updated_at, version) VALUES
  ('d0000000-0000-4000-8000-000000000001', 'Demo', 'demo', 'demo@example.com',
   'DATO_DE_EJEMPLO_SIN_CONTRASENA', 'DATO_DE_EJEMPLO', 'SHA256_SALT_V1',
   'Ser constante con mis hábitos', '2026-11-27 13:00:00.000', '2026-11-27 13:05:00.000',
   '2026-11-27 13:00:00.000', '2026-11-27 13:05:00.000', 1);

INSERT IGNORE INTO player_profiles (user_id, level, xp_total, mate_leaves_balance, hp_half_units, perfect_streak,
                                    avatar_appearance, last_closed_game_date, updated_at, version) VALUES
  ('d0000000-0000-4000-8000-000000000001', 0, 70, 15, 20, 0, NULL, '2026-11-28', '2026-11-29 09:00:00.000', 1);

INSERT IGNORE INTO user_goals (id, user_id, `text`, category_id, sort_order, archived_at, created_at, updated_at) VALUES
  ('d0000000-0000-4000-8000-000000000101', 'd0000000-0000-4000-8000-000000000001',
   'Leer un libro al mes', 'READING', 0, NULL, '2026-11-27 13:05:00.000', '2026-11-27 13:05:00.000');

INSERT IGNORE INTO habits (id, user_id, origin, category_id, name, target_quantity, unit, mate_leaves_reward, xp_reward,
                           archived_at, created_at, updated_at, version) VALUES
  ('d0000000-0000-4000-8000-000000000201', 'd0000000-0000-4000-8000-000000000001', 'RECOMMENDED', 'READING',
   'Leer', 10, 'PAGES', 10, 20, NULL, '2026-11-27 13:10:00.000', '2026-11-27 13:10:00.000', 1),
  ('d0000000-0000-4000-8000-000000000202', 'd0000000-0000-4000-8000-000000000001', 'CUSTOM', 'EXERCISE',
   'Caminar', 20, 'MINUTES', 5, 10, NULL, '2026-11-27 13:12:00.000', '2026-11-27 13:12:00.000', 1);

INSERT IGNORE INTO habit_schedules (id, habit_id, type, weekdays, specific_date, valid_from, valid_to,
                                    created_at, updated_at, version) VALUES
  ('d0000000-0000-4000-8000-000000000301', 'd0000000-0000-4000-8000-000000000201', 'WEEKLY', 127, NULL,
   '2026-11-27', NULL, '2026-11-27 13:10:00.000', '2026-11-27 13:10:00.000', 1),
  ('d0000000-0000-4000-8000-000000000302', 'd0000000-0000-4000-8000-000000000202', 'WEEKLY', 127, NULL,
   '2026-11-27', NULL, '2026-11-27 13:12:00.000', '2026-11-27 13:12:00.000', 1);

INSERT IGNORE INTO habit_occurrences (id, user_id, habit_id, game_date, status, habit_name_snapshot, category_id_snapshot,
                                      target_quantity_snapshot, unit_snapshot, mate_leaves_reward_snapshot, xp_reward_snapshot,
                                      resolved_at, resolution_source, resolution_seq, created_at, updated_at, version) VALUES
  ('d0000000-0000-4000-8000-000000000401', 'd0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000201',
   '2026-11-27', 'COMPLETED', 'Leer', 'READING', 10, 'PAGES', 10, 20,
   '2026-11-27 23:00:00.000', 'USER', 1, '2026-11-27 13:10:00.000', '2026-11-27 23:00:00.000', 2),
  ('d0000000-0000-4000-8000-000000000402', 'd0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000202',
   '2026-11-27', 'COMPLETED', 'Caminar', 'EXERCISE', 20, 'MINUTES', 5, 10,
   '2026-11-27 23:30:00.000', 'USER', 1, '2026-11-27 13:12:00.000', '2026-11-27 23:30:00.000', 2),
  ('d0000000-0000-4000-8000-000000000403', 'd0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000201',
   '2026-11-28', 'COMPLETED', 'Leer', 'READING', 10, 'PAGES', 10, 20,
   '2026-11-28 22:00:00.000', 'USER', 1, '2026-11-28 14:00:00.000', '2026-11-28 22:00:00.000', 2),
  ('d0000000-0000-4000-8000-000000000404', 'd0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000202',
   '2026-11-28', 'MISSED', 'Caminar', 'EXERCISE', 20, 'MINUTES', 5, 10,
   '2026-11-29 09:00:00.000', 'DAY_CLOSE', 0, '2026-11-28 14:00:00.000', '2026-11-29 09:00:00.000', 2);

INSERT IGNORE INTO mood_entries (id, user_id, game_date, mood, recorded_at) VALUES
  ('d0000000-0000-4000-8000-000000000501', 'd0000000-0000-4000-8000-000000000001', '2026-11-27', 'VERY_HAPPY', '2026-11-27 14:00:00.000'),
  ('d0000000-0000-4000-8000-000000000502', 'd0000000-0000-4000-8000-000000000001', '2026-11-28', 'GOOD',       '2026-11-28 14:05:00.000');

INSERT IGNORE INTO user_missions (id, user_id, game_date, category_id, description, target_quantity, unit,
                                  mate_leaves_reward, xp_reward, status, accepted_at, completed_at) VALUES
  ('d0000000-0000-4000-8000-000000000601', 'd0000000-0000-4000-8000-000000000001', '2026-11-28', 'MINDFULNESS',
   'Meditar en silencio', 5, 'minutos', 20, 20, 'COMPLETED', '2026-11-28 15:00:00.000', '2026-11-28 15:20:00.000');

INSERT IGNORE INTO rewards (id, owner_user_id, type, name, description, cost_mate_leaves, min_level, cosmetic_slot,
                            asset_key, is_active, archived_at, created_at, updated_at) VALUES
  ('d0000000-0000-4000-8000-000000000701', 'd0000000-0000-4000-8000-000000000001', 'REAL_LIFE',
   'Ver una película', 'Una película el fin de semana', 30, NULL, NULL, NULL, 1, NULL,
   '2026-11-27 13:20:00.000', '2026-11-27 13:20:00.000');

INSERT IGNORE INTO currency_transactions (id, user_id, amount, type, source_type, source_id, idempotency_key,
                                          balance_after, created_at) VALUES
  ('d0000000-0000-4000-8000-000000000801', 'd0000000-0000-4000-8000-000000000001',  10, 'HABIT_REWARD', 'OCCURRENCE',
   'd0000000-0000-4000-8000-000000000401', 'habit-reward:d0000000-0000-4000-8000-000000000401:1', 10, '2026-11-27 23:00:00.000'),
  ('d0000000-0000-4000-8000-000000000802', 'd0000000-0000-4000-8000-000000000001',   5, 'HABIT_REWARD', 'OCCURRENCE',
   'd0000000-0000-4000-8000-000000000402', 'habit-reward:d0000000-0000-4000-8000-000000000402:1', 15, '2026-11-27 23:30:00.000'),
  ('d0000000-0000-4000-8000-000000000803', 'd0000000-0000-4000-8000-000000000001',  20, 'MISSION_REWARD', 'MISSION',
   'd0000000-0000-4000-8000-000000000601', 'mission-reward:d0000000-0000-4000-8000-000000000601', 35, '2026-11-28 15:20:00.000'),
  ('d0000000-0000-4000-8000-000000000804', 'd0000000-0000-4000-8000-000000000001',  10, 'HABIT_REWARD', 'OCCURRENCE',
   'd0000000-0000-4000-8000-000000000403', 'habit-reward:d0000000-0000-4000-8000-000000000403:1', 45, '2026-11-28 22:00:00.000'),
  ('d0000000-0000-4000-8000-000000000805', 'd0000000-0000-4000-8000-000000000001', -30, 'REWARD_REDEMPTION', 'REDEMPTION',
   'd0000000-0000-4000-8000-000000000901', 'redeem:d0000000-0000-4000-8000-000000000901', 15, '2026-11-28 23:00:00.000');

INSERT IGNORE INTO xp_transactions (id, user_id, amount, type, source_type, source_id, idempotency_key,
                                    xp_total_after, created_at) VALUES
  ('d0000000-0000-4000-8000-000000000811', 'd0000000-0000-4000-8000-000000000001', 20, 'HABIT_REWARD', 'OCCURRENCE',
   'd0000000-0000-4000-8000-000000000401', 'habit-reward:d0000000-0000-4000-8000-000000000401:1', 20, '2026-11-27 23:00:00.000'),
  ('d0000000-0000-4000-8000-000000000812', 'd0000000-0000-4000-8000-000000000001', 10, 'HABIT_REWARD', 'OCCURRENCE',
   'd0000000-0000-4000-8000-000000000402', 'habit-reward:d0000000-0000-4000-8000-000000000402:1', 30, '2026-11-27 23:30:00.000'),
  ('d0000000-0000-4000-8000-000000000813', 'd0000000-0000-4000-8000-000000000001', 20, 'MISSION_REWARD', 'MISSION',
   'd0000000-0000-4000-8000-000000000601', 'mission-reward:d0000000-0000-4000-8000-000000000601', 50, '2026-11-28 15:20:00.000'),
  ('d0000000-0000-4000-8000-000000000814', 'd0000000-0000-4000-8000-000000000001', 20, 'HABIT_REWARD', 'OCCURRENCE',
   'd0000000-0000-4000-8000-000000000403', 'habit-reward:d0000000-0000-4000-8000-000000000403:1', 70, '2026-11-28 22:00:00.000');

INSERT IGNORE INTO reward_redemptions (id, user_id, reward_id, name_snapshot, cost_snapshot, currency_transaction_id, redeemed_at) VALUES
  ('d0000000-0000-4000-8000-000000000901', 'd0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000701',
   'Ver una película', 30, 'd0000000-0000-4000-8000-000000000805', '2026-11-28 23:00:00.000');

-- Desafío por el incumplimiento de "Caminar" del 28: 50 % de 20 minutos = 10,
-- plazo de 72 h desde el cierre lógico (29-nov 04:00 local = 09:00 UTC).
INSERT IGNORE INTO challenges (id, user_id, kind, variant, source_occurrence_id, source_game_date, source_penalty_id,
                               habit_id, title, target_quantity, unit, status, deadline_at, grace_applied, declined_at,
                               mate_leaves_reward, xp_reward, completed_at, resolved_at, created_at, updated_at, version) VALUES
  ('d0000000-0000-4000-8000-000000001001', 'd0000000-0000-4000-8000-000000000001', 'MISSED_HABIT', 'NORMAL',
   'd0000000-0000-4000-8000-000000000404', '2026-11-28', NULL, 'd0000000-0000-4000-8000-000000000202',
   'Caminar 10 minutos', 10, 'MINUTES', 'PENDING', '2026-12-02 09:00:00.000', 0, NULL,
   2, 2, NULL, NULL, '2026-11-29 09:00:00.000', '2026-11-29 09:00:00.000', 1);

INSERT IGNORE INTO daily_summaries (id, user_id, game_date, scheduled_count, completed_count, missed_count, classification,
                                    last_mood, streak_before, streak_after, message_id, close_source, closed_at) VALUES
  ('d0000000-0000-4000-8000-000000001101', 'd0000000-0000-4000-8000-000000000001', '2026-11-27', 2, 2, 0, 'PERFECT',
   'VERY_HAPPY', 0, 1, NULL, 'MANUAL', '2026-11-28 01:00:00.000'),
  ('d0000000-0000-4000-8000-000000001102', 'd0000000-0000-4000-8000-000000000001', '2026-11-28', 2, 1, 1, 'PARTIAL',
   'GOOD', 1, 0, NULL, 'AUTO', '2026-11-29 09:00:00.000');
