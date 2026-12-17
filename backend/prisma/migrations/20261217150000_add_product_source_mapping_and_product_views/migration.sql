-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "sourceProductId" TEXT;

-- AlterTable
ALTER TABLE "ProductVariant" ADD COLUMN     "sourceProductName" TEXT;

-- CreateTable
CREATE TABLE "ProductView" (
    "id" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "viewedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductView_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProductView_productId_viewedAt_idx" ON "ProductView"("productId", "viewedAt");

-- CreateIndex
CREATE INDEX "ProductView_viewedAt_idx" ON "ProductView"("viewedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Product_sourceProductId_key" ON "Product"("sourceProductId");

-- AddForeignKey
ALTER TABLE "ProductView" ADD CONSTRAINT "ProductView_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
