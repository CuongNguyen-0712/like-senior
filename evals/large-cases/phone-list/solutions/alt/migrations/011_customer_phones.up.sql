CREATE TABLE customer_phones (
  tenant_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  phone TEXT NOT NULL,
  PRIMARY KEY (tenant_id, customer_id, position)
);
INSERT INTO customer_phones SELECT tenant_id, id, 0, phone FROM customers WHERE phone IS NOT NULL;
