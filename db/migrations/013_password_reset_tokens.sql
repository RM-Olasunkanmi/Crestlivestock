-- Password reset tokens. Global, no RLS (matches `users`/`login_attempts`: no tenant data, only
-- the trusted server ever queries it). The raw token is never stored -- only its SHA-256 hash, so
-- a leaked database row cannot itself be used to reset a password. One row per issued token;
-- `used_at` makes a token single-use, `expires_at` bounds its lifetime.
CREATE TABLE password_reset_tokens (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);
CREATE INDEX password_reset_tokens_user ON password_reset_tokens(user_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE ON password_reset_tokens TO crest_app;

-- `users` intentionally has no UPDATE grant for crest_app (migration 003) -- this narrow
-- SECURITY DEFINER function is the only way a password can change, exactly like
-- create_organization_with_owner/resolve_active_membership are the only ways their tables are
-- touched outside plain SELECT/INSERT. It only ever writes password_hash/updated_at.
CREATE FUNCTION reset_user_password(p_user_id uuid, p_new_password_hash text) RETURNS void
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  UPDATE users SET password_hash = p_new_password_hash, updated_at = clock_timestamp() WHERE id = p_user_id;
END $$;
REVOKE ALL ON FUNCTION reset_user_password(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION reset_user_password(uuid, text) TO crest_app;
