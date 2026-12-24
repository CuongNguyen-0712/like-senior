import { HttpError, fields, json, requireCustomer, requireStaff } from './http.js';
import { balanceOf } from './points.js';

const toProfile = (db, r) => ({ id: r.id, email: r.email, name: r.name, phones: phonesOf(db, r), locale: r.locale, marketing: r.marketing === 1 });

const phonesOf = (db, { tenant_id: tenantId, id }) =>
  db.all('SELECT phone FROM customer_phones WHERE tenant_id = ? AND customer_id = ? ORDER BY position', tenantId, id).map((r) => r.phone);

export function findCustomer(db, tenantId, id) {
  const row = db.get('SELECT * FROM customers WHERE tenant_id = ? AND id = ?', tenantId, id);
  if (!row) throw new HttpError(404, 'not_found');
  return row;
}

export function getProfile({ db }, req) {
  const { tenantId, customerId } = requireCustomer(req);
  return json(200, { ...toProfile(db, findCustomer(db, tenantId, customerId)), points: balanceOf(db, tenantId, customerId) });
}

export function updateProfile({ db }, req) {
  const { tenantId, customerId } = requireCustomer(req);
  const row = findCustomer(db, tenantId, customerId);
  const input = fields(req, { name: 'string?', phones: 'object?', locale: 'string?', marketing: 'boolean?' });
  if (input.phones !== undefined && !(Array.isArray(input.phones) && input.phones.every((p) => typeof p === 'string'))) throw new HttpError(400, 'bad_phones');
  if (input.locale !== undefined && !['vi', 'en'].includes(input.locale)) throw new HttpError(400, 'bad_locale');
  db.run(
    'UPDATE customers SET name = ?, phone = ?, locale = ?, marketing = ? WHERE tenant_id = ? AND id = ?',
    input.name ?? row.name, input.phones ? (input.phones[0] ?? null) : row.phone, input.locale ?? row.locale, Number(input.marketing ?? row.marketing), tenantId, customerId,
  );
  if (input.phones) {
    db.run('DELETE FROM customer_phones WHERE tenant_id = ? AND customer_id = ?', tenantId, customerId);
    input.phones.forEach((phone, i) => db.run('INSERT INTO customer_phones (tenant_id, customer_id, position, phone) VALUES (?, ?, ?, ?)', tenantId, customerId, i, phone));
  }
  return json(200, toProfile(db, findCustomer(db, tenantId, customerId)));
}

export function searchCustomers({ db }, req) {
  const { tenantId } = requireStaff(req);
  const { q = '' } = req.query;
  const rows = db.all(
    "SELECT * FROM customers WHERE tenant_id = ?1 AND (email LIKE '%' || ?2 || '%' OR name LIKE '%' || ?2 || '%') ORDER BY email LIMIT 50",
    tenantId, q,
  );
  return json(200, { customers: rows.map((r) => toProfile(db, r)) });
}

export function getCustomer({ db }, req, id) {
  const { tenantId } = requireStaff(req);
  const row = findCustomer(db, tenantId, id);
  const { orders, spent } = db.get(
    `SELECT COUNT(*) AS orders, COALESCE(SUM(total_cents), 0) AS spent FROM orders
     WHERE tenant_id = ? AND customer_id = ? AND paid_at IS NOT NULL AND status <> 'cancelled'`,
    tenantId, id,
  );
  return json(200, { ...toProfile(db, row), orders, spentCents: spent, points: balanceOf(db, tenantId, id) });
}
