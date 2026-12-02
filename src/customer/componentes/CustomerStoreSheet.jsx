import { useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import IsolatedMemoryRouter from './IsolatedMemoryRouter.jsx'
import PublicStoreRoute from '../../buyer/componentes/PublicStoreRoute.jsx'
import { isReservedStoreSlug } from '../../seller/utils/storeSlug.js'

function StoreBridge({ onClose, onLeave }) {
  const location = useLocation()

  useEffect(() => {
    const path = location.pathname
    const full = `${path}${location.search}${location.hash}`
    if (path === '/comprar' || path.startsWith('/comprar/')) {
      onClose()
      return
    }
    const slug = decodeURIComponent(path.split('/').filter(Boolean)[0] || '')
    if (slug && isReservedStoreSlug(slug)) onLeave(full)
  }, [location.hash, location.pathname, location.search, onClose, onLeave])

  return (
    <Routes>
      <Route path=":storeSlug">
        <Route index element={<PublicStoreRoute />} />
        <Route path=":gestorUsername" element={<PublicStoreRoute />} />
        <Route path=":gestorUsername/:categorySlug" element={<PublicStoreRoute />} />
      </Route>
    </Routes>
  )
}

export default function CustomerStoreSheet({ path, leaving = false, onClose, onLeave, onExited }) {
  return (
    <div
      className={`absolute inset-0 z-20 flex flex-col overflow-hidden bg-brand-white shadow-[-16px_0_40px_rgba(89,128,44,0.14)] ${
        leaving
          ? 'pointer-events-none motion-safe:animate-seller-offcanvas-out'
          : 'motion-safe:animate-seller-offcanvas-in'
      }`}
      aria-hidden={leaving || undefined}
      onAnimationEnd={(event) => {
        if (event.target !== event.currentTarget) return
        if (event.animationName !== 'seller-offcanvas-out') return
        onExited?.()
      }}
    >
      <div className="h-full min-h-0 flex-1">
        <IsolatedMemoryRouter key={path} initialEntries={[path]}>
          <StoreBridge onClose={onClose} onLeave={onLeave} />
        </IsolatedMemoryRouter>
      </div>
    </div>
  )
}
