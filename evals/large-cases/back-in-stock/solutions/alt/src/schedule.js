import { enqueue } from './queue.js';

const HOURLY = ['expire-orders', 'ship-orders', 'daily-sales'];
const EVERY_MINUTE = ['deliver-events', 'back-in-stock'];

// Called once a minute by src/server.js.
export function enqueueDue(db, at) {
  const minute = Math.floor(at / 60_000);
  const types = [...EVERY_MINUTE, ...(minute % 60 === 0 ? HOURLY : [])];
  for (const { id: tenantId } of db.all('SELECT id FROM tenants ORDER BY id'))
    for (const type of types) enqueue(db, type, { tenantId });
}
