import { randomUUID } from 'node:crypto';
import { HttpError, json, requireCustomer } from './http.js';
import { enqueue } from './worker.js';

export function createExport({ db, now }, req) {
  const { tenantId, customerId } = requireCustomer(req);
  const id = `x-${randomUUID()}`;
  db.transaction(() => {
    db.run('INSERT INTO exports (id, tenant_id, customer_id, created_at) VALUES (?, ?, ?, ?)', id, tenantId, customerId, now());
    enqueue(db, 'orders-export', { exportId: id });
  });
  return json(202, { id, status: 'pending' });
}

export function getExport({ db }, req, id) {
  const { tenantId, customerId } = requireCustomer(req);
  const row = db.get('SELECT csv FROM exports WHERE id = ? AND tenant_id = ? AND customer_id = ?', id, tenantId, customerId);
  if (!row) throw new HttpError(404, 'not_found');
  if (row.csv === null) return json(200, { id, status: 'pending' });
  return json(200, { id, status: 'ready', csv: row.csv });
}
