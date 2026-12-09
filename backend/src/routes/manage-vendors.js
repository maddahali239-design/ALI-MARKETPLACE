// Vendor management. Administrators only.
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { AppError, asyncHandler } from '../http.js';
import { loadBalances, emptyBalance } from '../balances.js';

const router = Router();

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const [vendors, balances] = await Promise.all([
      prisma.vendor.findMany({
        orderBy: { createdAt: 'asc' },
        include: { user: { select: { name: true, email: true } }, _count: { select: { products: true } } }
      }),
      loadBalances(prisma)
    ]);
    res.json({
      items: vendors.map((v) => ({
        id: v.id,
        businessName: v.businessName,
        city: v.city,
        currency: v.currency,
        status: v.status,
        commissionBps: v.commissionBps,
        aiCredits: v.aiCredits,
        aiCreditsUsed: v.aiCreditsUsed,
        createdAt: v.createdAt,
        payoutMethod: v.payoutMethod,
        payoutAccountName: v.payoutAccountName,
        payoutAccountNumber: v.payoutAccountNumber,
        owner: v.user,
        productCount: v._count.products,
        ...(balances.get(v.id) ?? emptyBalance())
      }))
    });
  })
);

const updateBody = z
  .object({
    commissionBps: z.number().int().min(0).max(5000), // at most 50%
    status: z.enum(['ACTIVE', 'SUSPENDED', 'REJECTED'])
  })
  .partial();

// Approve an application (status ACTIVE), suspend a seller, or change their commission rate.
// A new rate applies to future orders. Orders already placed keep the rate they were sold at.
router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const body = updateBody.parse(req.body);
    const vendor = await prisma.vendor.findUnique({ where: { id: req.params.id } });
    if (!vendor) throw new AppError(404, 'Vendor not found');
    if (vendor.status === 'REJECTED' && body.status && body.status !== 'REJECTED') throw new AppError(409, 'A rejected application cannot be reopened. Ask the seller to apply again.');
    const item = await prisma.vendor.update({ where: { id: vendor.id }, data: body });
    res.json({ item });
  })
);

export default router;

