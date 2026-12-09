// Payouts. Vendors see and request their own. Administrators pay them.
import { Router } from 'express';
import { z } from 'zod';
import { prisma, serializable } from '../db.js';
import { AppError, asyncHandler } from '../http.js';
import { requireRole, vendorScope } from '../auth.js';
import { loadBalances, emptyBalance } from '../balances.js';
import { minimumPayoutCents } from '../lib/balance.js';
import { getSettings } from '../settings.js';

const router = Router();

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const mine = vendorScope(req);
    const [payouts, balances, vendors, settings] = await Promise.all([
      prisma.payout.findMany({
        where: mine ? { vendorId: mine } : {},
        orderBy: { requestedAt: 'desc' },
        take: 200,
        include: {
          vendor: {
            select: {
              id: true,
              businessName: true,
              currency: true,
              ...(!mine ? { payoutMethod: true, payoutAccountName: true, payoutAccountNumber: true } : {})
            }
          }
        }
      }),
      loadBalances(prisma, mine ?? undefined),
      mine ? [] : prisma.vendor.findMany({ where: { status: { in: ['ACTIVE', 'SUSPENDED'] } }, select: { id: true, businessName: true, commissionBps: true, currency: true } }),
      getSettings()
    ]);
    if (mine) {
      const vendor = vendors.find((item) => item.id === mine) ?? await prisma.vendor.findUnique({ where: { id: mine }, select: { currency: true } });
      const minPayoutCents = minimumPayoutCents(vendor?.currency, settings.usdToPkrRate);
      return res.json({ balance: balances.get(mine) ?? emptyBalance(), minPayoutCents, payouts });
    }
    res.json({ balances: vendors.map((v) => ({ vendor: v, ...(balances.get(v.id) ?? emptyBalance()) })), payouts });
  })
);

// A vendor asks to withdraw everything they are owed.
router.post(
  '/request',
  requireRole('VENDOR'),
  asyncHandler(async (req, res) => {
    const vendorId = vendorScope(req);
    const settings = await getSettings();
    const payout = await serializable(async (tx) => {
      const open = await tx.payout.count({ where: { vendorId, status: 'REQUESTED' } });
      if (open > 0) throw new AppError(409, 'You already have a payout request waiting to be paid');
      const balance = (await loadBalances(tx, vendorId)).get(vendorId) ?? emptyBalance();
      const vendor = await tx.vendor.findUnique({
        where: { id: vendorId },
        select: { currency: true, payoutMethod: true, payoutAccountName: true, payoutAccountNumber: true }
      });
      if (!vendor) throw new AppError(404, 'Vendor not found');
      if (!vendor.payoutMethod || !vendor.payoutAccountName || !vendor.payoutAccountNumber) {
        throw new AppError(400, 'Save your payout method and account details before requesting a payout');
      }
      const minPayoutCents = minimumPayoutCents(vendor.currency, settings.usdToPkrRate);
      if (balance.balanceCents < minPayoutCents) throw new AppError(400, `The minimum payout is ${vendor.currency} ${(minPayoutCents / 100).toFixed(vendor.currency === 'USD' ? 2 : 0)}`);
      return tx.payout.create({ data: { vendorId, amountCents: balance.balanceCents, status: 'REQUESTED' } });
    });
    res.status(201).json({ item: payout });
  })
);

// Administrators pay a vendor directly (all of the balance, or an amount up to the balance).
router.post(
  '/',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const body = z.object({ vendorId: z.string().min(1).max(60), amountCents: z.number().int().min(1).optional() }).parse(req.body);
    const payout = await serializable(async (tx) => {
      const vendor = await tx.vendor.findUnique({ where: { id: body.vendorId } });
      if (!vendor) throw new AppError(404, 'Vendor not found');
      if (!vendor.payoutMethod || !vendor.payoutAccountName || !vendor.payoutAccountNumber) {
        throw new AppError(400, 'The seller has not saved payout account details');
      }
      const balance = (await loadBalances(tx, vendor.id)).get(vendor.id) ?? emptyBalance();
      const amountCents = body.amountCents ?? balance.balanceCents;
      if (amountCents < 1) throw new AppError(400, 'There is nothing to pay out');
      if (amountCents > balance.balanceCents) throw new AppError(400, 'That is more than the vendor is owed');
      return tx.payout.create({ data: { vendorId: vendor.id, amountCents, status: 'PAID', paidAt: new Date() } });
    });
    res.status(201).json({ item: payout });
  })
);

// Administrators mark a vendor request as paid after sending the money.
router.patch(
  '/:id/pay',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    await prisma.$transaction(async (tx) => {
      const payout = await tx.payout.findUnique({ where: { id: req.params.id }, include: { vendor: true } });
      if (!payout || payout.status !== 'REQUESTED') throw new AppError(409, 'This payout is not waiting to be paid');
      if (!payout.vendor.payoutMethod || !payout.vendor.payoutAccountName || !payout.vendor.payoutAccountNumber) {
        throw new AppError(409, 'The seller has not saved payout account details');
      }
      const done = await tx.payout.updateMany({
        where: { id: payout.id, status: 'REQUESTED' },
        data: { status: 'PAID', paidAt: new Date() }
      });
      if (done.count !== 1) throw new AppError(409, 'This payout was just processed by someone else');
    });
    res.json({ ok: true });
  })
);

export default router;

