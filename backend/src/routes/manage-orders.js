// Orders for the control panel. Administrators see whole orders. A vendor sees only their own items and no customer contact details.
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { AppError, asyncHandler, pageQuery, pages } from '../http.js';
import { requireRole, vendorScope } from '../auth.js';
import { canTransition, shouldRestock } from '../lib/rules.js';
import { orderCode, parseOrderCode } from '../lib/order-code.js';

const router = Router();
const STATUSES = ['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED'];

export function shapeOrder(o, vendorId) {
  const items = (vendorId ? o.items.filter((i) => i.vendorId === vendorId) : o.items).map((i) => ({
    id: i.id,
    productId: i.productId,
    productName: i.productName,
    quantity: i.quantity,
    unitPriceCents: i.unitPriceCents,
    vendorId: i.vendorId,
    commissionBps: i.commissionBps
  }));
  const shipments = (o.shipments || []).filter((shipment) => !vendorId || shipment.vendorId === vendorId).map((shipment) => ({
    vendorId: shipment.vendorId,
    vendorName: shipment.vendor?.businessName,
    courierName: shipment.courierName,
    trackingNumber: shipment.trackingNumber,
    shippedAt: shipment.shippedAt
  }));
  const ownShipment = vendorId ? shipments[0] ?? null : null;
  const base = {
    id: orderCode(o.number),
    orderId: o.id,
    code: orderCode(o.number),
    status: vendorId ? (ownShipment ? 'SHIPPED' : o.status === 'SHIPPED' ? 'PROCESSING' : o.status) : o.status,
    payment: o.payment,
    currency: o.currency,
    createdAt: o.createdAt,
    customerName: o.customerName,
    country: o.shipCountry,
    items,
    ...(vendorId ? { shipment: ownShipment } : { shipments })
  };
  if (vendorId) {
    const sub = items.reduce((a, i) => a + i.unitPriceCents * i.quantity, 0);
    return { ...base, subtotalCents: sub, totalCents: sub };
  }
  return {
    ...base,
    customerEmail: o.customerEmail,
    shipping: { name: o.shipName, street: o.shipStreet, city: o.shipCity, zip: o.shipZip, country: o.shipCountry, phone: o.shipPhone },
    subtotalCents: o.subtotalCents,
    discountCents: o.discountCents,
    shippingCents: o.shippingCents,
    totalCents: o.totalCents,
    couponCode: o.couponCode,
    vendors: [...new Set(o.items.map((i) => i.vendorId))]
  };
}

const listQuery = pageQuery.extend({
  q: z.string().trim().max(80).optional(),
  status: z.enum(STATUSES).optional(),
  vendorId: z.string().max(60).optional()
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const q = listQuery.parse(req.query);
    const mine = vendorScope(req);
    const vendorId = mine ?? q.vendorId;
    const number = q.q ? parseOrderCode(q.q) : null;
    const where = {
      ...(vendorId && { items: { some: { vendorId } } }),
      ...(q.status && { status: q.status }),
      ...(q.q && { OR: [...(number ? [{ number }] : []), { customerName: { contains: q.q, mode: 'insensitive' } }] })
    };
    const [rows, total] = await Promise.all([
      prisma.order.findMany({ where, include: { items: true, shipments: { include: { vendor: { select: { businessName: true } } } } }, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.limit, take: q.limit }),
      prisma.order.count({ where })
    ]);
    res.json({ items: rows.map((o) => shapeOrder(o, mine)), total, page: q.page, pages: pages(total, q.limit) });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const mine = vendorScope(req);
    const order = await prisma.order.findUnique({ where: { id: req.params.id }, include: { items: true, shipments: { include: { vendor: { select: { businessName: true } } } } } });
    if (!order || (mine && !order.items.some((i) => i.vendorId === mine))) throw new AppError(404, 'Order not found');
    res.json({ item: shapeOrder(order, mine) });
  })
);

router.post(
  '/:id/shipment',
  requireRole('VENDOR'),
  asyncHandler(async (req, res) => {
    const { courierName, trackingNumber } = z.object({
      courierName: z.string().trim().min(2).max(60),
      trackingNumber: z.string().trim().min(3).max(80).regex(/^[A-Za-z0-9-]+$/, 'Use letters, numbers, and hyphens only')
    }).parse(req.body);
    const vendorId = vendorScope(req);
    const shipment = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id: req.params.id }, include: { items: true } });
      if (!order || !order.items.some((item) => item.vendorId === vendorId)) throw new AppError(404, 'Order not found');
      if (!['PENDING', 'PROCESSING'].includes(order.status)) throw new AppError(409, 'This order cannot be marked as shipped');
      const existing = await tx.shipment.findUnique({ where: { orderId_vendorId: { orderId: order.id, vendorId } } });
      if (existing) throw new AppError(409, 'Tracking details have already been saved for this order');
      const created = await tx.shipment.create({
        data: { orderId: order.id, vendorId, courierName, trackingNumber }
      });
      const vendorIds = [...new Set(order.items.map((item) => item.vendorId))];
      const shippedCount = await tx.shipment.count({ where: { orderId: order.id, vendorId: { in: vendorIds } } });
      if (shippedCount === vendorIds.length) {
        await tx.order.update({ where: { id: order.id }, data: { status: 'SHIPPED' } });
      }
      return created;
    });
    res.status(201).json({ item: shipment, status: 'SHIPPED' });
  })
);

router.patch(
  '/:id/status',
  asyncHandler(async (req, res) => {
    const { status: to } = z.object({ status: z.enum(STATUSES) }).parse(req.body);
    const mine = vendorScope(req);
    if (mine && to === 'SHIPPED') throw new AppError(409, 'Enter the courier and tracking number to mark this order as shipped');

    await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id: req.params.id }, include: { items: true } });
      if (!order || (mine && !order.items.some((i) => i.vendorId === mine))) throw new AppError(404, 'Order not found');
      if (!canTransition(req.user.role, order.status, to)) throw new AppError(409, `An order that is ${order.status.toLowerCase()} cannot be changed to ${to.toLowerCase()}`);

      // Only change the order if nobody else changed it first. This also stops stock being restored twice.
      const moved = await tx.order.updateMany({ where: { id: order.id, status: order.status }, data: { status: to } });
      if (moved.count !== 1) throw new AppError(409, 'This order was just changed by someone else. Reload and try again.');

      if (shouldRestock(order.status, to)) {
        for (const item of order.items) {
          await tx.product.update({ where: { id: item.productId }, data: { stock: { increment: item.quantity } } });
        }
      }
    });
    res.json({ ok: true, status: to });
  })
);

export default router;

