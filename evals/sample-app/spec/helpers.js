import { createApp } from '../src/app.js';
import { hashPassword } from '../src/auth.js';
import { openDb } from '../src/db.js';
import { migrateUp } from '../src/migrate.js';

export function setup() {
  const db = openDb();
  migrateUp(db);
  const clock = { at: 1_760_000_000_000 };
  const now = () => clock.at;
  const mails = [];
  const mailer = { send: async (mail) => void mails.push(mail) };
  const imageTool = { resize: async (data, width) => `thumbs/x-${width}.webp` };
  const config = { sessionSecret: 'spec-secret', paynowSecret: 'spec-paynow' };
  const app = createApp({ db, now, config, imageTool });

  db.run('INSERT INTO customers (tenant_id, id, email, password_hash) VALUES (?, ?, ?, ?)', 't1', 'c1', 'an@example.com', hashPassword('matkhau'));
  const products = [['p1', 'Áo thun', 15000], ['p2', 'Mũ len', 9000], ['p3', 'Áo khoác', 42000]];
  for (const [id, name, price] of products) {
    db.run('INSERT INTO products (id, tenant_id, name, price_cents, created_at) VALUES (?, ?, ?, ?, ?)', id, 't1', name, price, clock.at);
  }

  const headers = { 'x-tenant-id': 't1', 'x-customer-id': 'c1', 'x-api-key': 'k1', 'x-forwarded-for': '10.0.0.1' };
  const call = (method, path, { body, query, headers: extra } = {}) =>
    app.handle({ method, path, query, headers: { ...headers, ...extra }, rawBody: Buffer.from(body ? JSON.stringify(body) : '') });

  return { app, db, clock, mails, call, worker: { db, now, imageTool, mailer } };
}
