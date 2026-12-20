import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mapAiCatalogProducts } from '../src/services/ai-catalog.service.js';

const productId = '11111111-1111-4111-8111-111111111111';
const variantId1 = '22222222-2222-4222-8222-222222222222';
const variantId2 = '33333333-3333-4333-8333-333333333333';

function productRecord(overrides = {}) {
  return {
    id: productId,
    sourceProductId: 'PRD001',
    name: 'Kemeja Sailor',
    category: { id: '44444444-4444-4444-8444-444444444444', name: ' Kemeja ', slug: 'kemeja' },
    model: 'Sailor',
    motif: '   ',
    material: null,
    modelIsDummy: false,
    motifIsDummy: false,
    materialIsDummy: false,
    variants: [
      {
        id: variantId1,
        productId,
        sourceId: 'P016',
        sourceProductName: ' Kemeja Sailor Cream ',
        size: 'All Size',
        color: 'Cream',
        colorIsDummy: false,
        stockQuantity: 3,
      },
      {
        id: variantId2,
        productId,
        sourceId: 'P017',
        sourceProductName: '   ',
        size: 'M',
        color: 'Pink Dummy',
        colorIsDummy: true,
        stockQuantity: 0,
      },
    ],
    ...overrides,
  };
}

describe('mapAiCatalogProducts', () => {
  it('maps each variant with separate internal IDs and retains zero stock', () => {
    const result = mapAiCatalogProducts([productRecord()]);

    assert.equal(result.length, 2);
    assert.equal(result[0].productId, productId);
    assert.equal(result[1].productId, productId);
    assert.equal(result[0].variantId, variantId1);
    assert.equal(result[1].variantId, variantId2);
    assert.notEqual(result[0].variantId, result[1].variantId);
    assert.equal(result[0].variantName, 'Kemeja Sailor Cream');
    assert.equal(result[1].variantName, 'Kemeja Sailor M');
    assert.equal(result[1].stock, 0);
    assert.equal(result[1].color, null);
    assert.equal(result[0].model, 'Sailor');
    assert.equal(result[0].motif, null);
    assert.equal(result[0].material, null);
    assert.equal(result[0].category, 'Kemeja');
    assert.equal('sourceId' in result[0], false);
    assert.equal('sourceProductId' in result[0], false);
  });

  it('returns an empty array for an empty catalog and products with no active variants', () => {
    assert.deepEqual(mapAiCatalogProducts([]), []);
    assert.deepEqual(mapAiCatalogProducts([productRecord({ variants: [] })]), []);
  });

  it('rejects duplicate variant UUIDs, invalid UUIDs, and negative stock', () => {
    const duplicated = productRecord();
    duplicated.variants[1].id = duplicated.variants[0].id;
    assert.throws(() => mapAiCatalogProducts([duplicated]), { statusCode: 500 });

    assert.throws(() => mapAiCatalogProducts([productRecord({ id: 'not-a-uuid' })]), { statusCode: 500 });

    const negativeStock = productRecord();
    negativeStock.variants[0].stockQuantity = -1;
    assert.throws(() => mapAiCatalogProducts([negativeStock]), { statusCode: 500 });
  });

  it('rejects empty required product name and category', () => {
    assert.throws(() => mapAiCatalogProducts([productRecord({ name: '  ' })]), { statusCode: 500 });
    assert.throws(() => mapAiCatalogProducts([productRecord({ category: null })]), { statusCode: 500 });
  });
});

it('nulls attributes marked as dummy and excludes them from fallback names', () => {
  const record = productRecord({
    modelIsDummy: true,
    motif: 'Motif Sementara',
    motifIsDummy: true,
    material: 'Bahan Uji',
    materialIsDummy: true,
    variants: [{
      id: variantId1,
      productId,
      sourceId: null,
      sourceProductName: null,
      size: 'M',
      color: 'Warna Uji',
      colorIsDummy: true,
      stockQuantity: 0,
    }],
  });
  const [item] = mapAiCatalogProducts([record]);

  assert.equal(item.variantName, 'Kemeja Sailor M');
  assert.equal(item.color, null);
  assert.equal(item.model, null);
  assert.equal(item.motif, null);
  assert.equal(item.material, null);
  assert.equal(item.productId, productId);
  assert.equal(item.variantId, variantId1);
});
