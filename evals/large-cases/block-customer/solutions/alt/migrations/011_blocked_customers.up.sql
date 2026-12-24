CREATE TABLE blocked_customers (
  tenant_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  PRIMARY KEY (tenant_id, customer_id)
);
