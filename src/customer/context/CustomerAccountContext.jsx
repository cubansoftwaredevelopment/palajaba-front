import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { fetchCustomerOrders, fetchCustomerProfile, fetchCustomerPaymentNotifications, markCustomerPaymentNotificationRead, markAllCustomerPaymentNotificationsRead } from '../api.js'
import { getCustomerProfile, getCustomerToken, updateCustomerProfile } from '../utils/customerAuth.js'
import { customerAccountPath } from '../utils/customerAccountPath.js'
import { buzzStoredCustomerNotices, showCustomerBrowserNotice } from '../utils/customerNotices.js'
import { accountIdFromToken, readAccount } from '../../syncManager/accountCache.js'
import { fetchMarketplaceProduct } from '../../buyer/api.js'
import { CUSTOMER_NOTICES_EVENT, publishCustomerNotices, upsertCustomerNotice } from '../../buyer/componentes/BuyerHeaderTools.jsx'
import { needsBuyerOrderAttention } from '../utils/constants.js'
import { getBuyerLocation } from '../../buyer/utils/buyerLocation.js'
import { runSectionRefresh } from '../../session/sectionStore'
import { useSectionSnapshot } from '../../session/useSectionSnapshot'
import { parseApiDateTime } from '../../shared/utils/dates.js'
import { getUserFacingMessage } from '../../shared/utils/userFacingError.js'
import { isCustomerAccountPath } from '../../motion/RouteMotion'
import {
  connectCustomerEvents,
  OPEN_CUSTOMER_AVISOS_EVENT,
  startCustomerPush,
  stopCustomerPush,
} from '../../live/utils'

const CUSTOMER_ORDER_PAGE = 10
const CUSTOMER_NOTICE_PAGE = 10
const CUSTOMER_PANES = new Set(['marketplace', 'pedidos', 'favoritos', 'avisos'])

function routeIntentKey(location) {
  const state = location.state
  if (!state || typeof state !== 'object') return ''
  if (state.pane || state.screen || state.storePath || state.focusQvaPay) return location.key
  return ''
}

function applyCustomerRouteState(state, api) {
  const wantsPedidos = state?.pane === 'pedidos' || state?.screen === 'pedidos'
  const wantsFavorites = state?.pane === 'favoritos' || state?.screen === 'favoritos'
  if (wantsPedidos) api.setPane('pedidos')
  else if (wantsFavorites) api.setPane('marketplace')
  else if (CUSTOMER_PANES.has(state?.pane)) api.setPane(state.pane)
  if (state?.focusQvaPay) {
    api.setScreen('perfil')
    api.setFocusQvaPay(true)
  } else if (wantsFavorites) {
    api.setScreen('favoritos')
  } else if (state?.screen === 'direcciones' || state?.screen === 'perfil') {
    api.setScreen(state.screen)
  } else {
    api.setScreen(null)
  }
  if (typeof state?.storePath === 'string' && state.storePath.startsWith('/')) {
    api.setStorePath(state.storePath)
  }
}

function noticeOnLocalDay(value, from, to) {
  const date = parseApiDateTime(value)
  if (!date) return false
  if (from && date < new Date(`${from}T00:00:00`)) return false
  if (to && date > new Date(`${to}T23:59:59.999`)) return false
  return true
}

async function loadCustomerFavorites(customer) {
  const buyerLocation = getBuyerLocation()
  const ids = customer.favorite_product_ids ?? []
  const savedById = new Map((customer.favorites ?? []).map((product) => [product.id, product]))
  if (!(buyerLocation?.province?.id && buyerLocation?.municipality?.id && ids.length)) {
    return ids.map((id) => ({ ...(savedById.get(id) ?? { id, name: 'Oferta guardada' }), unavailable_in_municipality: true }))
  }
  const results = await Promise.allSettled(ids.map((productId) => fetchMarketplaceProduct({
    productId,
    provinceId: buyerLocation.province.id,
    municipalityId: buyerLocation.municipality.id,
  })))
  return results.map((result, index) => {
    if (result.status !== 'fulfilled') {
      return { ...(savedById.get(ids[index]) ?? { id: ids[index], name: 'Oferta guardada' }), unavailable_in_municipality: buyerLocation.municipality.name }
    }
    return result.value.pickup_required
      ? { ...result.value, warning_municipality: buyerLocation.municipality.name }
      : result.value
  })
}

async function fetchCustomerNoticesForDates(token, from, to) {
  const collected = []
  let before = ''
  for (let page = 0; page < 20; page += 1) {
    const result = await fetchCustomerPaymentNotifications(token, {
      unread: false,
      before,
      limit: 50,
      paged: true,
    })
    const items = Array.isArray(result?.items) ? result.items : []
    if (!items.length) break
    let olderThanStart = false
    for (const item of items) {
      if (noticeOnLocalDay(item.created_at, from, to)) collected.push(item)
      if (from && !noticeOnLocalDay(item.created_at, from, '')) olderThanStart = true
    }
    if (!result?.has_more || olderThanStart) break
    before = items.at(-1)?.created_at || ''
    if (!before) break
  }
  return collected
}

function beginNoticeLoad({ append, silent, setLoadingMoreNotices, setNotificationsLoading, setNotificationsError }) {
  if (append) setLoadingMoreNotices(true)
  else if (!silent) {
    setNotificationsLoading(true)
    setNotificationsError('')
  }
}

async function applyNoticePage({
  token, append, before, noticeDateFrom, noticeDateTo, requestId, noticesRequestRef,
  setPaymentNotifications, setNoticesHasMore, setNoticesRangeTotal, setNoticesUnreadTotal,
}) {
  if ((noticeDateFrom || noticeDateTo) && !append) {
    const [items, unreadPage] = await Promise.all([
      fetchCustomerNoticesForDates(token, noticeDateFrom, noticeDateTo),
      fetchCustomerPaymentNotifications(token, { paged: true, unread: true, limit: 1 }).catch(() => null),
    ])
    if (requestId !== noticesRequestRef.current) return
    setPaymentNotifications(items)
    setNoticesHasMore(false)
    setNoticesRangeTotal(items.length)
    if (unreadPage && !Array.isArray(unreadPage)) setNoticesUnreadTotal(Number(unreadPage.unread_total) || 0)
    return
  }
  const page = await fetchCustomerPaymentNotifications(token, {
    paged: true, unread: true, before: append ? before : '', limit: CUSTOMER_NOTICE_PAGE,
  })
  const items = Array.isArray(page) ? page : (Array.isArray(page?.items) ? page.items : [])
  if (!append && requestId !== noticesRequestRef.current) return
  setPaymentNotifications((current) => (append ? [...current, ...items] : items))
  setNoticesHasMore(Boolean(page?.has_more))
  if (!append && page && !Array.isArray(page)) {
    setNoticesRangeTotal(Number(page.total) || 0)
    setNoticesUnreadTotal(Number(page.unread_total) || 0)
  }
}

function failNoticeLoad({ cause, append, silent, requestId, noticesRequestRef, setNotificationsError, setPaymentNotifications, setNoticesHasMore }) {
  if (append || silent || requestId !== noticesRequestRef.current) return
  setNotificationsError(getUserFacingMessage(cause, 'No pudimos cargar tus avisos.'))
  setPaymentNotifications([])
  setNoticesHasMore(false)
}

const CustomerAccountContext = createContext(null)

export function CustomerAccountProvider({ children }) {
  const navigate = useNavigate()
  const location = useLocation()
  const token = getCustomerToken()
  const [pane, setPane] = useState('marketplace')
  const [screen, setScreen] = useState(null)
  const [storePath, setStorePath] = useState('')
  const [focusQvaPay, setFocusQvaPay] = useState(false)
  const appliedRouteRef = useRef('')
  const section = screen === 'direcciones' ? 'direcciones' : pane
  const routeStamp = routeIntentKey(location)
  const { snapshot, commit } = useSectionSnapshot('customer', 'account')
  const cachedAccount = snapshot?.data
  const cachedProfile = cachedAccount?.profile ?? null
  const savedNoticeQuery = snapshot?.query ?? {}
  const [profile, setProfile] = useState(cachedProfile)
  const [orders, setOrders] = useState(cachedAccount?.orders ?? [])
  const [ordersHasMore, setOrdersHasMore] = useState(cachedAccount?.ordersHasMore ?? false)
  const [ordersAttention, setOrdersAttention] = useState(cachedAccount?.ordersAttention ?? false)
  const [loadingMoreOrders, setLoadingMoreOrders] = useState(false)
  const ordersLengthRef = useRef(0)
  ordersLengthRef.current = orders.length
  const [paymentNotifications, setPaymentNotifications] = useState(cachedAccount?.paymentNotifications ?? [])
  const [notificationsLoading, setNotificationsLoading] = useState(snapshot == null)
  const [notificationsError, setNotificationsError] = useState('')
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [noticeDateFrom, setNoticeDateFrom] = useState(savedNoticeQuery.noticeDateFrom ?? '')
  const [noticeDateTo, setNoticeDateTo] = useState(savedNoticeQuery.noticeDateTo ?? '')
  const [noticesHasMore, setNoticesHasMore] = useState(cachedAccount?.noticesHasMore ?? false)
  const [noticesRangeTotal, setNoticesRangeTotal] = useState(cachedAccount?.noticesRangeTotal ?? 0)
  const [noticesUnreadTotal, setNoticesUnreadTotal] = useState(cachedAccount?.noticesUnreadTotal ?? 0)
  const [pendingOrderCount, setPendingOrderCount] = useState(cachedAccount?.pendingOrderCount ?? 0)
  const [loadingMoreNotices, setLoadingMoreNotices] = useState(false)
  const [favoriteProducts, setFavoriteProducts] = useState(cachedAccount?.favoriteProducts ?? [])
  const [loading, setLoading] = useState(cachedProfile == null)
  const [error, setError] = useState('')

  const hasAccountRef = useRef(cachedProfile != null)
  useEffect(() => {
    hasAccountRef.current = Boolean(profile)
  }, [profile])

  const noticesRequestRef = useRef(0)
  const loadPaymentNotifications = useCallback(async ({ append = false, before = '', silent = false } = {}) => {
    const requestId = append ? noticesRequestRef.current : ++noticesRequestRef.current
    beginNoticeLoad({ append, silent, setLoadingMoreNotices, setNotificationsLoading, setNotificationsError })
    try {
      await applyNoticePage({
        token, append, before, noticeDateFrom, noticeDateTo, requestId, noticesRequestRef,
        setPaymentNotifications, setNoticesHasMore, setNoticesRangeTotal, setNoticesUnreadTotal,
      })
    } catch (cause) {
      failNoticeLoad({ cause, append, silent, requestId, noticesRequestRef, setNotificationsError, setPaymentNotifications, setNoticesHasMore })
    } finally {
      if (append || requestId === noticesRequestRef.current) {
        setNotificationsLoading(false)
        setLoadingMoreNotices(false)
      }
    }
  }, [noticeDateFrom, noticeDateTo, token])

  useEffect(() => {
    if (!token) return undefined
    if (cachedAccount?.paymentNotifications && !noticeDateFrom && !noticeDateTo) {
      setNotificationsLoading(false)
      return undefined
    }
    void loadPaymentNotifications()
    return undefined
  }, [cachedAccount?.paymentNotifications, loadPaymentNotifications, noticeDateFrom, noticeDateTo, token])

  const applyCustomerOrders = useCallback((page, { append = false } = {}) => {
    const items = Array.isArray(page?.items) ? page.items : []
    setOrders((current) => append ? [...current, ...items] : items)
    setOrdersHasMore(Boolean(page?.has_more) && (!append || items.length > 0))
    setOrdersAttention(Boolean(page?.has_attention))
    if (!append && Number.isFinite(Number(page?.pending_count))) setPendingOrderCount(Number(page.pending_count))
    if (!append) {
      setSelectedOrder((current) => current ? items.find((order) => order.id === current.id) ?? current : current)
    }
  }, [])

  const refreshCustomerOrders = useCallback(async () => {
    try {
      const page = await fetchCustomerOrders(token, {
        offset: 0,
        limit: Math.max(CUSTOMER_ORDER_PAGE, ordersLengthRef.current),
      })
      applyCustomerOrders(page)
    } catch {
      /* El siguiente evento o la actualización manual volverá a consultar los pedidos. */
    }
  }, [applyCustomerOrders, token])

  const load = useCallback(async () => {
    if (!hasAccountRef.current) setLoading(true)
    setError('')
    try {
      const [customer, customerOrders] = await Promise.all([
        fetchCustomerProfile(token), fetchCustomerOrders(token, { offset: 0, limit: CUSTOMER_ORDER_PAGE }),
      ])
      setProfile(customer)
      updateCustomerProfile(customer)
      applyCustomerOrders(customerOrders)
      setFavoriteProducts(await loadCustomerFavorites(customer))
    } catch (cause) {
      setError(getUserFacingMessage(cause, 'No pudimos cargar tu cuenta.'))
    } finally { setLoading(false) }
  }, [applyCustomerOrders, token])

  useEffect(() => {
    if (!token) return undefined
    let cancel = false
    const accountId = accountIdFromToken(token)
    function applyRecord(record) {
      if (cancel || !record) return
      const nextProfile = record.sections?.perfil?.data
      if (nextProfile) {
        setProfile(nextProfile)
        updateCustomerProfile(nextProfile)
        accountReadyRef.current = true
      }
      if (record.sections?.pedidos?.data) applyCustomerOrders(record.sections.pedidos.data)
      const notices = record.sections?.avisos?.data
      if (Array.isArray(notices) && notices.length && noticesRequestRef.current === 0) {
        setPaymentNotifications(notices)
      }
      const favorites = record.sections?.favoritos?.data?.favorites
      if (Array.isArray(favorites)) setFavoriteProducts(favorites)
      setLoading(false)
    }
    readAccount('customer', accountId).then(applyRecord)
    return () => { cancel = true }
  }, [applyCustomerOrders, token])

  const accountReadyRef = useRef(cachedProfile != null)
  useEffect(() => {
    if (accountReadyRef.current) return
    queueMicrotask(() => { void load() })
  }, [load])

  useEffect(() => {
    if (!profile && orders.length === 0 && paymentNotifications.length === 0 && favoriteProducts.length === 0) return
    commit({
      profile,
      orders,
      ordersHasMore,
      ordersAttention,
      paymentNotifications,
      noticesHasMore,
      noticesRangeTotal,
      noticesUnreadTotal,
      pendingOrderCount,
      favoriteProducts,
    }, { noticeDateFrom, noticeDateTo })
  }, [profile, orders, ordersHasMore, ordersAttention, paymentNotifications, noticesHasMore, noticesRangeTotal, noticesUnreadTotal, pendingOrderCount, favoriteProducts, noticeDateFrom, noticeDateTo, commit])

  const refreshVisibleSection = useCallback(() => {
    const task = section === 'avisos'
      ? () => loadPaymentNotifications({ silent: true })
      : section === 'pedidos'
        ? () => refreshCustomerOrders()
        : () => load()
    return runSectionRefresh('customer', section, task)
  }, [section, load, loadPaymentNotifications, refreshCustomerOrders])

  useEffect(() => {
    if (!token) return undefined
    void startCustomerPush(token)
    return () => { void stopCustomerPush(token) }
  }, [token])

  useEffect(() => {
    buzzStoredCustomerNotices(paymentNotifications)
  }, [paymentNotifications])

  useEffect(() => {
    if (!routeStamp || routeStamp === appliedRouteRef.current) return undefined
    appliedRouteRef.current = routeStamp
    applyCustomerRouteState(location.state, { setPane, setScreen, setStorePath, setFocusQvaPay })
    navigate(location.pathname, { replace: true, state: null })
    return undefined
  }, [routeStamp, navigate, location.pathname, location.state])

  useEffect(() => {
    if (!token) return undefined
    function onOpenFromPush() {
      setPane('avisos')
      setScreen(null)
      setStorePath('')
      const target = customerAccountPath(getCustomerProfile())
      if (window.location.pathname !== target) navigate(target)
    }
    window.addEventListener(OPEN_CUSTOMER_AVISOS_EVENT, onOpenFromPush)
    return () => window.removeEventListener(OPEN_CUSTOMER_AVISOS_EVENT, onOpenFromPush)
  }, [navigate, token])

  useEffect(() => {
    if (!token) return undefined
    return connectCustomerEvents(token, (notification) => {
      upsertCustomerNotice(notification)
      setPaymentNotifications((current) => {
        if (current.some((item) => item.id === notification.id)) return current
        queueMicrotask(() => showCustomerBrowserNotice(notification))
        if (!notification.read_at) setNoticesUnreadTotal((count) => count + 1)
        return [notification, ...current]
      })
      if (!isCustomerAccountPath(window.location.pathname)) return
      void refreshCustomerOrders()
    }, () => {
      if (!isCustomerAccountPath(window.location.pathname)) return
      void refreshCustomerOrders()
      void loadPaymentNotifications({ silent: true })
    })
  }, [loadPaymentNotifications, refreshCustomerOrders, token])

  async function markPaymentNotificationRead(notification) {
    if (!notification || notification.read_at) return notification
    const updated = await markCustomerPaymentNotificationRead(token, notification.id)
    setPaymentNotifications((current) =>
      current.map((item) => (item.id === notification.id ? { ...item, ...updated, read_at: updated?.read_at || item.read_at || new Date().toISOString() } : item)),
    )
    setNoticesUnreadTotal((count) => Math.max(0, count - 1))
    return updated
  }

  async function handleMarkNotificationRead(notification) {
    try {
      await markPaymentNotificationRead(notification)
    } catch (cause) {
      setError(getUserFacingMessage(cause, 'No pudimos marcar el aviso como leído.'))
    }
  }

  async function handleMarkAllNotificationsRead() {
    try {
      await markAllCustomerPaymentNotificationsRead(token)
      const now = new Date().toISOString()
      setPaymentNotifications((current) =>
        current.map((item) => (item.read_at ? item : { ...item, read_at: now })),
      )
      setNoticesUnreadTotal(0)
    } catch (cause) {
      setError(getUserFacingMessage(cause, 'No pudimos marcar los avisos como leídos.'))
    }
  }

  async function openPaymentNotification(notification) {
    try {
      await markPaymentNotificationRead(notification)
      const order = orders.find((item) => item.id === notification.order_id)
      if (order) setSelectedOrder(order)
      else if (notification.order_id) await load()
    } catch (cause) {
      setError(getUserFacingMessage(cause, 'No pudimos abrir el aviso.'))
    }
  }

  async function loadMoreOrders() {
    if (loadingMoreOrders || !ordersHasMore) return
    setLoadingMoreOrders(true)
    try {
      const page = await fetchCustomerOrders(token, { offset: orders.length, limit: CUSTOMER_ORDER_PAGE })
      applyCustomerOrders(page, { append: true })
    } catch (cause) {
      setError(getUserFacingMessage(cause, 'No pudimos cargar más pedidos.'))
    } finally {
      setLoadingMoreOrders(false)
    }
  }

  const unreadNotificationCount = noticesUnreadTotal

  useEffect(() => {
    publishCustomerNotices(paymentNotifications)
    window.dispatchEvent(new Event(CUSTOMER_NOTICES_EVENT))
  }, [paymentNotifications])


  const hasOrderWarning = ordersAttention || orders.some(needsBuyerOrderAttention)

  const value = {
    token,
    section,
    pane,
    setPane,
    screen,
    setScreen,
    storePath,
    setStorePath,
    focusQvaPay,
    setFocusQvaPay,
    profile,
    setProfile,
    loading,
    error,
    setError,
    orders,
    ordersHasMore,
    loadingMoreOrders,
    loadMoreOrders,
    paymentNotifications,
    notificationsLoading,
    notificationsError,
    noticesHasMore,
    noticesRangeTotal,
    loadingMoreNotices,
    noticeDateFrom,
    setNoticeDateFrom,
    noticeDateTo,
    setNoticeDateTo,
    loadPaymentNotifications,
    handleMarkNotificationRead,
    handleMarkAllNotificationsRead,
    openPaymentNotification,
    unreadNotificationCount,
    favoriteProducts,
    setFavoriteProducts,
    selectedOrder,
    setSelectedOrder,
    hasOrderWarning,
    pendingOrderCount,
    load,
    refreshVisibleSection,
  }

  return (
    <CustomerAccountContext.Provider value={value}>
      {children}
    </CustomerAccountContext.Provider>
  )
}

export function useCustomerAccount() {
  const value = useContext(CustomerAccountContext)
  if (!value) throw new Error('useCustomerAccount debe usarse dentro de la cuenta del cliente')
  return value
}
