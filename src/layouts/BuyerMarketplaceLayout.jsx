import { useEffect } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import {
  applySharedZoneFromSearch,
  hasCompleteBuyerLocation,
} from '../buyer/utils/buyerLocation.js'
import { stashSharedJabaFromSearch } from '../buyer/utils/sharedJabaIntent.js'
import SharedJabaEntry from '../buyer/componentes/SharedJabaEntry.jsx'
import { BuyerMarketplaceProviders } from '../buyer/context/context.js'

const LAST_MARKETPLACE_LOCATION_KEY = 'pala_jaba_last_marketplace_location'

export default function BuyerMarketplaceLayout() {
  const location = useLocation()
  const preview = new URLSearchParams(location.search).get('vista') === 'preview'

  useEffect(() => {
    if (preview || !hasCompleteBuyerLocation()) return undefined
    if (new URLSearchParams(location.search).has('jaba')) return undefined
    if (location.pathname === '/comprar/provincia' || location.pathname === '/comprar/municipio') return undefined
    try {
      window.localStorage.setItem(
        LAST_MARKETPLACE_LOCATION_KEY,
        `${location.pathname}${location.search}${location.hash}`,
      )
    } catch {
      // Si el almacenamiento está deshabilitado, la vuelta usa /comprar.
    }
    return undefined
  }, [location.hash, location.pathname, location.search, preview])

  if (!preview && stashSharedJabaFromSearch(location.search)) {
    return <Navigate to="/comprar" replace />
  }

  if (!preview) {
    applySharedZoneFromSearch(location.search)
    if (!hasCompleteBuyerLocation() && location.pathname !== '/comprar') {
      return <Navigate to="/comprar" replace />
    }
  }

  return (
    <BuyerMarketplaceProviders>
      {preview ? null : <SharedJabaEntry />}
      <Outlet />
    </BuyerMarketplaceProviders>
  )
}
