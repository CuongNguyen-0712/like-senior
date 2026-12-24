CREATE TABLE payments (
  id INTEGER PRIMARY KEY,
  provider_event TEXT NOT NULL UNIQUE,
  order_id TEXT NOT NULL REFERENCES orders (id),
  amount_cents INTEGER NOT NULL,
  received_at INTEGER NOT NULL
);

CREATE TABLE shipments (
  id INTEGER PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE REFERENCES orders (id),
  tracking_code TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE invoices (
  id INTEGER PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  number INTEGER NOT NULL,
  order_id TEXT NOT NULL UNIQUE REFERENCES orders (id),
  issued_at INTEGER NOT NULL,
  UNIQUE (tenant_id, number)
);
