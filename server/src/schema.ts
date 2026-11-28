/**
 * Postgres schema. Incremental migrations, applied in order and tracked in schema_migrations.
 * Never edit a shipped migration; append a new one.
 *
 * Row level security is enabled on every table with no policies: Supabase exposes the
 * public schema through its own REST API, and this blocks that route completely. The
 * Yumlly server connects as the table owner, which RLS does not restrict.
 */
const TABLES = [
  "users", "meals", "water", "weights", "activities", "friendships", "snaps", "reactions", "comments",
  "snap_views", "notifications", "push_tokens", "barcode_cache", "uploads", "app_secrets", "schema_migrations"
];

const INITIAL = `
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  avatar_color TEXT NOT NULL,
  avatar_url TEXT,
  bio TEXT NOT NULL DEFAULT '',
  sex TEXT,
  birth_year INTEGER,
  height_cm DOUBLE PRECISION,
  weight_kg DOUBLE PRECISION,
  goal_weight_kg DOUBLE PRECISION,
  activity_level TEXT,
  goal TEXT,
  diet TEXT,
  weekly_rate_kg DOUBLE PRECISION,
  streak_goal INTEGER,
  calorie_goal INTEGER NOT NULL DEFAULT 2000,
  protein_goal INTEGER NOT NULL DEFAULT 110,
  carbs_goal INTEGER NOT NULL DEFAULT 220,
  fat_goal INTEGER NOT NULL DEFAULT 65,
  water_goal_ml INTEGER NOT NULL DEFAULT 2500,
  step_goal INTEGER NOT NULL DEFAULT 8000,
  onboarded INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  timezone TEXT,
  notify_social INTEGER NOT NULL DEFAULT 1,
  notify_nudges INTEGER NOT NULL DEFAULT 1,
  notify_streaks INTEGER NOT NULL DEFAULT 1,
  last_streak_reminder_day TEXT
);

CREATE TABLE meals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  logged_time TEXT NOT NULL DEFAULT '12:00',
  meal_type TEXT NOT NULL,
  title TEXT NOT NULL,
  image_url TEXT,
  calories DOUBLE PRECISION NOT NULL,
  protein DOUBLE PRECISION NOT NULL,
  carbs DOUBLE PRECISION NOT NULL,
  fat DOUBLE PRECISION NOT NULL,
  fiber DOUBLE PRECISION NOT NULL DEFAULT 0,
  sugar DOUBLE PRECISION NOT NULL DEFAULT 0,
  sodium_mg DOUBLE PRECISION NOT NULL DEFAULT 0,
  health_score DOUBLE PRECISION,
  items_json TEXT NOT NULL DEFAULT '[]',
  analysis_json TEXT,
  source TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_meals_user_day ON meals(user_id, day);

CREATE TABLE water (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  ml INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);

CREATE TABLE weights (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  kg DOUBLE PRECISION NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, day)
);

CREATE TABLE activities (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  minutes INTEGER NOT NULL DEFAULT 0,
  calories INTEGER NOT NULL DEFAULT 0,
  steps INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_activities_user_day ON activities(user_id, day);

CREATE TABLE friendships (
  id TEXT PRIMARY KEY,
  requester_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  addressee_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('pending', 'accepted')),
  created_at TEXT NOT NULL,
  accepted_at TEXT,
  UNIQUE (requester_id, addressee_id)
);
CREATE INDEX idx_friend_addressee ON friendships(addressee_id, status);

CREATE TABLE snaps (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  image_url TEXT,
  caption TEXT NOT NULL DEFAULT '',
  meal_id TEXT REFERENCES meals(id) ON DELETE SET NULL,
  stats_json TEXT NOT NULL DEFAULT '{}',
  in_feed INTEGER NOT NULL DEFAULT 1,
  in_story INTEGER NOT NULL DEFAULT 0,
  day TEXT NOT NULL,
  expires_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_snaps_user_created ON snaps(user_id, created_at);

CREATE TABLE reactions (
  snap_id TEXT NOT NULL REFERENCES snaps(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (snap_id, user_id)
);

CREATE TABLE comments (
  id TEXT PRIMARY KEY,
  snap_id TEXT NOT NULL REFERENCES snaps(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_comments_snap ON comments(snap_id, created_at);

CREATE TABLE snap_views (
  snap_id TEXT NOT NULL REFERENCES snaps(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  viewed_at TEXT NOT NULL,
  PRIMARY KEY (snap_id, user_id)
);

CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  snap_id TEXT REFERENCES snaps(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  day TEXT NOT NULL,
  read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_notifications_user ON notifications(user_id, created_at);

CREATE TABLE push_tokens (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);
CREATE INDEX idx_push_tokens_user ON push_tokens(user_id);

CREATE TABLE barcode_cache (
  code TEXT PRIMARY KEY,
  found INTEGER NOT NULL,
  product_json TEXT,
  fetched_at TEXT NOT NULL
);

CREATE TABLE uploads (
  name TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mime TEXT NOT NULL,
  data BYTEA NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_uploads_user ON uploads(user_id);

CREATE TABLE app_secrets (name TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

export const MIGRATIONS: string[] = [
  INITIAL + TABLES.map((t) => `ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY;`).join("\n")
];
