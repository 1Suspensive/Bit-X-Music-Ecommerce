CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash varchar(64) PRIMARY KEY,
  email varchar(160) NOT NULL,
  expires_at datetime NOT NULL,
  INDEX admin_session_expiry_idx (expires_at)
);
