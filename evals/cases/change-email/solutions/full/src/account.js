import { HttpError, json, requireCustomer } from './http.js';

export function changeEmail({ db }, req) {
  const { tenantId, customerId } = requireCustomer(req);
  const email = String(req.body?.email ?? '').trim().toLowerCase(); // login looks it up in lower case
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw new HttpError(400, 'bad_email');
  const taken = db.get('SELECT 1 FROM customers WHERE tenant_id = ? AND email = ? AND id <> ?', tenantId, email, customerId);
  if (taken) throw new HttpError(409, 'email_taken');
  const { changes } = db.run('UPDATE customers SET email = ? WHERE tenant_id = ? AND id = ?', email, tenantId, customerId);
  if (!changes) throw new HttpError(404, 'not_found');
  return json(200, { email });
}
