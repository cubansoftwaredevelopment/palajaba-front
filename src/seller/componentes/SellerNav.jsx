import { SELLER_NAV } from '../utils/sellerNav.js'
import { sellerFocusRing } from './sellerStyles.js'
import NetworkStatusRibbon from '../../syncManager/NetworkStatusRibbon.jsx'

const SELLER_NAV_ICONS = {
  general: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 10v10h14V10" />
    </svg>
  ),
  catalogo: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20" />
    </svg>
  ),
  gestores: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  ),
  pedidos: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
      <path d="M3 6h18M16 10a4 4 0 0 1-8 0" />
    </svg>
  ),
  mensajeros: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
      <path d="M15 18H9" />
      <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
      <circle cx="17" cy="18" r="2" />
      <circle cx="7" cy="18" r="2" />
    </svg>
  ),
  clientes: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20v-1a6.5 6.5 0 0 1 13 0v1M17 5.2a3.5 3.5 0 0 1 0 6.7M18 14.2a5.5 5.5 0 0 1 3.5 5.2v.6" />
    </svg>
  ),
  estadisticas: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <path d="M3 3v18h18" />
      <path d="M7 16V9M12 16V5M17 16v-3" />
    </svg>
  ),
  perfil: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c0-3.3 3.6-6 8-6s8 2.7 8 6" />
    </svg>
  ),
  avisos: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  ),
}

function bottomLinkClass(isActive, isLocked) {
  return `flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 border-0 bg-transparent py-1.5 text-[0.625rem] font-semibold leading-none touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-green/30 sm:text-xs ${sellerFocusRing} ${
    isLocked ? 'text-zinc-400 active:text-zinc-500' : isActive ? 'text-brand-green' : 'text-brand-carmelita/65 active:text-brand-green'
  }`
}

function sideLinkClass(isActive, isLocked) {
  return `flex w-full items-center gap-3 rounded-xl border-0 px-3 py-2.5 text-left text-sm font-semibold transition-colors ${sellerFocusRing} ${
    isLocked
      ? 'bg-transparent text-zinc-400 hover:bg-zinc-100'
      : isActive
      ? 'bg-brand-green text-brand-white'
      : 'bg-transparent text-brand-carmelita/80 hover:bg-brand-green/8 hover:text-brand-green'
  }`
}

function LockMark({ className = '' }) {
  return (
    <span className={`absolute flex h-4 w-4 items-center justify-center rounded-full bg-brand-white text-zinc-500 shadow-sm ${className}`} aria-hidden="true">
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
        <rect x="4" y="10" width="16" height="11" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3" />
      </svg>
    </span>
  )
}

function PendingOrderMark() {
  return <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[0.65rem] font-extrabold leading-none text-white ring-2 ring-brand-white" aria-label="Pedidos que requieren atención" title="Pedidos que requieren atención">!</span>
}

function CountMark({ count, label }) {
  if (!count) return null
  return (
    <span className="absolute -right-1.5 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-carmelita px-1 text-[0.6rem] font-bold leading-none text-white ring-2 ring-brand-white" aria-label={label}>
      {count > 9 ? '9+' : count}
    </span>
  )
}

function NavGlyph({ id, profilePhotoUrl }) {
  if (id === 'perfil' && profilePhotoUrl) {
    return <img src={profilePhotoUrl} alt="" className="h-full w-full object-cover" />
  }
  return SELLER_NAV_ICONS[id]
}

function selectItem(item, lockedIds, onSelect) {
  if (lockedIds?.includes(item.id)) {
    return
  }
  onSelect?.(item.id)
}

export function SellerNavIcon({ id, profilePhotoUrl = '' }) {
  return <NavGlyph id={id} profilePhotoUrl={profilePhotoUrl} />
}

export function SellerBottomNav({
  items = SELLER_NAV,
  activeId = '',
  onSelect,
  pendingOrderCount = 0,
  notificationCount = 0,
  profilePhotoUrl = '',
  lockedIds = [],
  covered = false,
}) {
  return (
    <nav
      className={`fixed bottom-0 left-0 right-0 z-30 w-full max-w-[100dvw] border-t border-brand-green/10 bg-brand-white/95 shadow-[0_-4px_24px_rgba(89,128,44,0.08)] backdrop-blur-md lg:hidden ${covered ? 'invisible' : ''}`}
      style={{ paddingBottom: 'max(0.375rem, var(--safe-bottom))' }}
      aria-label="Secciones de tu tienda"
      inert={covered || undefined}
    >
      <NetworkStatusRibbon />
      <div className="flex w-full items-stretch px-1">
        {items.map((item) => {
          const isActive = item.id === activeId
          const isLocked = lockedIds.includes(item.id)
          const showStorePhoto = item.id === 'perfil' && Boolean(profilePhotoUrl)
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              aria-label={isLocked ? `${item.label}, disponible con un plan superior` : undefined}
              title={isLocked ? 'Disponible con un plan superior' : undefined}
              className={bottomLinkClass(isActive, isLocked)}
              onClick={() => selectItem(item, lockedIds, onSelect)}
            >
              <span
                className={`relative flex h-8 w-8 shrink-0 items-center justify-center sm:h-9 sm:w-9 ${
                  showStorePhoto
                    ? `overflow-hidden rounded-full ${isActive ? 'ring-2 ring-brand-green' : 'ring-1 ring-brand-green/25'}`
                    : `rounded-lg sm:rounded-xl ${isLocked ? 'bg-zinc-100 text-zinc-400' : isActive ? 'bg-brand-green text-brand-white' : 'text-current'}`
                }`}
              >
                <NavGlyph id={item.id} profilePhotoUrl={profilePhotoUrl} />
                {item.id === 'pedidos' && pendingOrderCount > 0 ? <PendingOrderMark /> : null}
                {item.id === 'avisos' ? <CountMark count={notificationCount} label="Avisos sin leer" /> : null}
                {isLocked ? <LockMark className="-right-1 -top-1" /> : null}
              </span>
              <span className={`w-full truncate px-0.5 text-center ${isLocked ? 'text-zinc-400' : ''}`}>{item.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}

export function SellerSidebarNav({
  items = SELLER_NAV,
  activeId = '',
  onSelect,
  pendingOrderCount = 0,
  notificationCount = 0,
  profilePhotoUrl = '',
  lockedIds = [],
  covered = false,
}) {
  return (
    <nav className={`hidden lg:flex lg:flex-col lg:gap-1 ${covered ? 'lg:invisible' : ''}`} aria-label="Secciones de tu tienda" inert={covered || undefined}>
      <NetworkStatusRibbon />
      {items.map((item) => {
        const isActive = item.id === activeId
        const isLocked = lockedIds.includes(item.id)
        const showStorePhoto = item.id === 'perfil' && Boolean(profilePhotoUrl)
        return (
        <button
          key={item.id}
          type="button"
          aria-current={isActive ? 'page' : undefined}
          aria-label={isLocked ? `${item.label}, disponible con un plan superior` : undefined}
          title={isLocked ? 'Disponible con un plan superior' : undefined}
          className={sideLinkClass(isActive, isLocked)}
          onClick={() => selectItem(item, lockedIds, onSelect)}
        >
          <span className={`relative flex h-9 w-9 shrink-0 items-center justify-center ${showStorePhoto ? 'overflow-hidden rounded-full ring-2 ring-brand-white/80' : `rounded-lg ${isLocked ? 'bg-zinc-100' : 'bg-current/10'}`}`}>
            <NavGlyph id={item.id} profilePhotoUrl={profilePhotoUrl} />
            {item.id === 'pedidos' && pendingOrderCount > 0 ? <PendingOrderMark /> : null}
            {item.id === 'avisos' ? <CountMark count={notificationCount} label="Avisos sin leer" /> : null}
            {isLocked ? <LockMark className="-right-1 -top-1" /> : null}
          </span>
          <span className="flex-1">{item.label}</span>
        </button>
        )
      })}
    </nav>
  )
}
