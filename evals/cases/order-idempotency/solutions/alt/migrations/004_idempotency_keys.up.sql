CREATE TABLE idempotency_keys (
  scope TEXT PRIMARY KEY,
  response TEXT NOT NULL
);
