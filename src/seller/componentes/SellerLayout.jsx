import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import SlideOffcanvas from '../../shared/componentes/SlideOffcanvas.jsx'
import { usePaneScroller } from '../../shared/componentes/usePaneScroller.js'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import SellerPageMotion from '../../motion/SellerPageMotion'
import { SectionRefreshProvider } from '../../session/SectionRefresh'
import { readSection, runSectionRefresh } from '../../session/sectionStore'
import { useSectionRefreshing, useSectionSnapshot } from '../../session/useSectionSnapshot'
import { useSectionRefresh } from '../../session/useSectionRefresh'
import { usePullToRefresh } from '../../shared/componentes/usePullToRefresh.js'
import { sellerMain, sellerMainWithNav } from './sellerStyles.js'
import { SELLER_PANES } from '../utils/sellerNav.js'
import { SellerPanelContext } from './sellerPanel.js'
import SellerGestores from '../pages/SellerGestores.jsx'
import SellerOrders from '../pages/SellerOrders.jsx'
import SellerMensajeros from '../../mensajeros/pages/SellerMensajeros.jsx'
import SellerCustomers from '../pages/SellerCustomers.jsx'
import SellerNotifications from '../pages/SellerNotifications.jsx'
import SellerCatalog from '../../products/pages/SellerCatalog.jsx'
import SellerCatalogPreview from '../../products/pages/SellerCatalogPreview.jsx'
import SellerCatalogThemePanel from '../../products/componentes/SellerCatalogThemePanel.jsx'
import SellerStats from '../../SellerStatistics/pages/SellerStats.jsx'
import SellerProfile from '../pages/SellerProfile.jsx'
import SellerPlanCustomize from '../pages/SellerPlanCustomize.jsx'
import SellerLogoutModal from './SellerLogoutModal.jsx'
import MinimumProductsModal from './MinimumProductsModal.jsx'
import SellerNotificationToast from './SellerNotificationToast.jsx'
import SellerShell from './SellerShell.jsx'
import AboutAppOffcanvas from '../../appReleases/componentes/AboutAppOffcanvas.jsx'
import AppDownloadPrompt from '../../appReleases/componentes/AppDownloadPrompt.jsx'
import { openAppDownloadChoice } from '../../appReleases/utils/releases.js'
import { fetchSellerUnreadNotificationCount } from '../../seller/api.js'
import { fetchSellerProfile } from '../../auth/api.js'
import { fetchSellerCatalog } from '../../products/api.js'
import { MIN_CATALOG_PRODUCTS } from '../../products/utils/constants.js'
import { resolveMediaUrl } from '../../shared/utils/media.js'
import { BRAND_NAME } from '../../shared/utils/branding.js'
import {
  clearSellerSession,
  getSellerProfile,
  getSellerToken,
  setSellerSession,
} from '../utils/sellerAuth.js'
import { clearSellerMarketplaceVisit } from '../utils/sellerMarketplaceNav.js'
import { getSellerDefaultPath, getSellerNavItems } from '../../subscriptions/utils/planAccess.js'
import { getSubscriptionHoursRemaining } from '../../subscriptions/utils/subscription.js'
import { bindPlanOpener, pluginLocked } from '../../subscriptions/utils/planPluginGate.js'
import { PROFILE_PANEL_IDS } from '../utils/sellerProfileHub.js'
import { SellerReadOnlyContext } from './sellerReadOnly.js'
import { requestSellerOrdersRefresh } from '../utils/sellerOrdersRefresh.js'
import { requestSellerProductsRefresh, SELLER_PRODUCTS_REFRESH_EVENT } from '../utils/sellerProductsRefresh.js'
import {
  connectSellerEvents,
  OPEN_SELLER_NOTIFICATIONS_EVENT,
  SELLER_LIVE_NOTIFICATION_EVENT,
  SELLER_NOTIFICATIONS_CHANGED_EVENT,
  startSellerPush,
  stopSellerPush,
} from '../../live/utils'
import { accountIdFromToken, readAccount } from '../../syncManager/accountCache.js'
import { seedSellerSections } from '../utils/sellerAccountCache.js'
import { useDeviceBackHandler, useDeviceBackToHome } from '../../shared/componentes/useDeviceBackToHome.js'
import LoadingState from '../../shared/componentes/LoadingState.jsx'

const PANE_SECTION = {
  pedidos: 'orders',
  catalogo: 'catalog',
  clientes: 'customers',
  avisos: 'notifications',
}

const SCREEN_SECTION = {
  temas: 'catalog',
  estadisticas: 'stats',
  gestores: 'gestores',
  mensajeros: 'mensajeros',
  perfil: 'profile',
}

function panelOpenPane(id, catalogHoldRef, holdCatalog, scrollToPane) {
  if (catalogHoldRef.current === 'wait') return
  if (catalogHoldRef.current === 'lock' && id !== 'catalogo') {
    holdCatalog()
    return
  }
  scrollToPane(id)
}

const SCREEN_TITLE = {
  temas: 'Temas del catálogo',
  estadisticas: 'Estadísticas',
  gestores: 'Gestores',
  mensajeros: 'Mensajeros',
  perfil: 'Perfil',
}

function visibleSectionKey({ screen, catalogPreview, activeId }) {
  if (catalogPreview) return 'catalog-preview'
  if (screen && SCREEN_SECTION[screen]) return SCREEN_SECTION[screen]
  return PANE_SECTION[activeId] ?? null
}

function SellerPane({ id, quiet = false, children }) {
  const refresh = useSectionRefresh()
  const { handlers } = usePullToRefresh(refresh)
  return (
    <section
      data-seller-pane={id}
      aria-hidden={quiet ? true : undefined}
      inert={quiet || undefined}
      className="h-full w-full shrink-0 snap-start snap-always overflow-y-auto overscroll-y-contain"
      {...handlers}
    >
      {id === 'catalogo' ? children : <div className={sellerMainWithNav}>{children}</div>}
    </section>
  )
}

function SellerOffcanvas({ title, onBack, showBack = true, fill = false, refreshing = false, leaving = false, onExited, children }) {
  const refresh = useSectionRefresh()
  return (
    <SlideOffcanvas
      title={title}
      onBack={onBack}
      showBack={showBack}
      fill={fill}
      refreshing={refreshing}
      leaving={leaving}
      onExited={onExited}
      onRefresh={refresh}
      contentClassName={sellerMain}
    >
      {children}
    </SlideOffcanvas>
  )
}

function applySellerLiveNotification(notification, { previousNotificationCountRef, setNotificationCount, setLiveToasts }) {
  window.dispatchEvent(new CustomEvent(SELLER_LIVE_NOTIFICATION_EVENT, { detail: notification }))
  if (!notification.read_at) {
    setNotificationCount((count) => {
      const next = count + 1
      previousNotificationCountRef.current = next
      return next
    })
  }
  if (notification.kind === 'new_order' || notification.kind === 'qvapay_evidence_rejected') {
    requestSellerOrdersRefresh()
  }
  setLiveToasts((current) => (
    current.some((item) => item.id === notification.id)
      ? current
      : [sellerNoticeToast(notification), ...current]
  ))
}

function applySellerLiveData(event, { previousNotificationCountRef, setNotificationCount, setPendingOrderCount }) {
  if (Number.isFinite(Number(event.pending_order_count))) {
    setPendingOrderCount(Number(event.pending_order_count))
  }
  if (Number.isFinite(Number(event.unread_count))) {
    const next = Number(event.unread_count)
    previousNotificationCountRef.current = next
    setNotificationCount(next)
  }
  if (event.resources?.includes('orders')) requestSellerOrdersRefresh()
  if (event.resources?.includes('products')) requestSellerProductsRefresh()
}

function sellerNoticeToast(notification) {
  const fromAdmin = Boolean(notification.from_admin)
  return {
    id: notification.id,
    title: notification.title,
    content: String(notification.content ?? '').replace(/\s+/g, ' ').trim(),
    fromAdmin,
    senderName: fromAdmin ? BRAND_NAME : '',
    senderLogo: '',
    senderMascot: fromAdmin,
  }
}

export default function SellerLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const reducedMotion = useReducedMotion()
  const { snapshot: shellSnapshot, commit: commitShell } = useSectionSnapshot('seller', 'shell')
  const { snapshot: catalogSnapshot, commit: commitCatalog } = useSectionSnapshot('seller', 'catalog')
  const [sectionsReady, setSectionsReady] = useState(() => Boolean(catalogSnapshot))
  const rememberedProfile = shellSnapshot?.data?.profile ?? getSellerProfile()
  const [profile, setProfile] = useState(rememberedProfile)
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)
  const [liveToasts, setLiveToasts] = useState([])
  const [notificationCount, setNotificationCount] = useState(shellSnapshot?.data?.notificationCount ?? 0)
  const [pendingOrderCount, setPendingOrderCount] = useState(shellSnapshot?.data?.pendingOrderCount ?? 0)
  const [activeId, setActiveId] = useState(SELLER_PANES[0].id)
  const [settledId, setSettledId] = useState(SELLER_PANES[0].id)
  const [configOpen, setConfigOpen] = useState(false)
  const [downloadOpen, setDownloadOpen] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [screen, setScreen] = useState(null)
  const [presentedScreen, setPresentedScreen] = useState(null)
  const [offcanvasLeaving, setOffcanvasLeaving] = useState(false)
  const [profileHasSubsection, setProfileHasSubsection] = useState(false)
  const screenRef = useRef(null)
  const [catalogPreview, setCatalogPreview] = useState(false)
  const [planCustomize, setPlanCustomize] = useState(false)
  const [productCount, setProductCount] = useState(() => {
    const count = Number(catalogSnapshot?.data?.total_products)
    return Number.isFinite(count) ? count : null
  })
  const catalogHoldRef = useRef(null)
  const wasLockedRef = useRef(false)
  const [orderSearch, setOrderSearch] = useState(null)
  const [profileRequest, setProfileRequest] = useState(null)
  const [appliedRoute, setAppliedRoute] = useState('')
  const previousNotificationCountRef = useRef(null)
  const { scrollerRef, scrollingToRef, scrollToPane } = usePaneScroller(SELLER_PANES, {
    swipe: true,
    paneAttr: 'sellerPane',
    rowSelector: '.maplibregl-map, [data-pill-tabs]',
    onStart: setActiveId,
    onArrive: setSettledId,
  })

  const onCompletePage = location.pathname === '/tienda/completar-perfil'
  const catalogEditable = profile?.subscription_active !== false
  const waitingForProductCount = catalogEditable && Boolean(profile?.profile_completed) && !onCompletePage && productCount == null
  const needsProducts = catalogEditable && Boolean(profile?.profile_completed) && !onCompletePage && productCount != null && productCount < MIN_CATALOG_PRODUCTS
  catalogHoldRef.current = waitingForProductCount ? 'wait' : needsProducts ? 'lock' : null

  const holdCatalog = useCallback(() => {
    if (catalogHoldRef.current === 'wait') return true
    if (catalogHoldRef.current !== 'lock') return false
    setScreen(null)
    setCatalogPreview(false)
    setPlanCustomize(false)
    setActiveId('catalogo')
    setSettledId('catalogo')
    return true
  }, [])

  const refreshProfile = useCallback(async () => {
    const token = getSellerToken()
    if (!token) return null
    const data = await fetchSellerProfile(token)
    setSellerSession(token, data)
    setProfile(data)
    return data
  }, [])

  async function confirmLogout() {
    await stopSellerPush()
    clearSellerMarketplaceVisit()
    clearSellerSession()
    setShowLogoutConfirm(false)
    navigate('/', { replace: true })
  }

  const refreshUnreadCount = useCallback(async () => {
    const token = getSellerToken()
    if (!token) return
    try {
      const data = await fetchSellerUnreadNotificationCount(token)
      const previous = previousNotificationCountRef.current
      previousNotificationCountRef.current = data.count
      setNotificationCount(data.count)
      if (previous !== null && data.count > previous) {
        requestSellerOrdersRefresh()
      }
    } catch {
      previousNotificationCountRef.current = 0
      setNotificationCount(0)
    }
  }, [])

  const openScreen = useCallback((id, options = {}) => {
    if (holdCatalog()) return
    if (profile?.subscription_active === false && profile?.subscription_ends_at && ['catalogo', 'clientes', 'estadisticas', 'gestores', 'mensajeros', 'temas'].includes(id)) return
    if (options.panel || options.planWarning) {
      setProfileRequest({
        id: Date.now(),
        panel: options.panel || null,
        planWarning: options.planWarning || '',
      })
    }
    setCatalogPreview(false)
    setPlanCustomize(false)
    setProfileHasSubsection(false)
    setScreen(id)
  }, [holdCatalog, profile?.subscription_active, profile?.subscription_ends_at])

  const closeScreen = useCallback(() => {
    setScreen(null)
    setCatalogPreview(false)
    setPlanCustomize(false)
    setProfileHasSubsection(false)
  }, [])

  const openOrders = useCallback((target = '') => {
    if (holdCatalog()) return
    const query = String(typeof target === 'string' ? target : target?.query || '').trim()
    const status = typeof target === 'string' ? '' : String(target?.status || '')
    if (query) setOrderSearch({ token: Date.now(), query, status })
    setScreen(null)
    setCatalogPreview(false)
    setPlanCustomize(false)
    scrollToPane('pedidos')
  }, [holdCatalog, scrollToPane])

  const clearOrderSearch = useCallback(() => setOrderSearch(null), [])
  const clearProfileRequest = useCallback(() => setProfileRequest(null), [])
  const openCatalogPreview = useCallback(() => {
    if (holdCatalog()) return
    if (profile?.subscription_active === false && profile?.subscription_ends_at) return
    setPlanCustomize(false)
    setCatalogPreview(true)
  }, [holdCatalog, profile?.subscription_active, profile?.subscription_ends_at])
  const closeCatalogPreview = useCallback(() => setCatalogPreview(false), [])
  const openPlanCustomize = useCallback(() => {
    if (holdCatalog()) return
    setPlanCustomize(true)
  }, [holdCatalog])
  const closePlanCustomize = useCallback(() => setPlanCustomize(false), [])

  const panelValue = useMemo(() => ({
    profile,
    refreshProfile,
    sectionsReady,
    openPane: (id) => panelOpenPane(id, catalogHoldRef, holdCatalog, scrollToPane),
    openOrders,
    openScreen,
    closeScreen,
    openCatalogPreview,
    closeCatalogPreview,
    openPlanCustomize,
    closePlanCustomize,
    orderSearch: orderSearch?.query ?? '',
    orderSearchStatus: orderSearch?.status ?? '',
    orderSearchToken: orderSearch?.token ?? 0,
    clearOrderSearch,
    profileRequest,
    clearProfileRequest,
  }), [
    profile,
    refreshProfile,
    sectionsReady,
    scrollToPane,
    openOrders,
    openScreen,
    closeScreen,
    openCatalogPreview,
    closeCatalogPreview,
    openPlanCustomize,
    closePlanCustomize,
    orderSearch,
    clearOrderSearch,
    profileRequest,
    clearProfileRequest,
    holdCatalog,
  ])

  useEffect(() => bindPlanOpener((message) => {
    openScreen('perfil', { panel: PROFILE_PANEL_IDS.plan, planWarning: message })
  }), [openScreen])

  const openAvisos = useCallback(() => {
    if (holdCatalog()) return
    setScreen(null)
    setCatalogPreview(false)
    setPlanCustomize(false)
    scrollToPane('avisos')
  }, [holdCatalog, scrollToPane])

  useEffect(() => {
    const state = location.state
    if (!state?.sellerCatalogPreview && !state?.panel && !state?.planWarning) return
    navigate('/tienda', { replace: true, state: null })
  }, [location.state, navigate])

  useEffect(() => {
    function onOpenFromPush() {
      openAvisos()
    }
    function onNotificationsChanged() {
      void refreshUnreadCount()
    }
    window.addEventListener(OPEN_SELLER_NOTIFICATIONS_EVENT, onOpenFromPush)
    window.addEventListener(SELLER_NOTIFICATIONS_CHANGED_EVENT, onNotificationsChanged)
    return () => {
      window.removeEventListener(OPEN_SELLER_NOTIFICATIONS_EVENT, onOpenFromPush)
      window.removeEventListener(SELLER_NOTIFICATIONS_CHANGED_EVENT, onNotificationsChanged)
    }
  }, [openAvisos, refreshUnreadCount])

  useEffect(() => {
    const token = getSellerToken()
    if (!token) return undefined
    let cancelled = false
    async function loadShell() {
      const cached = await readAccount('seller', accountIdFromToken(token))
      if (cancelled) return
      const next = cached?.sections?.perfil?.data
      if (next) setSellerSession(token, next)
      if (next) setProfile(next)
      if (cached?.sections) {
        seedSellerSections(cached.sections)
        const pending = Number(cached.sections.pedidos?.data?.pending_count)
        if (Number.isFinite(pending)) setPendingOrderCount(pending)
      }
      if (!cancelled) setSectionsReady(true)
      let nextProfile = null
      try {
        nextProfile = await refreshProfile()
      } catch {
        // The shell remains navigable while the profile request is unavailable.
      }
      if (cancelled || nextProfile?.subscription_active === false || readSection('seller', 'catalog')?.data) return
      try {
        const catalog = await fetchSellerCatalog(token)
        if (!cancelled) commitCatalog(catalog)
      } catch {
        if (!cancelled) setProductCount((current) => (current == null ? 0 : current))
      }
    }
    void loadShell()
    return () => { cancelled = true }
  }, [commitCatalog, refreshProfile])

  useEffect(() => {
    if (!profile) return
    commitShell({ profile, notificationCount, pendingOrderCount })
  }, [profile, notificationCount, pendingOrderCount, commitShell])

  useEffect(() => {
    if (!profile?.profile_completed) return undefined

    const token = getSellerToken()
    if (token) {
      startSellerPush(token)
      void refreshUnreadCount()
    }
    const stopEvents = token
      ? connectSellerEvents(
        token,
        (notification) => applySellerLiveNotification(notification, {
          previousNotificationCountRef,
          setNotificationCount,
          setLiveToasts,
        }),
        (event) => applySellerLiveData(event, {
          previousNotificationCountRef,
          setNotificationCount,
          setPendingOrderCount,
        }),
      )
      : () => {}

    return () => {
      stopEvents()
    }
  }, [profile?.profile_completed, refreshUnreadCount])

  useEffect(() => {
    const count = Number(catalogSnapshot?.data?.total_products)
    if (Number.isFinite(count)) setProductCount(count)
  }, [catalogSnapshot])

  useEffect(() => {
    if (!profile?.profile_completed || onCompletePage || profile?.subscription_active === false) return undefined
    const token = getSellerToken()
    if (!token) return undefined
    let cancelled = false
    async function refreshCount() {
      if (settledId === 'catalogo') return
      try {
        const catalog = await fetchSellerCatalog(token)
        if (!cancelled) commitCatalog(catalog)
      } catch {
        if (!cancelled) setProductCount((current) => (current == null ? 0 : current))
      }
    }
    window.addEventListener(SELLER_PRODUCTS_REFRESH_EVENT, refreshCount)
    return () => {
      cancelled = true
      window.removeEventListener(SELLER_PRODUCTS_REFRESH_EVENT, refreshCount)
    }
  }, [commitCatalog, onCompletePage, profile?.profile_completed, profile?.subscription_active, settledId])

  useEffect(() => {
    if (needsProducts) {
      wasLockedRef.current = true
      setScreen(null)
      setCatalogPreview(false)
      setPlanCustomize(false)
      setActiveId('catalogo')
      setSettledId('catalogo')
      return
    }
    if (!wasLockedRef.current) return
    wasLockedRef.current = false
    const frame = requestAnimationFrame(() => scrollToPane('catalogo'))
    return () => cancelAnimationFrame(frame)
  }, [needsProducts, scrollToPane])

  const returnToOrders = useCallback(() => {
    setShowLogoutConfirm(false)
    setConfigOpen(false)
    setScreen(null)
    setCatalogPreview(false)
    setPlanCustomize(false)
    setProfileHasSubsection(false)
    if (catalogHoldRef.current === 'lock') {
      setActiveId('catalogo')
      setSettledId('catalogo')
      return
    }
    setActiveId('pedidos')
    scrollToPane('pedidos')
  }, [scrollToPane])

  const atStoreHome = needsProducts
    ? activeId === 'catalogo' && settledId === 'catalogo'
    : activeId === 'pedidos' && settledId === 'pedidos'

  useDeviceBackToHome({
    active: !onCompletePage,
    isHome: !onCompletePage && atStoreHome
      && !screen && !catalogPreview && !planCustomize && !configOpen && !showLogoutConfirm,
    onBack: returnToOrders,
  })
  useDeviceBackHandler({
    active: catalogPreview,
    onBack: closeCatalogPreview,
  })
  useDeviceBackHandler({
    active: planCustomize,
    onBack: closePlanCustomize,
  })
  const sectionKey = onCompletePage ? null : visibleSectionKey({ screen, catalogPreview, activeId })
  const sectionRefreshing = useSectionRefreshing('seller', sectionKey)
  const refreshVisibleShell = useCallback(() => {
    const key = sectionKey || 'shell'
    return runSectionRefresh('seller', key, () => refreshProfile())
  }, [refreshProfile, sectionKey])

  const routeState = location.state
  const routeStamp = routeState?.sellerCatalogPreview || routeState?.panel || routeState?.planWarning
    ? `${location.key}:${routeState.sellerCatalogPreview ? '1' : ''}:${routeState.panel || ''}:${routeState.planWarning || ''}`
    : ''
  screenRef.current = screen
  if (screen) {
    if (presentedScreen !== screen || offcanvasLeaving) {
      setPresentedScreen(screen)
      setOffcanvasLeaving(false)
    }
  } else if (presentedScreen && !offcanvasLeaving) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setPresentedScreen(null)
    else setOffcanvasLeaving(true)
  }

  if (routeStamp && appliedRoute !== routeStamp) {
    setAppliedRoute(routeStamp)
    if (catalogHoldRef.current === 'lock') {
      setActiveId('catalogo')
      setSettledId('catalogo')
    } else if (catalogHoldRef.current !== 'wait' && routeState.sellerCatalogPreview) {
      setScreen(null)
      setCatalogPreview(true)
      setPlanCustomize(false)
    }
    if (!catalogHoldRef.current && (routeState.panel || routeState.planWarning)) {
      setProfileRequest({
        id: routeStamp,
        panel: routeState.panel || PROFILE_PANEL_IDS.plan,
        planWarning: routeState.planWarning || '',
      })
      setScreen('perfil')
      setCatalogPreview(false)
      setPlanCustomize(false)
    }
  }

  const showBottomNav = profile?.profile_completed !== false && !onCompletePage

  if (profile && !profile.profile_completed && !onCompletePage) {
    return <Navigate to="/tienda/completar-perfil" replace />
  }

  if (profile?.profile_completed && onCompletePage) {
    return <Navigate to={getSellerDefaultPath(profile)} replace />
  }

  if (!onCompletePage && location.pathname !== '/tienda') {
    return <Navigate to="/tienda" replace />
  }

  const sellerNavItems = getSellerNavItems(profile)
  const paymentUnderReview = profile?.subscription_active === false && !profile?.subscription_ends_at
  const subscriptionExpired = profile?.subscription_active === false
    && getSubscriptionHoursRemaining(profile) === 0
  const expiredLimited = subscriptionExpired
  const lockedNavIds = [
    ...[
      ['gestores', 'gestores'],
      ['mensajeros', 'mensajeros'],
      ['clientes', 'customers'],
      ['estadisticas', 'statistics'],
    ].filter(([, key]) => pluginLocked(profile, key)).map(([id]) => id),
    ...(expiredLimited ? ['catalogo', 'clientes', 'estadisticas', 'gestores', 'mensajeros'] : []),
  ]
  const lockHint = expiredLimited ? 'Renueva el plan para volver a usar esta sección' : 'Disponible con un plan superior'
  const readOnly = paymentUnderReview && !onCompletePage
  const navCovered = Boolean(screen)

  function syncPane(element) {
    if (scrollingToRef.current) return
    const width = element.clientWidth || 1
    const index = Math.min(SELLER_PANES.length - 1, Math.max(0, Math.round(element.scrollLeft / width)))
    const next = SELLER_PANES[index]?.id
    if (!next) return
    if (Math.abs(element.scrollLeft - width * index) > 2) return
    if (lockedNavIds.includes(next)) {
      scrollToPane(activeId === 'avisos' ? 'avisos' : 'pedidos')
      return
    }
    setActiveId((current) => (current === next ? current : next))
    setSettledId((current) => (current === next ? current : next))
  }

  function chooseConfig(id) {
    setConfigOpen(false)
    if (id === 'descargar-app') {
      openAppDownloadChoice(navigate, () => setDownloadOpen(true))
      return
    }
    if (id === 'acerca-de') {
      setAboutOpen(true)
      return
    }
    if (lockedNavIds.includes(id)) return
    openScreen(id)
  }

  function selectNav(id) {
    if (catalogHoldRef.current === 'wait') return
    if (catalogHoldRef.current === 'lock' && id !== 'catalogo') {
      holdCatalog()
      return
    }
    if (lockedNavIds.includes(id)) return
    scrollToPane(id)
  }

  const shell = (
    <SellerShell
      refreshing={sectionRefreshing}
      storeName={profile?.store_name || ''}
      subscriptionActive={profile?.subscription_active !== false}
      subscriptionExpired={subscriptionExpired}
      subscriptionNotice={onCompletePage && paymentUnderReview ? 'Tu pago está en verificación. Completa tu tienda; el catálogo se activa cuando se apruebe.' : ''}
      onConfigure={() => setConfigOpen((open) => !open)}
      configOpen={configOpen}
      showConfigSections={!onCompletePage}
      onConfigClose={() => setConfigOpen(false)}
      onChooseConfig={chooseConfig}
      onConfigLogout={() => {
        setConfigOpen(false)
        setShowLogoutConfirm(true)
      }}
      notificationCount={notificationCount}
      pendingOrderCount={pendingOrderCount}
      showBottomNav={showBottomNav}
      navItems={sellerNavItems}
      lockedNavIds={lockedNavIds}
      lockHint={lockHint}
      profilePhotoUrl={resolveMediaUrl(profile?.profile_photo_url) || ''}
      activeId={screen ? '' : activeId}
      onSelectNav={selectNav}
      navCovered={navCovered}
    >
      {onCompletePage ? (
        <SellerPageMotion
          context={{ profile, refreshProfile }}
          contentClassName={sellerMain}
        />
      ) : waitingForProductCount ? (
        <div className="flex h-full items-center justify-center">
          <LoadingState message="Revisando tu catálogo…" />
        </div>
      ) : needsProducts ? (
        <div className="flex h-full min-h-0 overflow-hidden">
          <SectionRefreshProvider>
            <SellerPane id="catalogo" quiet={Boolean(screen)}>
              {!screen ? <SellerCatalog /> : null}
            </SellerPane>
          </SectionRefreshProvider>
        </div>
      ) : (
        <div
          ref={scrollerRef}
          onScroll={(event) => syncPane(event.currentTarget)}
          onScrollEnd={(event) => syncPane(event.currentTarget)}
          className="seller-pane-scroller flex h-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <SectionRefreshProvider>
            <SellerPane id="pedidos" quiet={navCovered || settledId !== 'pedidos'}><SellerOrders /></SellerPane>
          </SectionRefreshProvider>
          <SectionRefreshProvider>
            <SellerPane id="catalogo" quiet={navCovered || settledId !== 'catalogo'}>
              {settledId === 'catalogo' && !screen && !lockedNavIds.includes('catalogo') ? <SellerCatalog /> : null}
            </SellerPane>
          </SectionRefreshProvider>
          <SectionRefreshProvider>
            <SellerPane id="clientes" quiet={navCovered || settledId !== 'clientes'}>{lockedNavIds.includes('clientes') ? null : <SellerCustomers />}</SellerPane>
          </SectionRefreshProvider>
          <SectionRefreshProvider>
            <SellerPane id="avisos" quiet={navCovered || settledId !== 'avisos'}><SellerNotifications active={!navCovered && settledId === 'avisos'} /></SellerPane>
          </SectionRefreshProvider>
        </div>
      )}
    </SellerShell>
  )

  return (
    <SellerPanelContext.Provider value={panelValue}>
      <SellerReadOnlyContext.Provider value={readOnly}>
        <SectionRefreshProvider fallback={refreshVisibleShell}>
          {shell}
          {presentedScreen ? (
            <SellerOffcanvas
              title={SCREEN_TITLE[presentedScreen]}
              onBack={closeScreen}
              showBack={presentedScreen !== 'perfil' || !profileHasSubsection}
              refreshing={sectionRefreshing}
              leaving={offcanvasLeaving}
              onExited={() => {
                if (screenRef.current) return
                setPresentedScreen(null)
                setOffcanvasLeaving(false)
              }}
            >
              {presentedScreen === 'temas' ? <SellerCatalogThemePanel onClose={closeScreen} /> : null}
              {presentedScreen === 'estadisticas' ? <SellerStats /> : null}
              {presentedScreen === 'gestores' ? <SellerGestores /> : null}
              {presentedScreen === 'mensajeros' ? <SellerMensajeros /> : null}
              {presentedScreen === 'perfil' ? <SellerProfile onSubsectionChange={setProfileHasSubsection} /> : null}
            </SellerOffcanvas>
          ) : null}
          <AboutAppOffcanvas open={aboutOpen} onClose={() => setAboutOpen(false)} />
          {downloadOpen ? <AppDownloadPrompt variant="dialog" open={downloadOpen} onClose={() => setDownloadOpen(false)} /> : null}
          <AnimatePresence>
            {catalogPreview ? (
              <motion.div
                key="seller-catalog-preview"
                initial={reducedMotion ? { x: 0 } : { x: '100%' }}
                animate={{ x: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { x: '100%' }}
                transition={{ duration: reducedMotion ? 0 : 0.32, ease: 'easeInOut' }}
                className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-brand-white"
              >
                <SellerCatalogPreview />
              </motion.div>
            ) : null}
          </AnimatePresence>
          {planCustomize ? (
            <div className="fixed inset-0 z-50 overflow-y-auto bg-brand-white">
              <SellerPlanCustomize onBack={closePlanCustomize} />
            </div>
          ) : null}
        </SectionRefreshProvider>

        <SellerNotificationToast
          toasts={liveToasts}
          aboveNav={showBottomNav && !navCovered}
          onDone={(id) => setLiveToasts((current) => current.filter((item) => item.id !== id))}
          onOpen={() => {
            setLiveToasts([])
            openAvisos()
          }}
        />

        {showLogoutConfirm && (
          <SellerLogoutModal
            onClose={() => setShowLogoutConfirm(false)}
            onConfirm={confirmLogout}
          />
        )}

        {needsProducts ? (
          <MinimumProductsModal productCount={productCount} profile={profile} />
        ) : null}
      </SellerReadOnlyContext.Provider>
    </SellerPanelContext.Provider>
  )
}
