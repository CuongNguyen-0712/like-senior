CREATE TABLE wishlist_items (
  tenant_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  product_id TEXT NOT NULL REFERENCES products (id),
  added_at INTEGER NOT NULL,
  PRIMARY KEY (tenant_id, customer_id, product_id)
);

CREATE TABLE reviews (
  id INTEGER PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  product_id TEXT NOT NULL REFERENCES products (id),
  rating INTEGER NOT NULL,
  text TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  UNIQUE (tenant_id, customer_id, product_id)
);

CREATE TABLE points (
  id INTEGER PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  delta INTEGER NOT NULL,
  reason TEXT NOT NULL,
  ref TEXT,
  created_at INTEGER NOT NULL
);

CREATE UNIQUE INDEX points_once ON points (reason, ref) WHERE ref IS NOT NULL;
