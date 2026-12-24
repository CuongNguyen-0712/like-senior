CREATE TABLE payment_deadlines (
  order_id TEXT PRIMARY KEY REFERENCES orders (id),
  at INTEGER NOT NULL
);
