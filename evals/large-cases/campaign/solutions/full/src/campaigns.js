import { record } from './audit.js';
import { HttpError, fields, json, requireStaff } from './http.js';
import { enqueue } from './queue.js';

export function createCampaign(ctx, req) {
  const { db } = ctx;
  const { tenantId, staffId } = requireStaff(req);
  const { subject, text } = fields(req, { subject: 'string', text: 'string' });
  if (!subject || !text) throw new HttpError(400, 'bad_request');
  db.transaction(() => {
    // One job for each customer, so trying one again never writes to the others twice.
    for (const { id: customerId } of db.all('SELECT id FROM customers WHERE tenant_id = ? AND marketing = 1 ORDER BY id', tenantId))
      enqueue(db, 'campaign', { tenantId, customerId, subject, text });
    record(ctx, { tenantId, staffId, action: 'campaign.send', target: tenantId, detail: { subject } });
  });
  return json(202, {});
}
