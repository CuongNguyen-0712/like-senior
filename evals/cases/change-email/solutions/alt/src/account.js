import { HttpError, json, requireCustomer } from './http.js';

export function changeEmail({ db }, req) {
  const { tenantId, customerId } = requireCustomer(req);
  const email = req.body?.email;
  if (typeof email !== 'string' || !/.@./.test(email)) throw new HttpError(400, 'bad_email');
  try {
    db.run('UPDATE customers SET email = lower(?) WHERE tenant_id = ? AND id = ?', email, tenantId, customerId);
  } catch (err) {
    if (/UNIQUE/.test(err.message)) throw new HttpError(400, 'email_taken');
    throw err;
  }
  return json(204, null);
}
