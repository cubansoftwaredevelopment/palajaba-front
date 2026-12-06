import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

import { buildQueuedCatalogProduct } from '../../src/products/api.js'
import { mergeBaseCurrencies } from '../../src/shared/utils/baseCurrencies.js'
import { resolveMediaUrl } from '../../src/shared/utils/media.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '../../src')
const source = (path) => readFileSync(join(root, path), 'utf8')

test('el producto offline conserva valores locales y la foto de vista previa', () => {
  const formData = new FormData()
  formData.append('name', 'Producto local')
  formData.append('category_id', 'cat-1')
  formData.append('global_category_id', 'comida')
  formData.append('base_price', '125')
  formData.append('base_currency', 'CUP')
  formData.append('accepted_currencies', '["USD"]')

  const product = buildQueuedCatalogProduct('local-product-1', formData, 'data:image/png;base64,abc')

  assert.equal(product.id, 'local-product-1')
  assert.equal(product.queuedOffline, true)
  assert.equal(product.name, 'Producto local')
  assert.equal(product.category_id, 'cat-1')
  assert.equal(product.image_url, 'data:image/png;base64,abc')
  assert.deepEqual(product.images, [{ id: 'local-image', image_url: 'data:image/png;base64,abc', is_frontal: true }])
  assert.equal(resolveMediaUrl(product.image_url), product.image_url)
})

test('las URLs de imagen locales se muestran sin tratarlas como rutas del servidor', () => {
  const dataUrl = 'data:image/png;base64,abc'
  const objectUrl = 'blob:https://app.local/product-image'

  assert.equal(resolveMediaUrl(dataUrl), dataUrl)
  assert.equal(resolveMediaUrl(objectUrl), objectUrl)
})

test('combina las monedas base recibidas en distintas formas de respuesta API', () => {
  const currencies = mergeBaseCurrencies(
    [{ code: 'CUP', label: 'Peso cubano (CUP)', symbol: '$' }],
    {
      data: {
        products: [{ base_currency: 'USD', accepted_currencies: ['MLC'] }],
        currency_options: ['EUR'],
      },
    },
  )

  assert.deepEqual(currencies.map(({ code }) => code), ['CUP', 'EUR', 'MLC', 'QUSD', 'USD'])
  assert.equal(currencies.find(({ code }) => code === 'CUP').label, 'Peso cubano (CUP)')
})

test('crear producto encola multipart con foto y prepara los catálogos de consulta', () => {
  const productsApi = source('products/api.js')
  const sellerCatalog = source('products/pages/SellerCatalog.jsx')
  const createModal = source('products/componentes/CreateCatalogProductModal.jsx')

  assert.match(productsApi, /body:\s*formData,[\s\S]*?queueOffline:\s*true/)
  assert.match(productsApi, /queueMeta:\s*\{\s*localId/)
  assert.match(productsApi, /warmCatalogProductLookups/)
  assert.match(productsApi, /cachedRead\('\/api\/auth\/me\/catalog\/currencies'\)/)
  assert.match(sellerCatalog, /warmCatalogProductLookups\(token\)/)
  assert.match(sellerCatalog, /guardado localmente y en espera de conexión/)
  assert.match(createModal, /Promise\.allSettled\(\[/)
  assert.doesNotMatch(createModal, /setCurrencies\(\[\]\)/)
  assert.match(source('api/client.js'), /cacheBaseCurrenciesFromPayload\(payload, cacheScope\)/)
  assert.match(source('syncManager/index.js'), /cacheBaseCurrenciesFromPayload\(data, scope\)/)
})

test('la vista previa offline usa el catálogo local y persiste el tema optimista', () => {
  const preview = source('products/pages/SellerCatalogPreview.jsx')
  const productsApi = source('products/api.js')

  assert.match(preview, /if \(isNetworkOffline\(\)\)/)
  assert.match(preview, /ensureSellerCatalogCached/)
  assert.match(preview, /buildLocalCatalogPreview/)
  assert.match(productsApi, /queueOffline:\s*true/)
  assert.match(productsApi, /updateSellerProfileCache\(nextProfile\)/)
  assert.match(productsApi, /catalog_theme:\s*savedTheme/)
})

test('la gráfica financiera se muestra en tienda y se retira de Rutas del mensajero', () => {
  const shopChart = source('SellerStatistics/componentes/SellerRevenueCharts.jsx')
  const courierPanel = source('mensajeros/pages/MensajeroPanel.jsx')

  assert.match(shopChart, /SellerDeliveryFinancialChart chart=\{chart\?\.delivery_chart\}/)
  assert.doesNotMatch(courierPanel, /MensajeroDeliveryChart|delivery_chart/)
})

test('las filas de productos y tiendas usan dos tarjetas y no reservan flechas en móvil', () => {
  const styles = source('buyer/componentes/buyerStyles.js')
  const products = source('buyer/componentes/BuyerCategoryProductRow.jsx')
  const stores = source('buyer/componentes/BuyerCategoryStoreRow.jsx')

  assert.match(styles, /buyerTwoUpRowItem[\s\S]*?w-\[calc\(50%_-_0\.375rem\)\]/)
  assert.match(products, /className=\{buyerTwoUpRowItem\}/)
  assert.match(stores, /className=\{buyerTwoUpRowItem\}/)
  assert.match(products, /lg:pr-12/)
  assert.match(stores, /lg:pr-12/)
})

test('el modal del QR anima el cambio de pantalla y alinea sus acciones en dos columnas', () => {
  const modal = source('products/componentes/ShareCatalogModal.jsx')

  assert.match(modal, /AnimatePresence mode="wait"/)
  assert.match(modal, /motion\.div/)
  assert.match(modal, /grid-cols-2/)
  assert.match(modal, /Descargar QR/)
  assert.match(modal, /Volver/)
})
