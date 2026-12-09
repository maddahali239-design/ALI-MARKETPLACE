import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { AppError, asyncHandler } from '../http.js';
import { vendorScope } from '../auth.js';

export const sellerStore = Router();
export const sellerCollections = Router();
export const subscriptions = Router();

export const themePageSchema = z.object({
  version: z.literal(1),
  page: z.enum(['Home', 'Product', 'Collection', 'Cart']),
  settings: z.record(z.unknown()),
  sections: z.array(z.object({
    id: z.string().min(1).max(80),
    type: z.enum(['header', 'hero', 'products', 'footer', 'imageText', 'video', 'testimonials', 'faq', 'countdown', 'newsletter']),
    title: z.string().trim().min(1).max(80),
    visible: z.boolean(),
    settings: z.record(z.unknown()),
    blocks: z.array(z.object({
      id: z.string().min(1).max(80),
      type: z.string().min(1).max(40),
      label: z.string().trim().min(1).max(80),
      visible: z.boolean()
    })).max(30)
  })).max(30)
});

sellerStore.get('/theme', asyncHandler(async (req, res) => {
  const vendorId = vendorScope(req);
  const item = await prisma.vendor.findUnique({
    where: { id: vendorId },
    select: { themeDraft: true, themePublished: true }
  });
  res.json({ item });
}));

sellerStore.put('/theme/draft', asyncHandler(async (req, res) => {
  const vendorId = vendorScope(req);
  const themeDraft = themePageSchema.parse(req.body);
  const item = await prisma.vendor.update({
    where: { id: vendorId },
    data: { themeDraft },
    select: { themeDraft: true, themePublished: true }
  });
  res.json({ item });
}));

sellerStore.post('/theme/publish', asyncHandler(async (req, res) => {
  const vendorId = vendorScope(req);
  const current = await prisma.vendor.findUnique({
    where: { id: vendorId },
    select: { themeDraft: true }
  });
  if (!current?.themeDraft) throw new AppError(409, 'Save a theme draft before publishing');
  const themeDraft = themePageSchema.parse(current.themeDraft);
  const item = await prisma.vendor.update({
    where: { id: vendorId },
    data: { themePublished: themeDraft },
    select: { themeDraft: true, themePublished: true }
  });
  res.json({ item });
}));

sellerStore.get('/', asyncHandler(async (req, res) => {
  const vendorId = vendorScope(req);
  const item = await prisma.vendor.findUnique({
    where: { id: vendorId },
    select: {
      id: true,
      businessName: true,
      slug: true,
      city: true,
      logoUrl: true,
      bannerUrl: true,
      themeColor: true,
      storeDescription: true,
      storeLayout: true,
      whatsappNumber: true,
      whatsappEnabled: true,
      payoutMethod: true,
      payoutAccountName: true,
      payoutAccountNumber: true,
      currency: true,
      homeCountryCode: true,
      homeCountry: { select: { code: true, name: true, currencyCode: true } }
    }
  });
  res.json({ item });
}));

sellerStore.put('/', asyncHandler(async (req, res) => {
  const vendorId = vendorScope(req);
  const body = z.object({
    businessName: z.string().trim().min(2).max(100),
    city: z.string().trim().min(2).max(100),
    slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{3,60}$/).optional(),
    logoUrl: z.string().url().max(500).nullable().optional(),
    bannerUrl: z.string().url().max(500).nullable().optional(),
    themeColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#14566A'),
    storeDescription: z.string().trim().max(500).nullable().optional(),
    storeLayout: z.enum(['grid', 'editorial']).default('grid'),
    whatsappNumber: z.string().trim().max(25).regex(/^\+?[0-9\s()-]{7,25}$/).refine((value) => value.replace(/\D/g, '').length >= 7 && value.replace(/\D/g, '').length <= 15).nullable().optional(),
    whatsappEnabled: z.boolean().optional(),
    payoutMethod: z.enum(['BANK', 'JAZZCASH', 'EASYPAISA']).nullable().optional(),
    payoutAccountName: z.string().trim().max(100).nullable().optional(),
    payoutAccountNumber: z.string().trim().max(80).nullable().optional(),
    currency: z.enum(['USD', 'PKR']).optional()
  }).superRefine((body, context) => {
    if (body.whatsappEnabled && !body.whatsappNumber) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['whatsappNumber'], message: 'Add a WhatsApp number before enabling the chat button' });
    }
    const payoutFields = [body.payoutMethod, body.payoutAccountName, body.payoutAccountNumber];
    if (payoutFields.some(Boolean) && payoutFields.some((value) => !value)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['payoutAccountNumber'], message: 'Enter the payout method, account name, and account number together' });
    }
  }).parse(req.body);
  try {
    const current = await prisma.vendor.findUnique({ where: { id: vendorId }, select: { currency: true } });
    const currency = body.currency || current?.currency || 'USD';
    if (current && current.currency !== currency) {
      const [products, sales] = await Promise.all([
        prisma.product.count({ where: { vendorId } }),
        prisma.orderItem.count({ where: { vendorId } })
      ]);
      if (products || sales) throw new AppError(409, 'Store currency cannot be changed after products or sales exist, because that would reinterpret existing prices and orders.');
    }
    const item = await prisma.vendor.update({
      where: { id: vendorId },
      data: { ...body, currency },
      select: {
        id: true,
        businessName: true,
        slug: true,
        city: true,
        logoUrl: true,
        bannerUrl: true,
        themeColor: true,
        storeDescription: true,
        storeLayout: true,
        whatsappNumber: true,
        whatsappEnabled: true,
        payoutMethod: true,
        payoutAccountName: true,
        payoutAccountNumber: true,
        currency: true,
        homeCountryCode: true,
        homeCountry: { select: { code: true, name: true, currencyCode: true } }
      }
    });
    res.json({ item });
  } catch (err) {
    if (err.code === 'P2002') throw new AppError(409, 'That store address is already in use');
    throw err;
  }
}));

sellerCollections.get('/', asyncHandler(async (req, res) => {
  const items = await prisma.category.findMany({
    where: { vendorId: null, parentId: null, visible: true },
    orderBy: { sortOrder: 'asc' },
    include: {
      _count: { select: { products: true, children: true } },
      children: {
        where: { visible: true },
        orderBy: { sortOrder: 'asc' },
        include: {
          _count: { select: { products: true, children: true } },
          children: {
            where: { visible: true },
            orderBy: { sortOrder: 'asc' },
            include: { _count: { select: { products: true, children: true } } }
          }
        }
      }
    }
  });
  res.json({ items });
}));

sellerCollections.post('/', asyncHandler(async () => {
  throw new AppError(403, 'Marketplace collections are managed by the Super Admin');
}));

sellerCollections.patch('/:id', asyncHandler(async () => {
  throw new AppError(403, 'Marketplace collections are managed by the Super Admin');
}));

subscriptions.get('/plans', asyncHandler(async (req, res) => {
  const items = await prisma.subscriptionPlan.findMany({ where: { active: true }, orderBy: { priceCents: 'asc' } });
  res.json({ items });
}));

subscriptions.get('/mine', asyncHandler(async (req, res) => {
  const vendorId = vendorScope(req);
  const item = await prisma.vendorSubscription.findUnique({ where: { vendorId }, include: { plan: true } });
  res.json({ item });
}));

