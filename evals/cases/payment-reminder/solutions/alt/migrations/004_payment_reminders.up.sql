CREATE TABLE payment_reminders (
  order_id TEXT PRIMARY KEY REFERENCES orders (id)
);
