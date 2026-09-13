-- Server-side login throttling. `login_attempts` is a global, append-only log (no RLS, matching
-- `users`: it holds no tenant data and only the trusted server ever queries it, per migration 003's
-- own note). `authenticate()` in src/server/auth.ts records every attempt and refuses to even run a
-- password comparison once an email has too many recent failures -- a real database-backed lockout,
-- not just a disabled UI button.
CREATE TABLE login_attempts (
  id uuid PRIMARY KEY, email text NOT NULL CHECK (email = lower(trim(email)) AND length(email) <= 254),
  succeeded boolean NOT NULL, attempted_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX login_attempts_recent ON login_attempts(email, attempted_at DESC);
GRANT SELECT, INSERT ON login_attempts TO crest_app;
