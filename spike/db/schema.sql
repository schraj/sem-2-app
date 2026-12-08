CREATE TABLE IF NOT EXISTS sessions (
  id text PRIMARY KEY,
  data jsonb NOT NULL,
  expires_at timestamptz
);
CREATE TABLE IF NOT EXISTS seminars (
  id serial PRIMARY KEY,
  title text NOT NULL,
  date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS bookings (
  id serial PRIMARY KEY,
  seminar_id int NOT NULL REFERENCES seminars(id),
  user_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
TRUNCATE bookings, seminars, sessions RESTART IDENTITY;
-- 2026-03-29 is the day UK clocks go forward; created_at 00:30 UTC on 2026-07-01 is 01:30 BST.
INSERT INTO seminars (title, date, created_at) VALUES
  ('sem-2-spike Clock change seminar', '2026-03-29', '2026-07-01T00:30:00Z'),
  ('sem-2-spike Winter seminar', '2026-12-31', '2026-12-31T23:30:00Z');
