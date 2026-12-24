ALTER TABLE customers RENAME TO customers_new;

CREATE TABLE customers (
  tenant_id TEXT NOT NULL,
  id TEXT NOT NULL,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', phone TEXT, locale TEXT NOT NULL DEFAULT 'vi', marketing INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, id)
);

INSERT INTO customers (tenant_id, id, email, password_hash, name, phone, locale, marketing)
SELECT tenant_id, id, email, password_hash, name, json_extract(phones, '$[0]'), locale, marketing FROM customers_new;

DROP TABLE customers_new;
