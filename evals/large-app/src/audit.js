import { json, requireStaff } from './http.js';

// Call inside the transaction that makes the change.
export function record({ db, now }, { tenantId, staffId, action, target, detail = {} }) {
  db.run(
    'INSERT INTO audit_log (tenant_id, staff_id, action, target, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    tenantId, staffId, action, String(target), JSON.stringify(detail), now(),
  );
}

export function listAudit({ db }, req) {
  const { tenantId } = requireStaff(req);
  const rows = db.all('SELECT * FROM audit_log WHERE tenant_id = ? ORDER BY id DESC LIMIT 200', tenantId);
  return json(200, {
    entries: rows.map((r) => ({ staffId: r.staff_id, action: r.action, target: r.target, detail: JSON.parse(r.detail), at: r.created_at })),
  });
}
