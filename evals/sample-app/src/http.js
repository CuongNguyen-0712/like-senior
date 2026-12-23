export class HttpError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

export const json = (status, body) => ({ status, headers: { 'content-type': 'application/json' }, body });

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
