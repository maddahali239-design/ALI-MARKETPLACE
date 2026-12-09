import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../db.js';
import { config } from '../config.js';
import { AppError, asyncHandler } from '../http.js';
import { requireRole, vendorScope } from '../auth.js';
import { uploadImageToStorage } from '../lib/image-storage.js';

export const ai = Router();
export const aiAdmin = Router();

const FEATURES = ['TITLE', 'DESCRIPTION', 'SEO', 'FULL_LISTING', 'IMAGE'];
const featureSchema = z.enum(['title', 'description', 'seo', 'full_listing']);
const base64Schema = z.string()
  .regex(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/)
  .min(1)
  .max(3_500_000);

export const aiSettingsSchema = z.object({
  enabled: z.boolean(),
  textEnabled: z.boolean(),
  imageEnabled: z.boolean(),
  titleCredits: z.number().int().min(1).max(50),
  descriptionCredits: z.number().int().min(1).max(50),
  seoCredits: z.number().int().min(1).max(50),
  fullListingCredits: z.number().int().min(1).max(100),
  imageCredits: z.number().int().min(1).max(100)
});

const textBody = z.object({
  feature: featureSchema,
  name: z.string().trim().max(120).default(''),
  description: z.string().trim().max(5000).default(''),
  seoTags: z.string().trim().max(500).default(''),
  category: z.string().trim().max(120).default('')
});

const imageBody = z.object({
  prompt: z.string().trim().min(1).max(500),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(),
  content: base64Schema.optional()
}).refine((value) => Boolean(value.content) === Boolean(value.mimeType), {
  message: 'Choose a valid reference image',
  path: ['content']
});

const aiRateLimit = (limit) => rateLimit({
  windowMs: 15 * 60 * 1000,
  limit,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'AI generation limit reached. Wait a few minutes and try again.' }
});

async function getAiSettings() {
  return prisma.aiPlatformSetting.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
}

function assertProviderConfigured() {
  if (!config.geminiApiKey) throw new AppError(503, 'AI generation is not configured. Contact the platform administrator.');
}

async function callGoogle(input) {
  assertProviderConfigured();
  let response;
  try {
    response = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': config.geminiApiKey,
        'Api-Revision': '2026-05-20'
      },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(120_000)
    });
  } catch {
    throw new AppError(502, 'Google AI could not be reached. No credits were deducted; try again.');
  }
  if (!response.ok) {
    console.error('Google AI request failed with status', response.status);
    throw new AppError(502, 'Google AI could not complete this request. No credits were deducted; try again.');
  }
  try {
    return await response.json();
  } catch {
    throw new AppError(502, 'Google AI returned an unreadable response. No credits were deducted; try again.');
  }
}

function responseText(result) {
  if (typeof result.output_text === 'string') return result.output_text.trim();
  const text = (result.output || [])
    .filter((part) => part.type === 'text' && typeof part.text === 'string')
    .map((part) => part.text)
    .join('\n')
    .trim();
  return text;
}

export function parseListing(text) {
  const normalized = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  let result;
  try {
    result = JSON.parse(normalized);
  } catch {
    throw new AppError(502, 'AI returned an invalid listing. No credits were deducted; try again.');
  }
  const parsed = z.object({
    title: z.string().trim().min(2).max(120),
    description: z.string().trim().min(1).max(5000),
    seoTags: z.string().trim().max(500)
  }).safeParse(result);
  if (!parsed.success) throw new AppError(502, 'AI returned an incomplete listing. No credits were deducted; try again.');
  return parsed.data;
}

function costFor(feature, settings) {
  return ({
    title: settings.titleCredits,
    description: settings.descriptionCredits,
    seo: settings.seoCredits,
    full_listing: settings.fullListingCredits,
    image: settings.imageCredits
  })[feature];
}

async function withCredits({ vendorId, sellerName, feature, model, cost, generate }) {
  const reserved = await prisma.vendor.updateMany({
    where: { id: vendorId, aiCredits: { gte: cost } },
    data: { aiCredits: { decrement: cost } }
  });
  if (reserved.count !== 1) throw new AppError(402, 'AI credits are low. View your subscription plans or ask the administrator for a top-up.');

  try {
    const result = await generate();
    const credits = await prisma.$transaction(async (tx) => {
      const vendor = await tx.vendor.update({
        where: { id: vendorId },
        data: { aiCreditsUsed: { increment: cost } },
        select: { aiCredits: true, aiCreditsUsed: true }
      });
      await tx.aiUsageLog.create({
        data: { vendorId, sellerName, feature, model, credits: cost }
      });
      return vendor;
    });
    return { result, credits };
  } catch (error) {
    try {
      await prisma.vendor.update({
        where: { id: vendorId },
        data: { aiCredits: { increment: cost } }
      });
    } catch (refundError) {
      console.error('AI credit reservation refund failed for vendor', vendorId, refundError);
      throw new AppError(500, 'AI credits could not be restored after a failed request. Contact platform support.');
    }
    throw error;
  }
}

ai.use(requireRole('VENDOR'));

ai.get('/balance', asyncHandler(async (req, res) => {
  const vendorId = vendorScope(req);
  const [item, settings] = await Promise.all([
    prisma.vendor.findUnique({
      where: { id: vendorId },
      select: { aiCredits: true, aiCreditsUsed: true }
    }),
    getAiSettings()
  ]);
  if (!item) throw new AppError(404, 'Seller account not found');
  res.json({
    item,
    settings: {
      enabled: settings.enabled,
      textEnabled: settings.textEnabled,
      imageEnabled: settings.imageEnabled,
      titleCredits: settings.titleCredits,
      descriptionCredits: settings.descriptionCredits,
      seoCredits: settings.seoCredits,
      fullListingCredits: settings.fullListingCredits,
      imageCredits: settings.imageCredits
    }
  });
}));

ai.post('/text', aiRateLimit(20), asyncHandler(async (req, res) => {
  const vendorId = vendorScope(req);
  const body = textBody.parse(req.body);
  const settings = await getAiSettings();
  if (!settings.enabled || !settings.textEnabled) throw new AppError(503, 'AI writing is temporarily turned off by the administrator.');
  const feature = body.feature.toUpperCase();
  const model = config.geminiTextModel;
  const cost = costFor(body.feature, settings);
  const vendor = await prisma.vendor.findUnique({ where: { id: vendorId }, select: { aiCredits: true, businessName: true } });
  if (!vendor) throw new AppError(404, 'Seller account not found');
  if (vendor.aiCredits < cost) throw new AppError(402, 'AI credits are low. View your subscription plans or ask the administrator for a top-up.');

  const task = body.feature === 'title'
    ? 'Write one accurate, attractive product title. Return only the title.'
    : body.feature === 'description'
      ? 'Write a clear, factual product description using only the supplied facts. Return only the description.'
      : body.feature === 'seo'
        ? 'Write concise SEO tags as a comma-separated list. Return only the tags.'
        : 'Create a product title, factual description, and comma-separated SEO tags. Return only a JSON object with string fields title, description, and seoTags.';
  const prompt = `${task}\nProduct name: ${body.name || '(not supplied)'}\nDescription: ${body.description || '(not supplied)'}\nCollection: ${body.category || '(not supplied)'}\nCurrent SEO tags: ${body.seoTags || '(not supplied)'}\nDo not invent materials, certifications, dimensions, or performance claims.`;
  const response = await withCredits({
    vendorId,
    sellerName: vendor.businessName,
    feature,
    model,
    cost,
    generate: async () => {
      const result = await callGoogle({ model, input: prompt });
      const text = responseText(result);
      if (!text) throw new AppError(502, 'Google AI returned no text. No credits were deducted; try again.');
      return body.feature === 'full_listing' ? parseListing(text) : { text };
    }
  });
  res.json({ item: response.result, credits: response.credits });
}));

ai.post('/image', aiRateLimit(6), asyncHandler(async (req, res) => {
  const vendorId = vendorScope(req);
  const body = imageBody.parse(req.body);
  const settings = await getAiSettings();
  if (!settings.enabled || !settings.imageEnabled) throw new AppError(503, 'AI image generation is temporarily turned off by the administrator.');
  if (!config.supabaseUrl || !config.supabaseServiceRoleKey) {
    throw new AppError(503, 'Generated image storage is not configured. Contact the platform administrator.');
  }
  const model = config.geminiImageModel;
  const cost = settings.imageCredits;
  const vendor = await prisma.vendor.findUnique({ where: { id: vendorId }, select: { aiCredits: true, businessName: true } });
  if (!vendor) throw new AppError(404, 'Seller account not found');
  if (vendor.aiCredits < cost) throw new AppError(402, 'AI credits are low. View your subscription plans or ask the administrator for a top-up.');

  const imageDirection = body.content
    ? 'Use the supplied product image as the reference and preserve the exact product identity and key details while improving the lighting, composition, and studio background. '
    : '';
  const input = [{ type: 'text', text: `${imageDirection}Create a clean, professional ecommerce product photo on a simple studio background. Show only the described product; do not add logos, text, watermarks, or unrelated props. ${body.prompt}` }];
  if (body.content && body.mimeType) input.push({ type: 'image', data: body.content, mime_type: body.mimeType });
  const response = await withCredits({
    vendorId,
    sellerName: vendor.businessName,
    feature: 'IMAGE',
    model,
    cost,
    generate: async () => {
      const result = await callGoogle({ model, input });
      const image = result.output_image;
      if (!image?.data || !image.mime_type) throw new AppError(502, 'Google AI returned no image. No credits were deducted; try again.');
      const imageUrl = await uploadImageToStorage({
        ownerId: vendorId,
        bytes: Buffer.from(image.data, 'base64'),
        mimeType: image.mime_type,
        maxBytes: 8_000_000
      });
      return { imageUrl };
    }
  });
  res.json({ item: response.result, credits: response.credits });
}));

aiAdmin.get('/settings', asyncHandler(async (req, res) => {
  const [item, plans] = await Promise.all([
    getAiSettings(),
    prisma.subscriptionPlan.findMany({ orderBy: { priceCents: 'asc' }, select: { id: true, name: true, aiCredits: true, aiCreditsPeriod: true } })
  ]);
  res.json({
    item,
    plans,
    models: { text: config.geminiTextModel, image: config.geminiImageModel }
  });
}));

aiAdmin.put('/settings', asyncHandler(async (req, res) => {
  const body = aiSettingsSchema.parse(req.body);
  const item = await prisma.aiPlatformSetting.upsert({
    where: { id: 1 },
    update: body,
    create: { id: 1, ...body }
  });
  res.json({ item });
}));

aiAdmin.patch('/plans/:id', asyncHandler(async (req, res) => {
  const body = z.object({
    aiCredits: z.number().int().min(0).max(1_000_000),
    aiCreditsPeriod: z.enum(['ONE_TIME', 'MONTHLY'])
  }).parse(req.body);
  const updated = await prisma.subscriptionPlan.updateMany({
    where: { id: req.params.id },
    data: body
  });
  if (updated.count !== 1) throw new AppError(404, 'Subscription plan not found');
  const item = await prisma.subscriptionPlan.findUnique({ where: { id: req.params.id } });
  res.json({ item });
}));

aiAdmin.post('/vendors/:id/credits', asyncHandler(async (req, res) => {
  const body = z.object({
    amount: z.number().int().min(-100_000).max(100_000).refine((amount) => amount !== 0),
    reason: z.string().trim().min(3).max(200)
  }).parse(req.body);
  const vendor = await prisma.vendor.findUnique({ where: { id: req.params.id }, select: { id: true, businessName: true } });
  if (!vendor) throw new AppError(404, 'Seller account not found');
  const item = await prisma.$transaction(async (tx) => {
    const change = body.amount > 0
      ? await tx.vendor.updateMany({ where: { id: vendor.id }, data: { aiCredits: { increment: body.amount } } })
      : await tx.vendor.updateMany({
        where: { id: vendor.id, aiCredits: { gte: -body.amount } },
        data: { aiCredits: { decrement: -body.amount } }
      });
    if (change.count !== 1) throw new AppError(409, 'Seller does not have enough credits for that deduction');
    await tx.aiUsageLog.create({
      data: {
        vendorId: vendor.id,
        sellerName: vendor.businessName,
        feature: 'ADMIN_ADJUSTMENT',
        credits: body.amount,
        reason: body.reason
      }
    });
    return tx.vendor.findUnique({ where: { id: vendor.id }, select: { id: true, businessName: true, aiCredits: true, aiCreditsUsed: true } });
  });
  res.json({ item });
}));

aiAdmin.get('/overview', asyncHandler(async (req, res) => {
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  const aiUsage = { feature: { in: FEATURES } };
  const [today, todayByFeature, lifetime, logs, vendors] = await Promise.all([
    prisma.aiUsageLog.aggregate({
      where: { ...aiUsage, createdAt: { gte: startOfDay } },
      _sum: { credits: true },
      _count: { _all: true }
    }),
    prisma.aiUsageLog.groupBy({
      by: ['feature'],
      where: { ...aiUsage, createdAt: { gte: startOfDay } },
      _count: { _all: true }
    }),
    prisma.aiUsageLog.aggregate({ where: aiUsage, _sum: { credits: true }, _count: { _all: true } }),
    prisma.aiUsageLog.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }),
    prisma.vendor.findMany({
      orderBy: { businessName: 'asc' },
      select: { id: true, businessName: true, aiCredits: true, aiCreditsUsed: true }
    })
  ]);
  const counts = Object.fromEntries(todayByFeature.map((row) => [row.feature, row._count._all]));
  res.json({
    today: {
      credits: today._sum.credits || 0,
      requests: today._count._all,
      images: counts.IMAGE || 0,
      text: FEATURES.filter((feature) => feature !== 'IMAGE').reduce((total, feature) => total + (counts[feature] || 0), 0)
    },
    lifetime: { credits: lifetime._sum.credits || 0, requests: lifetime._count._all },
    logs,
    vendors
  });
}));
