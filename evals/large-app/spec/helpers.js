import { createHmac } from 'node:crypto';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/auth.js';
import { openDb } from '../src/db.js';
import { migrateUp } from '../src/migrate.js';
import { runPending } from '../src/worker.js';

const passwordHash = hashPassword('matkhau1');

export function addShop(db, id, { currency = 'USD', timezone = 'UTC', taxRate = 10, freeShipping = 100_000 } = {}) {
  db.run('INSERT INTO tenants (id, name, currency, timezone, tax_rate, free_shipping_cents) VALUES (?, ?, ?, ?, ?, ?)', id, `Shop ${id}`, currency, timezone, taxRate, freeShipping);
  for (const [zone, fee] of [['domestic', 500], ['eu', 2000], ['world', 3000]]) db.run('INSERT INTO shipping_rates (tenant_id, zone, fee_cents) VALUES (?, ?, ?)', id, zone, fee);
}

export function addCustomer(db, tenantId, id, email, locale = 'vi') {
  db.run('INSERT INTO customers (tenant_id, id, email, password_hash, name, locale) VALUES (?, ?, ?, ?, ?, ?)', tenantId, id, email, passwordHash, id.toUpperCase(), locale);
  db.run(
    "INSERT INTO addresses (id, tenant_id, customer_id, name, street, city, country, is_default) VALUES (?, ?, ?, ?, '1 Lê Lợi', 'Huế', 'VN', 1)",
    `a-${tenantId}-${id}`, tenantId, id, id.toUpperCase(),
  );
}

export function addProduct(db, tenantId, id, name, price, stock = 100) {
  const sku = `SKU-${id}`;
  db.run('INSERT INTO products (id, tenant_id, sku, name, price_cents, created_at) VALUES (?, ?, ?, ?, ?, 1)', id, tenantId, sku, name, price);
  db.run('INSERT INTO stock_levels (tenant_id, sku, quantity) VALUES (?, ?, ?)', tenantId, sku, stock);
  db.run("INSERT INTO stock_movements (tenant_id, sku, delta, reason, created_at) VALUES (?, ?, ?, 'count', 1)", tenantId, sku, stock);
}

// One shop (t1), one customer (c1, an@example.com, matkhau1), three products.
export function setup() {
  const db = openDb();
  migrateUp(db);
  addShop(db, 't1');
  addCustomer(db, 't1', 'c1', 'an@example.com');
  addProduct(db, 't1', 'p1', 'Áo thun', 15000);
  addProduct(db, 't1', 'p2', 'Mũ len', 9000);
  addProduct(db, 't1', 'p3', 'Áo khoác', 42000);

  const clock = { at: Date.parse('2025-10-09T08:00:00Z') };
  const now = () => clock.at;
  const mails = [];
  const mailer = { send: async (mail) => void mails.push(mail) };
  const imageTool = { resize: async (data, width) => `thumbs/x-${width}.webp` };
  const config = { sessionSecret: 'spec-secret', paynowSecret: 'spec-paynow' };
  const app = createApp({ db, now, config, imageTool });

  const request = async (method, path, { body, query, headers } = {}) =>
    app.handle({ method, path, query, headers: { 'x-tenant-id': 't1', 'x-forwarded-for': '10.0.0.1', ...headers }, rawBody: Buffer.from(body ? JSON.stringify(body) : '') });
  const call = (method, path, opts = {}) => request(method, path, { ...opts, headers: { 'x-customer-id': 'c1', 'x-api-key': 'k1', ...opts.headers } });
  const staff = (method, path, opts = {}) => request(method, path, { ...opts, headers: { 'x-staff-id': 's1', 'x-api-key': 'k2', ...opts.headers } });

  let events = 0;
  // PayNow reports the amount it received, in whole currency units.
  const pay = async (orderId, amount) => {
    const sent = amount ?? (db.get('SELECT total_cents FROM orders WHERE id = ?', orderId).total_cents / 100).toFixed(2);
    const rawBody = Buffer.from(JSON.stringify({ id: `evt_${++events}`, type: 'payment.succeeded', data: { order_id: orderId, amount: sent } }));
    const at = String(Math.floor(now() / 1000));
    const signature = createHmac('sha256', config.paynowSecret).update(`${at}.`).update(rawBody).digest('hex');
    return app.handle({ method: 'POST', path: '/webhooks/paynow', headers: { 'x-paynow-timestamp': at, 'x-paynow-signature': signature }, rawBody });
  };
  const order = async (items = [{ productId: 'p1', quantity: 1 }], opts = {}) => (await call('POST', '/orders', { ...opts, body: { items, ...opts.body } })).body;

  const worker = { db, now, imageTool, mailer, post: async () => {} };
  const work = () => runPending(worker);
  return { app, db, clock, mails, call, staff, pay, order, worker, work };
}
