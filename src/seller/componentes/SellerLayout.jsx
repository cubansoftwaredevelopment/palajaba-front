import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import SellerPageMotion from '../../motion/SellerPageMotion'
import { SectionRefreshProvider } from '../../session/SectionRefresh'
import { runSectionRefresh } from '../../session/sectionStore'
import { useSectionRefreshing, useSectionSnapshot } from '../../session/useSectionSnapshot'
import { useSectionRefresh } from '../../session/useSectionRefresh'
import { usePullToRefresh } from '../../shared/componentes/usePullToRefresh.js'
import SectionRefreshMascot from '../../shared/componentes/SectionRefreshMascot.jsx'
import { sellerFocusRing, sellerMain, sellerMainWithNav } from './sellerStyles.js'
import { SELLER_NAV } from '../utils/sellerNav.js'
import { SellerPanelContext } from './sellerPanel.js'
import SellerGestores from '../pages/SellerGestores.jsx'
import SellerOrders from '../pages/SellerOrders.jsx'
import SellerMensajeros from '../../mensajeros/pages/SellerMensajeros.jsx'
import SellerCustomers from '../pages/SellerCustomers.jsx'
import SellerNotifications from '../pages/SellerNotifications.jsx'
import SellerCatalog from '../../products/pages/SellerCatalog.jsx'
import SellerCatalogPreview from '../../products/pages/SellerCatalogPreview.jsx'
import SellerStats from '../../SellerStatistics/pages/SellerStats.jsx'
import SellerProfile from '../pages/SellerProfile.jsx'
import SellerPlanCustomize from '../pages/SellerPlanCustomize.jsx'
import SellerLoadingScreen from './SellerLoadingScreen.jsx'
import SellerLogoutModal from './SellerLogoutModal.jsx'
import SellerNotificationToast from './SellerNotificationToast.jsx'
import SellerShell from './SellerShell.jsx'
import StatePanel from '../../shared/componentes/StatePanel.jsx'
import { fetchSellerUnreadNotificationCount } from '../../seller/api.js'
import { fetchSellerProfile } from '../../auth/api.js'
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
import { bindPlanOpener, openPlanPanel, pluginLocked } from '../../subscriptions/utils/planPluginGate.js'
import { PROFILE_PANEL_IDS } from '../utils/sellerProfileHub.js'
import { SellerReadOnlyContext } from './sellerReadOnly.js'
import { BILLING_LABELS } from '../../admin/utils/admin.js'
import { getSellerPlan } from '../../subscriptions/utils/constants.js'
import { requestSellerOrdersRefresh } from '../utils/sellerOrdersRefresh.js'
import { requestSellerProductsRefresh } from '../utils/sellerProductsRefresh.js'
import {
  connectSellerEvents,
  OPEN_SELLER_NOTIFICATIONS_EVENT,
  SELLER_NOTIFICATIONS_CHANGED_EVENT,
  startSellerPush,
  stopSellerPush,
} from '../../live/utils'
import { startAccountSync } from '../../accountSync/run.js'
import { accountIdFromToken, readAccount } from '../../accountSync/store.js'
import { seedSellerSections } from '../utils/sellerAccountCache.js'

const PANE_SECTION = {
  pedidos: 'orders',
  mensajeros: 'mensajeros',
  clientes: 'customers',
  avisos: 'notifications',
}

const SCREEN_SECTION = {
  catalogo: 'catalog',
  estadisticas: 'stats',
  gestores: 'gestores',
  perfil: 'profile',
}

const SCREEN_TITLE = {
  catalogo: 'Catálogo',
  estadisticas: 'Estadísticas',
  gestores: 'Gestores',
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
      <div className={sellerMainWithNav}>{children}</div>
    </section>
  )
}

function SellerOffcanvas({ title, onBack, fill = false, refreshing = false, leaving = false, onExited, children }) {
  const refresh = useSectionRefresh()
  const { handlers } = usePullToRefresh(fill ? null : refresh)
  return (
    <div
      className={`fixed inset-0 z-40 flex flex-col bg-brand-white shadow-[-16px_0_40px_rgba(89,128,44,0.14)] ${
        leaving ? 'motion-safe:animate-seller-offcanvas-out' : 'motion-safe:animate-seller-offcanvas-in'
      }`}
      role="dialog"
      aria-modal={leaving ? undefined : true}
      aria-hidden={leaving || undefined}
      aria-label={title}
      onAnimationEnd={(event) => {
        if (event.target !== event.currentTarget) return
        if (event.animationName !== 'seller-offcanvas-out') return
        onExited?.()
      }}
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
      <div
        className={fill ? 'relative flex min-h-0 flex-1 flex-col overflow-hidden' : 'relative min-h-0 flex-1 overflow-y-auto overscroll-y-contain'}
        {...(fill ? {} : handlers)}
      >
        <SectionRefreshMascot active={refreshing} />
        {fill ? children : <div className={sellerMain}>{children}</div>}
      </div>
    </div>
  )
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
  const { snapshot: shellSnapshot, commit: commitShell } = useSectionSnapshot('seller', 'shell')
  const rememberedProfile = shellSnapshot?.data?.profile ?? getSellerProfile()
  const [profile, setProfile] = useState(rememberedProfile)
  const [loading, setLoading] = useState(!rememberedProfile)
  const [hydrated, setHydrated] = useState(false)
  const [loadError, setLoadError] = useState(null)
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)
  const [liveToasts, setLiveToasts] = useState([])
  const [notificationCount, setNotificationCount] = useState(shellSnapshot?.data?.notificationCount ?? 0)
  const [pendingOrderCount, setPendingOrderCount] = useState(shellSnapshot?.data?.pendingOrderCount ?? 0)
  const [activeId, setActiveId] = useState(SELLER_NAV[0].id)
  const [settledId, setSettledId] = useState(SELLER_NAV[0].id)
  const [configOpen, setConfigOpen] = useState(false)
  const [screen, setScreen] = useState(null)
  const [presentedScreen, setPresentedScreen] = useState(null)
  const [offcanvasLeaving, setOffcanvasLeaving] = useState(false)
  const screenRef = useRef(null)
  const [catalogPreview, setCatalogPreview] = useState(false)
  const [planCustomize, setPlanCustomize] = useState(false)
  const [orderSearch, setOrderSearch] = useState(null)
  const [profileRequest, setProfileRequest] = useState(null)
  const [appliedRoute, setAppliedRoute] = useState('')
  const previousNotificationCountRef = useRef(null)
  const scrollerRef = useRef(null)
  const scrollingToRef = useRef('')
  const slideFrameRef = useRef(0)

  useEffect(() => () => cancelAnimationFrame(slideFrameRef.current), [])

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

  const scrollToPane = useCallback((id) => {
    const scroller = scrollerRef.current
    const index = SELLER_NAV.findIndex((item) => item.id === id)
    if (!scroller || index < 0) return
    const width = scroller.clientWidth || 1
    const left = width * index
    const from = scroller.scrollLeft
    cancelAnimationFrame(slideFrameRef.current)
    setActiveId(id)
    if (Math.abs(from - left) <= 2) {
      scrollingToRef.current = ''
      delete scroller.dataset.sliding
      setSettledId(id)
      return
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      scrollingToRef.current = ''
      delete scroller.dataset.sliding
      scroller.scrollLeft = left
      setSettledId(id)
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
      setSettledId(id)
    }
    slideFrameRef.current = requestAnimationFrame(step)
  }, [])

  const openScreen = useCallback((id, options = {}) => {
    if (options.panel || options.planWarning) {
      setProfileRequest({
        id: Date.now(),
        panel: options.panel || null,
        planWarning: options.planWarning || '',
      })
    }
    setCatalogPreview(false)
    setPlanCustomize(false)
    setScreen(id)
  }, [])

  const closeScreen = useCallback(() => {
    setScreen(null)
    setCatalogPreview(false)
    setPlanCustomize(false)
  }, [])

  const openOrders = useCallback((target = '') => {
    const query = String(typeof target === 'string' ? target : target?.query || '').trim()
    const status = typeof target === 'string' ? '' : String(target?.status || '')
    if (query) setOrderSearch({ token: Date.now(), query, status })
    setScreen(null)
    setCatalogPreview(false)
    setPlanCustomize(false)
    scrollToPane('pedidos')
  }, [scrollToPane])

  const clearOrderSearch = useCallback(() => setOrderSearch(null), [])
  const clearProfileRequest = useCallback(() => setProfileRequest(null), [])
  const openCatalogPreview = useCallback(() => {
    setScreen('catalogo')
    setCatalogPreview(true)
  }, [])
  const closeCatalogPreview = useCallback(() => setCatalogPreview(false), [])
  const openPlanCustomize = useCallback(() => setPlanCustomize(true), [])
  const closePlanCustomize = useCallback(() => setPlanCustomize(false), [])

  const panelValue = useMemo(() => ({
    profile,
    refreshProfile,
    openPane: scrollToPane,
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
  ])

  useEffect(() => bindPlanOpener((message) => {
    openScreen('perfil', { panel: PROFILE_PANEL_IDS.plan, planWarning: message })
  }), [openScreen])

  const openAvisos = useCallback(() => {
    setScreen(null)
    setCatalogPreview(false)
    setPlanCustomize(false)
    scrollToPane('avisos')
  }, [scrollToPane])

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
    if (!token) {
      setHydrated(true)
      return undefined
    }
    let cancelled = false
    if (!getSellerProfile()) setLoading(true)

    function applyRecord(record) {
      if (cancelled || !record?.sections) return
      const next = record.sections.perfil?.data
      if (next) {
        setSellerSession(token, next)
        setProfile(next)
      }
      seedSellerSections(record.sections)
      const pending = Number(record.sections.pedidos?.data?.pending_count)
      if (Number.isFinite(pending)) setPendingOrderCount(pending)
      setLoadError(null)
      setLoading(false)
    }

    readAccount('seller', accountIdFromToken(token)).then((cached) => {
      if (cancelled) return
      applyRecord(cached)
      setHydrated(true)
      if (!cached?.sections?.perfil?.data && !getSellerProfile()) setLoading(true)
      else setLoading(false)
    })

    startAccountSync({
      role: 'seller',
      token,
      onAccount: (record) => {
        applyRecord(record)
        if (!cancelled) setHydrated(true)
      },
      onError: () => {
        if (cancelled) return
        setHydrated(true)
        setLoading(false)
        if (!getSellerProfile()) {
          setLoadError({
            title: 'No se pudo cargar tu tienda',
            message: 'No pudimos sincronizar tu cuenta. Lo reintentaremos en un minuto.',
            canRetry: true,
          })
        }
      },
    })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (!profile) return
    commitShell({ profile, notificationCount, pendingOrderCount })
  }, [profile, notificationCount, pendingOrderCount, commitShell])

  useEffect(() => {
    if (!profile?.profile_completed) return undefined

    const token = getSellerToken()
    if (token) startSellerPush(token)
    const stopEvents = token
      ? connectSellerEvents(token, (notification) => {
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
        }, (event) => {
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
        })
      : () => {}

    return () => {
      stopEvents()
    }
  }, [profile?.profile_completed])

  const onCompletePage = location.pathname === '/tienda/completar-perfil'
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
    if (routeState.sellerCatalogPreview) {
      setScreen('catalogo')
      setCatalogPreview(true)
      setPlanCustomize(false)
    }
    if (routeState.panel || routeState.planWarning) {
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

  if (!hydrated || loading) {
    return <SellerLoadingScreen />
  }

  if (loadError) {
    return (
      <main className="flex min-h-dvh flex-col bg-brand-white">
        <StatePanel
          variant="fullscreen"
          title={loadError.title}
          message={loadError.message}
          serviceError={loadError.isServiceError}
          onRetry={loadError.canRetry ? () => window.location.reload() : undefined}
        />
      </main>
    )
  }

  const showBottomNav = profile?.profile_completed && !onCompletePage

  if (!profile?.profile_completed && !onCompletePage) {
    return <Navigate to="/tienda/completar-perfil" replace />
  }

  if (profile?.profile_completed && onCompletePage) {
    return <Navigate to={getSellerDefaultPath(profile)} replace />
  }

  if (!onCompletePage && location.pathname !== '/tienda') {
    return <Navigate to="/tienda" replace />
  }

  const sellerNavItems = getSellerNavItems(profile)
  const lockedNavIds = [
    ['gestores', 'gestores'],
    ['mensajeros', 'mensajeros'],
    ['clientes', 'customers'],
    ['estadisticas', 'statistics'],
  ].filter(([, key]) => pluginLocked(profile, key)).map(([id]) => id)
  const paymentUnderReview = profile?.subscription_active === false && !profile?.subscription_ends_at
  const readOnly = profile?.subscription_active === false && !(onCompletePage && paymentUnderReview)
  const navCovered = Boolean(screen)

  function syncPane(element) {
    if (scrollingToRef.current) return
    const width = element.clientWidth || 1
    const index = Math.min(SELLER_NAV.length - 1, Math.max(0, Math.round(element.scrollLeft / width)))
    const next = SELLER_NAV[index]?.id
    if (!next) return
    if (Math.abs(element.scrollLeft - width * index) > 2) return
    setActiveId((current) => (current === next ? current : next))
    setSettledId((current) => (current === next ? current : next))
  }

  function chooseConfig(id) {
    setConfigOpen(false)
    if (lockedNavIds.includes(id)) {
      openPlanPanel(navigate)
      return
    }
    openScreen(id)
  }

  const shell = (
    <SellerShell
      refreshing={sectionRefreshing}
      storeName={profile.store_name}
      planName={getSellerPlan(profile).name}
      billingLabel={BILLING_LABELS[profile?.billing_period] ?? BILLING_LABELS.monthly}
      subscriptionActive={profile.subscription_active}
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
      onLockedNav={() => openPlanPanel(navigate)}
      profilePhotoUrl={resolveMediaUrl(profile.profile_photo_url) || ''}
      activeId={screen ? '' : activeId}
      onSelectNav={scrollToPane}
      navCovered={navCovered}
    >
      {onCompletePage ? (
        <SellerPageMotion
          context={{ profile, refreshProfile }}
          contentClassName={sellerMain}
        />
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
            <SellerPane id="mensajeros" quiet={navCovered || settledId !== 'mensajeros'}><SellerMensajeros /></SellerPane>
          </SectionRefreshProvider>
          <SectionRefreshProvider>
            <SellerPane id="clientes" quiet={navCovered || settledId !== 'clientes'}><SellerCustomers /></SellerPane>
          </SectionRefreshProvider>
          <SectionRefreshProvider>
            <SellerPane id="avisos" quiet={navCovered || settledId !== 'avisos'}><SellerNotifications /></SellerPane>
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
              fill={presentedScreen === 'catalogo'}
              refreshing={sectionRefreshing}
              leaving={offcanvasLeaving}
              onExited={() => {
                if (screenRef.current) return
                setPresentedScreen(null)
                setOffcanvasLeaving(false)
              }}
            >
              {presentedScreen === 'catalogo' ? <SellerCatalog /> : null}
              {presentedScreen === 'estadisticas' ? <SellerStats /> : null}
              {presentedScreen === 'gestores' ? <SellerGestores /> : null}
              {presentedScreen === 'perfil' ? <SellerProfile /> : null}
            </SellerOffcanvas>
          ) : null}
          {catalogPreview ? (
            <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-brand-white">
              <SellerCatalogPreview />
            </div>
          ) : null}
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
      </SellerReadOnlyContext.Provider>
    </SellerPanelContext.Provider>
  )
}
