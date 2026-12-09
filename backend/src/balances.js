import { prisma } from './db.js';
import { balancesByVendor, vendorBalance } from './lib/balance.js';

// Earnings count once an order is DELIVERED. REQUESTED and PAID payouts both reduce the balance.
// `db` is either `prisma` or a transaction client, so payouts can check the balance inside a transaction.
export async function loadBalances(db = prisma, vendorId) {
  const vendor = vendorId ? { vendorId } : {};
  const [items, payouts] = await Promise.all([
    db.orderItem.findMany({
      where: { ...vendor, order: { status: 'DELIVERED' } },
      select: { vendorId: true, unitPriceCents: true, quantity: true, commissionBps: true }
    }),
    db.payout.findMany({ where: vendor, select: { vendorId: true, amountCents: true } })
  ]);
  return balancesByVendor(items, payouts);
}

export const emptyBalance = () => vendorBalance([], []);

