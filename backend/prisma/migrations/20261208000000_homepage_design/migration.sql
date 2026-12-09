ALTER TABLE "StoreSetting"
ADD COLUMN "homepageConfig" JSONB NOT NULL DEFAULT '{}'::jsonb;
