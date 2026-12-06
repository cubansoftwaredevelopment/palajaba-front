import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import ConfigMenu from '../../shared/componentes/ConfigMenu.jsx'
import DarkModeSwitch from '../../shared/componentes/DarkModeSwitch.jsx'
import PillTabs from '../../shared/componentes/PillTabs.jsx'
import SlideOffcanvas from '../../shared/componentes/SlideOffcanvas.jsx'
import { prefersReducedMotion, usePaneScroller } from '../../shared/componentes/usePaneScroller.js'
import { formatOrderDateTime } from '../../shared/utils/dates.js'
import NoticeDateFilter from '../../shared/componentes/NoticeDateFilter.jsx'
import AppVersionBadge from '../../appReleases/componentes/AppVersionBadge.jsx'
import Logo, { TIGHT_HEADER_LOGO } from '../../shared/componentes/Logo.jsx'
import SellerLogoutModal from '../../seller/componentes/SellerLogoutModal.jsx'
import SellerNotificationToast from '../../seller/componentes/SellerNotificationToast.jsx'
import { sellerBtnPrimary, sellerBtnSecondary, sellerHeader, sellerHeaderInner } from '../../seller/componentes/sellerStyles.js'
import { readSellerDark, retainSellerDarkClass, SELLER_THEME_EVENT, writeSellerDark } from '../../seller/componentes/sellerTheme.js'
import { fetchMensajeroMe, fetchMensajeroSummary, markMensajeroNoticeRead, startMensajeroBatch } from '../api'
import CompletedRouteModal from '../componentes/CompletedRouteModal.jsx'
import EvidenceGallery from '../componentes/EvidenceGallery.jsx'
import OrderCourierCost from '../componentes/OrderCourierCost.jsx'
import MensajeroProfile from '../componentes/MensajeroProfile.jsx'
import MensajeroRouteView from '../componentes/MensajeroRouteView.jsx'
import MensajeroOnboardingSheet from '../componentes/MensajeroOnboardingSheet.jsx'
import { clearMensajeroOnboarding, clearMensajeroSession, getMensajeroProfile, getMensajeroToken, MENSAJERO_PROFILE_CHANGE_EVENT, MENSAJERO_REVOKED_EVENT, mensajeroLoginPath, needsMensajeroOnboarding, revokeMensajeroSession, updateMensajeroProfile } from '../utils/session.js'
import { QUEUED_WRITE_SENT_EVENT } from '../../syncManager/index.js'
import { useRouteTelemetry } from '../utils/useRouteTelemetry.js'
import { startMensajeroPush } from '../../live/utils'
import SectionRefreshMascot from '../../shared/componentes/SectionRefreshMascot.jsx'
import { usePullToRefresh } from '../../shared/componentes/usePullToRefresh.js'
import { runSectionRefresh } from '../../session/sectionStore'
import { useSectionRefreshing, useSectionSnapshot } from '../../session/useSectionSnapshot'
import { accountIdFromToken, readAccount } from '../../syncManager/accountCache.js'
import { useDeviceBackToHome } from '../../shared/componentes/useDeviceBackToHome.js'
import NetworkStatusRibbon from '../../syncManager/NetworkStatusRibbon.jsx'
import NetworkStatusIndicator from '../../syncManager/NetworkStatusIndicator.jsx'

const PANES = [
  { id: 'rutas', label: 'Rutas' },
  { id: 'avisos', label: 'Avisos' },
]

const PANEL_TABS = [
  { id: 'pending', label: 'Por hacer' },
  { id: 'done', label: 'Realizadas' },
]

const MESSENGER_MENU = [{ id: 'perfil', label: 'Perfil' }]

function MessengerPane({ id, quiet, onRefresh, children }) {
  const { handlers } = usePullToRefresh(quiet ? null : onRefresh)
  return (
    <section
      data-messenger-pane={id}
      aria-hidden={quiet ? true : undefined}
      inert={quiet || undefined}
      className="h-full w-full shrink-0 snap-start snap-always overflow-y-auto overscroll-y-contain"
      {...handlers}
    >
      <div className="mx-auto w-full max-w-md px-4 py-4 pb-[calc(5.5rem+var(--safe-bottom))] sm:px-5">
        {children}
      </div>
    </section>
  )
}

function moneyLine(amounts) {
  const entries = Object.entries(amounts || {})
  if (!entries.length) return '0'
  return entries.map(([currency, amount]) => `${amount} ${currency}`).join(' · ')
}

export default function MensajeroPanel() {
  const navigate = useNavigate()
  const { alias } = useParams()
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [dark, setDark] = useState(readSellerDark)
  const [profile, setProfile] = useState(getMensajeroProfile() || {})
  const [welcomeOpen, setWelcomeOpen] = useState(() => needsMensajeroOnboarding(getMensajeroProfile()?.id))
  const [pane, setPane] = useState('rutas')
  const [settledId, setSettledId] = useState('rutas')
  const [screen, setScreen] = useState(null)
  const [presentedScreen, setPresentedScreen] = useState(null)
  const [offcanvasLeaving, setOffcanvasLeaving] = useState(false)
  const [tab, setTab] = useState('pending')
  const { snapshot, commit } = useSectionSnapshot('mensajero', 'summary')
  const [from, setFrom] = useState(snapshot?.query?.from ?? '')
  const [to, setTo] = useState(snapshot?.query?.to ?? '')
  const [data, setData] = useState(snapshot?.data ?? null)
  const summaryLoadedAtRef = useRef(0)
  const [error, setError] = useState('')
  const [batch, setBatch] = useState(null)
  const [presentedBatch, setPresentedBatch] = useState(null)
  const [batchLeaving, setBatchLeaving] = useState(false)
  const [doneBatch, setDoneBatch] = useState(null)
  const [toasts, setToasts] = useState([])
  const [liveFix, setLiveFix] = useState(null)
  const [pendingPoints, setPendingPoints] = useState([])
  const { scrollerRef, scrollingToRef, scrollToPane } = usePaneScroller(PANES, {
    swipe: true,
    paneAttr: 'messengerPane',
    rowSelector: '.leaflet-container, [data-pill-tabs]',
    onCommit(id) {
      setPane(id)
      setSettledId(id)
    },
  })

  const load = useCallback(async () => {
    summaryLoadedAtRef.current = Date.now()
    try {
      const summary = await fetchMensajeroSummary({
        start: from ? `${from}T00:00:00` : undefined,
        end: to ? `${to}T23:59:59` : undefined,
      })
      setData(summary)
      commit(summary, { from, to })
      setError('')
    } catch (err) {
      if (err?.status === 401) {
        revokeMensajeroSession()
        return
      }
      setError(err.message)
    }
  }, [from, to, commit])

  useEffect(() => {
    function onRevoked() {
      navigate(mensajeroLoginPath(alias || getMensajeroProfile()?.username || ''), { replace: true })
    }
    window.addEventListener(MENSAJERO_REVOKED_EVENT, onRevoked)
    return () => window.removeEventListener(MENSAJERO_REVOKED_EVENT, onRevoked)
  }, [alias, navigate])

  useEffect(() => {
    function syncProfile(event) {
      if (event.detail) setProfile(event.detail)
    }
    function refreshAfterQueuedWrite(event) {
      if (!String(event.detail?.path || '').startsWith('/api/mensajeros/me/')) return
      void fetchMensajeroMe().then((nextProfile) => {
        setProfile(nextProfile)
        updateMensajeroProfile(nextProfile)
      }).catch(() => {})
    }
    window.addEventListener(MENSAJERO_PROFILE_CHANGE_EVENT, syncProfile)
    window.addEventListener(QUEUED_WRITE_SENT_EVENT, refreshAfterQueuedWrite)
    return () => {
      window.removeEventListener(MENSAJERO_PROFILE_CHANGE_EVENT, syncProfile)
      window.removeEventListener(QUEUED_WRITE_SENT_EVENT, refreshAfterQueuedWrite)
    }
  }, [])

  useEffect(() => {
    const token = getMensajeroToken()
    if (!token) return undefined
    let cancelled = false
    readAccount('mensajero', accountIdFromToken(token)).then((cached) => {
      if (cancelled || !cached) return
      if (cached.sections?.perfil?.data) setProfile(cached.sections.perfil.data)
      if (cached.sections?.rutas?.data) setData(cached.sections.rutas.data)
    })
    void fetchMensajeroMe().then((nextProfile) => {
      if (cancelled) return
      setProfile(nextProfile)
      updateMensajeroProfile(nextProfile)
    }).catch((err) => {
      if (!cancelled && err?.status === 401) revokeMensajeroSession()
    })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    void load()
  }, [from, to, load])

  useEffect(() => {
    function refreshWhenVisible() {
      if (document.visibilityState === 'hidden' || Date.now() - summaryLoadedAtRef.current < 2000) return
      void load()
    }
    window.addEventListener('focus', refreshWhenVisible)
    window.addEventListener('pageshow', refreshWhenVisible)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      window.removeEventListener('focus', refreshWhenVisible)
      window.removeEventListener('pageshow', refreshWhenVisible)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [load])

  const refreshSummary = useCallback(
    () => runSectionRefresh('mensajero', 'summary', () => load()),
    [load],
  )
  const refreshProfile = useCallback(
    () => runSectionRefresh('mensajero', 'profile', async () => {
      try {
        const next = await fetchMensajeroMe()
        setProfile(next)
        updateMensajeroProfile(next)
        setError('')
      } catch (err) {
        if (err?.status === 401) {
          revokeMensajeroSession()
          return
        }
        setError(err.message)
      }
    }),
    [],
  )

  useEffect(() => {
    function sync() { setDark(readSellerDark()) }
    window.addEventListener(SELLER_THEME_EVENT, sync)
    return () => window.removeEventListener(SELLER_THEME_EVENT, sync)
  }, [])

  useLayoutEffect(() => {
    const release = retainSellerDarkClass(dark)
    return release
  }, [dark])

  useEffect(() => {
    startMensajeroPush().catch(() => {})
  }, [])

  useEffect(() => {
    scrollToPane(pane)
  }, [pane, scrollToPane])

  const allBatches = data?.batches || []
  const runningBatch = allBatches.find((item) => item.status === 'in_progress') || (batch?.status === 'in_progress' ? batch : null)
  const seedRef = useRouteTelemetry(runningBatch?.id || '', Boolean(runningBatch), {
    onFix: setLiveFix,
    onPending: setPendingPoints,
    onClosed: () => { load() },
  })
  seedRef.current = runningBatch?.points?.[runningBatch.points.length - 1] || null
  useEffect(() => {
    setLiveFix(null)
  }, [runningBatch?.id])

  const summaryRefreshing = useSectionRefreshing('mensajero', 'summary')
  const profileRefreshing = useSectionRefreshing('mensajero', 'profile')
  const [trackedPane, setTrackedPane] = useState(pane)
  if (trackedPane !== pane) {
    setTrackedPane(pane)
    setSettledId(pane)
  }

  if (screen) {
    if (presentedScreen !== screen || offcanvasLeaving) {
      setPresentedScreen(screen)
      setOffcanvasLeaving(false)
    }
  } else if (presentedScreen && !offcanvasLeaving) {
    if (prefersReducedMotion()) setPresentedScreen(null)
    else setOffcanvasLeaving(true)
  }

  const routeOpen = Boolean(batch && batch.status !== 'completed')
  if (routeOpen) {
    if (presentedBatch !== batch || batchLeaving) {
      setPresentedBatch(batch)
      setBatchLeaving(false)
    }
  } else if (presentedBatch && !batchLeaving) {
    if (prefersReducedMotion()) setPresentedBatch(null)
    else setBatchLeaving(true)
  }

  const notices = allBatches.filter((item) => item.status !== 'completed')
  const unreadNotices = notices.filter((item) => !item.notice_read_at)
  const batches = allBatches.filter((item) => (tab === 'pending' ? item.status !== 'completed' : item.status === 'completed'))
  const navCovered = Boolean(presentedScreen || screen || presentedBatch || batch)

  const returnToRoutes = useCallback(() => {
    setScreen(null)
    setBatch(null)
    setDoneBatch(null)
    setMenuOpen(false)
    setLogoutOpen(false)
    setPane('rutas')
    setSettledId('rutas')
    scrollToPane('rutas')
  }, [scrollToPane])

  useDeviceBackToHome({
    isHome: pane === 'rutas' && settledId === 'rutas' && !screen && !batch && !doneBatch && !menuOpen && !logoutOpen,
    onBack: returnToRoutes,
  })

  function syncPane(element) {
    if (scrollingToRef.current) return
    const width = element.clientWidth || 1
    const index = Math.min(PANES.length - 1, Math.max(0, Math.round(element.scrollLeft / width)))
    if (Math.abs(element.scrollLeft - width * index) > 2) return
    const next = PANES[index]?.id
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
    setPane(id)
  }

  function replaceBatch(next) {
    if (!data) return
    const updated = {
      ...data,
      batches: (data.batches || []).map((item) => item.id === next.id ? next : item),
    }
    setData(updated)
    commit(updated, { from, to })
    setBatch((current) => current?.id === next.id ? next : current)
  }

  async function markRead(item) {
    if (item.notice_read_at) return item
    const next = await markMensajeroNoticeRead(item.id)
    replaceBatch(next)
    setToasts((current) => current.filter((toast) => toast.id !== item.id))
    return next
  }

  function openBatch(item) {
    if (item?.status === 'completed') {
      setError('')
      setDoneBatch(item)
      return
    }
    setBatch(item)
  }

  function openNoticeRoute(item) {
    markRead(item).catch((err) => setError(err.message))
    setScreen(null)
    setPane('rutas')
    openBatch(item)
  }

  async function begin(vehicleId) {
    if (!batch) return
    try {
      const next = await startMensajeroBatch(batch.id, vehicleId)
      setBatch(next)
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  const quiet = (id) => navCovered || settledId !== id

  return (
    <div className="flex h-dvh min-h-0 flex-col overflow-hidden bg-brand-white">
      <header className={sellerHeader}>
        <div className={`${sellerHeaderInner} relative`}>
          <div className="flex shrink-0 flex-col items-center gap-px">
            <div className="flex items-center gap-1.5">
              <Logo tight priority className={TIGHT_HEADER_LOGO} />
              <NetworkStatusIndicator />
            </div>
            <AppVersionBadge />
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <DarkModeSwitch
              on={dark}
              onToggle={() => {
                const next = !dark
                writeSellerDark(next)
                setDark(next)
              }}
            />
            <ConfigMenu
              open={menuOpen}
              onToggle={() => setMenuOpen((open) => !open)}
              onClose={() => setMenuOpen(false)}
              items={MESSENGER_MENU}
              onChoose={() => {
                setMenuOpen(false)
                setScreen('perfil')
              }}
              onLogout={() => {
                setMenuOpen(false)
                setLogoutOpen(true)
              }}
            />
          </div>
        </div>
      </header>
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <SectionRefreshMascot active={summaryRefreshing} />
        <div
          ref={scrollerRef}
          onScroll={(event) => syncPane(event.currentTarget)}
          className="seller-pane-scroller flex h-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <MessengerPane id="rutas" quiet={quiet('rutas')} onRefresh={refreshSummary}>
            {error ? <p className="mb-3 text-sm font-semibold text-red-700">{error}</p> : null}
            <h1 className="mb-5 text-center font-script text-7xl leading-[1.05] text-brand-carmelita sm:text-8xl">Rutas</h1>
            <PillTabs ariaLabel="Mensajerías" value={tab} onChange={setTab} options={PANEL_TABS} />
            <NoticeDateFilter from={from} to={to} onChange={(nextFrom, nextTo) => { setFrom(nextFrom || ''); setTo(nextTo || '') }} />
            {tab === 'pending' ? (
              <p className="mt-3 text-sm font-semibold text-brand-carmelita">{data?.pending_count || 0} por terminar · {moneyLine(data?.pending_amounts)} por cobrar</p>
            ) : (
              <p className="mt-3 text-sm font-semibold text-brand-carmelita">{data?.done_count || 0} pedidos · {moneyLine(data?.done_amounts)} · {data?.km || 0} km</p>
            )}
            <ul className="mt-4 space-y-2">
              {batches.map((item) => {
                const names = tab === 'done'
                  ? (item.orders || []).map((order) => order.buyer_name).filter(Boolean).join(', ')
                  : ''
                return (
                  <li key={item.id}>
                    <button type="button" className="w-full rounded-2xl border border-brand-green/12 bg-brand-white px-3 py-3 text-left" onClick={() => openBatch(item)}>
                      <span className="font-bold text-brand-carmelita">{item.orders?.length || 0} pedidos</span>
                      {tab === 'done' ? (
                        <>
                          {names ? <span className="mt-1 block text-sm text-brand-carmelita/80">{names}</span> : null}
                          <span className="mt-1 block text-sm text-brand-carmelita/70">{formatOrderDateTime(item.closed_at || item.created_at)}</span>
                        </>
                      ) : (
                        <span className="mt-1 block text-sm text-brand-carmelita/80">{item.status === 'in_progress' ? 'En ruta' : 'Asignada'}</span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          </MessengerPane>
          <MessengerPane id="avisos" quiet={quiet('avisos')} onRefresh={refreshSummary}>
            {error ? <p className="mb-3 text-sm font-semibold text-red-700">{error}</p> : null}
            <h1 className="mb-5 text-center font-script text-7xl leading-[1.05] text-brand-carmelita sm:text-8xl">Avisos</h1>
            {notices.length ? (
              <ul className="space-y-3">
                {notices.map((item) => {
                  const unread = !item.notice_read_at
                  return (
                    <li key={item.id} className={`rounded-2xl border p-4 ${unread ? 'border-brand-carmelita/25 border-l-[3px] bg-brand-yellow/10' : 'border-brand-green/12 bg-brand-white'}`}>
                      <div className="flex flex-wrap items-center gap-2">
                        {unread ? <span className="rounded-full bg-brand-carmelita px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-[0.04em] text-brand-white">Nueva</span> : null}
                        <h2 className="text-sm font-bold text-brand-green">{item.status === 'in_progress' ? 'Ruta en curso' : 'Mensajería asignada'}</h2>
                      </div>
                      <ul className="mt-3 space-y-2">
                        {(item.orders || []).map((order) => (
                          <li key={order.id} className="rounded-xl bg-brand-white/80 px-3 py-2 text-sm text-brand-carmelita">
                            <p className="font-semibold">#{order.code} · {order.buyer_name}</p>
                            {(order.items || []).length ? <p className="mt-0.5">{order.items.map((product) => `${product.quantity}× ${product.name}`).join(', ')}</p> : null}
                            {order.address ? <p className="mt-0.5">{order.address}</p> : null}
                            {order.phone ? <p className="mt-0.5">{order.phone}</p> : null}
                            <OrderCourierCost order={order} km={item.km} done={order.assignment_status === 'closed'} />
                            <EvidenceGallery evidence={order.evidence} orderId={order.evidence ? order.id : ''} />
                          </li>
                        ))}
                      </ul>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" className={`${sellerBtnPrimary} !min-h-9 !w-auto !px-4 !py-2 !text-xs`} onClick={() => openNoticeRoute(item)}>Ver en rutas</button>
                        {unread ? <button type="button" className={`${sellerBtnSecondary} !min-h-9 !w-auto !px-4 !py-2 !text-xs`} onClick={() => markRead(item).catch((err) => setError(err.message))}>Marcar como leída</button> : null}
                      </div>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="rounded-2xl bg-brand-white p-5 text-sm text-brand-carmelita/70">Aún no tienes avisos.</p>
            )}
          </MessengerPane>
        </div>
        {presentedBatch ? (
          <SlideOffcanvas
            title="Ruta"
            leaving={batchLeaving}
            blockWhileLeaving
            onBack={() => setBatch(null)}
            onExited={() => {
              if (routeOpen) return
              setPresentedBatch(null)
              setBatchLeaving(false)
            }}
            contentClassName="mx-auto w-full max-w-md px-4 py-4 pb-6 sm:px-5"
          >
            <MensajeroRouteView
              batch={routeOpen ? batch : presentedBatch}
              vehicles={profile.vehicles || []}
              onStart={begin}
              onChanged={async () => { await load(); setBatch(null) }}
              liveFix={(routeOpen ? batch : presentedBatch).id === runningBatch?.id ? liveFix : null}
              pendingPoints={(routeOpen ? batch : presentedBatch).id === runningBatch?.id ? pendingPoints : []}
            />
          </SlideOffcanvas>
        ) : null}
        {presentedScreen === 'perfil' ? (
          <SlideOffcanvas
            title="Perfil"
            leaving={offcanvasLeaving}
            blockWhileLeaving
            refreshing={profileRefreshing}
            onRefresh={refreshProfile}
            onBack={() => setScreen(null)}
            onExited={() => {
              if (screen) return
              setPresentedScreen(null)
              setOffcanvasLeaving(false)
            }}
            contentClassName="mx-auto w-full max-w-md px-4 py-4 sm:px-5"
          >
            <MensajeroProfile profile={profile} onChange={(next) => { setProfile(next); updateMensajeroProfile(next) }} />
          </SlideOffcanvas>
        ) : null}
      </div>
      <nav
        className={`fixed bottom-0 left-0 right-0 z-30 border-t border-brand-green/10 bg-brand-white/95 shadow-[0_-4px_24px_rgba(89,128,44,0.08)] backdrop-blur-md ${navCovered ? 'invisible' : ''}`}
        style={{ paddingBottom: 'max(0.375rem, var(--safe-bottom))' }}
        aria-label="Secciones del mensajero"
        inert={navCovered || undefined}
      >
        <NetworkStatusRibbon />
        <div className="mx-auto flex w-full max-w-md items-stretch">
          {PANES.map((item) => {
            const active = !screen && pane === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectPane(item.id)}
                className="min-w-0 flex-1"
                aria-current={active ? 'page' : undefined}
              >
                <span className={`flex flex-col items-center justify-center gap-0.5 py-1.5 text-center text-[0.625rem] font-semibold leading-none sm:text-xs ${active ? 'text-brand-green' : 'text-brand-carmelita/65'}`}>
                  <span className={`relative flex h-8 w-8 items-center justify-center rounded-lg sm:h-9 sm:w-9 ${active ? 'bg-brand-green text-brand-white' : ''}`}>
                    {item.id === 'avisos' ? (
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
                        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                      </svg>
                    ) : (
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
                        <path d="M15 18H9" />
                        <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
                        <circle cx="17" cy="18" r="2" />
                        <circle cx="7" cy="18" r="2" />
                      </svg>
                    )}
                    {item.id === 'avisos' && unreadNotices.length > 0 ? (
                      <span className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-carmelita px-1 text-[0.6rem] font-bold leading-none text-brand-white">
                        {unreadNotices.length > 9 ? '9+' : unreadNotices.length}
                      </span>
                    ) : null}
                  </span>
                  {item.label}
                </span>
              </button>
            )
          })}
        </div>
      </nav>
      <SellerNotificationToast
        toasts={toasts}
        aboveNav
        onDone={(id) => setToasts((current) => current.filter((item) => item.id !== id))}
        onOpen={(toast) => {
          const item = toast?.batch
          setToasts([])
          if (!item) return
          openNoticeRoute(item)
        }}
      />
      {doneBatch || batch?.status === 'completed' ? (
        <CompletedRouteModal
          batch={doneBatch || batch}
          vehicles={profile.vehicles || []}
          onClose={() => {
            setDoneBatch(null)
            if (batch?.status === 'completed') setBatch(null)
          }}
        />
      ) : null}
      {welcomeOpen ? (
        <MensajeroOnboardingSheet
          profile={profile}
          onChange={(next) => { setProfile(next); updateMensajeroProfile(next) }}
          onDone={() => {
            clearMensajeroOnboarding()
            setWelcomeOpen(false)
          }}
        />
      ) : null}
      {logoutOpen ? (
        <SellerLogoutModal
          onClose={() => setLogoutOpen(false)}
          onConfirm={() => {
            clearMensajeroSession()
            navigate('/', { replace: true })
          }}
        />
      ) : null}
    </div>
  )
}
