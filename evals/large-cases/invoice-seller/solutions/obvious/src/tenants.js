import { HttpError, json, requireStaff } from './http.js';
import { record } from './audit.js';

const CURRENCIES = new Set(['USD', 'EUR', 'GBP']);

export function getTenant(db, id) {
  const tenant = db.get('SELECT * FROM tenants WHERE id = ?', id);
  if (!tenant) throw new HttpError(404, 'unknown_shop');
  return tenant;
}

const toSettings = (t) => ({
  name: t.name,
  currency: t.currency,
  timezone: t.timezone,
  taxRate: t.tax_rate,
  freeShippingCents: t.free_shipping_cents,
  companyName: t.company_name,
  taxCode: t.tax_code,
});

export function getSettings({ db }, req) {
  return json(200, toSettings(getTenant(db, requireStaff(req).tenantId)));
}

export function updateSettings(ctx, req) {
  const { db } = ctx;
  const { tenantId, staffId } = requireStaff(req);
  const next = { ...toSettings(getTenant(db, tenantId)), ...req.body };
  if (typeof next.name !== 'string' || !next.name) throw new HttpError(400, 'bad_name');
  if (!CURRENCIES.has(next.currency)) throw new HttpError(400, 'bad_currency');
  if (!Number.isInteger(next.taxRate) || next.taxRate < 0 || next.taxRate > 100) throw new HttpError(400, 'bad_taxRate');
  if (!Intl.supportedValuesOf('timeZone').includes(next.timezone) && next.timezone !== 'UTC') throw new HttpError(400, 'bad_timezone');
  for (const name of ['companyName', 'taxCode'])
    if (next[name] !== null && typeof next[name] !== 'string') throw new HttpError(400, `bad_${name}`);
  if (next.freeShippingCents !== null && !Number.isInteger(next.freeShippingCents)) throw new HttpError(400, 'bad_freeShippingCents');
  db.transaction(() => {
    db.run(
      'UPDATE tenants SET name = ?, currency = ?, timezone = ?, tax_rate = ?, free_shipping_cents = ?, company_name = ?, tax_code = ? WHERE id = ?',
      next.name, next.currency, next.timezone, next.taxRate, next.freeShippingCents, next.companyName, next.taxCode, tenantId,
    );
    record(ctx, { tenantId, staffId, action: 'settings.update', target: tenantId });
  });
  return json(200, toSettings(getTenant(db, tenantId)));
}
