# VELORA backend

Express + PostgreSQL + Prisma API for the VELORA marketplace.

## Setup

Use Node.js 20 or newer. Copy `.env.example` to `.env`, then set `DATABASE_URL` and a long random `JWT_SECRET`. For Supabase, use the project's PostgreSQL connection string (the pooler URL is suitable when direct connections are unavailable).

```powershell
cd backend
npm install
npx prisma migrate deploy
npm run seed
npm run dev
```

The API health endpoint is `http://localhost:4000/api/health`. To serve the website from the same origin, set `STATIC_DIR="../web"` in `.env`.

### Product image storage

Create a **public** bucket named `product-images` in Supabase Storage (or set `SUPABASE_STORAGE_BUCKET` to another bucket name). Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `backend/.env`. The service-role key must remain server-side and must never be placed in frontend files or committed. Uploads require an authenticated, active seller; accepted images are signature-checked and limited to 2.5 MB after browser resizing.

### AI product studio

Set `GEMINI_API_KEY` in `backend/.env`; optional `GEMINI_TEXT_MODEL` and `GEMINI_IMAGE_MODEL` values override the defaults (`gemini-4-hydrogen` and `gemini-nano-banana-3`). The key is only used by the backend. AI image generation also requires the Supabase Storage settings above.

Active sellers can use `GET /api/manage/ai/balance`, `POST /api/manage/ai/text` (`title`, `description`, `seo`, or `full_listing`), and `POST /api/manage/ai/image`. The default costs are 1 credit for a title, description, or SEO tags, 3 for a full listing, and 8 for an image. AI settings can change these rates. Failed Google requests do not consume credits; successful calls and administrator credit adjustments are recorded in `AiUsageLog`.

Super Admin AI controls are under `/api/manage/ai/admin`: `GET/PUT /settings`, `GET /overview`, `PATCH /plans/:id`, and `POST /vendors/:id/credits`. New seller accounts start with 15 credits. Plan allocations are editable, but plan checkout and automatic monthly credit renewals are not connected.

### Database migrations

Run `npx prisma migrate deploy` from the `backend` directory after updating the code. The migrations add seller currency, product descriptions, order currency, the USD-to-PKR conversion setting, and grouped product-variant metadata. Do not run `prisma db push` against production.

## Money and orders

Prices and totals are integer minor units: `priceCents: 1999` means $19.99 USD or 19.99 PKR. Each vendor chooses USD or PKR for their store. A cart containing both currencies creates separate orders; within each currency order, delivery fees and free-delivery thresholds are calculated per vendor. The configured conversion setting is `StoreSetting.usdToPkrRate` (28000 means PKR 280.00 per USD) and is used only for delivery thresholds/fees and USD-created coupons.

Subscriptions are plan listings only. There is no payment provider integration, so choosing a plan does not activate a subscription or charge a customer. Checkout currently supports cash on delivery only.

Payout requests are recorded in the database for manual processing. The minimum is $10 equivalent in the seller's selected currency; an administrator should mark a payout paid only after sending the funds. No automatic payout provider is connected.

## Useful routes

- Public catalog: `GET /api/categories`, `GET /api/products`, `GET /api/products/:id`, `GET /api/stores/:id`, `GET /api/stores/:id/products`, `GET /api/settings`
- Auth: `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- Checkout: `POST /api/orders`, `GET /api/orders/mine`, `POST /api/coupons/validate`
- Seller product management: `GET/POST /api/manage/products`, `PATCH/DELETE /api/manage/products/:id`, `POST /api/manage/products/import`, `POST /api/manage/products/bulk-update`, `POST /api/manage/products/upload-image`
- Seller collections and subscription listings: `/api/manage/collections`, `/api/manage/subscriptions/plans`, `/api/manage/subscriptions/mine`
- Super Admin public collections: `/api/manage/categories` supports collection → subcollection → sub-sub-collection, with creation capped at three levels.
- Seller/admin payout records: `/api/manage/payouts`, `/api/manage/payouts/request`
- Seller profile/currency: `GET/PUT /api/manage/store`

Management routes require a bearer token. Vendor queries are scoped to the signed-in, active vendor. Sellers use Super Admin-managed collections with a maximum of three levels and cannot create their own.

Product CSV imports accept `collection`, `subcategory`, and `subsubcategory` columns to assign products at any of the three public collection levels. Shopify variants are stored as individual SKU/inventory entries grouped together for color and size selection on the storefront.

## Security and verification

Passwords are hashed with bcrypt; JWTs use HS256 and expire after seven days. The API reloads the user on authenticated requests, validates request bodies with Zod, rate-limits requests, uses Helmet and an explicit CORS allow-list, checks product ownership, and decrements stock transactionally. Payment card and wallet flows are intentionally unavailable until a payment provider is integrated.

Run `npm test` for the focused business-logic and CSV-description tests. Run `npx prisma validate` and `npx prisma generate` after schema changes.
