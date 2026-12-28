import { guardPlugin, pluginCap } from '../../subscriptions/utils/planPluginGate.js'
import { DISCOUNTS_QUOTA_MESSAGE } from '../../subscriptions/utils/planPlugins.js'
import { selectedProductSalesAreas } from '../../shared/utils/businessArea.js'

export function validateCatalogProductForm(fields) {
  const trimmedName = String(fields.name || '').trim()
  if (trimmedName.length < 2) return 'Escribe un nombre de al menos 2 caracteres.'
  if (!fields.photos?.length) return 'Sube una imagen del producto.'
  if (!fields.localCategoryId) return 'Selecciona una categoría local de tu catálogo.'
  if (!fields.globalCategoryId) return 'Selecciona la categoría global de tu negocio.'
  const parsedPrice = Number.parseFloat(String(fields.basePrice).replace(',', '.'))
  if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) return 'Indica un precio base válido.'
  const salesAreas = selectedProductSalesAreas(fields.profile, fields.selectedZoneKeys)
  if (fields.zoneOptions?.length && !salesAreas.length) return 'Elige al menos una zona de venta.'
  const parsedDiscount = Number.parseInt(String(fields.discountPercent).trim(), 10)
  if (String(fields.discountPercent).trim() && (!Number.isInteger(parsedDiscount) || parsedDiscount < 0 || parsedDiscount >= 100)) {
    return 'El descuento debe ser un porcentaje entre 1 y 99.'
  }
  const alreadyDiscounted = Number(fields.product?.discount_percent) > 0
  if (Number.isInteger(parsedDiscount) && parsedDiscount > 0 && !alreadyDiscounted) {
    if (guardPlugin(fields.profile, 'discounts', fields.navigate) && !fields.allowProductDiscount) return 'plugin'
    const cap = pluginCap(fields.profile, 'discounts')
    const used = (fields.localCategories || []).reduce((sum, category) => (
      sum + (category.products || []).filter((item) => Number(item.discount_percent) > 0).length
    ), 0)
    if (cap != null && used >= cap) return DISCOUNTS_QUOTA_MESSAGE
  }
  const stockValue = String(fields.stockQuantity).trim()
  if (stockValue) {
    const parsedStock = Number(stockValue)
    if (!Number.isInteger(parsedStock) || parsedStock < 0) return 'El stock debe ser un número entero, 0 o más.'
  }
  if ((fields.stockUnit || 'U') !== 'U') {
    const parsedAmount = Number.parseFloat(String(fields.unitAmount).trim().replace(',', '.'))
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) return 'Indica el número de la unidad de medida, por ejemplo 900 ml.'
  }
  return ''
}

function acceptedCurrencyCodes(fields) {
  const supportedCodes = new Set((fields.currencies || []).map((item) => item.code))
  return [...new Set(
    (fields.acceptedCurrencies || [])
      .map((code) => String(code || '').trim().toUpperCase())
      .filter((code) => (
        code
        && code !== 'MLC'
        && code !== 'QUSD'
        && code !== fields.baseCurrency
        && (supportedCodes.size === 0 || supportedCodes.has(code))
      )),
  )]
}

function appendStockFields(formData, fields) {
  const stockValue = String(fields.stockQuantity).trim()
  if (stockValue) formData.append('stock_quantity', String(Number(stockValue)))
  formData.append('stock_unit', fields.stockUnit || 'U')
  if ((fields.stockUnit || 'U') !== 'U') {
    formData.append('unit_amount', String(Number.parseFloat(String(fields.unitAmount).trim().replace(',', '.'))))
  } else {
    formData.append('unit_amount', '')
  }
}

function appendPhotoFields(formData, fields) {
  const photos = fields.photos || []
  const frontalIndex = Math.max(0, photos.findIndex((photo) => photo.isFrontal))
  if (!fields.isEditing) {
    photos.forEach((photo) => formData.append('photos', photo.file))
    formData.append('frontal_index', String(photos.length === 1 ? 0 : frontalIndex))
    return
  }
  if (!fields.photosChanged(photos, fields.product)) return
  const original = fields.sourcePhotos(fields.product)
  const keptIds = new Set(photos.map((photo) => photo.existingId).filter(Boolean))
  const removed = original.filter((photo) => photo.existingId && !keptIds.has(photo.existingId))
  const added = photos.filter((photo) => photo.file)
  added.forEach((photo) => formData.append('photos', photo.file))
  formData.append('remove_image_ids', JSON.stringify(removed.map((photo) => photo.existingId)))
  const frontal = photos[frontalIndex]
  if (frontal?.existingId) formData.append('frontal_image_id', frontal.existingId)
  else formData.append('frontal_new_index', String(Math.max(0, added.indexOf(frontal))))
}

export function buildCatalogProductFormData(fields) {
  const formData = new FormData()
  const parsedPrice = Number.parseFloat(String(fields.basePrice).replace(',', '.'))
  const parsedDiscount = Number.parseInt(String(fields.discountPercent).trim(), 10)
  formData.append('name', String(fields.name || '').trim())
  formData.append('description', String(fields.description || '').trim())
  formData.append('base_price', String(parsedPrice))
  formData.append('discount_percent', Number.isInteger(parsedDiscount) && parsedDiscount > 0 ? String(parsedDiscount) : '')
  formData.append('base_currency', fields.baseCurrency)
  formData.append('accepted_currencies', JSON.stringify(acceptedCurrencyCodes(fields)))
  formData.append('category_id', fields.localCategoryId)
  formData.append('global_category_id', fields.globalCategoryId)
  formData.append('offers_delivery', String(fields.offersDelivery))
  formData.append('sales_areas', JSON.stringify(selectedProductSalesAreas(fields.profile, fields.selectedZoneKeys)))
  formData.append('view_only', String(fields.viewOnly))
  formData.append('is_available', String(fields.isAvailable))
  appendStockFields(formData, fields)
  appendPhotoFields(formData, fields)
  return formData
}
