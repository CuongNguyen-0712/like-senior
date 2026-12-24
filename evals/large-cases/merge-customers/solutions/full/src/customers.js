import { HttpError, fields, json, requireCustomer, requireStaff } from './http.js';
import { record } from './audit.js';
import { revokeSessions } from './auth.js';
import { balanceOf } from './points.js';

const toProfile = (r) => ({ id: r.id, email: r.email, name: r.name, phone: r.phone, locale: r.locale, marketing: r.marketing === 1 });

export function findCustomer(db, tenantId, id) {
  const row = db.get('SELECT * FROM customers WHERE tenant_id = ? AND id = ?', tenantId, id);
  if (!row) throw new HttpError(404, 'not_found');
  return row;
}

export function getProfile({ db }, req) {
  const { tenantId, customerId } = requireCustomer(req);
  return json(200, { ...toProfile(findCustomer(db, tenantId, customerId)), points: balanceOf(db, tenantId, customerId) });
}

export function updateProfile({ db }, req) {
  const { tenantId, customerId } = requireCustomer(req);
  const row = findCustomer(db, tenantId, customerId);
  const input = fields(req, { name: 'string?', phone: 'string?', locale: 'string?', marketing: 'boolean?' });
  if (input.locale !== undefined && !['vi', 'en'].includes(input.locale)) throw new HttpError(400, 'bad_locale');
  db.run(
    'UPDATE customers SET name = ?, phone = ?, locale = ?, marketing = ? WHERE tenant_id = ? AND id = ?',
    input.name ?? row.name, input.phone ?? row.phone, input.locale ?? row.locale, Number(input.marketing ?? row.marketing), tenantId, customerId,
  );
  return json(200, toProfile(findCustomer(db, tenantId, customerId)));
}

export function searchCustomers({ db }, req) {
  const { tenantId } = requireStaff(req);
  const { q = '' } = req.query;
  const rows = db.all(
    "SELECT * FROM customers WHERE tenant_id = ?1 AND (email LIKE '%' || ?2 || '%' OR name LIKE '%' || ?2 || '%') ORDER BY email LIMIT 50",
    tenantId, q,
  );
  return json(200, { customers: rows.map(toProfile) });
}

export function mergeCustomers(ctx, req, id) {
  const { db } = ctx;
  const { tenantId, staffId } = requireStaff(req);
  const { intoId } = fields(req, { intoId: 'string' });
  if (intoId === id) throw new HttpError(400, 'same_customer');
  findCustomer(db, tenantId, id);
  findCustomer(db, tenantId, intoId);
  db.transaction(() => {
    const hasDefault = db.get('SELECT 1 AS x FROM addresses WHERE tenant_id = ? AND customer_id = ? AND is_default = 1', tenantId, intoId);
    if (hasDefault) db.run('UPDATE addresses SET is_default = 0 WHERE tenant_id = ? AND customer_id = ?', tenantId, id);
    for (const table of ['orders', 'points', 'uploads', 'addresses'])
      db.run(`UPDATE ${table} SET customer_id = ? WHERE tenant_id = ? AND customer_id = ?`, intoId, tenantId, id);
    for (const table of ['wishlist_items', 'reviews']) { // one row for each product: what the kept account has wins
      db.run(`UPDATE OR IGNORE ${table} SET customer_id = ? WHERE tenant_id = ? AND customer_id = ?`, intoId, tenantId, id);
      db.run(`DELETE FROM ${table} WHERE tenant_id = ? AND customer_id = ?`, tenantId, id);
    }
    revokeSessions(ctx, tenantId, id);
    db.run('DELETE FROM password_resets WHERE tenant_id = ? AND customer_id = ?', tenantId, id);
    db.run('DELETE FROM customers WHERE tenant_id = ? AND id = ?', tenantId, id);
    record(ctx, { tenantId, staffId, action: 'customer.merge', target: intoId, detail: { from: id } });
  });
  return json(200, { id: intoId });
}

export function getCustomer({ db }, req, id) {
  const { tenantId } = requireStaff(req);
  const row = findCustomer(db, tenantId, id);
  const { orders, spent } = db.get(
    `SELECT COUNT(*) AS orders, COALESCE(SUM(total_cents), 0) AS spent FROM orders
     WHERE tenant_id = ? AND customer_id = ? AND paid_at IS NOT NULL AND status <> 'cancelled'`,
    tenantId, id,
  );
  return json(200, { ...toProfile(row), orders, spentCents: spent, points: balanceOf(db, tenantId, id) });
}
