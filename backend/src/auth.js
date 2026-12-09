import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { prisma } from './db.js';
import { AppError, asyncHandler } from './http.js';

export const signToken = (user) => jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { algorithm: 'HS256', expiresIn: '7d' });

export const publicUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  vendor: user.vendor ? {
    id: user.vendor.id,
    businessName: user.vendor.businessName,
    status: user.vendor.status,
    currency: user.vendor.currency,
    homeCountryCode: user.vendor.homeCountryCode,
    homeCountry: user.vendor.homeCountry ? {
      code: user.vendor.homeCountry.code,
      name: user.vendor.homeCountry.name,
      currencyCode: user.vendor.homeCountry.currencyCode
    } : null,
    aiCredits: user.vendor.aiCredits,
    aiCreditsUsed: user.vendor.aiCreditsUsed
  } : null
});

// Reads "Authorization: Bearer <token>". With required=false, guests pass through with no req.user.
export const authenticate = (required = true) =>
  asyncHandler(async (req, res, next) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) {
      if (required) throw new AppError(401, 'Sign in to continue');
      return next();
    }
    let payload;
    try {
      payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    } catch {
      throw new AppError(401, 'Your session has expired. Sign in again.');
    }
    // Always reload the user, so a changed role or suspended vendor takes effect immediately.
    const user = await prisma.user.findUnique({ where: { id: payload.sub }, include: { vendor: { include: { homeCountry: true } } } });
    if (!user) throw new AppError(401, 'This account no longer exists');
    req.user = user;
    next();
  });

export const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user?.role) ? next() : next(new AppError(403, 'You do not have access to this'));

// Administrator: null (sees everything). Vendor: their own vendor id. A vendor must be ACTIVE.
export function vendorScope(req) {
  if (req.user.role !== 'VENDOR') return null;
  if (req.user.vendor?.status !== 'ACTIVE') throw new AppError(403, 'Your seller account is not active yet');
  return req.user.vendor.id;
}

