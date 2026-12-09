import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../db.js';
import { AppError, asyncHandler } from '../http.js';
import { authenticate, publicUser, signToken } from '../auth.js';
import { getSettings } from '../settings.js';
import { resolveMarketCountry } from '../lib/markets.js';

const router = Router();

// Compared against when the email is unknown, so a wrong email and a wrong password take the same time.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

const registerBody = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email().max(120),
  password: z.string().min(8, 'Use at least 8 characters').max(100),
  // Send `business` to apply as a seller. Without it, the account is a customer.
  business: z.object({
    name: z.string().trim().min(2).max(100),
    city: z.string().trim().min(2).max(100),
    countryCode: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/)
  }).optional()
});

router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const body = registerBody.parse(req.body);
    const settings = await getSettings();
    if (body.business && !settings.allowVendorSignup) throw new AppError(403, 'Seller applications are closed right now');
    const homeCountry = body.business ? await resolveMarketCountry(body.business.countryCode) : null;

    const passwordHash = await bcrypt.hash(body.password, 12);
    try {
      const user = await prisma.user.create({
        data: {
          name: body.name,
          email: body.email,
          passwordHash,
          role: body.business ? 'VENDOR' : 'CUSTOMER',
          ...(body.business && {
            vendor: {
              create: {
                businessName: body.business.name,
                city: body.business.city,
                homeCountryCode: homeCountry.code,
                commissionBps: settings.defaultCommissionBps,
                status: 'PENDING', // an admin approves sellers before they can sell
                markets: { create: { countryCode: homeCountry.code } }
              }
            }
          })
        },
        include: { vendor: { include: { homeCountry: true } } }
      });
      res.status(201).json({ token: signToken(user), user: publicUser(user) });
    } catch (err) {
      if (err.code === 'P2002') throw new AppError(409, 'An account with this email already exists');
      throw err;
    }
  })
);

const loginBody = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(100) });

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { email, password } = loginBody.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email }, include: { vendor: { include: { homeCountry: true } } } });
    const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) throw new AppError(401, 'Email or password is not correct');
    res.json({ token: signToken(user), user: publicUser(user) });
  })
);

router.get('/me', authenticate(), (req, res) => res.json({ user: publicUser(req.user) }));

export default router;

