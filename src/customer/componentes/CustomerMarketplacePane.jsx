import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import IsolatedMemoryRouter from './IsolatedMemoryRouter.jsx'
import BuyerMarketplaceStage from '../../layouts/BuyerMarketplaceStage.jsx'
import { resolveBuyerEntryPath } from '../../buyer/utils/buyerLocation.js'
import { isReservedStoreSlug } from '../../seller/utils/storeSlug.js'

function MarketplaceBridge({ onOpenStore, onLeave }) {
  const location = useLocation()
  const navigate = useNavigate()
  const lastMarket = useRef(resolveBuyerEntryPath())

  useEffect(() => {
    const path = location.pathname
    const full = `${path}${location.search}${location.hash}`
    if (path === '/comprar/provincia' || path === '/comprar/municipio') return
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

  return <BuyerMarketplaceStage rooted />
}

export default function CustomerMarketplacePane({ onOpenStore, onLeave }) {
  return (
    <IsolatedMemoryRouter initialEntries={[resolveBuyerEntryPath()]}>
      <MarketplaceBridge onOpenStore={onOpenStore} onLeave={onLeave} />
    </IsolatedMemoryRouter>
  )
}
