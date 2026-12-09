// Product management for the control panel. Administrators see everything. Vendors only touch their own products.
import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../db.js';
import { AppError, asyncHandler, pageQuery, pages } from '../http.js';
import { requireRole, vendorScope } from '../auth.js';
import { resolveProductStatus } from '../lib/rules.js';
import { convertPriceCents } from '../lib/currency.js';
import { getSettings } from '../settings.js';
import { uploadImageToStorage } from '../lib/image-storage.js';

const router = Router();
const STATUSES = ['DRAFT', 'PENDING', 'LIVE', 'REJECTED'];
const include = {
  category: { select: { id: true, slug: true, name: true, parent: { select: { id: true, slug: true, name: true, parent: { select: { id: true, slug: true, name: true } } } } } },
  vendor: { select: { id: true, businessName: true, currency: true } }
};

const listQuery = pageQuery.extend({
  q: z.string().trim().max(80).optional(),
  status: z.enum(STATUSES).optional(),
  categoryId: z.string().max(60).optional(),
  vendorId: z.string().max(60).optional()
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const q = listQuery.parse(req.query);
    const mine = vendorScope(req);
    const where = {
      ...(mine ? { vendorId: mine } : q.vendorId ? { vendorId: q.vendorId } : {}),
      ...(q.status && { status: q.status }),
      ...(q.categoryId && { categoryId: q.categoryId }),
      ...(q.q && { OR: [{ name: { contains: q.q, mode: 'insensitive' } }, { sku: { contains: q.q, mode: 'insensitive' } }] })
    };
    const [items, total] = await Promise.all([
      prisma.product.findMany({ where, include, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.limit, take: q.limit }),
      prisma.product.count({ where })
    ]);
    res.json({ items, total, page: q.page, pages: pages(total, q.limit) });
  })
);

const fields = {
  name: z.string().trim().min(2),
  description: z.string().trim().max(5000).nullable().optional(),
  seoTags: z.string().trim().max(500).nullable().optional(),
  categoryId: z.string().min(1).max(60),
  priceCents: z.number().int().min(50).max(100_000_000),
  compareAtCents: z.number().int().min(0).max(100_000_000).nullable(),
  stock: z.number().int().min(0).max(1_000_000),
  status: z.enum(STATUSES),
  imageUrl: z.string().url().max(500).nullable()
};
const createBody = z.object({ ...fields, description: fields.description, seoTags: fields.seoTags, compareAtCents: fields.compareAtCents.optional(), status: fields.status.optional(), imageUrl: fields.imageUrl.optional(), vendorId: z.string().max(60).optional() });
const updateBody = z.object(fields).partial();

const slugText = (value) => String(value || '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const EXTERNAL_MARKETPLACES = 'markaz|daraz|amazon|alibaba|temu|shein';
export function matchImportedCategory(categories, name, description = '') {
  const productText = slugText(`${name} ${cleanImportedDescription(description)}`);
  return categories
    .filter((category) => {
      const label = slugText(category.name);
      return label.length >= 3 && (` ${productText} `).includes(` ${label} `);
    })
    .sort((a, b) => slugText(b.name).length - slugText(a.name).length)[0] || null;
}

export function importedVariantKey(row) {
  if (!row.variantGroupKey) return null;
  const options = (row.variantOptions || [])
    .map((option) => [slugText(option.name), slugText(option.value)])
    .sort(([nameA, valueA], [nameB, valueB]) => nameA.localeCompare(nameB) || valueA.localeCompare(valueB));
  return `${row.variantGroupKey}:${JSON.stringify(options)}`;
}

export function duplicateProductIdentity(product) {
  const options = (Array.isArray(product.variantOptions) ? product.variantOptions : [])
    .map((option) => [slugText(option.name), slugText(option.value)])
    .sort(([nameA, valueA], [nameB, valueB]) => nameA.localeCompare(nameB) || valueA.localeCompare(valueB));
  return JSON.stringify([
    product.vendorId,
    slugText(product.name),
    product.categoryId,
    product.priceCents,
    options
  ]);
}

export function cleanImportedDescription(value = '') {
  const plainText = String(value)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<(?:br|\/p|\/div|\/li|\/h[1-6])\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, '\'')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
  const promotion = new RegExp(
    `(^|[.!?\\n]\\s*)[^.!?\\n]*\\b(?:view|see|check|shop|buy|order)\\s+(?:this\\s+)?(?:product\\s+)?(?:in|on|at|via)\\s+(?:${EXTERNAL_MARKETPLACES})\\b[^.!?\\n]*[.!?]?`,
    'gi'
  );
  return plainText
    .replace(promotion, '$1')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.!?])/g, '$1')
    .trim();
}

async function assertProductCapacity(vendorId, additional, client = prisma) {
  const [count, subscription] = await Promise.all([
    client.product.count({ where: { vendorId } }),
    client.vendorSubscription.findUnique({
      where: { vendorId },
      include: { plan: true }
    })
  ]);
  const plan = subscription?.status === 'ACTIVE'
    ? subscription.plan
    : await client.subscriptionPlan.findFirst({
      where: { active: true },
      orderBy: [{ priceCents: 'asc' }, { maxProducts: 'asc' }]
    });
  const limit = plan?.maxProducts ?? 500;
  if (count + additional > limit) {
    throw new AppError(409, `Your ${plan?.name || 'Basic'} plan allows up to ${limit} products. Remove products or change your plan to continue.`);
  }
}

const imageBody = z.object({
  name: z.string().trim().min(1).max(180),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  content: z.string().regex(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/).min(1).max(3_500_000)
});

router.post('/import', requireRole('VENDOR'), asyncHandler(async (req, res) => {
  const vendorId = vendorScope(req);
  const body = z.object({
    defaultCategoryId: z.string().min(1).max(60).optional(),
    sourceCurrency: z.enum(['USD', 'PKR']).default('PKR'),
    rows: z.array(z.object({
      name: z.string().trim().min(2),
      description: z.string().max(20_000).optional().default(''),
      priceCents: z.number().int().min(50).max(100_000_000),
      stock: z.number().int().min(0).max(1_000_000),
      collection: z.string().trim().max(240).optional(),
      subcategory: z.string().trim().max(240).optional(),
      subsubcategory: z.string().trim().max(240).optional(),
      variantGroupKey: z.string().trim().min(1).max(255).optional(),
      variantOptions: z.array(z.object({
        name: z.string().trim().min(1).max(40),
        value: z.string().trim().min(1).max(100)
      })).max(3).optional(),
      images: z.array(z.string().url().max(500)).max(30).optional(),
      sku: z.string().trim().max(80).optional(),
      compareAtCents: z.number().int().min(0).max(100_000_000).optional().nullable(),
      status: z.enum(['DRAFT', 'PENDING', 'LIVE']).optional(),
      imageUrl: z.string().url().max(500).optional().nullable()
    })).min(1)
  }).parse(req.body);

  const [vendor, categories, settings] = await Promise.all([
    prisma.vendor.findUnique({ where: { id: vendorId } }),
    prisma.category.findMany({ where: { visible: true, vendorId: null }, include: { parent: { include: { parent: true } } } }),
    getSettings()
  ]);
  if (!vendor || vendor.status !== 'ACTIVE') throw new AppError(403, 'Your seller account is not active');
  const defaultCategory = body.defaultCategoryId
    ? categories.find((category) => category.id === body.defaultCategoryId)
    : null;
  if (body.defaultCategoryId && !defaultCategory) throw new AppError(400, 'Choose a visible marketplace collection as the CSV default');

  const requestedSkus = body.rows.map((row) => row.sku?.trim()).filter(Boolean);
  const [existingSkuRows] = await Promise.all([
    requestedSkus.length ? prisma.product.findMany({ where: { sku: { in: [...new Set(requestedSkus)] } }, select: { sku: true } }) : []
  ]);
  const existingSkus = new Set(existingSkuRows.map((row) => row.sku));
  const seenSkus = new Set();
  const variantGroupIds = new Map();
  const imagesByHandle = new Map();
  const seenVariantKeys = new Set();
  const records = [];
  const errors = [];
  for (const [index, row] of body.rows.entries()) {
    const collectionHint = slugText(row.collection);
    const subcategoryHint = slugText(row.subcategory);
    const subsubcategoryHint = slugText(row.subsubcategory);
    let category = null;
    if (collectionHint) {
      if (subsubcategoryHint) {
        const root = categories.find((c) => !c.parentId && (slugText(c.name) === collectionHint || slugText(c.slug) === collectionHint || c.id === row.collection));
        const child = root && categories.find((c) => c.parentId === root.id && (slugText(c.name) === subcategoryHint || slugText(c.slug) === subcategoryHint));
        category = child && categories.find((c) => c.parentId === child.id && (slugText(c.name) === subsubcategoryHint || slugText(c.slug) === subsubcategoryHint));
      } else {
        category = categories.find((c) => c.parentId && (slugText(c.name) === subcategoryHint || slugText(c.slug) === subcategoryHint))
          || categories.find((c) => slugText(c.name) === collectionHint || slugText(c.slug) === collectionHint || c.id === row.collection);
        if (category?.parentId) {
          const parent = categories.find((c) => c.id === category.parentId);
          if (parent && !(slugText(parent.name) === collectionHint || slugText(parent.slug) === collectionHint || parent.id === row.collection)) category = null;
        } else if (category && subcategoryHint) {
          category = categories.find((c) => c.parentId === category.id && (slugText(c.name) === subcategoryHint || slugText(c.slug) === subcategoryHint)) || category;
        }
      }
    }

    if (!category) {
      category = matchImportedCategory(categories, row.name, row.description) || defaultCategory;
    }
    if (!category) {
      errors.push({ row: index + 2, message: 'No matching collection found; add a collection column or a matching title/description keyword.' });
      continue;
    }

    if (row.variantGroupKey) {
      const images = imagesByHandle.get(row.variantGroupKey) || new Set();
      for (const image of [...(row.images || []), row.imageUrl].filter(Boolean)) images.add(image);
      imagesByHandle.set(row.variantGroupKey, images);
    }

    const variantKey = importedVariantKey(row);
    if (variantKey && seenVariantKeys.has(variantKey)) {
      errors.push({ row: index + 2, message: 'Duplicate variant row for this product was skipped.' });
      continue;
    }

    const requestedSku = row.sku?.trim();
    if (requestedSku && (existingSkus.has(requestedSku) || seenSkus.has(requestedSku))) {
      errors.push({ row: index + 2, message: `SKU "${requestedSku}" already exists; change it before importing.` });
      continue;
    }
    if (variantKey) seenVariantKeys.add(variantKey);
    if (requestedSku) seenSkus.add(requestedSku);
    const status = wrapRule(() => resolveProductStatus('VENDOR', row.status ?? 'LIVE'));
    let variantGroupId;
    if (row.variantGroupKey) {
      if (!variantGroupIds.has(row.variantGroupKey)) variantGroupIds.set(row.variantGroupKey, crypto.randomBytes(12).toString('hex'));
      variantGroupId = variantGroupIds.get(row.variantGroupKey);
    }
    records.push({
      vendorId,
      categoryId: category.id,
      ...(variantGroupId ? { variantGroupId } : {}),
      ...(row.variantOptions?.length ? { variantOptions: row.variantOptions } : {}),
      name: row.name,
      description: cleanImportedDescription(row.description).slice(0, 5000),
      sku: requestedSku || `VLR-${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
      priceCents: convertPriceCents(row.priceCents, body.sourceCurrency, vendor.currency, settings.usdToPkrRate),
      compareAtCents: row.compareAtCents && row.compareAtCents > row.priceCents
        ? convertPriceCents(row.compareAtCents, body.sourceCurrency, vendor.currency, settings.usdToPkrRate)
        : null,
      stock: row.stock,
      status,
      imageUrl: row.imageUrl || null
    });
  }
  await assertProductCapacity(vendorId, records.length);
  const importedProductCount = new Set(records.map((record, index) => record.variantGroupId || `product:${index}`)).size;
  if (records.length) {
    const groups = [...variantGroupIds].map(([handle, id]) => ({
      id,
      images: [...(imagesByHandle.get(handle) || [])]
    })).filter((group) => records.some((record) => record.variantGroupId === group.id));
    await prisma.$transaction(async (tx) => {
      if (groups.length) await tx.productVariantGroup.createMany({ data: groups });
      await tx.product.createMany({ data: records });
    });
  }
  res.status(201).json({
    imported: records.length,
    products: importedProductCount,
    sourceCurrency: body.sourceCurrency,
    currency: vendor.currency,
    errors
  });
}));

export async function deduplicateVendorProducts(vendorId, client = prisma) {
  const products = await client.product.findMany({
    where: { vendorId },
    include: {
      variantGroup: { select: { images: true } },
      _count: { select: { orderItems: true } }
    },
    orderBy: { createdAt: 'asc' }
  });
  const families = new Map();
  for (const product of products) {
    const familyKey = JSON.stringify([slugText(product.name), product.categoryId]);
    if (!families.has(familyKey)) families.set(familyKey, []);
    families.get(familyKey).push(product);
  }

  const removedIds = new Set();
  const survivingProducts = [];
  const oldGroupIds = new Set(products.map((product) => product.variantGroupId).filter(Boolean));
  const retainedGroupIds = new Set();
  let duplicateGroups = 0;
  const statusRank = { LIVE: 3, PENDING: 2, DRAFT: 1, REJECTED: 0 };
  const optionCount = (product) => Array.isArray(product.variantOptions) ? product.variantOptions.length : 0;
  const imageUrls = (items) => [...new Set(items.flatMap((product) => [
    product.imageUrl,
    ...(Array.isArray(product.variantGroup?.images) ? product.variantGroup.images : [])
  ]).filter((image) => typeof image === 'string' && image))];
  const groupIdFor = (items) => items.find((product) => product.variantGroupId)?.variantGroupId
    || crypto.randomBytes(12).toString('hex');

  await client.$transaction(async (tx) => {
    for (const family of families.values()) {
      const hasVariants = family.some((product) => optionCount(product) > 0);
      const buckets = new Map();
      for (const product of family) {
        const key = duplicateProductIdentity(product);
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(product);
      }

      const kept = [];
      for (const bucket of buckets.values()) {
        bucket.sort((a, b) => (b._count.orderItems - a._count.orderItems) || (a.createdAt - b.createdAt));
        const canonical = bucket[0];
        if (bucket.length > 1) duplicateGroups++;
        const stock = Math.max(...bucket.map((product) => product.stock));
        const status = bucket.reduce((best, product) => (
          statusRank[product.status] > statusRank[best] ? product.status : best
        ), canonical.status);
        await tx.product.update({ where: { id: canonical.id }, data: { stock, status } });
        for (const duplicate of bucket.slice(1)) {
          await tx.orderItem.updateMany({ where: { productId: duplicate.id }, data: { productId: canonical.id } });
          await tx.product.delete({ where: { id: duplicate.id } });
          removedIds.add(duplicate.id);
        }
        kept.push(canonical);
      }

      const shouldGroupVariants = hasVariants && family.length > 1;
      if (shouldGroupVariants) {
        const groupId = groupIdFor(family);
        retainedGroupIds.add(groupId);
        await tx.productVariantGroup.upsert({
          where: { id: groupId },
          create: { id: groupId, images: imageUrls(family) },
          update: { images: imageUrls(family) }
        });
        await tx.product.updateMany({
          where: { id: { in: kept.map((product) => product.id) } },
          data: { variantGroupId: groupId }
        });
        survivingProducts.push(...kept);
      } else {
        for (const bucket of buckets.values()) {
          const canonical = bucket[0];
          if (bucket.length > 1) {
            const groupId = groupIdFor(bucket);
            retainedGroupIds.add(groupId);
            await tx.productVariantGroup.upsert({
              where: { id: groupId },
              create: { id: groupId, images: imageUrls(bucket) },
              update: { images: imageUrls(bucket) }
            });
            await tx.product.update({ where: { id: canonical.id }, data: { variantGroupId: groupId } });
          }
        }
        survivingProducts.push(...kept);
      }
    }

    const obsoleteGroupIds = [...oldGroupIds].filter((id) => !retainedGroupIds.has(id));
    if (obsoleteGroupIds.length) {
      await tx.productVariantGroup.deleteMany({
        where: { id: { in: obsoleteGroupIds }, variants: { none: {} } }
      });
    }
  }, { maxWait: 10_000, timeout: 60_000 });

  return {
    duplicateGroups,
    removedProducts: removedIds.size,
    remainingProducts: survivingProducts.length
  };
}

router.post('/deduplicate', requireRole('VENDOR'), asyncHandler(async (req, res) => {
  const vendorId = vendorScope(req);
  res.json(await deduplicateVendorProducts(vendorId));
}));

router.post('/bulk-update', asyncHandler(async (req, res) => {
  const body = z.object({
    ids: z.array(z.string().min(1).max(60)).min(1).max(100),
    priceChangePercent: z.number().min(-90).max(500).optional(),
    stock: z.number().int().min(0).max(1_000_000).optional(),
    status: z.enum(STATUSES).optional()
  }).refine((value) => value.priceChangePercent !== undefined || value.stock !== undefined || value.status !== undefined, {
    message: 'Choose at least one field to update'
  }).parse(req.body);
  const mine = vendorScope(req);
  const products = await prisma.product.findMany({
    where: { id: { in: body.ids }, ...(mine ? { vendorId: mine } : {}) }
  });
  if (products.length !== new Set(body.ids).size) throw new AppError(404, 'One or more products were not found');
  const updates = products.map((product) => {
    const priceCents = body.priceChangePercent === undefined
      ? product.priceCents
      : Math.round(product.priceCents * (1 + body.priceChangePercent / 100));
    if (priceCents < 50 || priceCents > 100_000_000) throw new AppError(400, 'The bulk price change would put a product outside the allowed price range');
    const status = body.status && body.status !== product.status
      ? wrapRule(() => resolveProductStatus(req.user.role, body.status))
      : undefined;
    return prisma.product.update({
      where: { id: product.id },
      data: {
        ...(body.priceChangePercent !== undefined ? { priceCents, compareAtCents: product.compareAtCents && product.compareAtCents <= priceCents ? null : undefined } : {}),
        ...(body.stock !== undefined ? { stock: body.stock } : {}),
        ...(status ? { status } : {})
      }
    });
  });
  await prisma.$transaction(updates);
  res.json({ updated: products.length });
}));

router.post('/upload-image', requireRole('ADMIN', 'VENDOR'), asyncHandler(async (req, res) => {
  const { name, mimeType, content } = imageBody.parse(req.body);
  const ownerId = req.user.role === 'VENDOR' ? vendorScope(req) : 'platform';
  const bytes = Buffer.from(content, 'base64');
  const imageUrl = await uploadImageToStorage({ ownerId, bytes, mimeType });
  res.status(201).json({ imageUrl, name });
}));

const wrapRule = (fn) => {
  try {
    return fn();
  } catch (err) {
    throw new AppError(403, err.message);
  }
};

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = createBody.parse(req.body);
    const mine = vendorScope(req);
    const vendorId = mine ?? body.vendorId;
    if (!vendorId) throw new AppError(400, 'Choose which vendor sells this product');

    const [vendor, category] = await Promise.all([
      prisma.vendor.findUnique({ where: { id: vendorId } }),
      prisma.category.findUnique({ where: { id: body.categoryId } })
    ]);
    if (!vendor || vendor.status !== 'ACTIVE') throw new AppError(400, 'This vendor cannot sell right now');
    if (!category || (mine && category.vendorId !== null)) throw new AppError(400, 'Choose a public marketplace collection');
    if (body.compareAtCents && body.compareAtCents < body.priceCents) throw new AppError(400, 'The compare-at price must be higher than the price');

    const status = wrapRule(() => resolveProductStatus(req.user.role, body.status ?? 'DRAFT'));
    if (vendorId) await assertProductCapacity(vendorId, 1);
    const sku = `ALV-${category.slug.slice(0, 3).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const item = await prisma.product.create({
      data: { vendorId, categoryId: category.id, name: body.name, description: body.description ?? null, seoTags: body.seoTags ?? null, sku, priceCents: body.priceCents, compareAtCents: body.compareAtCents ?? null, stock: body.stock, status, imageUrl: body.imageUrl ?? null },
      include
    });
    res.status(201).json({ item });
  })
);

async function ownedProduct(req) {
  const mine = vendorScope(req);
  const product = await prisma.product.findUnique({ where: { id: req.params.id } });
  // A vendor asking for someone else's product gets "not found", the same as a product that does not exist.
  if (!product || (mine && product.vendorId !== mine)) throw new AppError(404, 'Product not found');
  return product;
}

router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const body = updateBody.parse(req.body);
    const product = await ownedProduct(req);
    const price = body.priceCents ?? product.priceCents;
    const compare = body.compareAtCents === undefined ? product.compareAtCents : body.compareAtCents;
    if (compare && compare < price) throw new AppError(400, 'The compare-at price must be higher than the price');
    if (body.categoryId) {
      const category = await prisma.category.findUnique({ where: { id: body.categoryId } });
      if (!category || (vendorScope(req) && category.vendorId !== null)) throw new AppError(400, 'Choose a public marketplace collection');
    }

    let status;
    if (body.status && body.status !== product.status) {
      status = wrapRule(() => resolveProductStatus(req.user.role, body.status));
    }
    const item = await prisma.product.update({
      where: { id: product.id },
      data: { name: body.name, description: body.description, seoTags: body.seoTags, categoryId: body.categoryId, priceCents: body.priceCents, compareAtCents: body.compareAtCents, stock: body.stock, imageUrl: body.imageUrl, status },
      include
    });
    res.json({ item });
  })
);

// Administrators approve or reject products waiting for review.
router.patch(
  '/:id/review',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const { status } = z.object({ status: z.enum(['LIVE', 'REJECTED']) }).parse(req.body);
    const done = await prisma.product.updateMany({ where: { id: req.params.id, status: 'PENDING' }, data: { status } });
    if (done.count !== 1) throw new AppError(409, 'This product is not waiting for review');
    res.json({ ok: true, status });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const product = await ownedProduct(req);
    // A product that has been ordered stays in the database for the order history. It is hidden instead.
    const sold = await prisma.orderItem.count({ where: { productId: product.id } });
    if (sold > 0) {
      await prisma.product.update({ where: { id: product.id }, data: { status: 'DRAFT' } });
      return res.json({ archived: true });
    }
    await prisma.product.delete({ where: { id: product.id } });
    res.json({ deleted: true });
  })
);

export default router;

