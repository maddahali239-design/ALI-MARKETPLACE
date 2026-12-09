ALTER TABLE "Vendor"
ADD COLUMN "aiCredits" INTEGER NOT NULL DEFAULT 15,
ADD COLUMN "aiCreditsUsed" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "Product"
ADD COLUMN "seoTags" TEXT;

CREATE TABLE "AiPlatformSetting" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "textEnabled" BOOLEAN NOT NULL DEFAULT true,
    "imageEnabled" BOOLEAN NOT NULL DEFAULT true,
    "titleCredits" INTEGER NOT NULL DEFAULT 1,
    "descriptionCredits" INTEGER NOT NULL DEFAULT 1,
    "seoCredits" INTEGER NOT NULL DEFAULT 1,
    "fullListingCredits" INTEGER NOT NULL DEFAULT 3,
    "imageCredits" INTEGER NOT NULL DEFAULT 8,
    CONSTRAINT "AiPlatformSetting_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AiUsageLog" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "sellerName" TEXT NOT NULL,
    "feature" TEXT NOT NULL,
    "model" TEXT,
    "reason" TEXT,
    "credits" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AiUsageLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AiUsageLog_vendorId_createdAt_idx" ON "AiUsageLog"("vendorId", "createdAt");
CREATE INDEX "AiUsageLog_createdAt_feature_idx" ON "AiUsageLog"("createdAt", "feature");
