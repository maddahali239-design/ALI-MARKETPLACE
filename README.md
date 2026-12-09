# VELORA marketplace

- `web/` contains the customer storefront, seller registration and seller/admin panels. The storefront and panel use the backend API; they do not contain demo user credentials or sample orders.
- `backend/` contains the Express + Prisma API. Follow [backend/README.md](./backend/README.md) to configure PostgreSQL/Supabase, run migrations, and start the API.

Seller plans are displayed for comparison, but subscription billing is not connected. Product image upload requires the private Supabase service-role key to be configured in `backend/.env` and a public Storage bucket.

## Deployment

### Vercel

The Express API and storefront can run in one Vercel project. Import this repository, set the project **Root Directory** to `backend`, use `main` as the production branch, and select the Express framework preset. The build generates Prisma Client and copies `web/` into `backend/public/`; Vercel serves those files statically and runs the Express API for `/api` requests. The Vercel region is set to Tokyo (`hnd1`) to stay close to the Supabase database.

Add these environment variables in the Vercel project settings; never commit them or paste them into chat:

- `DATABASE_URL`: Supabase PostgreSQL pooler connection string
- `JWT_SECRET`: a randomly generated secret of at least 32 characters
- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`: Supabase project settings; keep the service-role key private
- `GEMINI_API_KEY`: Google AI key for seller AI features
- `TRUST_PROXY`: `1`

Leave `STATIC_DIR` unset on Vercel. Before deploying, rotate any credentials that were exposed in chat and enter only the new values in Vercel. The AI credits and country Markets migrations have already been applied to the configured Supabase database; do not reapply them.

### Render alternative

The included [Render Blueprint](./render.yaml) remains available as an alternative. It deploys the Express API and serves the storefront from the same origin. Supabase remains the database and image-storage provider. Configure the same runtime environment variables in Render and use Render Shell for any future approved database migrations before deploying schema changes.
