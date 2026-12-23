DROP INDEX orders_idempotency_key;
ALTER TABLE orders DROP COLUMN idempotency_key;
