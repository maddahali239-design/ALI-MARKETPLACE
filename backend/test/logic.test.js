import test from 'node:test';
import assert from 'node:assert/strict';
import { computeTotals, discountFor, CouponError } from '../src/lib/pricing.js';
import { vendorBalance, balancesByVendor, minimumPayoutCents } from '../src/lib/balance.js';
import { canTransition, shouldRestock, resolveProductStatus } from '../src/lib/rules.js';
import { cleanImportedDescription, duplicateProductIdentity, importedVariantKey, matchImportedCategory } from '../src/routes/manage-products.js';
import { convertPriceCents } from '../src/lib/currency.js';
import { shapeOrder } from '../src/routes/manage-orders.js';
import { homepageConfigSchema } from '../src/routes/manage-misc.js';
import { themePageSchema } from '../src/routes/manage-seller.js';
import { productNameForOrder } from '../src/lib/variants.js';
import { aiSettingsSchema, parseListing } from '../src/routes/ai.js';
import { convertCurrencyCents, marketCurrencyRates } from '../src/lib/markets.js';

const settings = { freeShippingCents: 5000, shippingFeeCents: 300 };

test('market exchange rates convert seller prices for local display', () => {
  const rates = marketCurrencyRates([
    { currencyCode: 'PKR', usdExchangeRate: 280 },
    { currencyCode: 'AED', usdExchangeRate: 3.67 }
  ], 28000);

  assert.equal(convertCurrencyCents(10000, 'USD', 'PKR', rates), 2800000);
  assert.equal(convertCurrencyCents(2800000, 'PKR', 'AED', rates), 36700);
  assert.throws(() => convertCurrencyCents(100, 'USD', 'EUR', rates), /valid exchange rate is required/);
});

test('AI settings accept bounded credit rates and reject zero-cost generation', () => {
  const defaults = {
    enabled: true,
    textEnabled: true,
    imageEnabled: true,
    titleCredits: 1,
    descriptionCredits: 1,
    seoCredits: 1,
    fullListingCredits: 3,
    imageCredits: 8
  };
  assert.deepEqual(aiSettingsSchema.parse(defaults), defaults);
  assert.throws(() => aiSettingsSchema.parse({ ...defaults, imageCredits: 0 }));
  assert.throws(() => aiSettingsSchema.parse({ ...defaults, fullListingCredits: 101 }));
});

test('AI full-listing output must be valid JSON with bounded fields', () => {
  assert.deepEqual(parseListing('{"title":"Linen Shirt","description":"Soft linen shirt.","seoTags":"linen, shirt"}'), {
    title: 'Linen Shirt',
    description: 'Soft linen shirt.',
    seoTags: 'linen, shirt'
  });
  assert.throws(() => parseListing('Here is your listing.'));
  assert.throws(() => parseListing('{"title":"x","description":"","seoTags":""}'));
});

test('store theme drafts accept registered sections and reject unknown section types', () => {
  const draft = {
    version: 1,
    page: 'Home',
    settings: { accentColor: '#14566A' },
    sections: [{ id: 'hero', type: 'hero', title: 'Hero banner', visible: true, settings: { heading: 'Welcome' }, blocks: [] }]
  };
  assert.equal(themePageSchema.parse(draft).sections[0].settings.heading, 'Welcome');
  assert.throws(() => themePageSchema.parse({
    ...draft,
    sections: [{ ...draft.sections[0], type: 'unknown' }]
  }));
});

test('CSV descriptions remove marketplace promotion while preserving product copy', () => {
  assert.equal(
    cleanImportedDescription('Soft cotton fabric. View this product in Markaz! Machine washable.'),
    'Soft cotton fabric. Machine washable.'
  );
  assert.equal(cleanImportedDescription('Shop on Daraz today. Made from recycled cotton.'), 'Made from recycled cotton.');
  assert.equal(cleanImportedDescription('Comfortable fit for everyday wear.'), 'Comfortable fit for everyday wear.');
  assert.equal(cleanImportedDescription('<p>Soft cotton &amp; linen.</p><ul><li>Machine washable.</li></ul>'), 'Soft cotton & linen. Machine washable.');
});

test('CSV import matches collections from product titles or descriptions', () => {
  const categories = [
    { id: 'clothing', name: 'Clothing' },
    { id: 'mens-clothing', name: "Men's Clothing" },
    { id: 'home', name: 'Home Decor' }
  ];

  assert.equal(matchImportedCategory(categories, "Men's Clothing linen shirt").id, 'mens-clothing');
  assert.equal(matchImportedCategory(categories, 'Everyday essentials', 'Soft cotton clothing for daily wear.').id, 'clothing');
  assert.equal(matchImportedCategory(categories, 'Scented candle', 'A cozy home decor accent for the living room.').id, 'home');
  assert.equal(matchImportedCategory(categories, 'Scented candle'), null);
});

test('CSV import identifies duplicate Shopify rows as one product variant', () => {
  const first = {
    variantGroupKey: 'linen-shirt',
    variantOptions: [{ name: 'Color', value: 'Blue' }, { name: 'Size', value: 'M' }]
  };
  const repeatedImageRow = {
    variantGroupKey: 'linen-shirt',
    variantOptions: [{ name: 'size', value: 'm' }, { name: 'color', value: 'blue' }]
  };
  const otherVariant = {
    variantGroupKey: 'linen-shirt',
    variantOptions: [{ name: 'Color', value: 'Blue' }, { name: 'Size', value: 'L' }]
  };

  assert.equal(importedVariantKey(first), importedVariantKey(repeatedImageRow));
  assert.notEqual(importedVariantKey(first), importedVariantKey(otherVariant));
  assert.equal(importedVariantKey({ name: 'Simple product' }), null);
});

test('duplicate product identity preserves distinct options and prices', () => {
  const first = {
    vendorId: 'seller-1',
    name: 'Linen Shirt',
    categoryId: 'clothing',
    priceCents: 280000,
    variantOptions: [{ name: 'Color', value: 'Blue' }, { name: 'Size', value: 'M' }]
  };
  const duplicate = {
    ...first,
    name: ' linen  shirt ',
    variantOptions: [{ name: 'size', value: 'm' }, { name: 'color', value: 'blue' }]
  };
  assert.equal(duplicateProductIdentity(first), duplicateProductIdentity(duplicate));
  assert.notEqual(duplicateProductIdentity(first), duplicateProductIdentity({ ...first, priceCents: 279000 }));
  assert.notEqual(duplicateProductIdentity(first), duplicateProductIdentity({
    ...first,
    variantOptions: [{ name: 'Color', value: 'Blue' }, { name: 'Size', value: 'L' }]
  }));
});

test('CSV import prices convert between PKR and USD at the configured exchange rate', () => {
  assert.equal(convertPriceCents(28000, 'PKR', 'USD', 28000), 100);
  assert.equal(convertPriceCents(100, 'USD', 'PKR', 28000), 28000);
  assert.equal(convertPriceCents(28000, 'PKR', 'PKR', 28000), 28000);
});

test('order item names retain selected color and size', () => {
  assert.equal(
    productNameForOrder('Soft Tee', [{ name: 'Color', value: 'Blue' }, { name: 'Size', value: 'M' }]),
    'Soft Tee (Color: Blue, Size: M)'
  );
  assert.equal(productNameForOrder('Plain Tee', null), 'Plain Tee');
});

test('homepage banner heading and supporting text are optional', () => {
  const config = homepageConfigSchema.parse({
    accentColor: '#183a36',
    collectionEyebrow: 'The edit',
    collectionTitle: 'Find something worth keeping.',
    collectionCopy: '',
    showDeals: true,
    showBestSellers: true,
    showTopRated: true,
    showTrustSection: true,
    slides: [{ buttonText: 'Shop now', categorySlug: 'all', imageUrl: null }]
  });
  assert.equal(config.slides[0].title, '');
  assert.equal(config.slides[0].copy, '');
});

test('totals: small order pays delivery', () => {
  const t = computeTotals({ lines: [{ unitPriceCents: 1400, quantity: 2 }], settings });
  assert.deepEqual(t, { subtotalCents: 2800, discountCents: 0, shippingCents: 300, totalCents: 3100 });
});

test('totals: delivery is free from the threshold', () => {
  const t = computeTotals({ lines: [{ unitPriceCents: 5000, quantity: 1 }], settings });
  assert.equal(t.shippingCents, 0);
  assert.equal(t.totalCents, 5000);
});

test('totals: free delivery thresholds and fees are calculated per vendor', () => {
  const t = computeTotals({
    lines: [
      { vendorId: 'seller-a', unitPriceCents: 2500, quantity: 2 },
      { vendorId: 'seller-b', unitPriceCents: 2000, quantity: 1 },
      { vendorId: 'seller-b', unitPriceCents: 1000, quantity: 1 }
    ],
    settings
  });
  assert.deepEqual(t, { subtotalCents: 8000, discountCents: 0, shippingCents: 300, totalCents: 8300 });
});

test('coupon: percent rounds down, fixed never exceeds the subtotal', () => {
  assert.equal(discountFor({ active: true, type: 'PERCENT', value: 10, minOrderCents: 0 }, 1999), 199);
  assert.equal(discountFor({ active: true, type: 'FIXED', value: 3000, minOrderCents: 0 }, 1000), 1000);
});

test('coupon: inactive, expired and below-minimum codes are rejected', () => {
  const base = { active: true, type: 'PERCENT', value: 10, minOrderCents: 6000 };
  assert.throws(() => discountFor({ ...base, active: false }, 9000), CouponError);
  assert.throws(() => discountFor({ ...base, expiresAt: '2020-01-01' }, 9000), CouponError);
  assert.throws(() => discountFor(base, 5000), CouponError);
  assert.throws(() => discountFor(null, 5000), CouponError);
});

test('totals: coupon is applied before delivery and total never goes negative', () => {
  const coupon = { active: true, type: 'FIXED', value: 99999, minOrderCents: 0 };
  const t = computeTotals({ lines: [{ unitPriceCents: 1000, quantity: 1 }], settings, coupon });
  assert.equal(t.discountCents, 1000);
  assert.equal(t.totalCents, 300);
});

test('balance: commission is taken per item at the rate saved on the order', () => {
  const items = [
    { vendorId: 'a', unitPriceCents: 10000, quantity: 2, commissionBps: 1000 }, // 20000 gross, 2000 commission
    { vendorId: 'a', unitPriceCents: 5000, quantity: 1, commissionBps: 800 } //   5000 gross,  400 commission
  ];
  const b = vendorBalance(items, [{ amountCents: 10000 }]);
  assert.deepEqual(b, { grossCents: 25000, commissionCents: 2400, netCents: 22600, paidCents: 10000, balanceCents: 12600 });
});

test('balance: never negative, and grouped per vendor', () => {
  assert.equal(vendorBalance([], [{ amountCents: 500 }]).balanceCents, 0);
  const m = balancesByVendor(
    [{ vendorId: 'a', unitPriceCents: 1000, quantity: 1, commissionBps: 1000 }, { vendorId: 'b', unitPriceCents: 2000, quantity: 1, commissionBps: 0 }],
    [{ vendorId: 'b', amountCents: 500 }]
  );
  assert.equal(m.get('a').balanceCents, 900);
  assert.equal(m.get('b').balanceCents, 1500);
});

test('payout minimum is $10 equivalent in each seller currency', () => {
  assert.equal(minimumPayoutCents('USD', 28000), 1000);
  assert.equal(minimumPayoutCents('PKR', 28000), 280000);
});

test('order status: vendors only move forward to processing or shipped', () => {
  assert.equal(canTransition('VENDOR', 'PENDING', 'PROCESSING'), true);
  assert.equal(canTransition('VENDOR', 'PROCESSING', 'SHIPPED'), true);
  assert.equal(canTransition('VENDOR', 'SHIPPED', 'PROCESSING'), false);
  assert.equal(canTransition('VENDOR', 'SHIPPED', 'DELIVERED'), false);
  assert.equal(canTransition('VENDOR', 'PENDING', 'CANCELLED'), false);
  assert.equal(canTransition('CUSTOMER', 'PENDING', 'CANCELLED'), false);
});

test('manual shipments are scoped to each seller while admins can see all tracking', () => {
  const shippedAt = new Date('2026-12-08T12:00:00Z');
  const order = {
    id: 'order-1',
    number: 1001,
    status: 'SHIPPED',
    payment: 'COD',
    currency: 'PKR',
    createdAt: shippedAt,
    customerName: 'Buyer Name',
    customerEmail: 'buyer@example.test',
    shipCountry: 'Pakistan',
    items: [
      { id: 'item-a', productId: 'product-a', productName: 'Product A', quantity: 1, unitPriceCents: 5000, vendorId: 'seller-a', commissionBps: 1000 },
      { id: 'item-b', productId: 'product-b', productName: 'Product B', quantity: 2, unitPriceCents: 2500, vendorId: 'seller-b', commissionBps: 1000 }
    ],
    shipments: [
      { vendorId: 'seller-a', vendor: { businessName: 'Store A' }, courierName: 'TCS', trackingNumber: 'TRACK-A', shippedAt },
      { vendorId: 'seller-b', vendor: { businessName: 'Store B' }, courierName: 'Leopards', trackingNumber: 'TRACK-B', shippedAt }
    ]
  };

  const sellerA = shapeOrder(order, 'seller-a');
  assert.equal(sellerA.status, 'SHIPPED');
  assert.deepEqual(sellerA.items.map((item) => item.vendorId), ['seller-a']);
  assert.equal(sellerA.shipment.trackingNumber, 'TRACK-A');
  assert.equal('customerEmail' in sellerA, false);
  assert.equal('shipping' in sellerA, false);

  const sellerB = shapeOrder(order, 'seller-b');
  assert.equal(sellerB.shipment.trackingNumber, 'TRACK-B');

  const admin = shapeOrder(order, null);
  assert.deepEqual(admin.shipments.map((shipment) => shipment.trackingNumber), ['TRACK-A', 'TRACK-B']);
});

test('order status: admin can move on, but cancelled and refunded are final', () => {
  assert.equal(canTransition('ADMIN', 'PENDING', 'DELIVERED'), true);
  assert.equal(canTransition('ADMIN', 'CANCELLED', 'PENDING'), false);
  assert.equal(canTransition('ADMIN', 'REFUNDED', 'DELIVERED'), false);
  assert.equal(canTransition('ADMIN', 'PENDING', 'REFUNDED'), false);
  assert.equal(canTransition('ADMIN', 'DELIVERED', 'REFUNDED'), true);
  assert.equal(canTransition('ADMIN', 'SHIPPED', 'SHIPPED'), false);
});

test('stock is restored only when an undelivered order is cancelled', () => {
  assert.equal(shouldRestock('PENDING', 'CANCELLED'), true);
  assert.equal(shouldRestock('SHIPPED', 'CANCELLED'), true);
  assert.equal(shouldRestock('DELIVERED', 'CANCELLED'), false);
  assert.equal(shouldRestock('DELIVERED', 'REFUNDED'), false);
});

test('product status: sellers control active, pending, and draft listings', () => {
  assert.equal(resolveProductStatus('VENDOR', 'LIVE'), 'LIVE');
  assert.equal(resolveProductStatus('VENDOR', 'PENDING'), 'PENDING');
  assert.equal(resolveProductStatus('VENDOR', 'DRAFT'), 'DRAFT');
  assert.throws(() => resolveProductStatus('VENDOR', 'REJECTED'));
  assert.equal(resolveProductStatus('ADMIN', 'REJECTED'), 'REJECTED');
});

