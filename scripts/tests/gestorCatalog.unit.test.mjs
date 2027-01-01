import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  buildSelectedProductsPayload,
  computeGestorDisplayPrice,
  convertGestorMarginInput,
  countSelectedGestorProducts,
  createGestorProductDrafts,
  formatMarginInput,
  gestorProductsDirty,
  gestorProductSalePrice,
  groupGestorProductsByCategory,
  parseMarginAmount,
  resolveGestorMarginAmount,
  toggleGestorProductSelection,
  updateGestorProductMargin,
  updateGestorProductMarginMode,
  areAllGestorProductsSelected,
  applyMarginToAllGestorProducts,
  setAllGestorProductsSelected,
} from '../../src/gestor/utils/gestorCatalog.js'
import {
  gestorLoginPath,
  gestorPanelPath,
  gestorSetupPath,
} from '../../src/gestor/utils/gestorAuth.js'
import { isReservedStoreSlug } from '../../src/seller/utils/storeSlug.js'

test('computeGestorDisplayPrice suma base + margen', () => {
  assert.equal(computeGestorDisplayPrice(100, 25), 125)
  assert.equal(computeGestorDisplayPrice(10.555, 0.1), 10.66)
})

test('parseMarginAmount acepta coma y rechaza inválidos', () => {
  assert.equal(parseMarginAmount('12,5'), 12.5)
  assert.equal(parseMarginAmount('0'), 0)
  assert.equal(parseMarginAmount(''), null)
  assert.equal(parseMarginAmount('-1'), null)
  assert.equal(parseMarginAmount('1.234'), null)
})

test('createGestorProductDrafts mapea selected y margen', () => {
  const drafts = createGestorProductDrafts([
    {
      product_id: 'p1',
      name: 'Arroz',
      base_price: 100,
      base_currency: 'CUP',
      selected: true,
      margin_amount: 10,
    },
    {
      product_id: 'p2',
      name: 'Aceite',
      base_price: 200,
      base_currency: 'CUP',
      selected: false,
    },
  ])
  assert.equal(drafts[0].marginInput, '10')
  assert.equal(drafts[1].selected, false)
  assert.equal(formatMarginInput(10.5), '10.5')
})

test('toggle y update margen mantienen selección', () => {
  let drafts = createGestorProductDrafts([
    { product_id: 'p1', name: 'A', base_price: 1, selected: false },
  ])
  drafts = toggleGestorProductSelection(drafts, 'p1')
  assert.equal(drafts[0].selected, true)
  assert.equal(drafts[0].marginInput, '0')
  drafts = updateGestorProductMargin(drafts, 'p1', '15')
  assert.equal(drafts[0].marginInput, '15')
})

test('seleccionar todos y margen masivo', () => {
  let drafts = createGestorProductDrafts([
    { product_id: 'p1', name: 'A', base_price: 10, selected: false },
    { product_id: 'p2', name: 'B', base_price: 20, selected: false },
  ])
  assert.equal(areAllGestorProductsSelected(drafts), false)

  drafts = setAllGestorProductsSelected(drafts, true)
  assert.equal(areAllGestorProductsSelected(drafts), true)
  assert.equal(drafts[0].marginInput, '0')

  drafts = applyMarginToAllGestorProducts(drafts, '40')
  assert.equal(drafts.every((d) => d.selected && d.marginInput === '40'), true)

  drafts = setAllGestorProductsSelected(drafts, false)
  assert.equal(areAllGestorProductsSelected(drafts), false)
})

test('buildSelectedProductsPayload arma body PUT', () => {
  const drafts = [
    {
      product_id: 'p1',
      name: 'A',
      selected: true,
      marginInput: '5',
      marginMode: 'fixed',
      base_price: 100,
    },
    {
      product_id: 'p2',
      name: 'B',
      selected: false,
      marginInput: '9',
      marginMode: 'fixed',
      base_price: 200,
    },
  ]
  const result = buildSelectedProductsPayload(drafts)
  assert.equal(result.ok, true)
  assert.deepEqual(result.products, [{
    product_id: 'p1',
    margin_amount: 5,
    margin_mode: 'fixed',
    margin_percent: null,
  }])
})

test('margen porcentual se convierte a monto sobre el precio base', () => {
  assert.equal(resolveGestorMarginAmount(200, '10', 'percent'), 20)
  assert.equal(convertGestorMarginInput(200, '20', 'fixed', 'percent'), '10')
  const drafts = createGestorProductDrafts([
    {
      product_id: 'p1',
      name: 'Arroz',
      base_price: 200,
      selected: true,
      margin_amount: 20,
      margin_mode: 'percent',
      margin_percent: 10,
    },
  ])
  assert.equal(drafts[0].marginInput, '10')
  const payload = buildSelectedProductsPayload(drafts)
  assert.equal(payload.ok, true)
  assert.equal(payload.products[0].margin_amount, 20)
  assert.equal(payload.products[0].margin_mode, 'percent')
  assert.equal(payload.products[0].margin_percent, 10)
})

test('Tu precio usa el precio de tienda con descuento', () => {
  const product = {
    base_price: 100,
    base_currency: 'USD',
    discount_percent: 10,
  }
  assert.equal(gestorProductSalePrice(product), 90)
  assert.equal(resolveGestorMarginAmount(gestorProductSalePrice(product), '10', 'percent'), 9)
  assert.equal(computeGestorDisplayPrice(gestorProductSalePrice(product), 5), 95)
})

test('agrupa productos por categoría local de la tienda', () => {
  const drafts = createGestorProductDrafts([
    {
      product_id: 'p1',
      name: 'Arroz',
      category_id: 'c2',
      category_name: 'Despensa',
      category_sort_order: 1,
    },
    {
      product_id: 'p2',
      name: 'Jugo',
      category_id: 'c1',
      category_name: 'Bebidas',
      category_sort_order: 0,
    },
  ])
  const groups = groupGestorProductsByCategory(drafts)
  assert.deepEqual(groups.map((group) => group.name), ['Bebidas', 'Despensa'])
  assert.equal(groups[0].products[0].name, 'Jugo')
})

test('cambiar modo de margen convierte el valor y marca dirty', () => {
  let drafts = createGestorProductDrafts([
    { product_id: 'p1', name: 'A', base_price: 100, selected: true, margin_amount: 25 },
  ])
  drafts = updateGestorProductMarginMode(drafts, 'p1', 'percent')
  assert.equal(drafts[0].marginMode, 'percent')
  assert.equal(drafts[0].marginInput, '25')
  const saved = { selected_products: [{ product_id: 'p1', margin_amount: 25, margin_mode: 'fixed' }] }
  assert.equal(gestorProductsDirty(saved, drafts), true)
})

test('buildSelectedProductsPayload falla con margen inválido', () => {
  const result = buildSelectedProductsPayload([
    { product_id: 'p1', name: 'A', selected: true, marginInput: 'abc' },
  ])
  assert.equal(result.ok, false)
  assert.match(result.message, /margen/i)
})

test('gestorProductsDirty detecta cambios', () => {
  const saved = {
    selected_products: [{ product_id: 'p1', margin_amount: 5 }],
  }
  const clean = [
    { product_id: 'p1', selected: true, marginInput: '5' },
  ]
  const dirty = [
    { product_id: 'p1', selected: true, marginInput: '8' },
  ]
  assert.equal(gestorProductsDirty(saved, clean), false)
  assert.equal(gestorProductsDirty(saved, dirty), true)
  assert.equal(countSelectedGestorProducts(dirty), 1)
})

test('rutas de gestor y slug reservado g', () => {
  assert.equal(gestorLoginPath('mi-tienda'), '/g/mi-tienda/gestor')
  assert.equal(gestorSetupPath('mi-tienda'), '/g/mi-tienda/gestor/setup')
  assert.equal(gestorPanelPath('mi-tienda'), '/g/mi-tienda/gestor/panel')
  assert.equal(isReservedStoreSlug('g'), true)
})
