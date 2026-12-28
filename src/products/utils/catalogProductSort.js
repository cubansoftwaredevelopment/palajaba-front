import { getCupPerUnit } from '../../shared/utils/exchangeRates.js'
import { sortProductsForPreview as sortProductsForPreviewCore } from '../context/context.js'

export function sortProductsForPreview(products, mode, cupPerUnit = getCupPerUnit()) {
  return sortProductsForPreviewCore(products, mode, cupPerUnit)
}

export function sortCategoryAlphabetically(category) {
  return {
    ...category,
    product_sort_mode: 'alphabetical',
    products: sortProductsForPreview(category.products || [], 'alphabetical'),
  }
}
