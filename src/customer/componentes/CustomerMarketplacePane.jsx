import { useEffect, useRef } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import IsolatedMemoryRouter from './IsolatedMemoryRouter.jsx'
import BuyerHome from '../../buyer/pages/BuyerHome.jsx'
import BuyerCategoryPage from '../../buyer/pages/BuyerCategoryPage.jsx'
import BuyerBusinessesPage from '../../buyer/pages/BuyerBusinessesPage.jsx'
import BuyerSelectMunicipality from '../../buyer/pages/BuyerSelectMunicipality.jsx'
import BuyerSelectProvince from '../../buyer/pages/BuyerSelectProvince.jsx'
import RedirectLegacyStoreRoute from '../../buyer/componentes/RedirectLegacyStoreRoute.jsx'
import BuyerMarketplaceLayout from '../../layouts/BuyerMarketplaceLayout.jsx'
import { BUYER_BUSINESSES_SECTION_ENABLED } from '../../buyer/utils/constants.js'
import { resolveBuyerEntryPath } from '../../buyer/utils/buyerLocation.js'
import { isReservedStoreSlug } from '../../seller/utils/storeSlug.js'

function MarketplaceBridge({ onOpenStore, onLeave }) {
  const location = useLocation()
  const navigate = useNavigate()
  const lastMarket = useRef(resolveBuyerEntryPath())

  useEffect(() => {
    const path = location.pathname
    const full = `${path}${location.search}${location.hash}`
    if (path === '/comprar' || path.startsWith('/comprar/')) {
      lastMarket.current = full
      return
    }
    const slug = decodeURIComponent(path.split('/').filter(Boolean)[0] || '')
    if (!slug || isReservedStoreSlug(slug)) {
      if (slug && slug !== 'comprar') onLeave(full)
      if (slug && slug !== 'comprar') navigate(lastMarket.current, { replace: true })
      return
    }
    onOpenStore(full)
    navigate(lastMarket.current, { replace: true })
  }, [location.hash, location.pathname, location.search, navigate, onLeave, onOpenStore])

  return (
    <Routes>
      <Route path="comprar/provincia" element={<BuyerSelectProvince />} />
      <Route path="comprar/municipio" element={<BuyerSelectMunicipality />} />
      <Route path="comprar/tienda/:storeSlug" element={<RedirectLegacyStoreRoute />} />
      <Route path="comprar" element={<BuyerMarketplaceLayout />}>
        <Route index element={<BuyerHome />} />
        <Route
          path="negocios"
          element={BUYER_BUSINESSES_SECTION_ENABLED ? <BuyerBusinessesPage /> : <Navigate to="/comprar" replace />}
        />
        <Route path=":categorySlug" element={<BuyerCategoryPage />} />
      </Route>
    </Routes>
  )
}

export default function CustomerMarketplacePane({ onOpenStore, onLeave }) {
  return (
    <IsolatedMemoryRouter initialEntries={[resolveBuyerEntryPath()]}>
      <MarketplaceBridge onOpenStore={onOpenStore} onLeave={onLeave} />
    </IsolatedMemoryRouter>
  )
}
