import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import ConfigMenu from '../../shared/componentes/ConfigMenu.jsx'
import SectionRefreshMascot from '../../shared/componentes/SectionRefreshMascot.jsx'
import SlideOffcanvas from '../../shared/componentes/SlideOffcanvas.jsx'
import { usePullToRefresh } from '../../shared/componentes/usePullToRefresh.js'
import { prefersReducedMotion, usePaneScroller } from '../../shared/componentes/usePaneScroller.js'
import { useSectionRefreshing } from '../../session/useSectionSnapshot'
import BuyerJabaButton from '../../buyer/componentes/BuyerJabaButton.jsx'
import { BuyerAccountChromeContext } from '../../buyer/componentes/buyerAccountChrome.js'
import { BuyerEmbeddedContext } from '../../buyer/componentes/buyerEmbeddedContext.js'
import CustomerOrderDetailModal from '../componentes/CustomerOrderDetailModal.jsx'
import CustomerMarketplacePane from '../componentes/CustomerMarketplacePane.jsx'
import CustomerStoreSheet from '../componentes/CustomerStoreSheet.jsx'
import CustomerOrdersPage from './CustomerOrdersPage.jsx'
import CustomerFavoritesPage from './CustomerFavoritesPage.jsx'
import CustomerNoticesPage from './CustomerNoticesPage.jsx'
import CustomerAddressesPage from './CustomerAddressesPage.jsx'
import CustomerProfilePage from './CustomerProfilePage.jsx'
import { CUSTOMER_PURCHASE_REVOKED_MESSAGE, clearCustomerSession } from '../utils/customerAuth.js'
import AboutAppOffcanvas from '../../appReleases/componentes/AboutAppOffcanvas.jsx'
import AppDownloadPrompt from '../../appReleases/componentes/AppDownloadPrompt.jsx'
import { openAppDownloadChoice } from '../../appReleases/utils/releases.js'
import { shouldSuggestIosHomeScreen } from '../utils/customerNotices.js'
import Logo from '../../shared/componentes/Logo.jsx'
import LoadingState from '../../shared/componentes/LoadingState.jsx'
import SellerLogoutModal from '../../seller/componentes/SellerLogoutModal.jsx'
import { readSellerDark, retainSellerDarkClass, SELLER_THEME_EVENT } from '../../seller/componentes/sellerTheme.js'
import { CustomerAccountProvider, useCustomerAccount } from '../context/CustomerAccountContext.jsx'
import { useDeviceBackToHome } from '../../shared/componentes/useDeviceBackToHome.js'
import NetworkStatusRibbon from '../../syncManager/NetworkStatusRibbon.jsx'

const ACCOUNT_BAR = [
  { id: 'marketplace', label: 'Marketplace' },
  { id: 'pedidos', label: 'Pedidos' },
  { id: 'avisos', label: 'Avisos' },
]

const CUSTOMER_MENU = [
  { id: 'Guardados', label: 'Guardados' },
  { id: 'Direcciones', label: 'Direcciones' },
  { id: 'Descargar app', label: 'Descargar app' },
  { id: 'Acerca de', label: 'Acerca de' },
  { id: 'Perfil', label: 'Perfil' },
]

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
    pendingOrderCount,
    load,
  } = useCustomerAccount()
  const accountRefreshing = useSectionRefreshing('customer', screen === 'direcciones' ? 'direcciones' : pane)
  const { scrollerRef, scrollingToRef, scrollToPane } = usePaneScroller(ACCOUNT_BAR, {
    swipe: true,
    paneAttr: 'customerPane',
    onCommit: setPane,
  })
  const [settledId, setSettledId] = useState(pane)
  const [menuOpen, setMenuOpen] = useState(false)
  const [downloadOpen, setDownloadOpen] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [dark, setDark] = useState(readSellerDark)
  const [iosHint, setIosHint] = useState(shouldSuggestIosHomeScreen)
  const [shownStore, setShownStore] = useState(storePath)
  const [storeLeaving, setStoreLeaving] = useState(false)
  const [presentedProfile, setPresentedProfile] = useState(screen === 'perfil')
  const [profileLeaving, setProfileLeaving] = useState(false)
  const [presentedSaved, setPresentedSaved] = useState(screen === 'favoritos')
  const [savedLeaving, setSavedLeaving] = useState(false)
  const [presentedAddresses, setPresentedAddresses] = useState(screen === 'direcciones')
  const [addressesLeaving, setAddressesLeaving] = useState(false)
  const screenRef = useRef(screen)
  const navCovered = Boolean(screen)

  const returnToMarketplace = useCallback(() => {
    setScreen(null)
    setFocusQvaPay(false)
    setStorePath('')
    setSelectedOrder(null)
    setMenuOpen(false)
    setDownloadOpen(false)
    setAboutOpen(false)
    setLogoutOpen(false)
    setPane('marketplace')
  }, [setFocusQvaPay, setPane, setScreen, setSelectedOrder, setStorePath])

  useDeviceBackToHome({
    isHome: pane === 'marketplace' && !screen && !storePath && !selectedOrder && !menuOpen && !downloadOpen && !aboutOpen && !logoutOpen,
    onBack: returnToMarketplace,
  })

  useEffect(() => {
    function sync() { setDark(readSellerDark()) }
    window.addEventListener(SELLER_THEME_EVENT, sync)
    return () => window.removeEventListener(SELLER_THEME_EVENT, sync)
  }, [])

  useLayoutEffect(() => {
    const release = retainSellerDarkClass(dark)
    return release
  }, [dark])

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
  screenRef.current = screen
  if (screen === 'favoritos') {
    if (!presentedSaved || savedLeaving) {
      setPresentedSaved(true)
      setSavedLeaving(false)
    }
  } else if (presentedSaved && !savedLeaving) {
    if (prefersReducedMotion()) setPresentedSaved(false)
    else setSavedLeaving(true)
  }
  if (screen === 'direcciones') {
    if (!presentedAddresses || addressesLeaving) {
      setPresentedAddresses(true)
      setAddressesLeaving(false)
    }
  } else if (presentedAddresses && !addressesLeaving) {
    if (prefersReducedMotion()) setPresentedAddresses(false)
    else setAddressesLeaving(true)
  }
  if (screen === 'perfil') {
    if (!presentedProfile || profileLeaving) {
      setPresentedProfile(true)
      setProfileLeaving(false)
    }
  } else if (presentedProfile && !profileLeaving) {
    if (prefersReducedMotion()) setPresentedProfile(false)
    else setProfileLeaving(true)
  }

  useEffect(() => {
    if (!panesReady) return undefined
    if (pane === 'favoritos') {
      setScreen('favoritos')
      setPane('marketplace')
      return undefined
    }
    scrollToPane(pane)
    return undefined
  }, [pane, panesReady, scrollToPane, setPane, setScreen])

  function syncPane(element) {
    if (scrollingToRef.current) return
    const width = element.clientWidth || 1
    const index = Math.min(ACCOUNT_BAR.length - 1, Math.max(0, Math.round(element.scrollLeft / width)))
    if (Math.abs(element.scrollLeft - width * index) > 2) return
    const next = ACCOUNT_BAR[index]?.id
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
    if (label === 'Guardados') setScreen('favoritos')
    else if (label === 'Direcciones') setScreen('direcciones')
    else if (label === 'Perfil') setScreen('perfil')
    else if (label === 'Descargar app') openAppDownloadChoice(navigate, () => setDownloadOpen(true))
    else if (label === 'Acerca de') setAboutOpen(true)
  }

  function confirmLogout() {
    clearCustomerSession()
    navigate('/', { replace: true })
  }

  const quiet = (id) => navCovered || settledId !== id
  const onMarketplace = pane === 'marketplace'
  return (
    <BuyerEmbeddedContext.Provider value={true}>
      <BuyerAccountChromeContext.Provider value={null}>
      <div className="flex h-full min-h-0 flex-col overflow-hidden bg-brand-green/[0.035] text-brand-carmelita">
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
            <div className="absolute inset-0 z-30 bg-brand-white">
              <LoadingState message="Cargando tu cuenta…" className="h-full !py-0" />
            </div>
          ) : null}
          <div
            ref={scrollerRef}
            onScroll={(event) => syncPane(event.currentTarget)}
            className="seller-pane-scroller flex h-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
              <section
                data-customer-pane="marketplace"
                aria-hidden={quiet('marketplace') || shownStore ? true : undefined}
                inert={quiet('marketplace') || shownStore || undefined}
                className={`h-full w-full shrink-0 snap-start snap-always overflow-x-clip overflow-y-hidden ${shownStore ? 'invisible' : ''}`}
              >
                <CustomerMarketplacePane onOpenStore={openStore} onLeave={leaveEmbedded} />
              </section>
              <AccountPane id="pedidos" quiet={quiet('pedidos')}>
                <div className="mx-auto w-full max-w-5xl px-4 pt-6 pb-[calc(5.5rem+var(--safe-bottom))] sm:px-6 lg:px-8 lg:py-8">
                  {profile ? <CustomerOrdersPage /> : null}
                </div>
              </AccountPane>
              <AccountPane id="avisos" quiet={quiet('avisos')}>
                <div className="mx-auto w-full max-w-5xl px-4 pt-4 pb-[calc(5.5rem+var(--safe-bottom))] sm:px-6 lg:px-8 lg:py-8">
                  {profile ? <CustomerNoticesPage active={!quiet('avisos')} /> : null}
                </div>
              </AccountPane>
            </div>
          {shownStore ? (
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
          ) : null}
        </div>
        <nav
          className={`fixed bottom-0 left-0 right-0 z-30 border-t border-brand-green/10 bg-brand-white/95 shadow-[0_-4px_24px_rgba(89,128,44,0.08)] backdrop-blur-md ${navCovered ? 'invisible' : ''}`}
          style={{ paddingBottom: 'max(0.2rem, var(--safe-bottom))' }}
          aria-label="Cuenta"
          inert={navCovered || undefined}
        >
          <NetworkStatusRibbon />
          <div className="mx-auto flex w-full items-stretch px-1">
            {ACCOUNT_BAR.map((item) => {
              const active = !screen && pane === item.id
              const logo = item.id === 'marketplace'
              const withMenu = item.id === 'avisos'
              const button = (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectPane(item.id)}
                  className={withMenu ? 'shrink-0' : 'min-w-0 flex-1'}
                  aria-label={item.label}
                  aria-current={active ? 'page' : undefined}
                >
                  <span className={`flex flex-col items-center justify-center py-0.5 text-center touch-manipulation ${active ? 'text-brand-green' : 'text-brand-carmelita/65'}`}>
                    <span className={`relative flex h-[42px] w-[42px] items-center justify-center rounded-lg ${active && !logo ? 'bg-brand-green text-white' : ''} ${active && logo ? 'ring-2 ring-brand-green' : ''}`}>
                      <span className="relative inline-flex">
                        <PaneIcon id={item.id} />
                        {item.id === 'pedidos' && pendingOrderCount > 0 ? (
                          <span className="absolute -right-2.5 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-carmelita px-1 text-[0.6rem] font-bold leading-none text-brand-white ring-2 ring-brand-white" aria-label="Pedidos pendientes">
                            {pendingOrderCount > 9 ? '9+' : pendingOrderCount}
                          </span>
                        ) : item.id === 'pedidos' && hasOrderWarning ? (
                          <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-red-600 ring-2 ring-brand-white" aria-label="Pedidos que requieren atención" />
                        ) : null}
                        {item.id === 'avisos' && unreadNotificationCount > 0 ? (
                          <span className="absolute -right-2.5 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-carmelita px-1 text-[0.6rem] font-bold leading-none text-brand-white ring-2 ring-brand-white">
                            {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </span>
                </button>
              )
              if (!withMenu) return button
              return (
                <div key={item.id} className="flex min-w-0 flex-1 items-center justify-center gap-0.5">
                  {button}
                  <ConfigMenu
                    open={menuOpen}
                    onToggle={() => setMenuOpen((open) => !open)}
                    onClose={() => setMenuOpen(false)}
                    items={CUSTOMER_MENU}
                    onChoose={chooseMenu}
                    onLogout={() => {
                      setMenuOpen(false)
                      setLogoutOpen(true)
                    }}
                    direction="up"
                  />
                </div>
              )
            })}
          </div>
        </nav>
        {presentedSaved ? (
          <SlideOffcanvas
            title="Guardados"
            leaving={savedLeaving}
            onBack={closeScreen}
            onExited={() => {
              if (screenRef.current === 'favoritos') return
              setPresentedSaved(false)
              setSavedLeaving(false)
            }}
            contentClassName="mx-auto w-full max-w-5xl px-4 py-4 sm:px-6 lg:px-8"
          >
            {profile ? <CustomerFavoritesPage /> : null}
          </SlideOffcanvas>
        ) : null}
        {presentedAddresses ? (
          <SlideOffcanvas
            title="Direcciones"
            leaving={addressesLeaving}
            onBack={closeScreen}
            onExited={() => {
              if (screenRef.current === 'direcciones') return
              setPresentedAddresses(false)
              setAddressesLeaving(false)
            }}
            contentClassName="mx-auto w-full max-w-5xl px-4 py-4 sm:px-6 lg:px-8"
          >
            {profile ? <CustomerAddressesPage /> : null}
          </SlideOffcanvas>
        ) : null}
        {presentedProfile ? (
          <SlideOffcanvas
            title="Perfil"
            onBack={closeScreen}
            leaving={profileLeaving}
            onExited={() => {
              if (screenRef.current === 'perfil') return
              setPresentedProfile(false)
              setProfileLeaving(false)
            }}
            contentClassName="mx-auto flex w-full max-w-5xl flex-col gap-4 px-5 pt-5 pb-[calc(1.25rem+var(--safe-bottom))] sm:px-6 lg:px-8"
          >
            <CustomerProfilePage />
          </SlideOffcanvas>
        ) : null}
        {onMarketplace && !shownStore && !screen ? <BuyerJabaButton floating /> : null}
        {selectedOrder ? <CustomerOrderDetailModal order={selectedOrder} onClose={() => setSelectedOrder(null)} onUpdated={load} /> : null}
        <AboutAppOffcanvas open={aboutOpen} onClose={() => setAboutOpen(false)} />
        {downloadOpen ? <AppDownloadPrompt variant="dialog" open={downloadOpen} onClose={() => setDownloadOpen(false)} /> : null}
        {logoutOpen ? <SellerLogoutModal onClose={() => setLogoutOpen(false)} onConfirm={confirmLogout} /> : null}
      </div>
      </BuyerAccountChromeContext.Provider>
    </BuyerEmbeddedContext.Provider>
  )
}

function PaneIcon({ id }) {
  if (id === 'marketplace') return <Logo className="h-[42px] w-[42px]" />
  if (id === 'pedidos') {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
        <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
        <path d="M3 6h18M16 10a4 4 0 0 1-8 0" />
      </svg>
    )
  }
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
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
