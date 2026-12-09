import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const countries = [
    { code: 'PK', name: 'Pakistan', currencyCode: 'PKR', usdExchangeRate: 280, active: true, sortOrder: 1 },
    { code: 'AE', name: 'United Arab Emirates', currencyCode: 'AED', sortOrder: 2 },
    { code: 'SA', name: 'Saudi Arabia', currencyCode: 'SAR', sortOrder: 3 },
    { code: 'GB', name: 'United Kingdom', currencyCode: 'GBP', sortOrder: 4 },
    { code: 'US', name: 'United States', currencyCode: 'USD', usdExchangeRate: 1, sortOrder: 5 },
    { code: 'CA', name: 'Canada', currencyCode: 'CAD', sortOrder: 6 },
    { code: 'DE', name: 'Germany', currencyCode: 'EUR', sortOrder: 7 },
    { code: 'FR', name: 'France', currencyCode: 'EUR', sortOrder: 8 },
    { code: 'TR', name: 'Turkey', currencyCode: 'TRY', sortOrder: 9 },
    { code: 'IN', name: 'India', currencyCode: 'INR', sortOrder: 10 },
    { code: 'CN', name: 'China', currencyCode: 'CNY', sortOrder: 11 },
    { code: 'AU', name: 'Australia', currencyCode: 'AUD', sortOrder: 12 },
    { code: 'BD', name: 'Bangladesh', currencyCode: 'BDT', sortOrder: 13 }
  ];
  for (const country of countries) {
    await prisma.marketCountry.upsert({
      where: { code: country.code },
      update: {},
      create: country
    });
  }

  await prisma.storeSetting.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      name: 'VELORA',
      supportEmail: 'support@velora.store',
      defaultCommissionBps: 1000,
      freeShippingCents: 5000,
      shippingFeeCents: 300,
      requireProductApproval: true,
      allowVendorSignup: true
    }
  });

  await prisma.subscriptionPlan.upsert({
    where: { name: 'Basic' },
    update: { priceCents: 0, maxProducts: 500, aiCredits: 15, aiCreditsPeriod: 'ONE_TIME', active: true },
    create: { name: 'Basic', priceCents: 0, maxProducts: 500, aiCredits: 15, aiCreditsPeriod: 'ONE_TIME' }
  });
  await prisma.subscriptionPlan.upsert({
    where: { name: 'Standard' },
    update: { priceCents: 1000, maxProducts: 2000, aiCredits: 250, aiCreditsPeriod: 'MONTHLY', active: true },
    create: { name: 'Standard', priceCents: 1000, maxProducts: 2000, aiCredits: 250, aiCreditsPeriod: 'MONTHLY' }
  });
  await prisma.subscriptionPlan.upsert({
    where: { name: 'Growth' },
    update: { priceCents: 2500, maxProducts: 10000, aiCredits: 1000, aiCreditsPeriod: 'MONTHLY', active: true },
    create: { name: 'Growth', priceCents: 2500, maxProducts: 10000, aiCredits: 1000, aiCreditsPeriod: 'MONTHLY' }
  });
  await prisma.subscriptionPlan.upsert({
    where: { name: 'Scale' },
    update: { priceCents: 4900, maxProducts: 25000, aiCredits: 3000, aiCreditsPeriod: 'MONTHLY', active: true },
    create: { name: 'Scale', priceCents: 4900, maxProducts: 25000, aiCredits: 3000, aiCreditsPeriod: 'MONTHLY' }
  });

  if (!process.env.SEED_ADMIN_EMAIL || !process.env.SEED_ADMIN_PASSWORD) {
    console.log('Database initialized without demo users or demo products.');
    console.log('Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD before seeding an initial administrator.');
    return;
  }

  const email = process.env.SEED_ADMIN_EMAIL.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (!existing) {
    await prisma.user.create({
      data: {
        email,
        name: 'VELORA Administrator',
        role: 'ADMIN',
        passwordHash: await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD, 12)
      }
    });
    console.log('Initial administrator created.');
  } else {
    console.log('Initial administrator already exists.');
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

