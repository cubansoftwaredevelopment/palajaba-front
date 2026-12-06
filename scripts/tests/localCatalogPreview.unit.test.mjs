import assert from 'node:assert/strict'
import { test } from 'node:test'

import { buildLocalCatalogPreview } from '../../src/products/utils/localCatalogPreview.js'

test('la vista previa offline forma secciones desde el catálogo local', () => {
  const preview = buildLocalCatalogPreview({
    catalog_theme: 'classic',
    catalog_palette: { background: { hex: '#ffffff', opacity: 100 } },
    categories: [
      {
        id: 'c1',
        name: 'Panadería',
        products: [
          { id: 'p1', name: 'Pan', base_price: 25, is_available: true },
          { id: 'p2', name: 'Agotado', base_price: 0, is_available: false },
          { id: 'p3', name: 'Solo lectura', base_price: 40, is_available: false, view_only: true },
          { id: 'p4', name: 'Otra zona', sales_areas: [{ province_id: 'p', municipality_id: 'other' }] },
        ],
      },
      { id: 'c2', name: 'Vacía', products: [] },
    ],
  }, {
    id: 'seller-1',
    store_name: 'La Panadería',
    profile_photo_url: '/logo.png',
    catalog_theme: 'modern',
    catalog_palette: null,
    business_area: { province_id: 'p', municipality_id: 'm' },
  }, 'la-panaderia')

  assert.equal(preview.store.store_slug, 'la-panaderia')
  assert.equal(preview.store.store_name, 'La Panadería')
  assert.equal(preview.catalog_theme, 'modern')
  assert.deepEqual(preview.sections.map((section) => section.category_id), ['c1'])
  assert.deepEqual(preview.sections[0].products.map((product) => product.id), ['p1', 'p2', 'p3'])
  assert.equal(preview.sections[0].products[0].store.store_slug, 'la-panaderia')
  assert.equal(preview.total_products, 3)
})

test('sin catálogo, nombre o slug local no se inventa una vista previa', () => {
  assert.equal(buildLocalCatalogPreview(null, { store_name: 'Tienda' }, 'tienda'), null)
  assert.equal(buildLocalCatalogPreview({ categories: [] }, {}, 'tienda'), null)
  assert.equal(buildLocalCatalogPreview({ categories: [] }, { store_name: 'Tienda' }, ''), null)
})
