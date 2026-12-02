import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import SectionRefreshMascot from '../../shared/componentes/SectionRefreshMascot.jsx'
import { usePullToRefresh } from '../../shared/componentes/usePullToRefresh.js'
import { useSectionRefreshing } from '../../session/useSectionSnapshot'
import BuyerJabaButton from '../../buyer/componentes/BuyerJabaButton.jsx'
import { BuyerAccountChromeContext } from '../../buyer/componentes/buyerAccountChrome.js'
import { BuyerEmbeddedContext } from '../../buyer/componentes/buyerEmbeddedContext.js'
import CustomerOrderDetailModal from '../componentes/CustomerOrderDetailModal.jsx'
import CustomerMarketplacePane from '../componentes/CustomerMarketplacePane.jsx'
import CustomerStoreSheet from '../componentes/CustomerStoreSheet.jsx'
import { CUSTOMER_NAV, CUSTOMER_PANES } from '../componentes/customerNav.jsx'
import CustomerOrdersPage from './CustomerOrdersPage.jsx'
import CustomerFavoritesPage from './CustomerFavoritesPage.jsx'
import CustomerNoticesPage from './CustomerNoticesPage.jsx'
import CustomerAddressesPage from './CustomerAddressesPage.jsx'
import CustomerProfilePage from './CustomerProfilePage.jsx'
import { CUSTOMER_PURCHASE_REVOKED_MESSAGE, clearCustomerSession } from '../utils/customerAuth.js'
import AppDownloadPrompt from '../../appReleases/componentes/AppDownloadPrompt.jsx'
import { isInNativeApp, shouldShowDownloadPrompt } from '../../appReleases/utils/releases.js'
import { shouldSuggestIosHomeScreen } from '../utils/customerNotices.js'
import AppVersionBadge from '../../appReleases/componentes/AppVersionBadge.jsx'
import Logo, { TIGHT_HEADER_LOGO } from '../../shared/componentes/Logo.jsx'
import LoadingState from '../../shared/componentes/LoadingState.jsx'
import SellerLogoutModal from '../../seller/componentes/SellerLogoutModal.jsx'
import { sellerFocusRing } from '../../seller/componentes/sellerStyles.js'
import { readSellerDark, retainSellerDarkClass, SELLER_THEME_EVENT, writeSellerDark } from '../../seller/componentes/sellerTheme.js'
import { CustomerAccountProvider, useCustomerAccount } from '../context/CustomerAccountContext.jsx'

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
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

function AccountMenu({ open, onToggle, onClose, onChoose, onLogout }) {
  const buttonRef = useRef(null)
  const menuRef = useRef(null)
  const openRef = useRef(open)
  const [place, setPlace] = useState(null)
  const [shown, setShown] = useState(open)
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    openRef.current = open
  }, [open])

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
      {['Direcciones', 'Descargar app', 'Perfil'].map((label) => (
        <button
          key={label}
          type="button"
          role="menuitem"
          onClick={() => onChoose(label)}
          className={`block w-full whitespace-nowrap py-2 pl-3 pr-5 text-left text-xs font-semibold text-brand-carmelita touch-manipulation active:bg-brand-green/8 ${sellerFocusRing}`}
        >
          {label}
        </button>
      ))}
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
      <button
        ref={buttonRef}
        type="button"
        onClick={onToggle}
        className={`relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full touch-manipulation active:bg-brand-green/8 active:text-brand-green ${sellerFocusRing} ${
          open ? 'bg-brand-green/10 text-brand-green' : 'text-brand-carmelita/70'
        }`}
        aria-label="Configuración"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="12" cy="5" r="1.6" />
          <circle cx="12" cy="12" r="1.6" />
          <circle cx="12" cy="19" r="1.6" />
        </svg>
      </button>
      {menu}
    </div>
  )
}

function paneTitle(id) {
  if (id === 'avisos') return 'Avisos'
  return CUSTOMER_NAV.find((item) => item.id === id)?.label || ''
}

function AccountPane({ id, quiet, children }) {
  const { refreshVisibleSection, section } = useCustomerAccount()
  const { handlers } = usePullToRefresh(section === id ? refreshVisibleSection : null)
  return (
    <section
      data-customer-pane={id}
      aria-hidden={quiet ? true : undefined}
      inert={quiet || undefined}
      className="h-full w-full shrink-0 snap-start snap-always overflow-y-auto overscroll-y-contain"
      {...handlers}
    >
      {children}
    </section>
  )
}

function PaneHeading({ id }) {
  const centered = id === 'pedidos' || id === 'favoritos'
  return (
    <header className={`mb-6 ${centered ? 'text-center' : ''}`}>
      <h1 className={centered
        ? 'font-script text-7xl leading-[1.05] text-brand-carmelita sm:text-8xl'
        : 'font-script text-4xl leading-[1.15] text-brand-carmelita'}>
        {paneTitle(id)}
      </h1>
    </header>
  )
}

function AccountOffcanvas({ title, onBack, children }) {
  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-brand-white shadow-[-16px_0_40px_rgba(89,128,44,0.14)] motion-safe:animate-seller-offcanvas-in"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <header className="z-20 flex shrink-0 items-center gap-2 border-b border-brand-green/8 bg-brand-white/95 px-3 pt-[max(0.75rem,var(--safe-top))] pb-3 backdrop-blur-md">
        <button
          type="button"
          onClick={onBack}
          aria-label="Atrás"
          className={`inline-flex h-10 w-10 items-center justify-center rounded-full text-brand-green touch-manipulation active:bg-brand-green/8 ${sellerFocusRing}`}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>
        <h1 className="font-display text-lg font-bold text-brand-green">{title}</h1>
      </header>
      <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-y-contain">
        <div className="mx-auto w-full max-w-5xl px-4 py-4 sm:px-6 lg:px-8">{children}</div>
      </div>
    </div>
  )
}

function CustomerAccountFrame() {
  const navigate = useNavigate()
  const {
    pane,
    setPane,
    screen,
    setScreen,
    storePath,
    setStorePath,
    setFocusQvaPay,
    profile,
    loading,
    error,
    selectedOrder,
    setSelectedOrder,
    hasOrderWarning,
    unreadNotificationCount,
    load,
  } = useCustomerAccount()
  const accountRefreshing = useSectionRefreshing('customer', screen === 'direcciones' ? 'direcciones' : pane)
  const scrollerRef = useRef(null)
  const slideFrameRef = useRef(0)
  const scrollingToRef = useRef('')
  const [settledId, setSettledId] = useState(pane)
  const [menuOpen, setMenuOpen] = useState(false)
  const [downloadOpen, setDownloadOpen] = useState(false)
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [dark, setDark] = useState(readSellerDark)
  const [iosHint, setIosHint] = useState(shouldSuggestIosHomeScreen)
  const [shownStore, setShownStore] = useState(storePath)
  const [storeLeaving, setStoreLeaving] = useState(false)
  const navCovered = Boolean(screen)

  useEffect(() => {
    function sync() { setDark(readSellerDark()) }
    window.addEventListener(SELLER_THEME_EVENT, sync)
    return () => window.removeEventListener(SELLER_THEME_EVENT, sync)
  }, [])

  useLayoutEffect(() => {
    const release = retainSellerDarkClass(dark)
    return release
  }, [dark])

  const scrollToPane = useCallback((id) => {
    const scroller = scrollerRef.current
    const index = CUSTOMER_PANES.findIndex((item) => item.id === id)
    if (!scroller || index < 0) return
    const width = scroller.clientWidth || 1
    const left = width * index
    const from = scroller.scrollLeft
    cancelAnimationFrame(slideFrameRef.current)
    if (Math.abs(from - left) <= 2) {
      scrollingToRef.current = ''
      delete scroller.dataset.sliding
      return
    }
    const reduced = prefersReducedMotion()
    if (reduced) {
      scrollingToRef.current = ''
      delete scroller.dataset.sliding
      scroller.scrollLeft = left
      return
    }
    const distance = Math.abs(index - Math.round(from / width))
    const duration = Math.min(520, 280 + Math.max(0, distance - 1) * 80)
    const start = performance.now()
    scrollingToRef.current = id
    scroller.dataset.sliding = '1'
    const step = (now) => {
      if (scrollingToRef.current !== id) return
      const progress = Math.min(1, (now - start) / duration)
      const eased = 1 - (1 - progress) ** 3
      scroller.scrollLeft = from + (left - from) * eased
      if (progress < 1) {
        slideFrameRef.current = requestAnimationFrame(step)
        return
      }
      scroller.scrollLeft = left
      delete scroller.dataset.sliding
      scrollingToRef.current = ''
    }
    slideFrameRef.current = requestAnimationFrame(step)
  }, [])

  const panesReady = Boolean(profile) || !loading
  const [trackedPane, setTrackedPane] = useState(pane)
  if (trackedPane !== pane) {
    setTrackedPane(pane)
    setSettledId(pane)
  }
  if (storePath) {
    if (shownStore !== storePath || storeLeaving) {
      setShownStore(storePath)
      setStoreLeaving(false)
    }
  } else if (shownStore && !storeLeaving) {
    if (prefersReducedMotion()) setShownStore('')
    else setStoreLeaving(true)
  }

  useEffect(() => {
    if (!panesReady) return undefined
    scrollToPane(pane)
    return undefined
  }, [pane, panesReady, scrollToPane])

  useEffect(() => () => cancelAnimationFrame(slideFrameRef.current), [])

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) return undefined
    let startX = 0
    let startY = 0
    let lastX = 0
    let mode = ''

    let origin = -1
    let idleTimer = 0

    function canScrollX(node) {
      while (node && node !== scroller) {
        if (node instanceof HTMLElement && !node.classList.contains('page-scroll') && !node.dataset.customerPane) {
          const style = getComputedStyle(node)
          const overflowX = style.overflowX
          const scrollsX = (overflowX === 'auto' || overflowX === 'scroll') && node.scrollWidth > node.clientWidth + 1
          const overflowY = style.overflowY
          const scrollsY = (overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 1
          if (scrollsX && !scrollsY) return true
        }
        node = node.parentElement
      }
      return false
    }

    function blocked(target) {
      return target instanceof Element && Boolean(target.closest('[role="dialog"], [role="menu"]'))
    }

    function axisDelta(event, axis) {
      const raw = axis === 'x' ? event.deltaX : event.deltaY
      if (event.deltaMode === 1) return raw * 16
      if (event.deltaMode === 2) return raw * (scroller.clientWidth || 1)
      return raw
    }

    function beginGesture() {
      if (scroller.dataset.gesture === '1') return
      const width = scroller.clientWidth || 1
      origin = Math.round(scroller.scrollLeft / width)
      scroller.dataset.gesture = '1'
      void scroller.offsetWidth
    }

    function finishGesture() {
      window.clearTimeout(idleTimer)
      if (scroller.dataset.gesture !== '1' || origin < 0) return
      const width = scroller.clientWidth || 1
      const moved = scroller.scrollLeft - origin * width
      let index = origin
      if (moved > 48) index = Math.min(CUSTOMER_PANES.length - 1, origin + 1)
      else if (moved < -48) index = Math.max(0, origin - 1)
      const id = CUSTOMER_PANES[index]?.id
      if (id) {
        scrollToPane(id)
        setPane(id)
      }
      delete scroller.dataset.gesture
      origin = -1
    }

    function onWheel(event) {
      if (scroller.dataset.sliding || blocked(event.target)) return
      let deltaX = axisDelta(event, 'x')
      let deltaY = axisDelta(event, 'y')
      if (event.shiftKey && deltaX === 0) {
        deltaX = deltaY
        deltaY = 0
      }
      if (Math.abs(deltaX) <= Math.abs(deltaY)) return
      if (canScrollX(event.target)) return
      event.preventDefault()
      beginGesture()
      scroller.scrollLeft += deltaX
      window.clearTimeout(idleTimer)
      idleTimer = window.setTimeout(finishGesture, 140)
    }

    function onStart(event) {
      if (event.touches.length !== 1 || blocked(event.target)) {
        mode = 'row'
        return
      }
      const touch = event.touches[0]
      startX = lastX = touch.clientX
      startY = touch.clientY
      mode = canScrollX(event.target) ? 'row' : ''
    }

    function onMove(event) {
      if (mode === 'row' || event.touches.length !== 1 || scroller.dataset.sliding) return
      const touch = event.touches[0]
      const dx = touch.clientX - startX
      const dy = touch.clientY - startY
      if (!mode) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
        mode = Math.abs(dx) > Math.abs(dy) ? 'pane' : 'vertical'
      }
      if (mode !== 'pane') return
      event.preventDefault()
      beginGesture()
      const step = lastX - touch.clientX
      scroller.scrollLeft += step
      lastX = touch.clientX
    }

    function onEnd() {
      if (mode === 'pane') finishGesture()
      mode = ''
    }

    scroller.addEventListener('wheel', onWheel, { passive: false, capture: true })
    scroller.addEventListener('touchstart', onStart, { passive: true, capture: true })
    scroller.addEventListener('touchmove', onMove, { passive: false, capture: true })
    scroller.addEventListener('touchend', onEnd, { capture: true })
    scroller.addEventListener('touchcancel', onEnd, { capture: true })
    return () => {
      window.clearTimeout(idleTimer)
      scroller.removeEventListener('wheel', onWheel, { capture: true })
      scroller.removeEventListener('touchstart', onStart, { capture: true })
      scroller.removeEventListener('touchmove', onMove, { capture: true })
      scroller.removeEventListener('touchend', onEnd, { capture: true })
      scroller.removeEventListener('touchcancel', onEnd, { capture: true })
    }
  }, [])

  function syncPane(element) {
    if (scrollingToRef.current) return
    const width = element.clientWidth || 1
    const index = Math.min(CUSTOMER_PANES.length - 1, Math.max(0, Math.round(element.scrollLeft / width)))
    if (Math.abs(element.scrollLeft - width * index) > 2) return
    const next = CUSTOMER_PANES[index]?.id
    if (!next || next === pane) {
      if (next) setSettledId((current) => (current === next ? current : next))
      return
    }
    setPane(next)
    setSettledId(next)
  }

  function selectPane(id) {
    setMenuOpen(false)
    setScreen(null)
    setFocusQvaPay(false)
    setStorePath('')
    setPane(id)
  }

  function closeScreen() {
    setScreen(null)
    setFocusQvaPay(false)
  }

  const openStore = useCallback((path) => {
    setStorePath(path)
  }, [setStorePath])

  const leaveEmbedded = useCallback((path) => {
    navigate(path)
  }, [navigate])

  function chooseMenu(label) {
    setMenuOpen(false)
    if (label === 'Direcciones') setScreen('direcciones')
    else if (label === 'Perfil') setScreen('perfil')
    else if (label === 'Descargar app') {
      if (isInNativeApp() || !shouldShowDownloadPrompt()) navigate('/aplicacion')
      else setDownloadOpen(true)
    }
  }

  function confirmLogout() {
    clearCustomerSession()
    navigate('/', { replace: true })
  }

  const quiet = (id) => navCovered || settledId !== id
  const onMarketplace = pane === 'marketplace'
  const accountTools = (
    <>
      <DarkModeSwitch
        on={dark}
        onToggle={() => {
          const next = !dark
          writeSellerDark(next)
          setDark(next)
        }}
      />
      <BuyerJabaButton />
      <AccountMenu
        open={menuOpen}
        onToggle={() => setMenuOpen((open) => !open)}
        onClose={() => setMenuOpen(false)}
        onChoose={chooseMenu}
        onLogout={() => {
          setMenuOpen(false)
          setLogoutOpen(true)
        }}
      />
    </>
  )

  return (
    <BuyerEmbeddedContext.Provider value={true}>
      <BuyerAccountChromeContext.Provider value={onMarketplace && !shownStore ? accountTools : null}>
      <div className="flex h-full min-h-0 flex-col overflow-hidden bg-brand-green/[0.035] text-brand-carmelita">
        <div
          aria-hidden={onMarketplace || undefined}
          inert={onMarketplace || undefined}
          className={`grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${onMarketplace ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]'}`}
        >
          <div className="min-h-0 overflow-hidden">
            <div className={`transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${onMarketplace ? '-translate-y-full' : 'translate-y-0'}`}>
              <header className="z-20 shrink-0 border-b border-brand-green/8 bg-brand-white/95 px-4 pt-[max(0.75rem,var(--safe-top))] pb-3 backdrop-blur-md sm:px-5">
                <div className="mx-auto flex w-full max-w-md items-center gap-2.5 lg:max-w-none">
                  <div className="flex shrink-0 flex-col items-center gap-px">
                    <Logo tight className={TIGHT_HEADER_LOGO} />
                    <AppVersionBadge />
                  </div>
                  <div className="ml-auto flex shrink-0 items-center gap-2">
                    {onMarketplace ? null : accountTools}
                  </div>
                </div>
              </header>
            </div>
          </div>
        </div>
        {iosHint ? (
          <div className="z-20 flex items-start gap-3 border-b border-brand-green/10 bg-brand-yellow/25 px-4 py-2.5 text-sm text-brand-carmelita">
            <p className="min-w-0 flex-1">Para recibir avisos en este iPhone, añade Pala Jaba a la pantalla de inicio desde el menú del navegador.</p>
            <button type="button" onClick={() => setIosHint(false)} className="shrink-0 font-semibold text-brand-green" aria-label="Cerrar recomendación">
              Cerrar
            </button>
          </div>
        ) : null}
        <SectionRefreshMascot active={accountRefreshing} />
        {profile?.purchase_revoked ? (
          <p role="status" className="mx-4 mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 sm:mx-6">
            {CUSTOMER_PURCHASE_REVOKED_MESSAGE}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="mx-4 mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700 sm:mx-6">{error}</p>
        ) : null}
        <div className="relative min-h-0 flex-1 overflow-hidden">
          {loading && !profile ? (
            <div className="absolute inset-0 z-10 bg-brand-white">
              <LoadingState message="Cargando tu cuenta…" />
            </div>
          ) : null}
          <div
            ref={scrollerRef}
            onScroll={(event) => syncPane(event.currentTarget)}
            className="seller-pane-scroller flex h-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
              <section
                data-customer-pane="marketplace"
                aria-hidden={quiet('marketplace') ? true : undefined}
                inert={quiet('marketplace') || undefined}
                className="h-full w-full shrink-0 snap-start snap-always overflow-x-clip overflow-y-hidden"
              >
                <CustomerMarketplacePane onOpenStore={openStore} onLeave={leaveEmbedded} />
              </section>
              <AccountPane id="pedidos" quiet={quiet('pedidos')}>
                <div className="mx-auto w-full max-w-5xl px-4 py-6 pb-[calc(5.5rem+var(--safe-bottom))] sm:px-6">
                  <PaneHeading id="pedidos" />
                  {profile ? <CustomerOrdersPage /> : null}
                </div>
              </AccountPane>
              <AccountPane id="favoritos" quiet={quiet('favoritos')}>
                <div className="mx-auto w-full max-w-5xl px-4 py-6 pb-[calc(5.5rem+var(--safe-bottom))] sm:px-6">
                  <PaneHeading id="favoritos" />
                  {profile ? <CustomerFavoritesPage /> : null}
                </div>
              </AccountPane>
              <AccountPane id="avisos" quiet={quiet('avisos')}>
                <div className="mx-auto w-full max-w-5xl px-4 py-6 pb-[calc(5.5rem+var(--safe-bottom))] sm:px-6">
                  <PaneHeading id="avisos" />
                  {profile ? <CustomerNoticesPage /> : null}
                </div>
              </AccountPane>
            </div>
          {shownStore ? (
            <BuyerAccountChromeContext.Provider value={accountTools}>
              <CustomerStoreSheet
                path={shownStore}
                leaving={storeLeaving}
                onClose={() => setStorePath('')}
                onLeave={leaveEmbedded}
                onExited={() => {
                  if (storePath) return
                  setShownStore('')
                  setStoreLeaving(false)
                }}
              />
            </BuyerAccountChromeContext.Provider>
          ) : null}
        </div>
        <nav
          className={`fixed bottom-0 left-0 right-0 z-30 border-t border-brand-green/10 bg-brand-white/95 shadow-[0_-4px_24px_rgba(89,128,44,0.08)] backdrop-blur-md ${navCovered ? 'invisible' : ''}`}
          style={{ paddingBottom: 'max(0.375rem, var(--safe-bottom))' }}
          aria-label="Cuenta"
          inert={navCovered || undefined}
        >
          <div className="mx-auto flex w-full items-stretch px-1">
            {CUSTOMER_PANES.map((item) => {
              const active = !screen && pane === item.id
              const logo = item.id === 'marketplace'
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectPane(item.id)}
                  className="min-w-0 flex-1"
                  aria-current={active ? 'page' : undefined}
                >
                  <span className={`flex flex-col items-center justify-center gap-0.5 py-1.5 text-center text-[0.625rem] font-semibold touch-manipulation ${active ? 'text-brand-green' : 'text-brand-carmelita/65'}`}>
                    <span className={`relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl ${active && !logo ? 'bg-brand-green text-white' : ''} ${active && logo ? 'ring-2 ring-brand-green' : ''}`}>
                      <PaneIcon id={item.id} />
                      {item.id === 'pedidos' && hasOrderWarning ? (
                        <span className="absolute right-0 top-0 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[0.65rem] font-extrabold leading-none text-white" aria-label="Pedidos que requieren atención">!</span>
                      ) : null}
                      {item.id === 'avisos' && unreadNotificationCount > 0 ? (
                        <span className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-carmelita px-1 text-[0.6rem] font-bold leading-none text-brand-white">
                          {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                        </span>
                      ) : null}
                    </span>
                    <span className="w-full truncate px-0.5">{item.label}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </nav>
        {screen === 'direcciones' ? (
          <AccountOffcanvas title="Direcciones" onBack={closeScreen}>
            {profile ? <CustomerAddressesPage /> : null}
          </AccountOffcanvas>
        ) : null}
        {screen === 'perfil' ? (
          <AccountOffcanvas title="Perfil" onBack={closeScreen}>
            <CustomerProfilePage />
          </AccountOffcanvas>
        ) : null}
        {selectedOrder ? <CustomerOrderDetailModal order={selectedOrder} onClose={() => setSelectedOrder(null)} onUpdated={load} /> : null}
        {downloadOpen ? <AppDownloadPrompt variant="dialog" open={downloadOpen} onClose={() => setDownloadOpen(false)} /> : null}
        {logoutOpen ? <SellerLogoutModal onClose={() => setLogoutOpen(false)} onConfirm={confirmLogout} /> : null}
      </div>
      </BuyerAccountChromeContext.Provider>
    </BuyerEmbeddedContext.Provider>
  )
}

function PaneIcon({ id }) {
  if (id === 'marketplace') return <Logo className="h-8 w-8" />
  const icon = CUSTOMER_NAV.find((item) => item.id === (id === 'favoritos' ? 'favoritos' : id))?.icon
  if (id === 'avisos') {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
      </svg>
    )
  }
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {icon}
    </svg>
  )
}

export default function CustomerAccountLayout() {
  return (
    <CustomerAccountProvider>
      <CustomerAccountFrame />
    </CustomerAccountProvider>
  )
}
