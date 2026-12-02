import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import AppVersionBadge from '../../appReleases/componentes/AppVersionBadge.jsx'
import SectionRefreshMascot from '../../shared/componentes/SectionRefreshMascot.jsx'
import Logo, { TIGHT_HEADER_LOGO, TIGHT_SIDEBAR_LOGO } from '../../shared/componentes/Logo.jsx'
import { SELLER_CONFIG } from '../utils/sellerNav.js'
import { SellerBottomNav, SellerSidebarNav } from './SellerNav.jsx'
import { readSellerDark, retainSellerDarkClass, SELLER_THEME_EVENT, writeSellerDark } from './sellerTheme.js'
import {
  sellerContent,
  sellerFocusRing,
  sellerHeader,
  sellerHeaderInner,
  sellerMainCatalog,
  sellerShell,
  sellerSidebar,
  sellerSidebarLogoWrap,
} from './sellerStyles.js'

function HeaderIconButton({ onClick, ariaLabel, children, badge = 0, active = false, buttonRef = null, expanded = false }) {
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      className={`relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors touch-manipulation active:bg-brand-green/8 active:text-brand-green ${sellerFocusRing} ${
        active ? 'bg-brand-green/10 text-brand-green' : 'text-brand-carmelita/70'
      }`}
      aria-label={ariaLabel}
      aria-haspopup="menu"
      aria-expanded={expanded}
    >
      {children}
      {badge > 0 && (
        <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-carmelita px-1 text-[0.6rem] font-bold leading-none text-brand-white">
          {badge > 9 ? '9+' : badge}
        </span>
      )}
    </button>
  )
}

function DarkModeSwitch({ on, onToggle }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label="Modo oscuro"
      onClick={onToggle}
      className={`relative h-5 w-9 shrink-0 rounded-full transition-colors touch-manipulation ${on ? 'bg-[#59802c]' : 'bg-[#7b4c38]/25'}`}
    >
      <span
        aria-hidden="true"
        className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-[#fdfbf2] shadow-sm transition-transform ${on ? 'translate-x-4' : 'translate-x-0'}`}
      />
    </button>
  )
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function ConfigureMenu({ open, onToggle, onClose, showSections = true, onChoose, onLogout }) {
  const buttonRef = useRef(null)
  const menuRef = useRef(null)
  const openRef = useRef(open)
  const [place, setPlace] = useState(null)
  const [shown, setShown] = useState(open)
  const [leaving, setLeaving] = useState(false)
  openRef.current = open

  if (open) {
    if (!shown || leaving) {
      setShown(true)
      setLeaving(false)
    }
  } else if (shown && !leaving) {
    if (prefersReducedMotion()) setShown(false)
    else setLeaving(true)
  }

  useLayoutEffect(() => {
    if (!open) return undefined
    function placeMenu() {
      const button = buttonRef.current
      if (!button) return
      const rect = button.getBoundingClientRect()
      setPlace({ top: rect.bottom + 6, right: 1 })
    }
    placeMenu()
    window.addEventListener('resize', placeMenu)
    return () => window.removeEventListener('resize', placeMenu)
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    function onPointer(event) {
      const target = event.target
      if (!(target instanceof Node)) return
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) return
      onClose()
    }
    function onKey(event) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  function finishLeave(event) {
    if (event.target !== event.currentTarget) return
    if (event.animationName !== 'seller-config-menu-out') return
    if (openRef.current) return
    setShown(false)
    setLeaving(false)
  }

  const menu = shown && place ? createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label="Configuración"
      aria-hidden={leaving || undefined}
      style={{ top: place.top, right: place.right }}
      onAnimationEnd={finishLeave}
      className={`fixed z-[80] w-max origin-top overflow-hidden rounded-2xl border border-brand-green/12 bg-brand-white py-1 shadow-[0_16px_40px_rgba(89,128,44,0.18)] ${
        leaving
          ? 'pointer-events-none motion-safe:animate-seller-config-menu-out'
          : 'motion-safe:animate-seller-config-menu-in'
      }`}
    >
      {showSections ? SELLER_CONFIG.map((item) => (
        <button
          key={item.id}
          type="button"
          role="menuitem"
          onClick={() => onChoose?.(item.id)}
          className={`block w-full whitespace-nowrap py-2 pl-3 pr-5 text-left text-xs font-semibold text-brand-carmelita touch-manipulation active:bg-brand-green/8 ${sellerFocusRing}`}
        >
          {item.label}
        </button>
      )) : null}
      <button
        type="button"
        role="menuitem"
        onClick={onLogout}
        className={`block w-full whitespace-nowrap py-2 pl-3 pr-5 text-left text-xs font-semibold text-brand-carmelita touch-manipulation active:bg-brand-green/8 ${sellerFocusRing}`}
      >
        Cerrar sesión
      </button>
    </div>,
    document.body,
  ) : null

  return (
    <div className="relative">
      <HeaderIconButton onClick={onToggle} ariaLabel="Configuración" active={open} expanded={open} buttonRef={buttonRef}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="12" cy="5" r="1.6" />
          <circle cx="12" cy="12" r="1.6" />
          <circle cx="12" cy="19" r="1.6" />
        </svg>
      </HeaderIconButton>
      {menu}
    </div>
  )
}

export default function SellerShell({
  planName,
  billingLabel = '',
  subscriptionActive = true,
  subscriptionNotice = '',
  onConfigure,
  configOpen = false,
  showConfigSections = true,
  onConfigClose,
  onChooseConfig,
  onConfigLogout,
  notificationCount = 0,
  pendingOrderCount = 0,
  showBottomNav = false,
  catalogLayout = false,
  hideChrome = false,
  navItems,
  lockedNavIds = [],
  onLockedNav,
  profilePhotoUrl = '',
  refreshing = false,
  activeId = '',
  onSelectNav,
  navCovered = false,
  children,
  footer,
}) {
  const [dark, setDark] = useState(readSellerDark)
  const useFixedViewport = catalogLayout || showBottomNav

  useEffect(() => {
    function sync() { setDark(readSellerDark()) }
    window.addEventListener(SELLER_THEME_EVENT, sync)
    return () => window.removeEventListener(SELLER_THEME_EVENT, sync)
  }, [])

  useLayoutEffect(() => {
    const root = document.documentElement
    root.classList.add('seller-app')
    const release = retainSellerDarkClass(dark)
    return () => {
      root.classList.remove('seller-app')
      release()
    }
  }, [dark])

  function toggleDark() {
    const next = !dark
    writeSellerDark(next)
    setDark(next)
  }
  const shellClassName = useFixedViewport
    ? `${sellerShell} seller-shell-viewport h-dvh max-h-dvh overflow-hidden`
    : `${sellerShell} overflow-x-hidden`
  const contentClassName = useFixedViewport
    ? `${sellerContent} min-h-0 flex-1 overflow-hidden`
    : sellerContent
  return (
    <>
      <div className={shellClassName}>
        <div
          className="pointer-events-none absolute -right-20 top-0 h-48 w-48 rounded-full bg-brand-yellow/12 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -left-24 bottom-32 h-56 w-56 rounded-full bg-brand-green/8 blur-3xl lg:bottom-12 lg:left-64"
          aria-hidden="true"
        />

        {showBottomNav && (
          <aside className={sellerSidebar}>
            <div className={`${sellerSidebarLogoWrap} flex-col items-center gap-px`}>
              <Logo tight priority className={TIGHT_SIDEBAR_LOGO} />
              <AppVersionBadge />
            </div>
            <SellerSidebarNav items={navItems} activeId={activeId} onSelect={onSelectNav} pendingOrderCount={pendingOrderCount} notificationCount={notificationCount} profilePhotoUrl={profilePhotoUrl} lockedIds={lockedNavIds} onLocked={onLockedNav} covered={navCovered} />
          </aside>
        )}

        <div className={contentClassName}>
          {hideChrome ? null : (
          <header className={`${sellerHeader} shrink-0 shadow-[0_1px_0_rgba(89,128,44,0.06)]`}>
            <div className={`${sellerHeaderInner} relative`}>
              <div className={`flex shrink-0 flex-col items-center gap-px ${showBottomNav ? 'lg:hidden' : ''}`}>
                <Logo tight priority className={TIGHT_HEADER_LOGO} />
                <AppVersionBadge />
              </div>
              <div className="pointer-events-none absolute inset-x-0 flex justify-center">
                <div className="pointer-events-auto flex flex-col items-center gap-0.5">
                  <span className={`rounded-full px-2 py-1 text-[0.55rem] font-extrabold uppercase tracking-wide sm:px-2.5 sm:text-[0.65rem] ${subscriptionActive ? 'bg-brand-green/10 text-brand-green' : 'bg-amber-100 text-amber-800'}`} role="status">
                    {subscriptionActive ? 'Activa' : 'Inactiva'}
                  </span>
                  <span className="whitespace-nowrap text-[0.55rem] font-semibold leading-tight text-brand-carmelita/85 sm:text-[0.62rem]">
                    Plan {planName}{billingLabel ? ` · ${billingLabel}` : ''}
                  </span>
                </div>
              </div>
              <div className="ml-auto flex shrink-0 items-center gap-2">
                <DarkModeSwitch on={dark} onToggle={toggleDark} />
                {onConfigure ? (
                  <ConfigureMenu
                    open={configOpen}
                    onToggle={onConfigure}
                    onClose={onConfigClose}
                    showSections={showConfigSections}
                    onChoose={onChooseConfig}
                    onLogout={onConfigLogout}
                  />
                ) : null}
              </div>
            </div>
          </header>
          )}

          {!hideChrome && !subscriptionActive ? (
            <p className="shrink-0 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-sm font-semibold text-amber-900" role="status">
              {subscriptionNotice || 'Tu suscripción está inactiva. Puedes ver la cuenta y pedir un plan. El resto está en solo lectura.'}
            </p>
          ) : null}

          {catalogLayout ? (
            <main className={`${sellerMainCatalog} relative`}>
              <SectionRefreshMascot active={refreshing} />
              {children}
            </main>
          ) : (
            <main className={useFixedViewport ? 'relative min-h-0 flex-1 overflow-hidden' : 'relative min-h-0 flex-1'}>
              <SectionRefreshMascot active={refreshing} />
              {children}
            </main>
          )}

          {footer && <div className="sm:hidden">{footer}</div>}
        </div>
      </div>

      {showBottomNav && (
        <SellerBottomNav
          items={navItems}
          activeId={activeId}
          onSelect={onSelectNav}
          pendingOrderCount={pendingOrderCount}
          notificationCount={notificationCount}
          profilePhotoUrl={profilePhotoUrl}
          lockedIds={lockedNavIds}
          onLocked={onLockedNav}
          covered={navCovered}
        />
      )}
    </>
  )
}
