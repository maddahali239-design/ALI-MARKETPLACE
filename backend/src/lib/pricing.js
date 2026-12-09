// Pure order maths. No database, no framework, so it can be tested on its own.
// All amounts are integer cents.

export class CouponError extends Error {}

export function discountFor(coupon, subtotalCents, now = new Date()) {
  if (!coupon || !coupon.active) throw new CouponError('This coupon code is not valid');
  if (coupon.expiresAt && new Date(coupon.expiresAt) < now) throw new CouponError('This coupon has expired');
  if (subtotalCents < coupon.minOrderCents) {
    throw new CouponError(`This coupon needs a minimum order of ${(coupon.minOrderCents / 100).toFixed(2)} in the order currency`);
  }
  return coupon.type === 'PERCENT'
    ? Math.floor((subtotalCents * coupon.value) / 100)
    : Math.min(coupon.value, subtotalCents);
}

// lines: [{ unitPriceCents, quantity }]   settings: { freeShippingCents, shippingFeeCents }
export function computeTotals({ lines, settings, coupon, now, shippingByVendor }) {
  const subtotalCents = lines.reduce((sum, l) => sum + l.unitPriceCents * l.quantity, 0);
  const discountCents = coupon ? discountFor(coupon, subtotalCents, now) : 0;
  const shippingGroups = new Map();
  for (const line of lines) {
    const key = line.vendorId ?? null;
    shippingGroups.set(key, (shippingGroups.get(key) || 0) + line.unitPriceCents * line.quantity);
  }
  const shippingCents = [...shippingGroups.entries()].reduce((total, [vendorId, groupSubtotal]) => {
    const policy = shippingByVendor?.get(vendorId);
    const freeShippingCents = policy?.freeShippingCents ?? settings.freeShippingCents;
    const shippingFeeCents = policy?.shippingFeeCents ?? settings.shippingFeeCents;
    return total + (groupSubtotal >= freeShippingCents ? 0 : shippingFeeCents);
  }, 0);
  return { subtotalCents, discountCents, shippingCents, totalCents: subtotalCents - discountCents + shippingCents };
}

