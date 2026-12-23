ALTER TABLE orders ADD COLUMN delivery_note TEXT;
CREATE INDEX orders_status ON orders (status);
