import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { AppError, asyncHandler } from '../http.js';
import { vendorScope } from '../auth.js';
import { activeMarkets, countryCodeSchema } from '../lib/markets.js';

export const publicMarkets = Router();
export const adminMarkets = Router();
export const sellerMarkets = Router();

const countryFields = z.object({
  code: countryCodeSchema,
  name: z.string().trim().min(2).max(80),
  currencyCode: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  usdExchangeRate: z.number().positive().max(1000000).nullable().optional(),
  active: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(10000).default(0)
});

const countryBody = countryFields.superRefine((body, context) => {
  if (body.active && !(body.usdExchangeRate > 0)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['usdExchangeRate'], message: 'Set a positive USD exchange rate before enabling this market' });
  }
});

const countryUpdate = countryFields.omit({ code: true }).partial();

publicMarkets.get('/', asyncHandler(async (req, res) => {
  res.json({ items: await activeMarkets() });
}));

adminMarkets.get('/', asyncHandler(async (req, res) => {
  const items = await prisma.marketCountry.findMany({
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    include: { _count: { select: { vendorMarkets: true } } }
  });
  res.json({ items: items.map(({ _count, ...country }) => ({ ...country, sellerCount: _count.vendorMarkets })) });
}));

adminMarkets.post('/', asyncHandler(async (req, res) => {
  const body = countryBody.parse(req.body);
  try {
    const item = await prisma.marketCountry.create({ data: body });
    res.status(201).json({ item });
  } catch (error) {
    if (error.code === 'P2002') throw new AppError(409, 'That country code or name is already in use');
    throw error;
  }
}));

adminMarkets.patch('/:code', asyncHandler(async (req, res) => {
  const code = countryCodeSchema.parse(req.params.code);
  const body = countryUpdate.parse(req.body);
  const current = await prisma.marketCountry.findUnique({ where: { code } });
  if (!current) throw new AppError(404, 'Market country not found');
  const nextRate = body.usdExchangeRate === undefined ? current.usdExchangeRate : body.usdExchangeRate;
  const nextActive = body.active === undefined ? current.active : body.active;
  if (nextActive && !(Number(nextRate) > 0)) {
    throw new AppError(400, 'Set a positive USD exchange rate before enabling this market');
  }
  const item = await prisma.$transaction(async (tx) => {
    const updated = await tx.marketCountry.update({ where: { code }, data: body });
    if (updated.code === 'PK' && updated.currencyCode === 'PKR' && updated.usdExchangeRate) {
      await tx.storeSetting.upsert({
        where: { id: 1 },
        update: { usdToPkrRate: Math.round(updated.usdExchangeRate * 100) },
        create: { id: 1, usdToPkrRate: Math.round(updated.usdExchangeRate * 100) }
      });
    }
    return updated;
  });
  res.json({ item });
}));

async function sellerMarketData(vendorId) {
  const vendor = await prisma.vendor.findUnique({
    where: { id: vendorId },
    include: {
      homeCountry: true,
      markets: { include: { country: true }, orderBy: { country: { sortOrder: 'asc' } } }
    }
  });
  if (!vendor) throw new AppError(404, 'Seller account not found');
  return {
    homeCountry: vendor.homeCountry,
    items: vendor.markets.map((market) => ({
      countryCode: market.countryCode,
      country: market.country,
      enabled: market.enabled,
      deliveryFeeCents: market.deliveryFeeCents
    })),
    available: await activeMarkets()
  };
}

sellerMarkets.get('/', asyncHandler(async (req, res) => {
  const vendorId = vendorScope(req);
  if (!vendorId) throw new AppError(403, 'Seller market settings are only available to sellers');
  res.json(await sellerMarketData(vendorId));
}));

sellerMarkets.put('/', asyncHandler(async (req, res) => {
  const vendorId = vendorScope(req);
  if (!vendorId) throw new AppError(403, 'Seller market settings are only available to sellers');
  const body = z.object({
    items: z.array(z.object({
      countryCode: countryCodeSchema,
      deliveryFeeCents: z.number().int().min(0).nullable()
    })).max(100)
  }).parse(req.body);
  const codes = body.items.map((item) => item.countryCode);
  if (new Set(codes).size !== codes.length) throw new AppError(400, 'Each market can only be selected once');

  const vendor = await prisma.vendor.findUnique({ where: { id: vendorId }, select: { homeCountryCode: true } });
  if (!vendor) throw new AppError(404, 'Seller account not found');
  if (!codes.includes(vendor.homeCountryCode)) throw new AppError(400, 'Your home country market must remain enabled');
  for (const item of body.items) {
    if (item.countryCode !== vendor.homeCountryCode && item.deliveryFeeCents === null) {
      throw new AppError(400, `Enter a delivery fee for ${item.countryCode}`);
    }
  }

  await prisma.$transaction(async (tx) => {
    const countries = await tx.marketCountry.findMany({
      where: { code: { in: codes }, active: true, usdExchangeRate: { gt: 0 } },
      select: { code: true }
    });
    if (countries.length !== codes.length) throw new AppError(400, 'One or more selected countries are no longer available');

    await tx.vendorMarket.updateMany({ where: { vendorId }, data: { enabled: false } });
    for (const item of body.items) {
      await tx.vendorMarket.upsert({
        where: { vendorId_countryCode: { vendorId, countryCode: item.countryCode } },
        update: { enabled: true, deliveryFeeCents: item.deliveryFeeCents },
        create: { vendorId, countryCode: item.countryCode, enabled: true, deliveryFeeCents: item.deliveryFeeCents }
      });
    }
  });
  res.json(await sellerMarketData(vendorId));
}));
