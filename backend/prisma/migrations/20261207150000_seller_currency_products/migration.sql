CREATE TYPE "Currency" AS ENUM ('USD', 'PKR');

ALTER TABLE "Vendor"
ADD COLUMN "currency" "Currency" NOT NULL DEFAULT 'USD';

ALTER TABLE "Product"
ADD COLUMN "description" TEXT;

ALTER TABLE "Category"
ADD COLUMN "imageUrl" TEXT;

ALTER TABLE "Order"
ADD COLUMN "currency" "Currency" NOT NULL DEFAULT 'USD';

ALTER TABLE "StoreSetting"
ADD COLUMN "usdToPkrRate" INTEGER NOT NULL DEFAULT 28000;

UPDATE "StoreSetting"
SET "name" = 'VELORA', "supportEmail" = 'support@velora.store'
WHERE "id" = 1 AND "name" = 'ALIVORA';
