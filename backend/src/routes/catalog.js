// Public, read-only endpoints for the store: categories, products, settings.
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { AppError, asyncHandler, pageQuery, pages } from '../http.js';
import { getSettings } from '../settings.js';
import { resolveMarketCountry } from '../lib/markets.js';

export const categories = Router();
export const products = Router();
export const publicSettings = Router();
export const stores = Router();

const visibleCategoryWhere = (slug) => ({
  visible: true,
  AND: [
    { OR: [{ parentId: null }, { parent: { visible: true } }] },
    { OR: [{ parentId: null }, { parent: { parentId: null } }, { parent: { parent: { visible: true } } }] },
    ...(slug ? [{ OR: [{ slug }, { parent: { slug } }, { parent: { parent: { slug } } }] }] : [])
  ]
});

const publicCategorySelect = {
  id: true,
  slug: true,
  name: true,
  imageUrl: true,
  children: {
    where: { visible: true },
    orderBy: { sortOrder: 'asc' },
    select: {
      id: true,
      slug: true,
      name: true,
      imageUrl: true,
      children: {
        where: { visible: true },
        orderBy: { sortOrder: 'asc' },
        select: { id: true, slug: true, name: true, imageUrl: true }
      }
    }
  }
};

stores.get('/:id', asyncHandler(async (req, res) => {
  const market = await resolveMarketCountry(req.query.marketCode);
  const vendor = await prisma.vendor.findFirst({
    where: {
      id: req.params.id,
      status: 'ACTIVE',
      markets: { some: { countryCode: market.code, enabled: true } }
    },
    select: {
      id: true,
      businessName: true,
      city: true,
      logoUrl: true,
      bannerUrl: true,
      themeColor: true,
      storeDescription: true,
      storeLayout: true,
      themePublished: true,
      whatsappNumber: true,
      whatsappEnabled: true,
      homeCountry: { select: { code: true, name: true, currencyCode: true } }
    }
  });
  if (!vendor) throw new AppError(404, 'Store not found');
  const [collections, productCount] = await Promise.all([
    prisma.category.findMany({
      where: { vendorId: null, parentId: null, visible: true },
      orderBy: { sortOrder: 'asc' },
      select: publicCategorySelect
    }),
    prisma.product.groupBy({
      by: ['variantGroupId'],
      where: {
        vendorId: vendor.id,
        vendor: { markets: { some: { countryCode: market.code, enabled: true } } },
        status: 'LIVE',
        stock: { gt: 0 },
        category: visibleCategoryWhere()
      },
      _count: { _all: true }
    }).then(groups => groups.reduce((count, group) => count + (group.variantGroupId ? 1 : group._count._all), 0))
  ]);
  const whatsappUrl = vendor.whatsappEnabled && vendor.whatsappNumber
    ? `https://wa.me/${vendor.whatsappNumber.replace(/\D/g, '')}`
    : null;
  const { whatsappNumber, ...publicVendor } = vendor;
  res.json({ item: { ...publicVendor, collections, productCount, whatsappUrl } });
}));

stores.get('/:id/products', asyncHandler(async (req, res) => {
  const vendorId = z.string().min(1).max(60).parse(req.params.id);
  const market = await resolveMarketCountry(req.query.marketCode);
  const q = pageQuery.parse(req.query);
  const vendor = await prisma.vendor.findFirst({
    where: { id: vendorId, status: 'ACTIVE', markets: { some: { countryCode: market.code, enabled: true } } },
    select: { id: true }
  });
  if (!vendor) throw new AppError(404, 'Store not found');
  const where = {
    vendorId,
    vendor: { markets: { some: { countryCode: market.code, enabled: true } } },
    status: 'LIVE',
    stock: { gt: 0 },
    category: visibleCategoryWhere()
  };
  const [items, total] = await Promise.all([
    prisma.product.findMany({
      where,
      select: productSelect(market.code),
      orderBy: { createdAt: 'desc' },
      skip: (q.page - 1) * q.limit,
      take: q.limit
    }),
    prisma.product.count({ where })
  ]);
  res.json({ items, total, page: q.page, pages: pages(total, q.limit) });
}));

categories.get(
  '/',
  asyncHandler(async (req, res) => {
    const items = await prisma.category.findMany({
      where: { visible: true, vendorId: null, parentId: null },
      orderBy: { sortOrder: 'asc' },
      select: publicCategorySelect
    });
    res.json({ items });
  })
);

publicSettings.get(
  '/',
  asyncHandler(async (req, res) => {
    const s = await getSettings();
    res.json({
      name: s.name,
      supportEmail: s.supportEmail,
      freeShippingCents: s.freeShippingCents,
      shippingFeeCents: s.shippingFeeCents,
      usdToPkrRate: s.usdToPkrRate,
      homepageConfig: s.homepageConfig
    });
  })
);

// Only what shoppers should see. Never include the vendor's commission rate or contact details.
const productFields = (marketCode) => ({
  id: true,
  name: true,
  description: true,
  variantGroupId: true,
  variantOptions: true,
  sku: true,
  priceCents: true,
  compareAtCents: true,
  stock: true,
  imageUrl: true,
  artKey: true,
  artColor: true,
  ratingAvg: true,
  ratingCount: true,
  createdAt: true,
  category: { select: { id: true, slug: true, name: true, parentId: true, parent: { select: { id: true, slug: true, name: true, parentId: true, parent: { select: { id: true, slug: true, name: true, parentId: true } } } } } },
  vendor: {
    select: {
      id: true,
      businessName: true,
      currency: true,
      city: true,
      slug: true,
      logoUrl: true,
      themeColor: true,
      homeCountry: { select: { code: true, name: true, currencyCode: true } },
      markets: {
        where: { countryCode: marketCode, enabled: true },
        select: { deliveryFeeCents: true }
      }
    }
  }
});
const productSelect = (marketCode) => ({
  ...productFields(marketCode),
  variantGroup: {
    select: {
      images: true,
      variants: {
        where: {
          status: 'LIVE',
          vendor: { status: 'ACTIVE', markets: { some: { countryCode: marketCode, enabled: true } } },
          category: visibleCategoryWhere()
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: productFields(marketCode)
      }
    }
  }
});

const SORTS = {
  newest: { createdAt: 'desc' },
  price_asc: { priceCents: 'asc' },
  price_desc: { priceCents: 'desc' },
  rating: { ratingAvg: 'desc' },
  popular: { ratingCount: 'desc' }
};

const listQuery = pageQuery.extend({
  category: z.string().max(60).optional(),
  q: z.string().trim().max(80).optional(),
  sort: z.enum(Object.keys(SORTS)).default('newest'),
  maxPriceCents: z.coerce.number().int().min(0).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  freeShipping: z.enum(['1']).optional()
});

products.get(
  '/',
  asyncHandler(async (req, res) => {
    const q = listQuery.parse(req.query);
    const market = await resolveMarketCountry(req.query.marketCode);
    const settings = await getSettings();
    const where = {
      status: 'LIVE',
      vendor: { status: 'ACTIVE', markets: { some: { countryCode: market.code, enabled: true } } },
      category: visibleCategoryWhere(q.category),
      ...(q.q && { name: { contains: q.q, mode: 'insensitive' } }),
      priceCents: { ...(q.maxPriceCents !== undefined && { lte: q.maxPriceCents }), ...(q.freeShipping && { gte: settings.freeShippingCents }) },
      ...(q.minRating !== undefined && { ratingAvg: { gte: q.minRating } })
    };
    const [items, total] = await Promise.all([
      prisma.product.findMany({ where, select: productSelect(market.code), orderBy: SORTS[q.sort], skip: (q.page - 1) * q.limit, take: q.limit }),
      prisma.product.count({ where })
    ]);
    res.json({ items, total, page: q.page, pages: pages(total, q.limit) });
  })
);

products.get(
  '/best-sellers',
  asyncHandler(async (req, res) => {
    const market = await resolveMarketCountry(req.query.marketCode);
    const ranked = await prisma.orderItem.groupBy({
      by: ['productId'],
      where: {
        order: { status: { notIn: ['CANCELLED', 'REFUNDED'] } },
        product: {
          status: 'LIVE',
          stock: { gt: 0 },
          vendor: { status: 'ACTIVE', markets: { some: { countryCode: market.code, enabled: true } } },
          category: visibleCategoryWhere()
        }
      },
      _sum: { quantity: true },
      orderBy: { _sum: { quantity: 'desc' } }
    });
    const productsById = ranked.length
      ? await prisma.product.findMany({
          where: { id: { in: ranked.map((item) => item.productId) } },
          select: productSelect(market.code)
        })
      : [];
    const byId = new Map(productsById.map((product) => [product.id, product]));
    const grouped = new Map();
    for (const item of ranked) {
      const product = byId.get(item.productId);
      if (!product) continue;
      const groupKey = product.variantGroupId || product.id;
      const current = grouped.get(groupKey);
      if (current) current.unitsSold += item._sum.quantity || 0;
      else grouped.set(groupKey, { ...product, unitsSold: item._sum.quantity || 0 });
    }
    res.json({
      items: [...grouped.values()].sort((a, b) => b.unitsSold - a.unitsSold).slice(0, 12)
    });
  })
);

products.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const market = await resolveMarketCountry(req.query.marketCode);
    const item = await prisma.product.findFirst({
      where: {
        id: req.params.id,
        status: 'LIVE',
        vendor: { status: 'ACTIVE', markets: { some: { countryCode: market.code, enabled: true } } },
        category: visibleCategoryWhere()
      },
      select: productSelect(market.code)
    });
    if (!item) throw new AppError(404, 'This product is not available');
    res.json({ item });
  })
);

