import { createHmac } from 'node:crypto';

// Stored with the change itself, sent to the shop's own systems by the worker.
export function publish({ db, now }, tenantId, type, data) {
  db.run('INSERT INTO events (tenant_id, type, data, created_at) VALUES (?, ?, ?, ?)', tenantId, type, JSON.stringify(data), now());
}

export const sign = (secret, body) => createHmac('sha256', secret).update(body).digest('hex');
