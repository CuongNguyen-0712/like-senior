ALTER TABLE products ADD COLUMN sku TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN description TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN low_stock_at INTEGER NOT NULL DEFAULT 5;

CREATE UNIQUE INDEX products_sku ON products (tenant_id, sku);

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

CREATE INDEX stock_movements_sku ON stock_movements (tenant_id, sku);
