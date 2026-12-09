CREATE TABLE "MarketCountry" (
    "code" VARCHAR(2) NOT NULL,
    "name" TEXT NOT NULL,
    "currencyCode" VARCHAR(3) NOT NULL,
    "usdExchangeRate" DOUBLE PRECISION,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "MarketCountry_pkey" PRIMARY KEY ("code")
);

CREATE UNIQUE INDEX "MarketCountry_name_key" ON "MarketCountry"("name");
CREATE INDEX "MarketCountry_active_sortOrder_idx" ON "MarketCountry"("active", "sortOrder");

INSERT INTO "MarketCountry" ("code", "name", "currencyCode", "usdExchangeRate", "active", "sortOrder", "updatedAt") VALUES
('PK', 'Pakistan', 'PKR', 280, true, 1, CURRENT_TIMESTAMP),
('AE', 'United Arab Emirates', 'AED', NULL, false, 2, CURRENT_TIMESTAMP),
('SA', 'Saudi Arabia', 'SAR', NULL, false, 3, CURRENT_TIMESTAMP),
('GB', 'United Kingdom', 'GBP', NULL, false, 4, CURRENT_TIMESTAMP),
('US', 'United States', 'USD', 1, false, 5, CURRENT_TIMESTAMP),
('CA', 'Canada', 'CAD', NULL, false, 6, CURRENT_TIMESTAMP),
('DE', 'Germany', 'EUR', NULL, false, 7, CURRENT_TIMESTAMP),
('FR', 'France', 'EUR', NULL, false, 8, CURRENT_TIMESTAMP),
('TR', 'Turkey', 'TRY', NULL, false, 9, CURRENT_TIMESTAMP),
('IN', 'India', 'INR', NULL, false, 10, CURRENT_TIMESTAMP),
('CN', 'China', 'CNY', NULL, false, 11, CURRENT_TIMESTAMP),
('AU', 'Australia', 'AUD', NULL, false, 12, CURRENT_TIMESTAMP),
('BD', 'Bangladesh', 'BDT', NULL, false, 13, CURRENT_TIMESTAMP);

ALTER TABLE "Vendor" ADD COLUMN "homeCountryCode" VARCHAR(2) NOT NULL DEFAULT 'PK';

UPDATE "Vendor"
SET "homeCountryCode" = CASE
    WHEN "city" ILIKE '%united arab emirates%' OR "city" ILIKE '%dubai%' OR "city" ILIKE '%abu dhabi%' OR "city" ILIKE '%uae%' THEN 'AE'
    WHEN "city" ILIKE '%saudi arabia%' OR "city" ILIKE '%riyadh%' OR "city" ILIKE '%jeddah%' OR "city" ILIKE '%ksa%' THEN 'SA'
    WHEN "city" ILIKE '%united kingdom%' OR "city" ILIKE '%england%' OR "city" ILIKE '%london%' THEN 'GB'
    WHEN "city" ILIKE '%united states%' OR "city" ILIKE '%usa%' THEN 'US'
    WHEN "city" ILIKE '%canada%' THEN 'CA'
    WHEN "city" ILIKE '%germany%' THEN 'DE'
    WHEN "city" ILIKE '%france%' THEN 'FR'
    WHEN "city" ILIKE '%turkey%' THEN 'TR'
    WHEN "city" ILIKE '%india%' THEN 'IN'
    WHEN "city" ILIKE '%china%' THEN 'CN'
    WHEN "city" ILIKE '%australia%' THEN 'AU'
    WHEN "city" ILIKE '%bangladesh%' THEN 'BD'
    ELSE 'PK'
END;

ALTER TABLE "Vendor" ADD CONSTRAINT "Vendor_homeCountryCode_fkey"
    FOREIGN KEY ("homeCountryCode") REFERENCES "MarketCountry"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "VendorMarket" (
    "vendorId" TEXT NOT NULL,
    "countryCode" VARCHAR(2) NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "deliveryFeeCents" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "VendorMarket_pkey" PRIMARY KEY ("vendorId", "countryCode")
);

CREATE INDEX "VendorMarket_countryCode_enabled_idx" ON "VendorMarket"("countryCode", "enabled");

INSERT INTO "VendorMarket" ("vendorId", "countryCode", "enabled", "deliveryFeeCents", "updatedAt")
SELECT "id", "homeCountryCode", true, NULL, CURRENT_TIMESTAMP FROM "Vendor";

ALTER TABLE "VendorMarket" ADD CONSTRAINT "VendorMarket_vendorId_fkey"
    FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VendorMarket" ADD CONSTRAINT "VendorMarket_countryCode_fkey"
    FOREIGN KEY ("countryCode") REFERENCES "MarketCountry"("code") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Order" ADD COLUMN "marketCountryCode" VARCHAR(2);
ALTER TABLE "Order" ADD CONSTRAINT "Order_marketCountryCode_fkey"
    FOREIGN KEY ("marketCountryCode") REFERENCES "MarketCountry"("code") ON DELETE SET NULL ON UPDATE CASCADE;
