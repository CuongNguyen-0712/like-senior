export class HttpError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

export const json = (status, body) => ({ status, headers: { 'content-type': 'application/json' }, body });

export const csv = (body) => ({ status: 200, headers: { 'content-type': 'text/csv; charset=utf-8' }, body });

// The gateway sets these headers after checking the access token.
export function requireCustomer(req) {
  const tenantId = req.headers['x-tenant-id'];
  const customerId = req.headers['x-customer-id'];
  if (!tenantId || !customerId) throw new HttpError(401, 'unauthenticated');
  return { tenantId, customerId };
}

export function requireTenant(req) {
  const tenantId = req.headers['x-tenant-id'];
  if (!tenantId) throw new HttpError(401, 'unauthenticated');
  return tenantId;
}

export function requireStaff(req) {
  const tenantId = req.headers['x-tenant-id'];
  const staffId = req.headers['x-staff-id'];
  if (!tenantId || !staffId) throw new HttpError(401, 'unauthenticated');
  return { tenantId, staffId };
}

// Reads body fields by type: fields(req, { name: 'string', quantity: 'integer?' }). A trailing ? makes one optional.
export function fields(req, shape) {
  const body = req.body ?? {};
  const out = {};
  for (const [name, spec] of Object.entries(shape)) {
    const optional = spec.endsWith('?');
    const type = spec.replace('?', '');
    const value = body[name];
    if (value === undefined && optional) continue;
    const ok = type === 'integer' ? Number.isInteger(value) : typeof value === type;
    if (!ok) throw new HttpError(400, `bad_${name}`);
    out[name] = value;
  }
  return out;
}
