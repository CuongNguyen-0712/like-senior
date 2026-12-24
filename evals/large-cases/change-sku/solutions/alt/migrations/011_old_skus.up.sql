CREATE TABLE old_skus (
  tenant_id TEXT NOT NULL,
  sku TEXT NOT NULL,
  product_id TEXT NOT NULL REFERENCES products (id),
  PRIMARY KEY (tenant_id, sku)
);
