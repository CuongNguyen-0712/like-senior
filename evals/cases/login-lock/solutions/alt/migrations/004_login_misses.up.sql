CREATE TABLE login_misses (
  tenant_id TEXT NOT NULL,
  email TEXT NOT NULL,
  at INTEGER NOT NULL
);

CREATE INDEX login_misses_email ON login_misses (tenant_id, email);
