import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import SellerMotionSheet from '../../motion/SellerMotionSheet'
import CreateCatalogProductModal from '../../products/componentes/CreateCatalogProductModal.jsx'
import {
  createCatalogCategory,
  createCatalogProduct,
  fetchSellerCatalog,
  updateCatalogProduct,
} from '../../products/api.js'
import { CATALOG_CATEGORY_SUGGESTIONS } from '../../products/utils/catalog.js'
import { MIN_CATALOG_PRODUCTS } from '../../products/utils/constants.js'
import { sellerHasProductDiscounts } from '../../subscriptions/utils/constants.js'
import { getUserFacingMessage } from '../../shared/utils/userFacingError.js'
import { getSellerToken } from '../utils/sellerAuth.js'
import { requestSellerProductsRefresh, SELLER_PRODUCTS_REFRESH_EVENT } from '../utils/sellerProductsRefresh.js'
import {
  sellerBtnPrimary,
  sellerCharCounter,
  sellerChip,
  sellerHint,
  sellerLabel,
  sellerModalBody,
  sellerModalFooter,
  sellerModalInput,
  sellerModalTitle,
} from './sellerStyles.js'

function catalogProducts(catalog) {
  return (catalog?.categories || []).flatMap((category) => category.products || [])
}

function catalogProductCount(catalog, fallback = 0) {
  const counted = Number(catalog?.total_products)
  if (Number.isFinite(counted)) return counted
  return catalogProducts(catalog).length || fallback
}

export default function MinimumProductsModal({ productCount = 0, profile = null }) {
  const [catalog, setCatalog] = useState(null)
  const [loading, setLoading] = useState(true)
  const [categoryName, setCategoryName] = useState('')
  const [savingCategory, setSavingCategory] = useState(false)
  const [error, setError] = useState('')
  const [categoryStep, setCategoryStep] = useState(false)
  const [productIndex, setProductIndex] = useState(null)

  const loadCatalog = useCallback(async () => {
    try {
      const next = await fetchSellerCatalog(getSellerToken())
      setCatalog(next)
      setError('')
    } catch (err) {
      setError(getUserFacingMessage(err, 'No se pudo cargar el catálogo.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadCatalog()
    function onRefresh() {
      void loadCatalog()
    }
    window.addEventListener(SELLER_PRODUCTS_REFRESH_EVENT, onRefresh)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener(SELLER_PRODUCTS_REFRESH_EVENT, onRefresh)
      document.body.style.overflow = previousOverflow
    }
  }, [loadCatalog])

  const products = catalogProducts(catalog)
  const count = catalogProductCount(catalog, Number(productCount) || 0)
  const remaining = Math.max(0, MIN_CATALOG_PRODUCTS - count)
  const categories = catalog?.categories || []
  const showingCategory = !loading && (categories.length === 0 || categoryStep)
  const viewingIndex = productIndex == null ? Math.min(count, products.length) : productIndex
  const editingProduct = !showingCategory && viewingIndex < products.length ? products[viewingIndex] : null
  const step = showingCategory ? 0 : Math.min(MIN_CATALOG_PRODUCTS, viewingIndex + 1)
  const canGoBack = !loading && !showingCategory

  function goBack() {
    setError('')
    if (showingCategory) return
    if (viewingIndex > 0) {
      setProductIndex(viewingIndex - 1)
      return
    }
    setProductIndex(null)
    setCategoryStep(true)
  }

  function continueToProducts() {
    setError('')
    setCategoryStep(false)
    setProductIndex(null)
  }

  async function handleCreateCategory(event) {
    event.preventDefault()
    const trimmed = categoryName.trim()
    if (trimmed.length < 2) {
      if (categories.length > 0) {
        continueToProducts()
        return
      }
      setError('Escribe un nombre de al menos 2 caracteres.')
      return
    }
    setSavingCategory(true)
    setError('')
    try {
      await createCatalogCategory(getSellerToken(), { name: trimmed })
      setCategoryName('')
      setCategoryStep(false)
      setProductIndex(null)
      requestSellerProductsRefresh()
      await loadCatalog()
    } catch (err) {
      setError(getUserFacingMessage(err, 'No se pudo crear la categoría.'))
    } finally {
      setSavingCategory(false)
    }
  }

  async function handlePersist({ isEditing, productId, formData, unchanged }) {
    if (!unchanged) {
      if (isEditing) await updateCatalogProduct(getSellerToken(), productId, formData)
      else await createCatalogProduct(getSellerToken(), formData)
      requestSellerProductsRefresh()
      await loadCatalog()
    }
    if (isEditing) {
      setProductIndex(viewingIndex + 1)
      return
    }
    setProductIndex(null)
  }

  return createPortal(
    <SellerMotionSheet
      dismissOnBackdrop={false}
      labelledBy="minimum-products-title"
      overlayClassName="fixed inset-0 z-[200] flex items-end justify-center bg-brand-green/20 p-0 backdrop-blur-sm"
      panelClassName="relative flex h-[95dvh] max-h-[95dvh] w-full max-w-md min-h-0 flex-col overflow-hidden rounded-t-[2rem] bg-brand-white shadow-[0_24px_60px_rgba(89,128,44,0.22)] sm:max-w-lg"
    >
      <div className="shrink-0 border-b border-brand-green/8 px-5 pb-4 pt-3">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-brand-green/15" aria-hidden="true" />
        <div className="flex items-start gap-2">
          {canGoBack ? (
            <button
              type="button"
              onClick={goBack}
              aria-label="Atrás"
              className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-brand-green touch-manipulation active:bg-brand-green/8"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" aria-hidden="true">
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </button>
          ) : null}
          <div className="min-w-0 flex-1">
            <p className="text-[0.62rem] font-bold uppercase tracking-[0.06em] text-brand-green">
              {showingCategory ? 'Antes de empezar' : `Paso ${step} de ${MIN_CATALOG_PRODUCTS}`}
            </p>
            <h2 id="minimum-products-title" className={`mt-1 ${sellerModalTitle}`}>
              {showingCategory
                ? (categories.length ? 'Categorías de tu tienda' : 'Crea una categoría')
                : editingProduct
                  ? `Edita el producto ${step}`
                  : `Sube el producto ${step}`}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-brand-carmelita/90">
              {showingCategory
                ? (categories.length
                  ? 'Puedes crear otra categoría o seguir con los productos.'
                  : 'Los productos se organizan en categorías de tu tienda. Después subes los 5 productos.')
                : remaining === 1 && !editingProduct
                  ? 'Este es el último. El modal se queda abierto hasta completar los 5.'
                  : `Faltan ${remaining} para usar el resto de la tienda.`}
            </p>
          </div>
        </div>
        <ol className="mt-3 flex items-center gap-1.5" aria-label={`Productos subidos: ${count} de ${MIN_CATALOG_PRODUCTS}`}>
          {Array.from({ length: MIN_CATALOG_PRODUCTS }, (_, index) => {
            const current = !showingCategory && index === viewingIndex
            const done = index < count && !current
            return (
              <li
                key={index}
                className={`h-2 flex-1 rounded-full ${
                  done ? 'bg-brand-green' : current ? 'bg-brand-yellow' : 'bg-brand-green/12'
                }`}
              />
            )
          })}
        </ol>
      </div>

      {loading ? (
        <div className={`${sellerModalBody} flex items-center justify-center`}>
          <p className={sellerHint}>Cargando el catálogo…</p>
        </div>
      ) : showingCategory ? (
        <form onSubmit={handleCreateCategory} className="flex min-h-0 flex-1 flex-col">
          <div className={sellerModalBody}>
            {categories.length ? (
              <ul className="mb-4 flex flex-wrap gap-1.5">
                {categories.map((category) => (
                  <li key={category.id} className={sellerChip(false)}>
                    {category.name}
                  </li>
                ))}
              </ul>
            ) : null}
            <label htmlFor="minimum-products-category" className={sellerLabel}>
              Nombre de la categoría
            </label>
            <input
              id="minimum-products-category"
              type="text"
              value={categoryName}
              onChange={(event) => {
                setCategoryName(event.target.value)
                setError('')
              }}
              maxLength={60}
              placeholder="Ej.: Ferretería"
              className={`mt-1.5 ${sellerModalInput}`}
              autoComplete="off"
            />
            <p className={`mt-1 ${sellerCharCounter}`}>{categoryName.length}/60</p>
            <p className="mt-3 text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-brand-carmelita/75">
              Ideas rápidas
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {CATALOG_CATEGORY_SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => {
                    setCategoryName(suggestion)
                    setError('')
                  }}
                  className={sellerChip(categoryName === suggestion)}
                >
                  {suggestion}
                </button>
              ))}
            </div>
            {error ? <p className="mt-3 text-sm text-brand-carmelita">{error}</p> : null}
          </div>
          <div className={sellerModalFooter}>
            <button aria-busy={savingCategory || undefined} type="submit" disabled={savingCategory} className={sellerBtnPrimary}>
              {savingCategory ? <ButtonSpinner /> : null}
              {savingCategory
                ? 'Creando…'
                : categories.length && categoryName.trim().length < 2
                  ? 'Seguir con los productos'
                  : 'Crear categoría'}
            </button>
          </div>
        </form>
      ) : (
        <>
          {error ? <p className="px-5 pt-3 text-sm text-brand-carmelita">{error}</p> : null}
          <CreateCatalogProductModal
            key={`onboarding-product-${viewingIndex}-${editingProduct?.id || 'new'}`}
            embedded
            locked
            product={editingProduct}
            localCategories={categories}
            initialLocalCategoryId={editingProduct?.category_id || categories[0]?.id || ''}
            initialGlobalCategoryId={editingProduct?.global_category_id || ''}
            defaultOffersDelivery={Boolean(profile?.offers_delivery)}
            profile={profile}
            allowProductDiscount={sellerHasProductDiscounts(profile)}
            submitLabel={
              editingProduct
                ? 'Guardar y seguir'
                : step === MIN_CATALOG_PRODUCTS
                  ? 'Crear y terminar'
                  : 'Crear y seguir'
            }
            continueWithoutChanges={Boolean(editingProduct)}
            onBack={goBack}
            onClose={() => {}}
            onPersist={handlePersist}
          />
        </>
      )}
    </SellerMotionSheet>,
    document.body,
  )
}
