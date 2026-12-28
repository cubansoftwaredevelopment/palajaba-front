import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import CatalogThemeScope from '../../products/componentes/CatalogThemeScope.jsx'
import BuyerStoreServiceFooter from '../componentes/BuyerStoreServiceFooter.jsx'
import BuyerHeaderSearch from '../componentes/BuyerHeaderSearch.jsx'
import { BuyerStoreIdentity } from '../componentes/BuyerStoreHeader.jsx'
import BuyerMarketplaceNav from '../componentes/BuyerMarketplaceNav.jsx'
import BuyerProductCard from '../componentes/BuyerProductCard.jsx'
import BuyerShell from '../componentes/BuyerShell.jsx'
import { BuyerEmbeddedContext } from '../componentes/buyerEmbeddedContext.js'
import {
  buyerCategorySectionTitle,
  buyerHomeSections,
  buyerProductGrid,
  buyerStoreFrameClass,
} from '../componentes/buyerStyles.js'
import LoadingState from '../../shared/componentes/LoadingState.jsx'
import LoadMoreSentinel from '../../shared/componentes/LoadMoreSentinel.jsx'
import StatePanel from '../../shared/componentes/StatePanel.jsx'
import { BuyerDisplayedLocationProvider, BuyerMarketplaceProviders, useBuyerDisplayCurrency } from '../context/context.js'
import { DEAD_MASCOT } from '../../shared/utils/branding.js'
import {
  fetchMarketplaceGestorStoreCatalog,
  fetchMarketplaceGestorStoreCategoryProducts,
  fetchMarketplaceStoreCatalog,
  fetchMarketplaceStoreCategoryProducts,
} from '../../products/api.js'
import { normalizeCatalogTheme } from '../../products/utils/constants.js'
import { resolveMarketplaceCategory } from '../utils/marketplaceCategory.js'
import { getAdditionalMunicipalities } from '../utils/buyerLocation.js'
import { storeGestorPublicPath, storePublicPath } from '../../seller/utils/storeSlug.js'
import { resolveUserFacingError } from '../../shared/utils/userFacingError.js'
import { usePublicStoreLocation } from './usePublicStoreLocation'

const PAGE_SIZE = 20

function hintedStoreCategory(hintedCategory, categorySlug) {
  if (!hintedCategory?.categoryId) return null
  return {
    id: hintedCategory.categoryId,
    name: hintedCategory.categoryName || decodeURIComponent(categorySlug || ''),
  }
}

function catalogCategorySections(data) {
  return (data?.sections ?? []).map((section) => ({
    id: section.category_id,
    name: section.category_name,
  }))
}

function storeCategoryCatalogError(err) {
  return resolveUserFacingError(err, {
    contextTitle: 'No se pudo abrir la categoría',
    fallbackMessage: 'No pudimos cargar esta categoría. Inténtalo de nuevo.',
  })
}

function resetStoreCategoryResolve(hinted, setters) {
  setters.setResolving(true)
  setters.setCategory(hinted)
  setters.setProducts([])
  setters.setHasMore(false)
  setters.setLoadError(null)
  setters.setCatalog(null)
}

function applyResolvedStoreCategory(data, hinted, categorySlug, setters) {
  setters.setCatalog(data)
  setters.setCategory(hinted || resolveMarketplaceCategory(catalogCategorySections(data), categorySlug))
}

function failResolvedStoreCategory(err, hinted, setters) {
  if (hinted) {
    setters.setCategory(hinted)
    return
  }
  setters.setCategory(null)
  setters.setLoadError(storeCategoryCatalogError(err))
}

function storeCategoryProductsError(err) {
  return resolveUserFacingError(err, {
    contextTitle: 'No se pudo cargar la categoría',
    fallbackMessage: 'No pudimos mostrar los productos de esta categoría. Inténtalo de nuevo.',
  })
}

function beginCategoryProductLoad({ append, loadingMoreRef, setLoadingMore, setLoading, setLoadError }) {
  if (append) {
    if (loadingMoreRef.current) return false
    loadingMoreRef.current = true
    setLoadingMore(true)
    return true
  }
  setLoading(true)
  setLoadError(null)
  return true
}

function finishCategoryProductLoad({ append, loadingMoreRef, setLoadingMore, setLoading }) {
  if (append) {
    loadingMoreRef.current = false
    setLoadingMore(false)
    return
  }
  setLoading(false)
}

function mergeCategoryProducts(current, products, append) {
  if (!append) return products ?? []
  const seen = new Set(current.map((item) => item.id))
  return [...current, ...(products ?? []).filter((item) => !seen.has(item.id))]
}

async function fetchStoreCategoryProductsPage({
  isGestorCatalog, storeSlug, gestorUsername, categoryId, location, additionalMunicipalityIds, feedCurrencies, offset,
}) {
  if (isGestorCatalog) {
    return fetchMarketplaceGestorStoreCategoryProducts({
      storeSlug,
      gestorUsername,
      localCategoryId: categoryId,
      provinceId: location.province.id,
      municipalityId: location.municipality.id,
      additionalMunicipalityIds,
      currency: feedCurrencies,
      limit: PAGE_SIZE,
      offset,
    })
  }
  return fetchMarketplaceStoreCategoryProducts({
    storeSlug,
    localCategoryId: categoryId,
    provinceId: location.province.id,
    municipalityId: location.municipality.id,
    additionalMunicipalityIds,
    currency: feedCurrencies,
    limit: PAGE_SIZE,
    offset,
  })
}

function fetchStoreCategoryCatalog({
  isGestorCatalog, storeSlug, gestorUsername, location, additionalMunicipalityIds, feedCurrencies,
}) {
  const loadCatalog = isGestorCatalog
    ? fetchMarketplaceGestorStoreCatalog
    : fetchMarketplaceStoreCatalog
  return loadCatalog({
    storeSlug,
    gestorUsername,
    provinceId: location.province.id,
    municipalityId: location.municipality.id,
    additionalMunicipalityIds,
    currency: feedCurrencies,
    limitPerCategory: 1,
  })
}

export default function BuyerStoreCategoryPage({
  categorySlug: categorySlugProp,
  gestorUsername = null,
}) {
  const { storeSlug } = useParams()
  const { location, resolvingLocation, locationError } = usePublicStoreLocation(storeSlug)

  if (resolvingLocation) {
    return (
      <>
        <BuyerShell backTo="/comprar" backLabel="">
          <LoadingState message="Cargando tienda…" className="lg:items-start lg:text-left" />
        </BuyerShell>
        <BuyerMarketplaceNav
          catalogCategories={[]}
          catalogCategoriesLoading
          storeSlug={storeSlug}
          gestorUsername={gestorUsername}
        />
      </>
    )
  }

  if (!location || locationError) {
    return <Navigate to="/comprar" replace />
  }

  return (
    <BuyerMarketplaceProviders>
      <BuyerStoreCategoryPageContent
        location={location}
        categorySlug={categorySlugProp}
        gestorUsername={gestorUsername}
      />
    </BuyerMarketplaceProviders>
  )
}

function BuyerStoreCategoryPageContent({ location, categorySlug, gestorUsername = null }) {
  const embedded = useContext(BuyerEmbeddedContext)
  const { storeSlug } = useParams()
  const route = useLocation()
  const navigate = useNavigate()
  const hintedCategory = route.state
  const { feedCurrencies } = useBuyerDisplayCurrency()
  const [additionalMunicipalityIds] = useState(() =>
    getAdditionalMunicipalities(location.province.id),
  )
  const loadingMoreRef = useRef(false)
  const isGestorCatalog = Boolean(gestorUsername)

  const [catalog, setCatalog] = useState(null)
  const [category, setCategory] = useState(null)
  const [resolving, setResolving] = useState(true)
  const [products, setProducts] = useState([])
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadError, setLoadError] = useState(null)

  const storeHomePath = isGestorCatalog
    ? storeGestorPublicPath(storeSlug, gestorUsername)
    : storePublicPath(storeSlug)

  useEffect(() => {
    let cancelled = false
    const hinted = hintedStoreCategory(hintedCategory, categorySlug)

    const setters = { setResolving, setCategory, setProducts, setHasMore, setLoadError, setCatalog }
    resetStoreCategoryResolve(hinted, setters)

    fetchStoreCategoryCatalog({
      isGestorCatalog, storeSlug, gestorUsername, location, additionalMunicipalityIds, feedCurrencies,
    })
      .then((data) => {
        if (!cancelled) applyResolvedStoreCategory(data, hinted, categorySlug, setters)
      })
      .catch((err) => {
        if (!cancelled) failResolvedStoreCategory(err, hinted, setters)
      })
      .finally(() => {
        if (!cancelled) setResolving(false)
      })

    return () => {
      cancelled = true
    }
  }, [
    additionalMunicipalityIds,
    categorySlug,
    feedCurrencies,
    gestorUsername,
    hintedCategory?.categoryId,
    hintedCategory?.categoryName,
    isGestorCatalog,
    location.municipality.id,
    location.province.id,
    storeSlug,
  ])

  const loadProducts = useCallback(
    async ({ offset = 0, append = false } = {}) => {
      if (!category?.id) return
      if (!beginCategoryProductLoad({ append, loadingMoreRef, setLoadingMore, setLoading, setLoadError })) return

      try {
        const data = await fetchStoreCategoryProductsPage({
          isGestorCatalog, storeSlug, gestorUsername, categoryId: category.id,
          location, additionalMunicipalityIds, feedCurrencies, offset,
        })
        setProducts((current) => mergeCategoryProducts(current, data.products, append))
        setHasMore(Boolean(data.has_more))
      } catch (err) {
        if (!append) setLoadError(storeCategoryProductsError(err))
      } finally {
        finishCategoryProductLoad({ append, loadingMoreRef, setLoadingMore, setLoading })
      }
    },
    [
      additionalMunicipalityIds,
      category?.id,
      feedCurrencies,
      gestorUsername,
      isGestorCatalog,
      location.municipality.id,
      location.province.id,
      storeSlug,
    ],
  )

  useEffect(() => {
    if (!category?.id) {
      setLoading(false)
      return undefined
    }
    loadProducts({ offset: 0, append: false })
    return undefined
  }, [category?.id, loadProducts])

  const catalogCategories = useMemo(
    () =>
      (catalog?.sections ?? [])
        .filter((section) => (section.total_products ?? section.products?.length ?? 0) > 0)
        .map((section) => ({
          id: section.category_id,
          name: section.category_name,
        })),
    [catalog],
  )
  const catalogTheme = normalizeCatalogTheme(catalog?.catalog_theme)
  const catalogPalette = catalog?.catalog_palette ?? null
  const categoryName = category?.name || decodeURIComponent(categorySlug || '')

  function goBack() {
    if (route.key !== 'default') {
      navigate(-1)
      return
    }
    navigate(storeHomePath)
  }

  return (
    <CatalogThemeScope theme={catalogTheme} palette={catalogPalette} className={buyerStoreFrameClass(embedded)}>
      <BuyerDisplayedLocationProvider location={location}>
        <BuyerShell
          flushBottom
          headerLayout="stack"
          headerStart={
            <BuyerStoreIdentity
              store={catalog?.store}
              onBack={goBack}
              backLabel="Volver"
            />
          }
          headerSearch={
            <BuyerHeaderSearch
              provinceId={location.province.id}
              municipalityId={location.municipality.id}
              additionalMunicipalityIds={additionalMunicipalityIds}
              storeSlug={storeSlug}
              gestorUsername={gestorUsername}
              showGo
            />
          }
        >
          <div className="flex min-h-full flex-1 flex-col">
            <div className={buyerHomeSections}>
              <h1 className={buyerCategorySectionTitle}>{categoryName}</h1>

              {resolving || loading ? (
                <LoadingState message="Cargando productos…" className="lg:items-start lg:text-left" />
              ) : null}

              {!resolving && !category && !loadError ? (
                <StatePanel
                  variant="buyer"
                  title="Categoría no encontrada"
                  message="Esta tienda no tiene esa categoría. Vuelve al catálogo y elige otra."
                />
              ) : null}

              {!resolving && loadError && (!category || !products.length) ? (
                <StatePanel
                  variant="buyer"
                  title={loadError.title}
                  message={loadError.message}
                  serviceError={loadError.isServiceError}
                  onRetry={loadError.canRetry ? () => (category?.id ? loadProducts() : window.location.reload()) : undefined}
                  retrying={loading}
                />
              ) : null}

              {!resolving && category && !loading && !loadError && !products.length ? (
                <div className="flex flex-col items-center px-5 py-8 text-center">
                  <img src={DEAD_MASCOT.src} alt="" className="mb-3 h-36 w-36 object-contain" />
                  <p className="font-display text-lg font-bold text-brand-green">
                    Aún no hay productos en esta categoría
                  </p>
                </div>
              ) : null}

              {!resolving && category && !loading && products.length ? (
                <>
                  <div className={buyerProductGrid}>
                    {products.map((product) => (
                      <BuyerProductCard key={product.id} product={product} />
                    ))}
                  </div>
                  <LoadMoreSentinel
                    active={hasMore && !loading && !resolving}
                    loading={loadingMore}
                    onLoad={() => loadProducts({ offset: products.length, append: true })}
                    resetKey={products.length}
                    message="Cargando más ofertas"
                  />
                </>
              ) : null}
            </div>
            <BuyerStoreServiceFooter
              storeName={catalog?.store?.store_name}
              storeSlug={catalog?.store?.store_slug || storeSlug}
              photoUrl={catalog?.store?.profile_photo_url}
              provinceName={catalog?.business_area?.province_name}
              offersDelivery={catalog?.offers_delivery}
              pages={catalog?.store_pages}
              homeTo={
                gestorUsername
                  ? storeGestorPublicPath(storeSlug, gestorUsername)
                  : storePublicPath(storeSlug)
              }
              clearFab
            />
          </div>
        </BuyerShell>
      </BuyerDisplayedLocationProvider>
      <BuyerMarketplaceNav
        catalogCategories={catalogCategories}
        catalogCategoriesLoading={resolving}
        selectedCatalogCategoryId={category?.id || ''}
        storeSlug={storeSlug}
        gestorUsername={gestorUsername}
        storePhotoUrl={catalog?.store?.profile_photo_url}
        storeName={catalog?.store?.store_name}
        storePhone={catalog?.store?.phone}
        gestorPhone={catalog?.gestor?.phone}
      />
    </CatalogThemeScope>
  )
}
