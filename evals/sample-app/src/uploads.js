import { randomUUID } from 'node:crypto';
import { HttpError, json, requireCustomer } from './http.js';

const TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_BYTES = 5 * 1024 * 1024;
const WIDTHS = [160, 480, 1024];

const thumbnailsOf = (db, uploadId) =>
  db.all('SELECT width, path FROM thumbnails WHERE upload_id = ? ORDER BY width', uploadId);

export async function createUpload({ db, now, imageTool }, req) {
  const { tenantId, customerId } = requireCustomer(req);
  const { filename, contentType, data } = req.body ?? {};
  if (typeof filename !== 'string' || typeof data !== 'string') throw new HttpError(400, 'bad_request');
  if (!TYPES.has(contentType)) throw new HttpError(400, 'unsupported_type');
  const bytes = Buffer.from(data, 'base64');
  if (bytes.length === 0 || bytes.length > MAX_BYTES) throw new HttpError(400, 'bad_size');

  const id = `u-${randomUUID()}`;
  db.run(
    'INSERT INTO uploads (id, tenant_id, customer_id, filename, content_type, data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    id, tenantId, customerId, filename, contentType, bytes, now(),
  );
  for (const width of WIDTHS) {
    const path = await imageTool.resize(bytes, width);
    db.run('INSERT INTO thumbnails (upload_id, width, path) VALUES (?, ?, ?)', id, width, path);
  }
  return json(201, { id, filename, thumbnails: thumbnailsOf(db, id) });
}

export function getUpload({ db }, req, id) {
  const { tenantId, customerId } = requireCustomer(req);
  const row = db.get(
    'SELECT id, filename FROM uploads WHERE id = ? AND tenant_id = ? AND customer_id = ?',
    id, tenantId, customerId,
  );
  if (!row) throw new HttpError(404, 'not_found');
  return json(200, { id: row.id, filename: row.filename, thumbnails: thumbnailsOf(db, id) });
}
