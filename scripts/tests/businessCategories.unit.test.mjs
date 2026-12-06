import assert from 'node:assert/strict'
import { test } from 'node:test'

import { REQUIRED_BUSINESS_CATEGORIES } from '../../src/products/utils/businessCategories.js'

test('Electrodoméstico está incluida como categoría global requerida', () => {
  assert.ok(REQUIRED_BUSINESS_CATEGORIES.some((category) => (
    category.id === 'electrodomestico' && category.name === 'Electrodoméstico'
  )))
})
