import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import ConfigMenu from '../../shared/componentes/ConfigMenu.jsx'
import PillTabs from '../../shared/componentes/PillTabs.jsx'
import SlideOffcanvas from '../../shared/componentes/SlideOffcanvas.jsx'
import { prefersReducedMotion, usePaneScroller } from '../../shared/componentes/usePaneScroller.js'
import { formatOrderDateTime, parseApiDateTime } from '../../shared/utils/dates.js'
import NoticeDateFilter from '../../shared/componentes/NoticeDateFilter.jsx'
import SeenNotice from '../../shared/componentes/SeenNotice.jsx'
import SellerLogoutModal from '../../seller/componentes/SellerLogoutModal.jsx'
import SellerNotificationToast from '../../seller/componentes/SellerNotificationToast.jsx'
import { sellerBtnPrimary } from '../../seller/componentes/sellerStyles.js'
import LoadMoreSentinel from '../../shared/componentes/LoadMoreSentinel.jsx'
import { readSellerDark, retainSellerDarkClass, SELLER_THEME_EVENT } from '../../seller/componentes/sellerTheme.js'
import { fetchMensajeroMe, fetchMensajeroSummary, markMensajeroAlertRead, markMensajeroNoticeRead, startMensajeroBatch } from '../api'
import CompletedRouteModal from '../componentes/CompletedRouteModal.jsx'
import EvidenceGallery from '../componentes/EvidenceGallery.jsx'
import MessengerOrderFacts from '../componentes/MessengerOrderFacts.jsx'
import MensajeroProfile from '../componentes/MensajeroProfile.jsx'
import MensajeroRouteView from '../componentes/MensajeroRouteView.jsx'
import MensajeroOnboardingSheet from '../componentes/MensajeroOnboardingSheet.jsx'
import { clearMensajeroOnboarding, clearMensajeroSession, getMensajeroProfile, getMensajeroToken, MENSAJERO_PROFILE_CHANGE_EVENT, MENSAJERO_REVOKED_EVENT, mensajeroLoginPath, needsMensajeroOnboarding, revokeMensajeroSession, updateMensajeroProfile } from '../utils/session.js'
import { QUEUED_WRITE_SENT_EVENT } from '../../syncManager/index.js'
import { useRouteTelemetry } from '../utils/useRouteTelemetry.js'
import { connectMensajeroEvents, startMensajeroPush } from '../../live/utils'
import SectionRefreshMascot from '../../shared/componentes/SectionRefreshMascot.jsx'
import { useFormErrorToast } from '../../shared/componentes/useFormErrorToast.jsx'
import AboutAppOffcanvas from '../../appReleases/componentes/AboutAppOffcanvas.jsx'
import AppDownloadPrompt from '../../appReleases/componentes/AppDownloadPrompt.jsx'
import { isInNativeApp, openAppDownloadChoice } from '../../appReleases/utils/releases.js'
import { usePullToRefresh } from '../../shared/componentes/usePullToRefresh.js'
import { runSectionRefresh } from '../../session/sectionStore'
import { useSectionRefreshing, useSectionSnapshot } from '../../session/useSectionSnapshot'
import { accountIdFromToken, readAccount, writeAccount } from '../../syncManager/accountCache.js'
import { isNetworkOffline } from '../../syncManager/index.js'
import { vehicleLabel } from '../utils/constants.js'
import { useDeviceBackToHome } from '../../shared/componentes/useDeviceBackToHome.js'
import NetworkStatusRibbon from '../../syncManager/NetworkStatusRibbon.jsx'

const PANES = [
  { id: 'rutas', label: 'Rutas' },
  { id: 'avisos', label: 'Avisos' },
]

const PANEL_TABS = [
  { id: 'pending', label: 'Por hacer' },
  { id: 'done', label: 'Realizadas' },
]

const MESSENGER_MENU = [
  { id: 'perfil', label: 'Perfil' },
  { id: 'descargar-app', label: 'Descargar app' },
  { id: 'acerca-de', label: 'Acerca de' },
]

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
      <div className="mx-auto w-full max-w-md px-4 pt-14 pb-[calc(5.5rem+var(--safe-bottom))] sm:px-5">
        {children}
      </div>
    </section>
  )
}

const NOTICE_KEEP_READ_MS = 24 * 60 * 60 * 1000

function noticeCreatedInRange(value, from, to) {
  if (!from && !to) return true
  const date = parseApiDateTime(value)
  if (!date) return false
  if (from && date < new Date(`${from}T00:00:00`)) return false
  if (to && date > new Date(`${to}T23:59:59`)) return false
  return true
}

function noticeIsRecent(value) {
  const date = parseApiDateTime(value)
  if (!date) return false
  return Date.now() - date.getTime() < NOTICE_KEEP_READ_MS
}

function noticeMatchesDates(item, from, to) {
  return noticeCreatedInRange(item.created_at, from, to) || noticeCreatedInRange(item.closed_at, from, to)
}

function moneyLine(amounts) {
  const entries = Object.entries(amounts || {})
  if (!entries.length) return '0'
  return entries.map(([currency, amount]) => `${amount} ${currency}`).join(' · ')
}

function RouteOrderMarks({ orders }) {
  return (
    <ul className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
      {orders.map((order) => {
        const finished = order.assignment_status === 'closed'
        const code = order.code || String(order.id || '').slice(-6).toUpperCase()
        return (
          <li key={order.id} className="flex items-center gap-1">
            <span className="min-w-0 truncate text-sm font-bold tracking-wide text-brand-green">#{code}</span>
            <span
              className={`grid h-6 w-6 shrink-0 place-items-center ${finished ? 'text-brand-green' : 'text-yellow-600'}`}
              title={finished ? 'Terminado' : 'Pendiente'}
            >
              <span className="sr-only">{finished ? 'Terminado' : 'Pendiente'}</span>
              {finished ? (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" aria-hidden="true">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
                  <circle cx="12" cy="12" r="8.25" />
                  <path d="M12 8v4.5l2.5 1.5" />
                </svg>
              )}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

export default function MensajeroPanel() {
  const navigate = useNavigate()
  const { alias } = useParams()
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [downloadOpen, setDownloadOpen] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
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
  const [noticeFrom, setNoticeFrom] = useState('')
  const [noticeTo, setNoticeTo] = useState('')
  const [noticeLimit, setNoticeLimit] = useState(10)
  const [seenNoticeIds, setSeenNoticeIds] = useState([])
  const [data, setData] = useState(snapshot?.data ?? null)
  const summaryLoadedAtRef = useRef(0)
  const [error, setError] = useState('')
  const { showError, showWarning, toastNode } = useFormErrorToast({ layerClassName: '!z-[260]' })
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
    rowSelector: '.maplibregl-map, [data-pill-tabs]',
    onCommit(id) {
      setPane(id)
      setSettledId(id)
    },
  })

  const load = useCallback(async () => {
    summaryLoadedAtRef.current = Date.now()
    const accountId = accountIdFromToken(getMensajeroToken())
    async function localSummary() {
      if (!accountId) return null
      const record = await readAccount('mensajero', accountId)
      return record?.sections?.rutas?.data || null
    }
    try {
      if (isNetworkOffline()) {
        const cached = await localSummary()
        if (cached) {
          setData(cached)
          setError('')
        }
        return
      }
      const summary = await fetchMensajeroSummary()
      setData(summary)
      commit(summary)
      setError('')
      if (accountId) {
        const record = await readAccount('mensajero', accountId)
        const sections = { ...(record?.sections || {}) }
        sections.rutas = { ...(sections.rutas || {}), data: summary }
        await writeAccount('mensajero', accountId, sections)
      }
    } catch (err) {
      if (err?.status === 401) {
        revokeMensajeroSession()
        return
      }
      const cached = await localSummary()
      if (cached) {
        setData(cached)
        setError('')
        return
      }
      setError(err.message)
    }
  }, [commit])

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
  }, [load])

  useEffect(() => {
    if (pane !== 'avisos') return
    void load()
  }, [pane, load])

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
    const token = getMensajeroToken()
    if (!token) return undefined
    return connectMensajeroEvents(token, (notification) => {
      setToasts((current) => (
        current.some((item) => item.id === notification.id)
          ? current
          : [{ id: notification.id, title: notification.title, content: notification.content, senderMascot: true, notice: notification }, ...current]
      ))
      void load()
    }, () => {
      void load()
    })
  }, [load])

  useEffect(() => {
    scrollToPane(pane)
  }, [pane, scrollToPane])

  const allBatches = data?.batches || []
  const alerts = data?.notices || []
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

  const unreadNoticeCount = allBatches.filter((item) => item.status === 'in_progress' && !item.notice_read_at).length
    + alerts.filter((item) => !item.read_at).length
  const openRouteCount = allBatches.filter((item) => item.status === 'assigned' || item.status === 'in_progress').length
  const noticeDatesActive = Boolean(noticeFrom || noticeTo)
  const notices = allBatches.filter((item) => {
    if (item.status === 'cancelled' || item.status === 'assigned') return false
    if (!noticeDatesActive) {
      if (item.status === 'completed') return false
      if (item.notice_read_at && !seenNoticeIds.includes(item.id) && !noticeIsRecent(item.created_at) && !noticeIsRecent(item.closed_at)) return false
      return true
    }
    return noticeMatchesDates(item, noticeFrom, noticeTo)
  })
  const visibleNotices = notices.slice(0, noticeLimit)
  const visibleAlerts = alerts.filter((item) => {
    if (noticeDatesActive) return noticeCreatedInRange(item.created_at, noticeFrom, noticeTo)
    if (item.read_at && !seenNoticeIds.includes(item.id) && !noticeIsRecent(item.created_at)) return false
    return true
  })
  const showMoreNotices = Boolean(noticeFrom && noticeTo) && notices.length > 10 && visibleNotices.length < notices.length
  const routeDatesActive = Boolean(from || to)
  const batches = allBatches.filter((item) => {
    const pending = item.status !== 'completed'
    if (tab === 'pending' ? !pending : pending) return false
    if (!routeDatesActive) return true
    return noticeMatchesDates(item, from, to)
  })
  const visibleRouteOrders = batches.flatMap((item) => (item.orders || []).filter((order) => order.assignment_status !== 'cancelled'))
  const visibleRouteAmounts = {}
  for (const order of visibleRouteOrders) {
    const currency = order.fee_currency || 'CUP'
    visibleRouteAmounts[currency] = Math.round(((visibleRouteAmounts[currency] || 0) + (Number(order.fee_amount) || 0)) * 100) / 100
  }
  const visibleRouteKm = Math.round(batches.reduce((sum, item) => sum + (Number(item.km) || 0), 0) * 100) / 100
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

  async function markAlertRead(item) {
    if (!item || item.read_at) return item
    setSeenNoticeIds((current) => current.includes(item.id) ? current : [...current, item.id])
    const next = await markMensajeroAlertRead(item.id)
    if (data) {
      const updated = {
        ...data,
        notices: (data.notices || []).map((notice) => notice.id === item.id ? { ...notice, ...next } : notice),
      }
      setData(updated)
      commit(updated)
    }
    setToasts((current) => current.filter((toast) => toast.id !== item.id))
    return next
  }

  async function markRead(item) {
    if (item.notice_read_at) return item
    setSeenNoticeIds((current) => current.includes(item.id) ? current : [...current, item.id])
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
      if (!isInNativeApp()) {
        showWarning('No salgas del navegador ni apagues la pantalla para poder emitir tu ubicación en tiempo real.')
      }
    } catch (err) {
      const message = err?.message || 'No pudimos comenzar la ruta.'
      const text = String(message)
      if (err?.status === 409 && (text.includes('ruta en curso') || text.includes('no se puede iniciar'))) showError(text)
      else setError(text)
    }
  }

  const quiet = (id) => navCovered || settledId !== id

  return (
    <div className="flex h-dvh min-h-0 flex-col overflow-hidden bg-brand-white">
      {!navCovered ? (
        <div className="pointer-events-none fixed inset-x-0 top-0 z-40 flex justify-end px-4 pt-[max(0.75rem,var(--safe-top))]">
          <div className="pointer-events-auto">
            <ConfigMenu
              open={menuOpen}
              onToggle={() => setMenuOpen((open) => !open)}
              onClose={() => setMenuOpen(false)}
              items={MESSENGER_MENU}
              onChoose={(id) => {
                setMenuOpen(false)
                if (id === 'descargar-app') openAppDownloadChoice(navigate, () => setDownloadOpen(true))
                else if (id === 'acerca-de') setAboutOpen(true)
                else setScreen('perfil')
              }}
              onLogout={() => {
                setMenuOpen(false)
                setLogoutOpen(true)
              }}
            />
          </div>
        </div>
      ) : null}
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
              <p className="mt-3 text-sm font-semibold text-brand-carmelita">{visibleRouteOrders.length} por terminar · {moneyLine(visibleRouteAmounts)} por cobrar</p>
            ) : (
              <p className="mt-3 text-sm font-semibold text-brand-carmelita">{visibleRouteOrders.length} pedidos · {moneyLine(visibleRouteAmounts)} · {visibleRouteKm} km</p>
            )}
            {batches.length ? (
              <ul className="mt-4 flex flex-col divide-y divide-neutral-300">
                {batches.map((item) => {
                  const onRoute = item.status === 'in_progress'
                  const done = item.status === 'completed'
                  const tone = done ? 'bg-brand-carmelita' : onRoute ? 'bg-brand-green' : 'bg-brand-yellow'
                  const statusText = onRoute ? 'text-brand-green' : 'text-yellow-600'
                  const statusLabel = onRoute ? 'En ruta' : 'Pendiente'
                  const vehicle = onRoute ? (profile.vehicles || []).find((entry) => entry.id === item.vehicle_id) : null
                  const orders = (item.orders || []).filter((order) => order.assignment_status !== 'cancelled')
                  return (
                    <li key={item.id}>
                      <button type="button" onClick={() => openBatch(item)} className="flex w-full items-stretch text-left transition active:bg-black/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/40">
                        <span className={`my-3.5 w-1 shrink-0 rounded-full ${tone}`} aria-hidden="true" />
                        <span className="min-w-0 flex-1 py-3.5 pl-3">
                          <span className="flex justify-between gap-3">
                            <strong className="min-w-0 truncate text-brand-green">{orders.length} pedidos</strong>
                            {done ? null : (
                              <span className={`shrink-0 text-xs font-bold ${statusText}`}>{statusLabel}</span>
                            )}
                          </span>
                          <p className="mt-1 text-xs text-brand-carmelita/60">{formatOrderDateTime(done ? (item.closed_at || item.created_at) : item.created_at)}</p>
                          {vehicle ? (
                            <p className="mt-1 text-xs font-semibold text-brand-green">{vehicleLabel(vehicle.vehicle_type)}{vehicle.plate ? ` · ${vehicle.plate}` : ''}</p>
                          ) : null}
                          <RouteOrderMarks orders={orders} />
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-brand-carmelita/70">{routeDatesActive ? 'No hay rutas en esas fechas.' : 'Aún no tienes rutas.'}</p>
            )}
          </MessengerPane>
          <MessengerPane id="avisos" quiet={quiet('avisos')} onRefresh={refreshSummary}>
            {error ? <p className="mb-3 text-sm font-semibold text-red-700">{error}</p> : null}
            <NoticeDateFilter from={noticeFrom} to={noticeTo} onChange={(nextFrom, nextTo) => { setNoticeFrom(nextFrom || ''); setNoticeTo(nextTo || ''); setNoticeLimit(10) }} />
            {visibleAlerts.length || visibleNotices.length ? (
              <>
                {visibleAlerts.length ? (
                  <ul className="mt-4 space-y-3">
                    {visibleAlerts.map((item) => {
                      const unread = !item.read_at
                      const route = allBatches.find((entry) => entry.id === item.batch_id && entry.status !== 'cancelled')
                      return (
                        <SeenNotice key={item.id} active={!quiet('avisos')} noticeId={item.id} onSeen={(id) => { const notice = visibleAlerts.find((entry) => entry.id === id); if (notice) markAlertRead(notice).catch((err) => setError(err.message)) }}>
                          <li className={`rounded-2xl border p-4 ${unread ? 'border-brand-carmelita/25 border-l-[3px] bg-brand-yellow/10' : 'border-brand-green/12 bg-brand-white'}`}>
                            <div className="flex flex-wrap items-center gap-2">
                              {unread ? <span className="rounded-full bg-brand-carmelita px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-[0.04em] text-brand-white">Nueva</span> : null}
                              <h2 className="text-sm font-bold text-brand-green">{item.title}</h2>
                            </div>
                            <p className="mt-2 text-sm leading-relaxed text-brand-carmelita">{item.content}</p>
                            <p className="mt-2 text-xs text-brand-carmelita/70">{formatOrderDateTime(item.created_at)}</p>
                            {route ? (
                              <div className="mt-3 flex flex-wrap gap-2">
                                <button type="button" className={`${sellerBtnPrimary} !min-h-9 !w-auto !px-4 !py-2 !text-xs`} onClick={() => { markAlertRead(item).catch((err) => setError(err.message)); setScreen(null); setPane('rutas'); openBatch(route) }}>Ver en rutas</button>
                              </div>
                            ) : null}
                          </li>
                        </SeenNotice>
                      )
                    })}
                  </ul>
                ) : null}
                {visibleNotices.length ? (
              <ul className={`${visibleAlerts.length ? 'mt-3' : 'mt-4'} space-y-3`}>
                {visibleNotices.map((item) => {
                  const unread = !item.notice_read_at
                  return (
                    <SeenNotice key={item.id} active={!quiet('avisos')} noticeId={item.id} onSeen={(id) => { const notice = visibleNotices.find((entry) => entry.id === id); if (notice) markRead(notice).catch((err) => setError(err.message)) }}>
                    <li className={`rounded-2xl border p-4 ${unread ? 'border-brand-carmelita/25 border-l-[3px] bg-brand-yellow/10' : 'border-brand-green/12 bg-brand-white'}`}>
                      <div className="flex flex-wrap items-center gap-2">
                        {unread ? <span className="rounded-full bg-brand-carmelita px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-[0.04em] text-brand-white">Nueva</span> : null}
                        <h2 className="text-sm font-bold text-brand-green">{item.status === 'completed' ? 'Ruta terminada' : item.status === 'in_progress' ? 'Ruta en curso' : 'Mensajería asignada'}</h2>
                      </div>
                      <ul className="mt-3 space-y-2">
                        {(item.orders || []).map((order) => (
                          <li key={order.id} className="rounded-xl bg-brand-white/80 px-3 py-2.5 text-brand-carmelita">
                            <MessengerOrderFacts order={order} km={item.km} done={order.assignment_status === 'closed'} showItems />
                            <EvidenceGallery evidence={order.evidence} orderId={order.evidence ? order.id : ''} />
                          </li>
                        ))}
                      </ul>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" className={`${sellerBtnPrimary} !min-h-9 !w-auto !px-4 !py-2 !text-xs`} onClick={() => openNoticeRoute(item)}>Ver en rutas</button>
                      </div>
                    </li>
                    </SeenNotice>
                  )
                })}
              </ul>
                ) : null}
              </>
            ) : (
              <div className="flex flex-col items-center px-2 py-12 text-center">
                <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-brand-yellow/20 text-brand-green">
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
                    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                  </svg>
                </div>
                <p className="font-display text-lg font-bold text-brand-green">
                  {noticeDatesActive ? 'Sin avisos' : 'Estás al día'}
                </p>
                <p className="mt-2 max-w-xs text-sm leading-relaxed text-brand-carmelita/85">
                  {noticeDatesActive
                    ? 'No hay avisos en esas fechas.'
                    : 'Cuando te asignen una ruta, aparecerá aquí.'}
                </p>
              </div>
            )}
            <LoadMoreSentinel
              active={showMoreNotices}
              loading={false}
              onLoad={() => setNoticeLimit((current) => current + 10)}
              resetKey={visibleNotices.length}
              message="Cargando más avisos"
            />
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
        <AboutAppOffcanvas open={aboutOpen} onClose={() => setAboutOpen(false)} />
        {downloadOpen ? <AppDownloadPrompt variant="dialog" open={downloadOpen} onClose={() => setDownloadOpen(false)} /> : null}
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
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
              >
                <span className={`flex flex-col items-center justify-center gap-0.5 py-1.5 text-center text-[0.625rem] font-semibold leading-none sm:text-xs ${active ? 'text-brand-green' : 'text-brand-carmelita/65'}`}>
                  <span className={`relative flex h-[42px] w-[42px] items-center justify-center rounded-lg sm:h-[46px] sm:w-[46px] ${active ? 'bg-brand-green text-brand-white' : ''}`}>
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
                    {item.id === 'rutas' && openRouteCount > 0 ? (
                      <span className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-carmelita px-1 text-[0.6rem] font-bold leading-none text-brand-white" aria-label="Rutas pendientes">
                        {openRouteCount > 9 ? '9+' : openRouteCount}
                      </span>
                    ) : null}
                    {item.id === 'avisos' && unreadNoticeCount > 0 ? (
                      <span className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-carmelita px-1 text-[0.6rem] font-bold leading-none text-brand-white">
                        {unreadNoticeCount > 9 ? '9+' : unreadNoticeCount}
                      </span>
                    ) : null}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      </nav>
      {toastNode}
      <SellerNotificationToast
        toasts={toasts}
        aboveNav
        onDone={(id) => setToasts((current) => current.filter((item) => item.id !== id))}
        onOpen={(toast) => {
          setToasts([])
          if (toast?.notice) {
            setPane('avisos')
            setSettledId('avisos')
            scrollToPane('avisos')
            markAlertRead(toast.notice).catch((err) => setError(err.message))
            return
          }
          const item = toast?.batch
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
