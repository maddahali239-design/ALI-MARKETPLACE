CREATE TABLE "ProductVariantGroup" (
    "id" TEXT NOT NULL,
    CONSTRAINT "ProductVariantGroup_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Product"
ADD COLUMN "variantGroupId" TEXT,
ADD COLUMN "variantOptions" JSONB;

CREATE INDEX "Product_variantGroupId_idx" ON "Product"("variantGroupId");

ALTER TABLE "Product"
ADD CONSTRAINT "Product_variantGroupId_fkey"
FOREIGN KEY ("variantGroupId") REFERENCES "ProductVariantGroup"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
