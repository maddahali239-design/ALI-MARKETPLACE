// Dashboard stats, customers, coupons, collections and settings for the admin panel.
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { AppError, asyncHandler } from '../http.js';
import { vendorScope } from '../auth.js';
import { getSettings } from '../settings.js';
import { loadBalances } from '../balances.js';

export const stats = Router();
export const customers = Router();
export const couponsAdmin = Router();
export const categoriesAdmin = Router();
export const settingsAdmin = Router();

const NOT_SALES = ['CANCELLED', 'REFUNDED'];
const day = (d) => d.toISOString().slice(0, 10); // days are UTC dates
const imageUrlSchema = z.string().url().max(500).refine((value) => {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
});
export const homepageConfigSchema = z.object({
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  collectionEyebrow: z.string().trim().min(1).max(50),
  collectionTitle: z.string().trim().min(1).max(100),
  collectionCopy: z.string().trim().max(240),
  showDeals: z.boolean(),
  showBestSellers: z.boolean(),
  showTopRated: z.boolean(),
  showTrustSection: z.boolean(),
  slides: z.array(z.object({
    title: z.string().trim().max(100).default(''),
    copy: z.string().trim().max(240).default(''),
    buttonText: z.string().trim().min(1).max(30),
    categorySlug: z.string().trim().max(60),
    imageUrl: imageUrlSchema.nullable()
  })).min(1).max(8)
});

/* ---------- dashboard ---------- */
stats.get(
  '/',
  asyncHandler(async (req, res) => {
    const mine = vendorScope(req);
    const since = new Date(Date.now() - 30 * 864e5);
    const orders = await prisma.order.findMany({
      where: { createdAt: { gte: since }, ...(mine && { items: { some: { vendorId: mine } } }) },
      include: { items: true }
    });
    const valueOf = (o) => (mine ? o.items.filter((i) => i.vendorId === mine).reduce((a, i) => a + i.unitPriceCents * i.quantity, 0) : o.totalCents);

    const byStatus = {};
    const perDay = new Map();
    let salesCents = 0;
    for (const o of orders) {
      byStatus[o.status] = (byStatus[o.status] || 0) + 1;
      if (NOT_SALES.includes(o.status)) continue;
      const v = valueOf(o);
      salesCents += v;
      perDay.set(day(o.createdAt), (perDay.get(day(o.createdAt)) || 0) + v);
    }
    const daily = [...Array(30)].map((_, i) => {
      const date = day(new Date(Date.now() - (29 - i) * 864e5));
      return { date, salesCents: perDay.get(date) || 0 };
    });

    const own = mine ? { vendorId: mine } : {};
    const [pendingProducts, lowStockProducts, liveProducts, pendingVendors, activeVendors, payoutRequests, balances] = await Promise.all([
      prisma.product.count({ where: { ...own, status: 'PENDING' } }),
      prisma.product.count({ where: { ...own, status: 'LIVE', stock: { lt: 10 } } }),
      prisma.product.count({ where: { ...own, status: 'LIVE' } }),
      mine ? 0 : prisma.vendor.count({ where: { status: 'PENDING' } }),
      mine ? 0 : prisma.vendor.count({ where: { status: 'ACTIVE' } }),
      mine ? 0 : prisma.payout.count({ where: { status: 'REQUESTED' } }),
      loadBalances(prisma, mine ?? undefined)
    ]);
    const sum = (key) => [...balances.values()].reduce((a, b) => a + b[key], 0);

    res.json({
      salesCents,
      orderCount: orders.length,
      ordersToProcess: orders.filter((o) => o.status === 'PENDING').length,
      byStatus,
      daily,
      pendingProducts,
      lowStockProducts,
      liveProducts,
      ...(mine ? { balanceCents: sum('balanceCents') } : { commissionCents: sum('commissionCents'), pendingVendors, activeVendors, payoutRequests })
    });
  })
);

/* ---------- customers (built from orders) ---------- */
customers.get(
  '/',
  asyncHandler(async (req, res) => {
    const mine = vendorScope(req);
    const orders = await prisma.order.findMany({
      where: mine ? { items: { some: { vendorId: mine } } } : {},
      include: { items: true },
      orderBy: { createdAt: 'desc' },
      take: 2000
    });
    const map = new Map();
    for (const o of orders) {
      const c = map.get(o.customerEmail) || { name: o.customerName, email: mine ? undefined : o.customerEmail, country: o.shipCountry, orders: 0, spentCents: 0, lastOrderAt: o.createdAt };
      c.orders += 1;
      if (!NOT_SALES.includes(o.status)) {
        c.spentCents += mine ? o.items.filter((i) => i.vendorId === mine).reduce((a, i) => a + i.unitPriceCents * i.quantity, 0) : o.totalCents;
      }
      map.set(o.customerEmail, c);
    }
    res.json({ items: [...map.values()].sort((a, b) => b.spentCents - a.spentCents).slice(0, 200) });
  })
);

/* ---------- coupons (admin) ---------- */
const couponBody = z
  .object({
    code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,30}$/, 'Use 3 to 30 letters, numbers, - or _'),
    type: z.enum(['PERCENT', 'FIXED']),
    value: z.number().int().min(1),
    minOrderCents: z.number().int().min(0).default(0),
    expiresAt: z.coerce.date().nullable().optional()
  })
  .refine((b) => b.type === 'FIXED' || b.value <= 100, { message: 'A percent coupon cannot be more than 100', path: ['value'] });

couponsAdmin.get('/', asyncHandler(async (req, res) => res.json({ items: await prisma.coupon.findMany({ orderBy: { createdAt: 'desc' } }) })));

couponsAdmin.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = couponBody.parse(req.body);
    try {
      res.status(201).json({ item: await prisma.coupon.create({ data: body }) });
    } catch (err) {
      if (err.code === 'P2002') throw new AppError(409, 'That coupon code already exists');
      throw err;
    }
  })
);

couponsAdmin.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const { active } = z.object({ active: z.boolean() }).parse(req.body);
    const done = await prisma.coupon.updateMany({ where: { id: req.params.id }, data: { active } });
    if (done.count !== 1) throw new AppError(404, 'Coupon not found');
    res.json({ ok: true, active });
  })
);

couponsAdmin.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const done = await prisma.coupon.deleteMany({ where: { id: req.params.id } });
    if (done.count !== 1) throw new AppError(404, 'Coupon not found');
    res.json({ deleted: true });
  })
);

/* ---------- collections (admin) ---------- */
categoriesAdmin.get(
  '/',
  asyncHandler(async (req, res) => {
    const rows = await prisma.category.findMany({
      where: { parentId: null },
      orderBy: { sortOrder: 'asc' },
      include: {
        _count: { select: { products: true, children: true } },
        vendor: { select: { businessName: true } },
        children: {
          orderBy: { sortOrder: 'asc' },
          include: {
            _count: { select: { products: true, children: true } },
            vendor: { select: { businessName: true } },
            children: {
              orderBy: { sortOrder: 'asc' },
              include: {
                _count: { select: { products: true, children: true } },
                vendor: { select: { businessName: true } }
              }
            }
          }
        }
      }
    });
    const shape = (category, level = 0, parentName = null) => [
      {
        id: category.id,
        slug: category.slug,
        name: category.name,
        imageUrl: category.imageUrl,
        visible: category.visible,
        parentId: category.parentId,
        parentName,
        level,
        vendorName: category.vendor?.businessName || null,
        productCount: category._count.products,
        subcategoryCount: category._count.children
      },
      ...(category.children || []).flatMap((child) => shape(child, level + 1, category.name))
    ];
    res.json({ items: rows.flatMap((category) => shape(category)) });
  })
);

categoriesAdmin.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = z.object({
      name: z.string().trim().min(2).max(60),
      imageUrl: imageUrlSchema.nullable().optional(),
      parentId: z.string().min(1).max(60).nullable().optional()
    }).parse(req.body);
    const nameSlug = body.name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!nameSlug) throw new AppError(400, 'Collection name must include letters or numbers');
    let parent = null;
    let parentLevel = 0;
    if (body.parentId) {
      parent = await prisma.category.findFirst({
        where: { id: body.parentId, vendorId: null },
        select: { id: true, slug: true, parentId: true }
      });
      if (!parent) throw new AppError(404, 'Parent collection not found');
      let ancestor = parent;
      while (ancestor.parentId && parentLevel < 3) {
        parentLevel += 1;
        ancestor = await prisma.category.findFirst({
          where: { id: ancestor.parentId, vendorId: null },
          select: { id: true, parentId: true }
        });
        if (!ancestor) throw new AppError(409, 'The parent collection hierarchy is invalid');
      }
      if (ancestor.parentId) throw new AppError(409, 'The parent collection hierarchy is too deep');
      if (parentLevel >= 2) throw new AppError(400, 'Collections can have at most three levels');
    }
    const slug = parent ? `${parent.slug}-${nameSlug}` : nameSlug;
    const highestSortOrder = await prisma.category.aggregate({
      where: { vendorId: null, parentId: parent?.id || null },
      _max: { sortOrder: true }
    });
    try {
      const item = await prisma.category.create({
        data: {
          name: body.name,
          slug,
          imageUrl: body.imageUrl || null,
          parentId: parent?.id || null,
          sortOrder: (highestSortOrder._max.sortOrder ?? -1) + 1,
          visible: true
        },
        select: { id: true, slug: true, name: true, imageUrl: true, visible: true, parentId: true }
      });
      res.status(201).json({ item: { ...item, level: parent ? parentLevel + 1 : 0 } });
    } catch (err) {
      if (err.code === 'P2002') throw new AppError(409, 'A collection with that name already exists');
      throw err;
    }
  })
);

categoriesAdmin.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const body = z.object({ visible: z.boolean(), name: z.string().trim().min(2).max(60) }).partial().parse(req.body);
    const done = await prisma.category.updateMany({ where: { id: req.params.id }, data: body });
    if (done.count !== 1) throw new AppError(404, 'Collection not found');
    res.json({ ok: true });
  })
);

categoriesAdmin.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const category = await prisma.category.findFirst({
      where: { id: req.params.id },
      select: { id: true, _count: { select: { products: true, children: true } } }
    });
    if (!category) throw new AppError(404, 'Collection not found');
    if (category._count.products) throw new AppError(409, 'Move or delete this collection’s products before deleting it');
    if (category._count.children) throw new AppError(409, 'Delete this collection’s subcategories before deleting it');
    try {
      await prisma.category.delete({ where: { id: category.id } });
    } catch (err) {
      if (err.code === 'P2003') throw new AppError(409, 'This collection is in use and cannot be deleted');
      throw err;
    }
    res.json({ deleted: true });
  })
);

/* ---------- settings (admin) ---------- */
const settingsBody = z
  .object({
    name: z.string().trim().min(1).max(60),
    supportEmail: z.string().trim().email().max(120),
    defaultCommissionBps: z.number().int().min(0).max(5000),
    freeShippingCents: z.number().int().min(0),
    shippingFeeCents: z.number().int().min(0),
    requireProductApproval: z.boolean(),
    allowVendorSignup: z.boolean(),
    homepageConfig: homepageConfigSchema
  })
  .partial();

settingsAdmin.get('/', asyncHandler(async (req, res) => res.json({ item: await getSettings() })));

settingsAdmin.put(
  '/',
  asyncHandler(async (req, res) => {
    const body = settingsBody.parse(req.body);
    res.json({ item: await prisma.storeSetting.upsert({ where: { id: 1 }, update: body, create: { id: 1, ...body } }) });
  })
);

