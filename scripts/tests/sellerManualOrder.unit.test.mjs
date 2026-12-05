import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  buildManualOrderPayload,
  createManualOrderLineItem,
  flattenCatalogProducts,
  getProductSearchStatus,
  inferManualOrderPaymentCurrency,
  searchManualOrderProductList,
  searchManualOrderProductsInCatalog,
  validateManualOrderDraft,
} from '../../src/seller/utils/sellerManualOrder.js'

const catalog = {
  categories: [
    {
      name: 'Despensa',
      products: [
        {
          id: 'p1',
          name: 'Arroz',
          base_price: 100,
          base_currency: 'CUP',
          is_available: true,
          view_only: false,
          stock_quantity: 4,
        },
        {
          id: 'p2',
          name: 'Frijoles',
          base_price: 80,
          base_currency: 'CUP',
          is_available: false,
          view_only: false,
        },
      ],
    },
  ],
}

test('flattenCatalogProducts omite productos no disponibles', () => {
  const products = flattenCatalogProducts(catalog)
  assert.equal(products.length, 1)
  assert.equal(products[0].id, 'p1')
})

test('searchManualOrderProductsInCatalog busca por nombre y categoría sin excluir productos del catálogo', () => {
  const result = searchManualOrderProductsInCatalog(catalog, 'despensa')
  assert.equal(result.has_ordered_products, true)
  assert.equal(result.total, 2)
  assert.deepEqual(result.products.map((product) => product.name), ['Arroz', 'Frijoles'])
  assert.equal(result.products[0].category_name, 'Despensa')
})

test('searchManualOrderProductsInCatalog distingue catálogo local no cargado de catálogo vacío', () => {
  assert.equal(searchManualOrderProductsInCatalog(null), null)
  assert.deepEqual(searchManualOrderProductsInCatalog({ categories: [], total_products: 0 }), {
    products: [],
    total: 0,
    has_ordered_products: false,
  })
})

test('searchManualOrderProductList busca productos de la respuesta guardada sin depender del endpoint', () => {
  const result = searchManualOrderProductList([
    { id: 'p1', name: 'Arroz', category_name: 'Despensa' },
    { id: 'p2', name: 'Aceite', category_name: 'Cocina' },
  ], 'despensa', true)

  assert.equal(result.total, 1)
  assert.equal(result.products[0].id, 'p1')
  assert.equal(result.has_ordered_products, true)
})

test('buildManualOrderPayload replica estructura de pedido normal', () => {
  const lineItem = createManualOrderLineItem(
    { id: 'p1', name: 'Arroz', base_price: 100, base_currency: 'CUP' },
    2,
  )
  const payload = buildManualOrderPayload({
    lineItems: [lineItem],
    paymentCurrency: 'CUP',
  })

  assert.deepEqual(payload, {
    items: [
      {
        product_id: 'p1',
        name: 'Arroz',
        quantity: 2,
        unit_price: 100,
        currency: 'CUP',
      },
    ],
  })
  assert.equal(payload.sold_at, undefined)
})

test('buildManualOrderPayload incluye la fecha de venta solo si se indica', () => {
  const lineItem = createManualOrderLineItem(
    { id: 'p1', name: 'Arroz', base_price: 100, base_currency: 'CUP' },
    1,
  )
  const payload = buildManualOrderPayload({
    lineItems: [lineItem],
    soldAt: '2026-11-01',
  })
  assert.equal(payload.sold_at, '2026-11-01')
})

test('validateManualOrderDraft detecta stock insuficiente', () => {
  const lineItem = {
    ...createManualOrderLineItem(
      { id: 'p1', name: 'Arroz', base_price: 100, base_currency: 'CUP', stock_quantity: 2 },
      1,
    ),
    quantity: 3,
  }
  const message = validateManualOrderDraft([lineItem], { p1: { stock_quantity: 2 } })
  assert.match(message, /stock insuficiente/i)
})

test('inferManualOrderPaymentCurrency infiere moneda única', () => {
  const lineItems = [
    createManualOrderLineItem({ id: 'p1', name: 'Arroz', base_price: 100, base_currency: 'USD' }),
  ]
  assert.equal(inferManualOrderPaymentCurrency(lineItems), 'USD')
})

test('getProductSearchStatus distingue catálogo vacío, vista previa y sin coincidencias', () => {
  const none = getProductSearchStatus({ hasOrderedProducts: false, total: 0, shown: 0 })
  assert.equal(none.type, 'empty-catalog')
  assert.equal(none.message, '')

  const preview = getProductSearchStatus({
    hasOrderedProducts: true,
    total: 20,
    shown: 12,
  })
  assert.equal(preview.type, 'preview')
  assert.match(preview.message, /Busca por nombre/)

  const missing = getProductSearchStatus({
    query: 'arroz',
    hasOrderedProducts: true,
    total: 0,
    shown: 0,
  })
  assert.equal(missing.type, 'no-results')
  assert.match(missing.message, /No encontramos productos/)
})
