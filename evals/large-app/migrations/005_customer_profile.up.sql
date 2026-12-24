ALTER TABLE customers ADD COLUMN name TEXT NOT NULL DEFAULT '';
ALTER TABLE customers ADD COLUMN phone TEXT;
ALTER TABLE customers ADD COLUMN locale TEXT NOT NULL DEFAULT 'vi';
ALTER TABLE customers ADD COLUMN marketing INTEGER NOT NULL DEFAULT 0;

CREATE TABLE addresses (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  name TEXT NOT NULL,
  street TEXT NOT NULL,
  city TEXT NOT NULL,
  country TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX addresses_customer ON addresses (tenant_id, customer_id);

CREATE TABLE password_resets (
  token TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER
);
