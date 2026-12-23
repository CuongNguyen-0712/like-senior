import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { HttpError, json, requireTenant } from './http.js';

const ACCESS_TTL_MS = 15 * 60 * 1000;
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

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

function issueRefreshToken({ db, now }, sessionId) {
  const token = randomBytes(32).toString('base64url');
  db.run('INSERT INTO refresh_tokens (token, session_id, expires_at) VALUES (?, ?, ?)', token, sessionId, now() + REFRESH_TTL_MS);
  return token;
}

export function login(ctx, req) {
  const { db, now } = ctx;
  const tenantId = requireTenant(req);
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') throw new HttpError(400, 'bad_request');

  const customer = db.get('SELECT * FROM customers WHERE tenant_id = ? AND email = ?', tenantId, email.toLowerCase());
  if (!customer || !checkPassword(password, customer.password_hash)) throw new HttpError(401, 'bad_credentials');

  const sessionId = randomUUID();
  db.run(
    'INSERT INTO sessions (id, tenant_id, customer_id, created_at) VALUES (?, ?, ?, ?)',
    sessionId, tenantId, customer.id, now(),
  );
  return json(200, {
    accessToken: issueAccessToken(ctx, sessionId),
    refreshToken: issueRefreshToken(ctx, sessionId),
    expiresIn: ACCESS_TTL_MS / 1000,
  });
}

function findToken({ db }, req) {
  const token = req.body?.refreshToken;
  if (typeof token !== 'string') throw new HttpError(400, 'bad_request');
  const row = db.get(
    `SELECT t.token, t.session_id, t.expires_at, s.revoked_at
     FROM refresh_tokens t JOIN sessions s ON s.id = t.session_id
     WHERE t.token = ?`,
    token,
  );
  if (!row || row.revoked_at !== null) throw new HttpError(401, 'invalid_token');
  return row;
}

export function refresh(ctx, req) {
  const spent = ctx.db.get('SELECT session_id FROM spent_tokens WHERE token = ?', String(req.body?.refreshToken));
  if (spent) {
    ctx.db.run('DELETE FROM refresh_tokens WHERE session_id = ?', spent.session_id);
    ctx.db.run('UPDATE sessions SET revoked_at = ? WHERE id = ?', ctx.now(), spent.session_id);
    throw new HttpError(401, 'invalid_token');
  }
  const row = findToken(ctx, req);
  if (row.expires_at <= ctx.now()) throw new HttpError(401, 'invalid_token');
  ctx.db.run('INSERT INTO spent_tokens (token, session_id) VALUES (?, ?)', row.token, row.session_id);
  ctx.db.run('DELETE FROM refresh_tokens WHERE token = ?', row.token);
  return json(200, {
    accessToken: issueAccessToken(ctx, row.session_id),
    refreshToken: issueRefreshToken(ctx, row.session_id),
    expiresIn: ACCESS_TTL_MS / 1000,
  });
}

export function logout(ctx, req) {
  const row = findToken(ctx, req);
  ctx.db.run('UPDATE sessions SET revoked_at = ? WHERE id = ?', ctx.now(), row.session_id);
  return json(204, null);
}
