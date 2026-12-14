import { useEffect, useRef, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import BuyerBusinessesPage from '../buyer/pages/BuyerBusinessesPage.jsx'
import BuyerCategoryPage from '../buyer/pages/BuyerCategoryPage.jsx'
import BuyerHome from '../buyer/pages/BuyerHome.jsx'
import BuyerLocationPanel from '../buyer/componentes/BuyerLocationPanel.jsx'
import RedirectLegacyStoreRoute from '../buyer/componentes/RedirectLegacyStoreRoute.jsx'
import { BUYER_BUSINESSES_SECTION_ENABLED } from '../buyer/utils/constants.js'
import { hasCompleteBuyerLocation } from '../buyer/utils/buyerLocation.js'
import {
  LOCATION_PANEL_DISMISS_EVENT,
  LOCATION_PANEL_EVENT,
  ZONE_CHANGED_EVENT,
  consumeLocationPanelRequest,
  requestLocationPanel,
} from '../buyer/utils/locationPanel.js'
import BuyerMarketplaceLayout from './BuyerMarketplaceLayout.jsx'

function OpenZoneOnMarketplace() {
  const fired = useRef(false)
  useEffect(() => {
    if (fired.current) return undefined
    fired.current = true
    requestLocationPanel()
    return undefined
  }, [])
  return <Navigate to="/comprar" replace />
}

export default function BuyerMarketplaceStage({ rooted = false }) {
  const [zoneEpoch, setZoneEpoch] = useState(0)
  const [panelOpen, setPanelOpen] = useState(false)
  const businesses = BUYER_BUSINESSES_SECTION_ENABLED ? <BuyerBusinessesPage /> : <Navigate to="/comprar" replace />

  useEffect(() => {
    if (!hasCompleteBuyerLocation() || consumeLocationPanelRequest()) setPanelOpen(true)
    function openPanel() {
      consumeLocationPanelRequest()
      setPanelOpen(true)
    }
    function onZone() {
      setZoneEpoch((current) => current + 1)
    }
    function closePanel() {
      setPanelOpen(false)
    }
    window.addEventListener(LOCATION_PANEL_EVENT, openPanel)
    window.addEventListener(LOCATION_PANEL_DISMISS_EVENT, closePanel)
    window.addEventListener(ZONE_CHANGED_EVENT, onZone)
    return () => {
      window.removeEventListener(LOCATION_PANEL_EVENT, openPanel)
      window.removeEventListener(LOCATION_PANEL_DISMISS_EVENT, closePanel)
      window.removeEventListener(ZONE_CHANGED_EVENT, onZone)
    }
  }, [])

  return (
    <>
      <Routes key={zoneEpoch}>
        <Route path={rooted ? 'comprar/tienda/:storeSlug' : 'tienda/:storeSlug'} element={<RedirectLegacyStoreRoute />} />
        <Route path={rooted ? 'comprar/provincia' : 'provincia'} element={<OpenZoneOnMarketplace />} />
        <Route path={rooted ? 'comprar/municipio' : 'municipio'} element={<OpenZoneOnMarketplace />} />
        <Route path={rooted ? 'comprar' : undefined} element={<BuyerMarketplaceLayout />}>
          <Route index element={<BuyerHome />} />
          <Route path="negocios" element={businesses} />
          <Route path=":categorySlug" element={<BuyerCategoryPage />} />
        </Route>
      </Routes>
      <BuyerLocationPanel open={panelOpen} onClose={() => setPanelOpen(false)} />
    </>
  )
}
