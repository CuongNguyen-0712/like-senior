import { HttpError, json, requireCustomer } from './http.js';
import { addressFor } from './addresses.js';
import { shippingFee } from './shipping.js';
import { getTenant } from './tenants.js';

export function readItems(db, tenantId, items) {
  if (!Array.isArray(items) || items.length === 0) throw new HttpError(400, 'items_required');
  return items.map(({ productId, quantity } = {}) => {
    if (!Number.isInteger(quantity) || quantity < 1) throw new HttpError(400, 'bad_quantity');
    const product = db.get('SELECT * FROM products_on_sale WHERE id = ? AND tenant_id = ?', String(productId), tenantId);
    if (!product && db.get('SELECT 1 AS x FROM products WHERE id = ? AND tenant_id = ?', String(productId), tenantId)) throw new HttpError(409, 'no_longer_sold');
    if (!product) throw new HttpError(400, 'unknown_product');
    return { product, quantity };
  });
}

// Tax is on the goods, not on shipping, and rounded for each line as on the invoice.
export function priceLines(db, tenant, lines, country) {
  const subtotalCents = lines.reduce((sum, l) => sum + l.product.price_cents * l.quantity, 0);
  const taxCents = lines.reduce((sum, l) => sum + Math.round((l.product.price_cents * l.quantity * tenant.tax_rate) / 100), 0);
  const shippingCents = shippingFee(db, tenant, country, subtotalCents);
  return { subtotalCents, taxCents, shippingCents, totalCents: subtotalCents + taxCents + shippingCents };
}

export function quote({ db }, req) {
  const who = requireCustomer(req);
  const tenant = getTenant(db, who.tenantId);
  const lines = readItems(db, who.tenantId, req.body?.items);
  const address = addressFor(db, who, req.body?.addressId);
  return json(200, { currency: tenant.currency, ...priceLines(db, tenant, lines, address.country) });
}
