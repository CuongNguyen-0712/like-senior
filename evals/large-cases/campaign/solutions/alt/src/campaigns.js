import { randomUUID } from 'node:crypto';
import { record } from './audit.js';
import { HttpError, fields, json, requireStaff } from './http.js';
import { enqueue } from './queue.js';

export function createCampaign(ctx, req) {
  const { db } = ctx;
  const { tenantId, staffId } = requireStaff(req);
  const { subject, text } = fields(req, { subject: 'string', text: 'string' });
  if (!subject || !text) throw new HttpError(400, 'bad_request');
  db.transaction(() => {
    enqueue(db, 'campaign', { tenantId, campaignId: randomUUID(), subject, text });
    record(ctx, { tenantId, staffId, action: 'campaign.send', target: tenantId, detail: { subject } });
  });
  return json(202, {});
}
