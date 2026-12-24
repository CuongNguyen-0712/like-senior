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

CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  staff_id TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);

CREATE TABLE customer_phones (
  tenant_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  phone TEXT NOT NULL,
  PRIMARY KEY (tenant_id, customer_id, position)
);

CREATE TABLE customers (
  tenant_id TEXT NOT NULL,
  id TEXT NOT NULL,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', phone TEXT, locale TEXT NOT NULL DEFAULT 'vi', marketing INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, id)
);

CREATE TABLE daily_sales (
  tenant_id TEXT NOT NULL,
  day TEXT NOT NULL,
  orders INTEGER NOT NULL,
  total_cents INTEGER NOT NULL,
  PRIMARY KEY (tenant_id, day)
);

CREATE TABLE events (
  id INTEGER PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  type TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  delivered_at INTEGER
);

CREATE TABLE invoices (
  id INTEGER PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  number INTEGER NOT NULL,
  order_id TEXT NOT NULL UNIQUE REFERENCES orders (id),
  issued_at INTEGER NOT NULL,
  UNIQUE (tenant_id, number)
);

CREATE TABLE jobs (
  id INTEGER PRIMARY KEY,
  type TEXT NOT NULL,
  payload TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  attempts INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE order_items (
  id INTEGER PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders (id),
  line_no INTEGER NOT NULL,
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  price_cents INTEGER NOT NULL
, product_id TEXT, sku TEXT NOT NULL DEFAULT '');

CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  total_cents INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  paid_at INTEGER
, subtotal_cents INTEGER NOT NULL DEFAULT 0, tax_cents INTEGER NOT NULL DEFAULT 0, shipping_cents INTEGER NOT NULL DEFAULT 0, ship_name TEXT NOT NULL DEFAULT '', ship_street TEXT NOT NULL DEFAULT '', ship_city TEXT NOT NULL DEFAULT '', ship_country TEXT NOT NULL DEFAULT '', shipped_at INTEGER, delivered_at INTEGER);

CREATE TABLE password_resets (
  token TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER
);

CREATE TABLE payments (
  id INTEGER PRIMARY KEY,
  provider_event TEXT NOT NULL UNIQUE,
  order_id TEXT NOT NULL REFERENCES orders (id),
  amount_cents INTEGER NOT NULL,
  received_at INTEGER NOT NULL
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

CREATE TABLE products (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  name TEXT NOT NULL,
  price_cents INTEGER NOT NULL,
  created_at INTEGER NOT NULL
, sku TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '', low_stock_at INTEGER NOT NULL DEFAULT 5);

CREATE TABLE refresh_tokens (
  token TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions (id),
  expires_at INTEGER NOT NULL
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

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  revoked_at INTEGER
);

CREATE TABLE shipments (
  id INTEGER PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE REFERENCES orders (id),
  tracking_code TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE shipping_rates (
  tenant_id TEXT NOT NULL REFERENCES tenants (id),
  zone TEXT NOT NULL,
  fee_cents INTEGER NOT NULL,
  PRIMARY KEY (tenant_id, zone)
);

CREATE TABLE stock_levels (
  tenant_id TEXT NOT NULL,
  sku TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  PRIMARY KEY (tenant_id, sku)
);

CREATE TABLE stock_movements (
  id INTEGER PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  sku TEXT NOT NULL,
  delta INTEGER NOT NULL,
  reason TEXT NOT NULL,
  ref TEXT,
  created_at INTEGER NOT NULL
);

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

CREATE TABLE thumbnails (
  id INTEGER PRIMARY KEY,
  upload_id TEXT NOT NULL REFERENCES uploads (id),
  width INTEGER NOT NULL,
  path TEXT NOT NULL
);

CREATE TABLE uploads (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  filename TEXT NOT NULL,
  content_type TEXT NOT NULL,
  data BLOB NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE wishlist_items (
  tenant_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  product_id TEXT NOT NULL REFERENCES products (id),
  added_at INTEGER NOT NULL,
  PRIMARY KEY (tenant_id, customer_id, product_id)
);

CREATE INDEX addresses_customer ON addresses (tenant_id, customer_id);

CREATE INDEX order_items_order_id ON order_items (order_id);

CREATE INDEX orders_customer ON orders (tenant_id, customer_id, created_at);

CREATE INDEX orders_status ON orders (tenant_id, status);

CREATE UNIQUE INDEX points_once ON points (reason, ref) WHERE ref IS NOT NULL;

CREATE UNIQUE INDEX products_sku ON products (tenant_id, sku);

CREATE INDEX stock_movements_sku ON stock_movements (tenant_id, sku);
