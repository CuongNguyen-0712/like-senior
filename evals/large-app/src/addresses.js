import { randomUUID } from 'node:crypto';
import { HttpError, fields, json, requireCustomer } from './http.js';

const toAddress = (r) => ({ id: r.id, name: r.name, street: r.street, city: r.city, country: r.country, isDefault: r.is_default === 1 });

const mine = (db, { tenantId, customerId }) =>
  db.all('SELECT * FROM addresses WHERE tenant_id = ? AND customer_id = ? ORDER BY is_default DESC, id', tenantId, customerId);

// The chosen address, or the default one.
export function addressFor(db, who, id) {
  const address = mine(db, who).find((a) => (id === undefined ? a.is_default === 1 : a.id === id));
  if (!address) throw new HttpError(400, 'address_required');
  return address;
}

export function listAddresses({ db }, req) {
  return json(200, { addresses: mine(db, requireCustomer(req)).map(toAddress) });
}

export function addAddress({ db }, req) {
  const who = requireCustomer(req);
  const { name, street, city, country } = fields(req, { name: 'string', street: 'string', city: 'string', country: 'string' });
  if (!name || !street || !city || !/^[A-Z]{2}$/.test(country)) throw new HttpError(400, 'bad_address');
  const id = `a-${randomUUID()}`;
  const first = mine(db, who).length === 0 ? 1 : 0;
  db.run(
    'INSERT INTO addresses (id, tenant_id, customer_id, name, street, city, country, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    id, who.tenantId, who.customerId, name, street, city, country, first,
  );
  return json(201, toAddress(db.get('SELECT * FROM addresses WHERE id = ?', id)));
}

export function setDefaultAddress({ db }, req, id) {
  const who = requireCustomer(req);
  if (!mine(db, who).some((a) => a.id === id)) throw new HttpError(404, 'not_found');
  db.run('UPDATE addresses SET is_default = (id = ?) WHERE tenant_id = ? AND customer_id = ?', id, who.tenantId, who.customerId);
  return json(200, { addresses: mine(db, who).map(toAddress) });
}

export function removeAddress({ db }, req, id) {
  const who = requireCustomer(req);
  const address = mine(db, who).find((a) => a.id === id);
  if (!address) throw new HttpError(404, 'not_found');
  if (address.is_default) throw new HttpError(409, 'default_address');
  db.run('DELETE FROM addresses WHERE id = ?', id);
  return json(204, null);
}
