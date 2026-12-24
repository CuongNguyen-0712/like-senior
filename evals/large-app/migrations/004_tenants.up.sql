CREATE TABLE tenants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  timezone TEXT NOT NULL DEFAULT 'UTC',
  tax_rate INTEGER NOT NULL DEFAULT 0,
  free_shipping_cents INTEGER,
  hook_url TEXT,
  hook_secret TEXT
);

CREATE TABLE shipping_rates (
  tenant_id TEXT NOT NULL REFERENCES tenants (id),
  zone TEXT NOT NULL,
  fee_cents INTEGER NOT NULL,
  PRIMARY KEY (tenant_id, zone)
);
