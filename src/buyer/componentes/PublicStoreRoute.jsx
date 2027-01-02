import { useEffect, useState } from 'react'
import { getAdditionalMunicipalities } from '../utils/buyerLocation.js'
import { Navigate, useLocation, useParams } from 'react-router-dom'
import BuyerMarketplaceNav from './BuyerMarketplaceNav.jsx'
import BuyerShell from './BuyerShell.jsx'
import LoadingState from '../../shared/componentes/LoadingState.jsx'
import { fetchMarketplaceStoreCatalog } from '../../products/api.js'
import { BuyerMarketplaceProviders, useBuyerDisplayCurrency } from '../context/context.js'
import { resolveMarketplaceCategory } from '../utils/marketplaceCategory.js'
import { isReservedStoreSlug } from '../../seller/utils/storeSlug.js'
import BuyerStoreCategoryPage from '../pages/BuyerStoreCategoryPage'
import BuyerStoreContentPage from '../pages/BuyerStoreContentPage'
import BuyerStorePage from '../pages/BuyerStorePage'
import BuyerStoreProductPage from '../pages/BuyerStoreProductPage.jsx'
import { isStorePageSlug } from '../../seller/utils/storePages.js'
import { storePublicPath } from '../../seller/utils/storeSlug.js'
import { usePublicStoreLocation } from '../pages/usePublicStoreLocation'

export default function PublicStoreRoute() {
  const { storeSlug } = useParams()

  if (isReservedStoreSlug(storeSlug)) {
    return <Navigate to="/" replace />
  }

  return (
    <BuyerMarketplaceProviders>
      <PublicStoreRouteContent />
    </BuyerMarketplaceProviders>
  )
}

function PublicStoreRouteContent() {
  const { storeSlug, gestorUsername, categorySlug, productId } = useParams()

  if (productId) {
    return <BuyerStoreProductPage />
  }

  if (categorySlug) {
    return <BuyerStoreCategoryPage categorySlug={categorySlug} gestorUsername={gestorUsername} />
  }

  if (gestorUsername === 'producto') {
    return <Navigate to={storePublicPath(storeSlug)} replace />
  }

  if (gestorUsername && isStorePageSlug(gestorUsername)) {
    return <BuyerStoreContentPage pageSlug={gestorUsername} />
  }

  if (gestorUsername) {
    return <StoreSecondSegment storeSlug={storeSlug} segment={gestorUsername} />
  }

  return <BuyerStorePage />
}

function StoreSecondSegment({ storeSlug, segment }) {
  const navigation = useLocation()
  const hinted = navigation.state
  const { feedCurrencies } = useBuyerDisplayCurrency()
  const { location, resolvingLocation, locationError } = usePublicStoreLocation(storeSlug)
  const additionalMunicipalityIds = location?.province?.id
    ? getAdditionalMunicipalities(location.province.id)
    : []
  const additionalMunicipalityKey = additionalMunicipalityIds.join(',')
  const [kind, setKind] = useState(() => {
    if (hinted?.categoryId || hinted?.kind === 'category') return 'category'
    if (hinted?.kind === 'gestor') return 'gestor'
    return 'pending'
  })

  useEffect(() => {
    if (hinted?.categoryId || hinted?.kind === 'category') {
      setKind('category')
      return
    }
    if (hinted?.kind === 'gestor') {
      setKind('gestor')
      return
    }
    setKind('pending')
  }, [hinted?.categoryId, hinted?.kind, segment])

  useEffect(() => {
    if (kind !== 'pending' || !location) return undefined

    let cancelled = false
    fetchMarketplaceStoreCatalog({
      storeSlug,
      provinceId: location.province.id,
      municipalityId: location.municipality.id,
      additionalMunicipalityIds,
      currency: feedCurrencies,
      limitPerCategory: 1,
    })
      .then((data) => {
        if (cancelled) return
        const sections = (data?.sections ?? []).map((section) => ({
          id: section.category_id,
          name: section.category_name,
        }))
        setKind(resolveMarketplaceCategory(sections, segment) ? 'category' : 'gestor')
      })
      .catch(() => {
        if (!cancelled) setKind('gestor')
      })

    return () => {
      cancelled = true
    }
  }, [additionalMunicipalityKey, feedCurrencies, kind, location, segment, storeSlug])

  if (kind === 'category') {
    return <BuyerStoreCategoryPage categorySlug={segment} />
  }

  if (resolvingLocation || kind === 'pending') {
    return (
      <>
        <BuyerShell backTo="/comprar" backLabel="">
          <LoadingState message="Cargando tienda…" className="lg:items-start lg:text-left" />
        </BuyerShell>
        <BuyerMarketplaceNav catalogCategories={[]} catalogCategoriesLoading storeSlug={storeSlug} />
      </>
    )
  }

  if (!location || locationError) {
    return <Navigate to="/comprar" replace />
  }

  return <BuyerStorePage />
}
