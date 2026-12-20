# PostgreSQL CHECK constraint reference

The constraints listed below are already present in `prisma/migrations/20261205134747_init_halika_clo/migration.sql`. This file is a reference only: do not run this SQL separately, append it to the initial migration, or edit a migration that has already been applied.

Prisma ORM 7.10.1 does not express these PostgreSQL `CHECK` constraints in `schema.prisma`. If a future change requires different constraints, create and review a new migration. Apply committed migrations in production with `npx prisma migrate deploy`; reserve `prisma migrate dev` for development databases only.

Reference SQL already included in the initial migration (do not reapply):

```sql
ALTER TABLE "Product"
  ADD CONSTRAINT "Product_basePrice_nonnegative"
  CHECK ("basePrice" >= 0);

ALTER TABLE "ProductVariant"
  ADD CONSTRAINT "ProductVariant_priceOverride_nonnegative"
  CHECK ("priceOverride" IS NULL OR "priceOverride" >= 0),
  ADD CONSTRAINT "ProductVariant_openingStock_nonnegative"
  CHECK ("openingStock" >= 0),
  ADD CONSTRAINT "ProductVariant_soldQuantity_nonnegative"
  CHECK ("soldQuantity" >= 0),
  ADD CONSTRAINT "ProductVariant_stockQuantity_nonnegative"
  CHECK ("stockQuantity" >= 0);

ALTER TABLE "StockMovement"
  ADD CONSTRAINT "StockMovement_quantityChange_nonzero"
  CHECK ("quantityChange" <> 0),
  ADD CONSTRAINT "StockMovement_stockBefore_nonnegative"
  CHECK ("stockBefore" >= 0),
  ADD CONSTRAINT "StockMovement_stockAfter_nonnegative"
  CHECK ("stockAfter" >= 0),
  ADD CONSTRAINT "StockMovement_stockAfter_matches_change"
  CHECK ("stockAfter" = "stockBefore" + "quantityChange"),
  ADD CONSTRAINT "StockMovement_type_matches_change"
  CHECK (
    ("type" = 'INCREASE' AND "quantityChange" > 0) OR
    ("type" = 'DECREASE' AND "quantityChange" < 0) OR
    ("type" = 'CORRECTION' AND "quantityChange" <> 0)
  );

ALTER TABLE "ChatMessage"
  ADD CONSTRAINT "ChatMessage_product_reference_pair"
  CHECK ("productSourceId" IS NULL OR "productId" IS NOT NULL),
  ADD CONSTRAINT "ChatMessage_product_identification_user_only"
  CHECK (
    "role" = 'USER' OR
    ("productId" IS NULL AND "productSourceId" IS NULL)
  );
```

## Product identification on chat messages

`ChatMessage.productId` has a foreign key to `Product.id`. The optional `variant` relation uses the composite foreign key `(productSourceId, productId)` to `(ProductVariant.sourceId, ProductVariant.productId)`. `ProductVariant` therefore has a composite unique key on `(sourceId, productId)` in addition to the unique `sourceId`. Together, those declarations make PostgreSQL reject a variant source ID paired with a different product. The SQL check above permits `productId` by itself, requires `productId` whenever `productSourceId` is present, and restricts product identification to `USER` messages.

When creating messages, the service should still validate that the incoming source ID belongs to the supplied product and only persist the identifiers on USER rows. This gives the caller a clear validation error before the database constraint rejects inconsistent data. Assistant rows should omit both identifiers.

## Atomic stock update pattern

The stock service should update the variant and insert its movement in one Prisma interactive transaction. Use a conditional atomic update (for example, `updateManyAndReturn` with `stockQuantity >= requested decrease` for decreases), derive `stockBefore` from the returned `stockQuantity` and signed change, then insert `StockMovement` in that same transaction. The conditional database update serializes competing updates to the same row; if a decrease finds no matching row, reject it as insufficient stock. Any movement insert failure rolls back the stock update. The PostgreSQL checks above remain the final guard against invalid data.
