CREATE TABLE stock_alerts (
  tenant_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  product_id TEXT NOT NULL REFERENCES products (id),
  PRIMARY KEY (tenant_id, customer_id, product_id)
);
