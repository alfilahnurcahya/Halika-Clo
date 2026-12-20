BEGIN;

-- The composite unique index is required as the target of the new composite FK.
CREATE UNIQUE INDEX "ProductVariant_id_productId_key"
  ON "ProductVariant"("id", "productId");

-- Add the target reference and nullable AI metadata before copying legacy data.
ALTER TABLE "ChatMessage"
  ADD COLUMN "variantId" UUID,
  ADD COLUMN "intentModel" TEXT,
  ADD COLUMN "intentSource" TEXT,
  ADD COLUMN "confidence" DOUBLE PRECISION,
  ADD COLUMN "needsClarification" BOOLEAN,
  ADD COLUMN "correction" TEXT,
  ADD COLUMN "subtype" TEXT,
  ADD COLUMN "entityStatus" TEXT,
  ADD COLUMN "groups" JSONB,
  ADD COLUMN "matchedVariantIds" JSONB,
  ADD COLUMN "colors" JSONB,
  ADD COLUMN "sizes" JSONB,
  ADD COLUMN "responseTimeMs" INTEGER,
  ADD COLUMN "llmUsed" BOOLEAN,
  ADD COLUMN "llmFallbackReason" TEXT;

-- Abort before changing the legacy column if a sourceId + productId pair
-- cannot be resolved to exactly one ProductVariant.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "ChatMessage" AS cm
    LEFT JOIN "ProductVariant" AS pv
      ON pv."sourceId" = cm."productSourceId"
     AND pv."productId" = cm."productId"
    WHERE cm."productSourceId" IS NOT NULL
      AND pv."id" IS NULL
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '23503',
      MESSAGE = 'ChatMessage migration aborted: an existing productSourceId + productId reference has no matching ProductVariant.';
  END IF;
END
$$;

-- Preserve the old mapping by translating the sourceId reference to the
-- ProductVariant UUID while keeping the parent Product UUID unchanged.
UPDATE "ChatMessage" AS cm
SET "variantId" = pv."id"
FROM "ProductVariant" AS pv
WHERE cm."productSourceId" IS NOT NULL
  AND pv."sourceId" = cm."productSourceId"
  AND pv."productId" = cm."productId";

-- Verify the backfill before adding the new constraints or dropping old data.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "ChatMessage" AS cm
    WHERE cm."productSourceId" IS NOT NULL
      AND cm."variantId" IS NULL
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '23503',
      MESSAGE = 'ChatMessage migration aborted: one or more legacy variant references were not backfilled.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "ChatMessage" AS cm
    LEFT JOIN "ProductVariant" AS pv
      ON pv."id" = cm."variantId"
     AND pv."productId" = cm."productId"
    WHERE cm."variantId" IS NOT NULL
      AND pv."id" IS NULL
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '23503',
      MESSAGE = 'ChatMessage migration aborted: a backfilled variant does not belong to its referenced product.';
  END IF;
END
$$;

-- Free the existing constraint names after the old references are backfilled.
-- The transaction keeps this transition atomic if any later validation fails.
ALTER TABLE "ChatMessage"
  DROP CONSTRAINT "ChatMessage_product_reference_pair",
  DROP CONSTRAINT "ChatMessage_product_identification_user_only";

-- Add and validate the new relational and data integrity constraints first.
CREATE INDEX "ChatMessage_variantId_productId_idx"
  ON "ChatMessage"("variantId", "productId");

ALTER TABLE "ChatMessage"
  ADD CONSTRAINT "ChatMessage_variantId_productId_fkey"
    FOREIGN KEY ("variantId", "productId")
    REFERENCES "ProductVariant"("id", "productId")
    ON DELETE RESTRICT ON UPDATE CASCADE
    NOT VALID,
  ADD CONSTRAINT "ChatMessage_product_reference_pair"
    CHECK ("variantId" IS NULL OR "productId" IS NOT NULL)
    NOT VALID,
  ADD CONSTRAINT "ChatMessage_product_identification_user_only"
    CHECK ("role" = 'USER' OR ("productId" IS NULL AND "variantId" IS NULL))
    NOT VALID,
  ADD CONSTRAINT "ChatMessage_confidence_range_check"
    CHECK ("confidence" IS NULL OR "confidence" BETWEEN 0 AND 1)
    NOT VALID,
  ADD CONSTRAINT "ChatMessage_responseTimeMs_nonnegative_check"
    CHECK ("responseTimeMs" IS NULL OR "responseTimeMs" >= 0)
    NOT VALID;

ALTER TABLE "ChatMessage"
  VALIDATE CONSTRAINT "ChatMessage_variantId_productId_fkey",
  VALIDATE CONSTRAINT "ChatMessage_product_reference_pair",
  VALIDATE CONSTRAINT "ChatMessage_product_identification_user_only",
  VALIDATE CONSTRAINT "ChatMessage_confidence_range_check",
  VALIDATE CONSTRAINT "ChatMessage_responseTimeMs_nonnegative_check";

-- Remove legacy constraints and index only after the new representation has
-- been backfilled and validated. Keep ChatMessage_productId_fkey untouched.
ALTER TABLE "ChatMessage"
  DROP CONSTRAINT "ChatMessage_productSourceId_productId_fkey";

DROP INDEX "ChatMessage_productSourceId_productId_idx";

-- sourceId remains on ProductVariant; only the old ChatMessage reference column
-- is removed after its UUID replacement and constraints are in place.
ALTER TABLE "ChatMessage"
  DROP COLUMN "productSourceId";

COMMIT;