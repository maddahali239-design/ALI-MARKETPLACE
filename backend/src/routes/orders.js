// Checkout. The server decides every price. The browser only says WHAT and HOW MANY.
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { AppError, asyncHandler } from '../http.js';
import { authenticate } from '../auth.js';
import { getSettings } from '../settings.js';
import { computeTotals, discountFor, CouponError } from '../lib/pricing.js';
import { orderCode } from '../lib/order-code.js';
import { productNameForOrder } from '../lib/variants.js';
import { convertCurrencyCents, marketCurrencyRates, resolveMarketCountry } from '../lib/markets.js';

export const orders = Router();
export const coupons = Router();

const text = (max) => z.string().trim().min(1).max(max);

const checkoutBody = z.object({
  items: z.array(z.object({ productId: text(60), quantity: z.number().int().min(1).max(20) })).min(1).max(50),
  marketCode: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/),
  customer: z.object({ name: text(80), email: z.string().trim().toLowerCase().email().max(120) }),
  shipping: z.object({
    name: text(80),
    street: text(200),
    city: text(80),
    zip: z.string().trim().max(20).optional(),
    country: text(60),
    countryCode: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/),
    phone: text(30)
  }),
  // Card and wallet payments are not connected yet. Cash on delivery is the only method for now.
  payment: z.literal('COD', { errorMap: () => ({ message: 'Only cash on delivery is available right now' }) }),
  couponCode: z.string().trim().toUpperCase().max(30).optional()
});

orders.post(
  '/',
  authenticate(false),
  asyncHandler(async (req, res) => {
    const body = checkoutBody.parse(req.body);
    const market = await resolveMarketCountry(body.marketCode);
    if (body.shipping.countryCode !== market.code) {
      throw new AppError(400, 'Your delivery address must match the selected shopping market');
    }

    // Same product twice in the cart becomes one line.
    const wanted = new Map();
    for (const it of body.items) wanted.set(it.productId, Math.min(20, (wanted.get(it.productId) || 0) + it.quantity));

    const settings = await getSettings();
    const marketCountries = await prisma.marketCountry.findMany({ select: { code: true, currencyCode: true, usdExchangeRate: true } });
    const currencyRates = marketCurrencyRates(marketCountries, settings.usdToPkrRate);

    const createdOrders = await prisma.$transaction(async (tx) => {
      const found = await tx.product.findMany({
        where: {
          id: { in: [...wanted.keys()] },
          status: 'LIVE',
          vendor: {
            status: 'ACTIVE',
            markets: { some: { countryCode: market.code, enabled: true, country: { active: true } } }
          },
          category: {
            visible: true,
            AND: [
              { OR: [{ parentId: null }, { parent: { visible: true } }] },
              { OR: [{ parentId: null }, { parent: { parentId: null } }, { parent: { parent: { visible: true } } }] }
            ]
          }
        },
        include: {
          vendor: {
            include: {
              markets: {
                where: { countryCode: market.code, enabled: true },
                include: { country: true }
              }
            }
          }
        }
      });
      if (found.length !== wanted.size) throw new AppError(409, 'A product in your cart is no longer available. Remove it and try again.');

      const lines = found.map((p) => ({ product: p, vendorId: p.vendorId, quantity: wanted.get(p.id), unitPriceCents: p.priceCents }));
      const groups = new Map();
      const shippingByVendor = new Map();
      for (const line of lines) {
        const currency = line.product.vendor.currency;
        if (!groups.has(currency)) groups.set(currency, []);
        groups.get(currency).push(line);
        const marketConfig = line.product.vendor.markets[0];
        if (!marketConfig) throw new AppError(409, 'A seller in your cart no longer ships to this market');
        const marketCurrency = marketConfig.country.currencyCode;
        const marketFee = marketConfig.deliveryFeeCents ?? convertCurrencyCents(settings.shippingFeeCents, 'USD', marketCurrency, currencyRates);
        const marketThreshold = convertCurrencyCents(settings.freeShippingCents, 'USD', marketCurrency, currencyRates);
        shippingByVendor.set(line.vendorId, {
          shippingFeeCents: convertCurrencyCents(marketFee, marketCurrency, currency, currencyRates),
          freeShippingCents: convertCurrencyCents(marketThreshold, marketCurrency, currency, currencyRates)
        });
      }
      if (body.couponCode && groups.size > 1) throw new AppError(400, 'Coupons can only be used when all cart items use the same currency');
      const coupon = body.couponCode ? await tx.coupon.findUnique({ where: { code: body.couponCode } }) : null;

      const totalsByCurrency = new Map();
      for (const [currency, currencyLines] of groups) {
        const currencyCoupon = currency === 'PKR' && coupon
          ? {
              ...coupon,
              value: coupon.type === 'FIXED' ? Math.round(coupon.value * settings.usdToPkrRate / 100) : coupon.value,
              minOrderCents: Math.round(coupon.minOrderCents * settings.usdToPkrRate / 100)
            }
          : coupon;
        const currencySettings = currency === 'PKR'
          ? {
              freeShippingCents: Math.round(settings.freeShippingCents * settings.usdToPkrRate / 100),
              shippingFeeCents: Math.round(settings.shippingFeeCents * settings.usdToPkrRate / 100)
            }
          : settings;
        try {
          totalsByCurrency.set(currency, computeTotals({
            lines: currencyLines,
            settings: currencySettings,
            coupon: body.couponCode ? currencyCoupon : null,
            shippingByVendor
          }));
        } catch (err) {
          if (err instanceof CouponError) throw new AppError(400, err.message);
          throw err;
        }
      }

      // Take the stock with a conditional update. If two shoppers buy the last item at once, only one gets it.
      for (const l of lines) {
        const taken = await tx.product.updateMany({ where: { id: l.product.id, stock: { gte: l.quantity } }, data: { stock: { decrement: l.quantity } } });
        if (taken.count !== 1) throw new AppError(409, `Not enough stock for "${l.product.name}"`);
      }
      if (coupon) await tx.coupon.update({ where: { id: coupon.id }, data: { uses: { increment: 1 } } });

      const result = [];
      for (const [currency, currencyLines] of groups) {
        const order = await tx.order.create({
          data: {
          userId: req.user?.id ?? null,
          payment: 'COD',
          currency,
          customerName: body.customer.name,
          customerEmail: body.customer.email,
          shipName: body.shipping.name,
          shipStreet: body.shipping.street,
          shipCity: body.shipping.city,
          shipZip: body.shipping.zip,
          shipCountry: market.name,
          marketCountryCode: market.code,
          shipPhone: body.shipping.phone,
          couponCode: coupon ? coupon.code : null,
          ...totalsByCurrency.get(currency),
          items: {
            create: currencyLines.map((l) => ({
              productId: l.product.id,
              vendorId: l.product.vendorId,
              productName: productNameForOrder(l.product.name, l.product.variantOptions),
              unitPriceCents: l.unitPriceCents,
              quantity: l.quantity,
              commissionBps: l.product.vendor.commissionBps // saved now, so later rate changes do not rewrite history
            }))
          }
          }
        });
        result.push(order);
      }
      return result;
    });

    const serialized = createdOrders.map((order) => ({
        id: order.id,
        code: orderCode(order.number),
        status: order.status,
        currency: order.currency,
        subtotalCents: order.subtotalCents,
        discountCents: order.discountCents,
        shippingCents: order.shippingCents,
        totalCents: order.totalCents
    }));
    res.status(201).json({ orders: serialized, ...(serialized.length === 1 ? { order: serialized[0] } : {}) });
  })
);

// A signed-in customer's own orders.
orders.get(
  '/mine',
  authenticate(),
  asyncHandler(async (req, res) => {
    const rows = await prisma.order.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        items: { select: { productId: true, vendorId: true, productName: true, quantity: true, unitPriceCents: true } },
        shipments: { select: { vendorId: true, courierName: true, trackingNumber: true, shippedAt: true } }
      }
    });
    res.json({ items: rows.map((o) => ({
      id: o.id,
      code: orderCode(o.number),
      status: o.status,
      currency: o.currency,
      customerName: o.customerName,
      customerEmail: o.customerEmail,
      shipName: o.shipName,
      shipStreet: o.shipStreet,
      shipCity: o.shipCity,
      shipZip: o.shipZip,
      shipCountry: o.shipCountry,
      shipPhone: o.shipPhone,
      couponCode: o.couponCode,
      subtotalCents: o.subtotalCents,
      discountCents: o.discountCents,
      shippingCents: o.shippingCents,
      totalCents: o.totalCents,
      createdAt: o.createdAt,
      shipments: o.shipments,
      items: o.items
    })) });
  })
);

// Lets the cart show a discount before the shopper places the order.
coupons.post(
  '/validate',
  asyncHandler(async (req, res) => {
    const { code, subtotalCents, currency } = z.object({
      code: z.string().trim().toUpperCase().min(1).max(30),
      subtotalCents: z.number().int().min(0),
      currency: z.enum(['USD', 'PKR']).default('USD')
    }).parse(req.body);
    const coupon = await prisma.coupon.findUnique({ where: { code } });
    try {
      const settings = await getSettings();
      const currencyCoupon = currency === 'PKR' && coupon
        ? {
            ...coupon,
            value: coupon.type === 'FIXED' ? Math.round(coupon.value * settings.usdToPkrRate / 100) : coupon.value,
            minOrderCents: Math.round(coupon.minOrderCents * settings.usdToPkrRate / 100)
          }
        : coupon;
      res.json({ code, currency, discountCents: discountFor(currencyCoupon, subtotalCents) });
    } catch (err) {
      if (err instanceof CouponError) throw new AppError(400, err.message);
      throw err;
    }
  })
);

