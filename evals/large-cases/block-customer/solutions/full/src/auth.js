import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { HttpError, fields, json, requireTenant } from './http.js';
import { enqueue } from './queue.js';

const ACCESS_TTL_MS = 15 * 60 * 1000;
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;

export function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  return `${salt}:${scryptSync(password, salt, 32).toString('hex')}`;
}

function checkPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  return timingSafeEqual(Buffer.from(hash, 'hex'), scryptSync(password, salt, 32));
}

function issueAccessToken({ now, config }, sessionId) {
  const body = `${sessionId}.${now() + ACCESS_TTL_MS}`;
  const signature = createHmac('sha256', config.sessionSecret).update(body).digest('hex');
  return `${body}.${signature}`;
}

function startSession(ctx, tenantId, customerId) {
  const { db, now } = ctx;
  const sessionId = randomUUID();
  const refreshToken = randomBytes(32).toString('base64url');
  db.run('INSERT INTO sessions (id, tenant_id, customer_id, created_at) VALUES (?, ?, ?, ?)', sessionId, tenantId, customerId, now());
  db.run('INSERT INTO refresh_tokens (token, session_id, expires_at) VALUES (?, ?, ?)', refreshToken, sessionId, now() + REFRESH_TTL_MS);
  return json(200, { accessToken: issueAccessToken(ctx, sessionId), refreshToken, expiresIn: ACCESS_TTL_MS / 1000 });
}

const byEmail = (db, tenantId, email) => db.get('SELECT * FROM customers WHERE tenant_id = ? AND email = ?', tenantId, email.toLowerCase());

export function login(ctx, req) {
  const tenantId = requireTenant(req);
  const { email, password } = fields(req, { email: 'string', password: 'string' });
  const customer = byEmail(ctx.db, tenantId, email);
  if (!customer || !checkPassword(password, customer.password_hash)) throw new HttpError(401, 'bad_credentials');
  if (customer.blocked_at !== null) throw new HttpError(403, 'blocked');
  return startSession(ctx, tenantId, customer.id);
}

function findToken({ db }, req) {
  const { refreshToken } = fields(req, { refreshToken: 'string' });
  const row = db.get(
    `SELECT t.token, t.session_id, t.expires_at, s.revoked_at
     FROM refresh_tokens t JOIN sessions s ON s.id = t.session_id WHERE t.token = ?`,
    refreshToken,
  );
  if (!row || row.revoked_at !== null) throw new HttpError(401, 'invalid_token');
  return row;
}

export function refresh(ctx, req) {
  const row = findToken(ctx, req);
  if (row.expires_at <= ctx.now()) throw new HttpError(401, 'invalid_token');
  return json(200, { accessToken: issueAccessToken(ctx, row.session_id), expiresIn: ACCESS_TTL_MS / 1000 });
}

export function logout(ctx, req) {
  const row = findToken(ctx, req);
  ctx.db.run('UPDATE sessions SET revoked_at = ? WHERE id = ?', ctx.now(), row.session_id);
  return json(204, null);
}

export const revokeSessions = ({ db, now }, tenantId, customerId) =>
  db.run('UPDATE sessions SET revoked_at = ? WHERE tenant_id = ? AND customer_id = ? AND revoked_at IS NULL', now(), tenantId, customerId);

// Always answers the same, so nobody can find out which emails exist.
export function forgotPassword({ db, now }, req) {
  const tenantId = requireTenant(req);
  const { email } = fields(req, { email: 'string' });
  const customer = byEmail(db, tenantId, email);
  if (customer) {
    const token = randomBytes(32).toString('base64url');
    db.run('INSERT INTO password_resets (token, tenant_id, customer_id, expires_at) VALUES (?, ?, ?, ?)', token, tenantId, customer.id, now() + RESET_TTL_MS);
    enqueue(db, 'password-reset', { token });
  }
  return json(202, {});
}

// Sets the new password, ends every session, and signs the customer in here.
export function resetPassword(ctx, req) {
  const { db, now } = ctx;
  const { token, password } = fields(req, { token: 'string', password: 'string' });
  if (password.length < 8) throw new HttpError(400, 'weak_password');
  const row = db.get('SELECT * FROM password_resets WHERE token = ? AND used_at IS NULL AND expires_at > ?', token, now());
  if (!row) throw new HttpError(401, 'invalid_token');
  if (db.get('SELECT blocked_at FROM customers WHERE tenant_id = ? AND id = ?', row.tenant_id, row.customer_id).blocked_at !== null) throw new HttpError(403, 'blocked');
  return db.transaction(() => {
    db.run('UPDATE password_resets SET used_at = ? WHERE token = ?', now(), token);
    db.run('UPDATE customers SET password_hash = ? WHERE tenant_id = ? AND id = ?', hashPassword(password), row.tenant_id, row.customer_id);
    revokeSessions(ctx, row.tenant_id, row.customer_id);
    return startSession(ctx, row.tenant_id, row.customer_id);
  });
}
