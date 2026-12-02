import { useRef, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import BuyerBusinessesPage from '../buyer/pages/BuyerBusinessesPage.jsx'
import BuyerCategoryPage from '../buyer/pages/BuyerCategoryPage.jsx'
import BuyerHome from '../buyer/pages/BuyerHome.jsx'
import BuyerSelectMunicipality from '../buyer/pages/BuyerSelectMunicipality.jsx'
import BuyerSelectProvince from '../buyer/pages/BuyerSelectProvince.jsx'
import RedirectLegacyStoreRoute from '../buyer/componentes/RedirectLegacyStoreRoute.jsx'
import { BUYER_BUSINESSES_SECTION_ENABLED } from '../buyer/utils/constants.js'
import { hasCompleteBuyerLocation } from '../buyer/utils/buyerLocation.js'
import BuyerMarketplaceLayout from './BuyerMarketplaceLayout.jsx'

const PICKER_PATHS = new Set(['/comprar/provincia', '/comprar/municipio'])

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export default function BuyerMarketplaceStage({ rooted = false }) {
  const live = useLocation()
  const picker = PICKER_PATHS.has(live.pathname)
  const feedRef = useRef(picker && hasCompleteBuyerLocation()
    ? { pathname: '/comprar', search: '', hash: '', state: null, key: 'feed' }
    : null)
  if (!picker) feedRef.current = live

  const [shownPath, setShownPath] = useState(picker ? live.pathname : '')
  const [leaving, setLeaving] = useState(false)

  if (picker) {
    if (shownPath !== live.pathname || leaving) {
      setShownPath(live.pathname)
      setLeaving(false)
    }
  } else if (shownPath && !leaving) {
    if (prefersReducedMotion()) setShownPath('')
    else setLeaving(true)
  }

  function finishLeave(event) {
    if (event.target !== event.currentTarget) return
    if (event.animationName !== 'seller-offcanvas-out') return
    if (PICKER_PATHS.has(live.pathname)) return
    setShownPath('')
    setLeaving(false)
  }

  const showFeed = Boolean(feedRef.current) && hasCompleteBuyerLocation()
  const feedLocation = picker || leaving ? feedRef.current : null
  const sheetLocation = shownPath
    ? { pathname: shownPath, search: '', hash: '', state: null, key: 'location-sheet' }
    : null
  const businesses = BUYER_BUSINESSES_SECTION_ENABLED ? <BuyerBusinessesPage /> : <Navigate to="/comprar" replace />

  return (
    <>
      {showFeed ? (
        <Routes location={feedLocation || undefined}>
          <Route path={rooted ? 'comprar/tienda/:storeSlug' : 'tienda/:storeSlug'} element={<RedirectLegacyStoreRoute />} />
          <Route path={rooted ? 'comprar' : undefined} element={<BuyerMarketplaceLayout />}>
            <Route index element={<BuyerHome />} />
            <Route path="negocios" element={businesses} />
            <Route path=":categorySlug" element={<BuyerCategoryPage />} />
          </Route>
        </Routes>
      ) : null}
      {sheetLocation ? (
        <div
          role="dialog"
          aria-modal={leaving ? undefined : true}
          aria-hidden={leaving || undefined}
          aria-label={shownPath.endsWith('/municipio') ? 'Tu municipio' : '¿Dónde estás?'}
          onAnimationEnd={finishLeave}
          className={`fixed inset-0 z-20 flex flex-col overflow-hidden bg-brand-white shadow-[-16px_0_40px_rgba(89,128,44,0.14)] ${
            leaving
              ? 'pointer-events-none motion-safe:animate-seller-offcanvas-out'
              : 'motion-safe:animate-seller-offcanvas-in'
          }`}
        >
          <div className="min-h-0 flex-1">
            <Routes location={sheetLocation}>
              <Route path={rooted ? 'comprar/provincia' : 'provincia'} element={<BuyerSelectProvince />} />
              <Route path={rooted ? 'comprar/municipio' : 'municipio'} element={<BuyerSelectMunicipality />} />
            </Routes>
          </div>
        </div>
      ) : null}
    </>
  )
}
