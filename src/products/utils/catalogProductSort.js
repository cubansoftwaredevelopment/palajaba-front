import { sortProductsForPreview } from '../context/context.js'

export function sortCategoryAlphabetically(category) {
  return {
    ...category,
    product_sort_mode: 'alphabetical',
    products: sortProductsForPreview(category.products || [], 'alphabetical'),
  }
}
