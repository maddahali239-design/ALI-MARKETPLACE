import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { config } from './config.js';
import { errorHandler, notFound } from './http.js';
import { authenticate, requireRole } from './auth.js';
import auth from './routes/auth.js';
import { categories, products, publicSettings, stores } from './routes/catalog.js';
import { orders, coupons } from './routes/orders.js';
import manageProducts from './routes/manage-products.js';
import manageOrders from './routes/manage-orders.js';
import manageVendors from './routes/manage-vendors.js';
import managePayouts from './routes/manage-payouts.js';
import { stats, customers, couponsAdmin, categoriesAdmin, settingsAdmin } from './routes/manage-misc.js';
import { sellerStore, sellerCollections, subscriptions } from './routes/manage-seller.js';
import { ai, aiAdmin } from './routes/ai.js';
import { publicMarkets, adminMarkets, sellerMarkets } from './routes/markets.js';

const limiter = (limit, message = 'Too many requests. Wait a few minutes and try again.') =>
  rateLimit({ windowMs: 15 * 60 * 1000, limit, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: message } });

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', config.trustProxy);

  // CSP is off because the demo website uses inline scripts. Turn it on once the website is built with a bundler.
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors({ origin: config.corsOrigins.length ? config.corsOrigins : false }));
  app.use('/api/manage/products/upload-image', express.json({ limit: '4mb' }));
  app.use('/api/manage/products/import', express.json({ limit: '4mb' }));
  app.use('/api/manage/ai/image', express.json({ limit: '4mb' }));
  app.use(express.json({ limit: '100kb' }));

  const api = express.Router();
  api.use(limiter(600));
  api.get('/health', (req, res) => res.json({ ok: true }));

  // Public
  api.use('/auth', limiter(30, 'Too many sign-in attempts. Wait a few minutes and try again.'), auth);
  api.use('/categories', categories);
  api.use('/products', products);
  api.use('/settings', publicSettings);
  api.use('/markets', publicMarkets);
  api.use('/stores', stores);
  api.use('/coupons', coupons);
  api.use('/orders', limiter(60), orders);

  // Administrators and active vendors. Each route decides what a vendor may see.
  const manage = express.Router();
  manage.use(authenticate(), requireRole('ADMIN', 'VENDOR'));
  manage.use('/products', manageProducts);
  manage.use('/orders', manageOrders);
  manage.use('/customers', customers);
  manage.use('/stats', stats);
  manage.use('/payouts', managePayouts);
  manage.use('/store', sellerStore);
  manage.use('/markets', sellerMarkets);
  manage.use('/collections', sellerCollections);
  manage.use('/subscriptions', subscriptions);
  manage.use('/ai/admin', requireRole('ADMIN'), aiAdmin);
  manage.use('/ai', ai);
  // Administrators only
  manage.use('/vendors', requireRole('ADMIN'), manageVendors);
  manage.use('/coupons', requireRole('ADMIN'), couponsAdmin);
  manage.use('/categories', requireRole('ADMIN'), categoriesAdmin);
  manage.use('/settings', requireRole('ADMIN'), settingsAdmin);
  manage.use('/admin/markets', requireRole('ADMIN'), adminMarkets);
  api.use('/manage', manage);

  api.use(notFound);
  app.use('/api', api);

  // Optional: serve the website from this same server, so there is no cross-site setup to do.
  if (config.staticDir) {
    const dir = path.resolve(config.staticDir);
    const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    if (backendDir === dir || backendDir.startsWith(dir + path.sep)) {
      throw new Error('STATIC_DIR must not contain the backend folder, or your .env file would be public. Point it at the web folder.');
    }
    app.use(express.static(dir, { dotfiles: 'ignore' }));
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

const app = createApp();

export default app;

