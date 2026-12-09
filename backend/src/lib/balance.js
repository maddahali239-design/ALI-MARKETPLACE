// Vendor earnings maths (pure).
// items:   delivered order items  { vendorId, unitPriceCents, quantity, commissionBps }
// payouts: every payout that already took money out of the balance (REQUESTED and PAID)

export const MIN_PAYOUT_CENTS = 1000;

export function minimumPayoutCents(currency, usdToPkrRate) {
  return currency === 'PKR'
    ? Math.round(MIN_PAYOUT_CENTS * usdToPkrRate / 100)
    : MIN_PAYOUT_CENTS;
}

export function vendorBalance(items, payouts) {
  let grossCents = 0;
  let commissionCents = 0;
  for (const it of items) {
    const line = it.unitPriceCents * it.quantity;
    grossCents += line;
    commissionCents += Math.round((line * it.commissionBps) / 10000);
  }
  const netCents = grossCents - commissionCents;
  const paidCents = payouts.reduce((sum, p) => sum + p.amountCents, 0);
  return { grossCents, commissionCents, netCents, paidCents, balanceCents: Math.max(0, netCents - paidCents) };
}

export function balancesByVendor(items, payouts) {
  const ids = new Set([...items.map((i) => i.vendorId), ...payouts.map((p) => p.vendorId)]);
  const out = new Map();
  for (const id of ids) {
    out.set(id, vendorBalance(items.filter((i) => i.vendorId === id), payouts.filter((p) => p.vendorId === id)));
  }
  return out;
}

