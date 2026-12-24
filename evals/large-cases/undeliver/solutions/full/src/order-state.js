import { HttpError } from './http.js';
import { publish } from './events.js';
import { enqueue } from './queue.js';

const NEXT = {
  pending: ['paid', 'cancelled'],
  paid: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: ['shipped'],
  cancelled: [],
};

const STAMP = { paid: 'paid_at', shipped: 'shipped_at', delivered: 'delivered_at' };

// The only place that changes an order's status. Call inside a transaction.
export function moveOrder(ctx, order, to) {
  if (!NEXT[order.status].includes(to)) throw new HttpError(409, `cannot_move_${order.status}_to_${to}`);
  const { changes } = ctx.db.run('UPDATE orders SET status = ? WHERE id = ? AND status = ?', to, order.id, order.status);
  if (!changes) throw new HttpError(409, 'order_changed');
  if (order.status === 'delivered') { // a mistake put right: nothing was sent again
    ctx.db.run('UPDATE orders SET delivered_at = NULL WHERE id = ?', order.id);
    publish(ctx, order.tenant_id, `order.${to}`, { orderId: order.id, status: to });
    return;
  }
  if (STAMP[to]) ctx.db.run(`UPDATE orders SET ${STAMP[to]} = ? WHERE id = ?`, ctx.now(), order.id);
  publish(ctx, order.tenant_id, `order.${to}`, { orderId: order.id, status: to });
  if (to === 'shipped' || to === 'delivered') enqueue(ctx.db, `order-${to}`, { orderId: order.id });
}
