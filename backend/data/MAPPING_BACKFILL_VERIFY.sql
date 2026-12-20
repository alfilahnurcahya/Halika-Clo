-- Read-only exact verification queries generated from the approved workbook.

WITH expected_products(product_id, product_name) AS (VALUES

('PRD001','Atasan Polos Cream'),
('PRD002','Rok Motif Cream'),
('PRD003','Atasan Garis Pink'),
('PRD004','Celana Kotak'),
('PRD005','Kemeja Motif Hitam'),
('PRD006','Rok Semi Batik'),
('PRD007','Kemeja Kotak'),
('PRD008','Atasan Kotak Pink'),
('PRD009','Celana Aladin'),
('PRD010','Kemeja Lurik Cream Hijau'),
('PRD011','Atasan Polkadot Cream'),
('PRD012','Kemeja Sailor Kotak'),
('PRD013','Kemeja Sailor Polos'),
('PRD014','Rok Kaktus'),
('PRD015','Rok Polos'),
('PRD016','Rok Motif Hitam'),
('PRD017','Vest Pink Putih'),
('PRD018','Atasan Kembang Hijau Kuning Pink'),
('PRD019','Vest Garis Abu Putih'),
('PRD020','Kemeja Vest Putih'),
('PRD021','Celana Coklat Susu'),
('PRD022','Vest Kotak Hitam Putih'),
('PRD023','Atasan Leopard Pink'),
('PRD024','Kemeja Vest Hitam'),
('PRD025','Atasan Lurik Dongker Pink Biru'),
('PRD026','Outer Abu'),
('PRD027','Outer Peach'),
('PRD028','Outer Tosca'),
('PRD029','Atasan Motif Hijau'),
('PRD030','Atasan Gradasi Pink'),
('PRD031','Kemeja Kotak High Twist Prada'),
('PRD032','Celana Garis'),
('PRD033','Sweater Tweet Kotak'),
('PRD034','Celana Cutbray')

)

SELECT COUNT(*) AS exact_product_mappings_expected_34 FROM expected_products e JOIN "Product" p ON p."sourceProductId"=e.product_id AND p."name"=e.product_name;

WITH expected_variants(source_id, product_id, source_product_name, sku) AS (VALUES

('P001','PRD001','Atasan Polos Cream','HAL-P001'),
('P002','PRD002','Rok Motif Cream','HAL-P002'),
('P003','PRD003','Atasan Garis Pink','HAL-P003'),
('P004','PRD004','Celana Kotak Dominan Putih','HAL-P004'),
('P005','PRD004','Celana Kotak Hitam Putih','HAL-P005'),
('P011','PRD004','Celana Kotak Hitam Coklat','HAL-P011'),
('P006','PRD005','Kemeja Motif Hitam','HAL-P006'),
('P007','PRD006','Rok Semi Batik','HAL-P007'),
('P008','PRD007','Kemeja Kotak Cream','HAL-P008'),
('P047','PRD007','Kemeja Kotak Hijau Pink','HAL-P047'),
('P048','PRD007','Kemeja Kotak Hijau Cream','HAL-P048'),
('P049','PRD007','Kemeja Kotak Cream Coklat','HAL-P049'),
('P050','PRD007','Kemeja Kotak Peach','HAL-P050'),
('P009','PRD008','Atasan Kotak Pink','HAL-P009'),
('P010','PRD009','Celana Aladin','HAL-P010'),
('P012','PRD010','Kemeja Lurik Cream Hijau','HAL-P012'),
('P013','PRD011','Atasan Polkadot Cream','HAL-P013'),
('P014','PRD012','Kemeja Sailor Kotak Orange','HAL-P014'),
('P027','PRD012','Kemeja Sailor Kotak Coklat Terang','HAL-P027'),
('P028','PRD012','Kemeja Sailor Kotak Pink Soft','HAL-P028'),
('P029','PRD012','Kemeja Sailor Kotak Biru','HAL-P029'),
('P055','PRD012','Kemeja Sailor Kotak Peach Maroon','HAL-P055'),
('P056','PRD012','Kemeja Sailor Kotak Cream Coklat','HAL-P056'),
('P057','PRD012','Kemeja Sailor Kotak Biru Pink','HAL-P057'),
('P058','PRD012','Kemeja Sailor Kotak Peach','HAL-P058'),
('P059','PRD012','Kemeja Sailor Kotak Hijau Pink','HAL-P059'),
('P060','PRD012','Kemeja Sailor Kotak Pink Hijau','HAL-P060'),
('P061','PRD012','Kemeja Sailor Kotak Ungu','HAL-P061'),
('P015','PRD013','Kemeja Sailor Coklat','HAL-P015'),
('P016','PRD013','Kemeja Sailor Cream','HAL-P016'),
('P017','PRD013','Kemeja Sailor Pink Terang','HAL-P017'),
('P063','PRD013','Kemeja Sailor Pink New','HAL-P063'),
('P018','PRD014','Rok Kaktus','HAL-P018'),
('P019','PRD015','Rok Polos Biru','HAL-P019'),
('P020','PRD015','Rok Polos Pink','HAL-P020'),
('P021','PRD015','Rok Polos Coklat','HAL-P021'),
('P023','PRD015','Rok Polos Peach','HAL-P023'),
('P024','PRD015','Rok Polos Mint','HAL-P024'),
('P025','PRD015','Rok Polos Mocca','HAL-P025'),
('P026','PRD015','Rok Polos Cinnamon','HAL-P026'),
('P022','PRD016','Rok Motif Hitam','HAL-P022'),
('P030','PRD017','Vest Pink Putih','HAL-P030'),
('P031','PRD018','Atasan Kembang Hijau Kuning Pink','HAL-P031'),
('P032','PRD019','Vest Garis Abu Putih','HAL-P032'),
('P033','PRD020','Kemeja Vest Putih','HAL-P033'),
('P034','PRD021','Celana Coklat Susu','HAL-P034'),
('P035','PRD022','Vest Kotak Hitam Putih','HAL-P035'),
('P036','PRD023','Atasan Leopard Pink','HAL-P036'),
('P037','PRD024','Kemeja Vest Hitam','HAL-P037'),
('P038','PRD025','Atasan Lurik Dongker Pink Biru','HAL-P038'),
('P039','PRD026','Outer Abu','HAL-P039'),
('P040','PRD027','Outer Peach','HAL-P040'),
('P041','PRD028','Outer Tosca','HAL-P041'),
('P042','PRD029','Atasan Motif Hijau','HAL-P042'),
('P043','PRD030','Atasan Gradasi Pink','HAL-P043'),
('P044','PRD031','Kemeja Kotak Pink','HAL-P044'),
('P045','PRD031','Kemeja Kotak Biru Pink','HAL-P045'),
('P046','PRD031','Kemeja Kotak Abu Pink','HAL-P046'),
('P051','PRD032','Celana Garis Putih Hitam','HAL-P051'),
('P052','PRD032','Celana Garis Biru Putih','HAL-P052'),
('P053','PRD032','Celana Garis Coklat Hitam','HAL-P053'),
('P054','PRD033','Sweater Tweet Kotak','HAL-P054'),
('P062','PRD034','Celana Cutbray','HAL-P062')

)

SELECT COUNT(*) AS exact_variant_mappings_expected_63 FROM expected_variants e JOIN "ProductVariant" v ON v."sourceId"=e.source_id AND v."sourceProductName"=e.source_product_name AND v."sku"=e.sku JOIN "Product" p ON p."id"=v."productId" AND p."sourceProductId"=e.product_id;

SELECT "sourceProductId",COUNT(*) FROM "Product" WHERE "sourceProductId" IS NOT NULL GROUP BY "sourceProductId" HAVING COUNT(*)>1;

SELECT "sourceId",COUNT(*) FROM "ProductVariant" WHERE "sourceId" IS NOT NULL GROUP BY "sourceId" HAVING COUNT(*)>1;

SELECT COUNT(*) AS stock_movements_expected_9 FROM "StockMovement";

SELECT COUNT(*) AS archived_products_expected_4 FROM "Product" WHERE "status"='ARCHIVED';

SELECT COUNT(*) AS inactive_unmapped_variants_expected_10 FROM "ProductVariant" WHERE "isActive"=FALSE AND "sourceId" IS NULL;

SELECT "basePrice" AS outer_abu_price_expected_130000 FROM "Product" WHERE "sourceProductId"='PRD026';

SELECT "priceOverride" AS p039_override_expected_null FROM "ProductVariant" WHERE "sourceId"='P039';