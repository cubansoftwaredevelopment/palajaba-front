import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useSellerPanel } from '../componentes/sellerPanel.js'
import SearchBar from '../../buyer/componentes/SearchBar.jsx'
import { monthPageShift } from '../../motion/presets'
import SellerEmptyState from '../componentes/SellerEmptyState.jsx'
import SellerManualOrderModal from '../componentes/SellerManualOrderModal.jsx'
import SellerOrderDetailModal from '../componentes/SellerOrderDetailModal.jsx'
import SellerOrderItem from '../componentes/SellerOrderItem.jsx'
import SellerOrdersGroup from '../componentes/SellerOrdersGroup.jsx'
import PillTabs from '../../shared/componentes/PillTabs.jsx'
import SellerNotificationToast from '../componentes/SellerNotificationToast.jsx'
import FlashNotice from '../../shared/componentes/FlashNotice.jsx'
import SellerPageHeader from '../componentes/SellerPageHeader.jsx'
import { useSellerReadOnly } from '../componentes/sellerReadOnly.js'
import StatePanel from '../../shared/componentes/StatePanel.jsx'
import LoadingState from '../../shared/componentes/LoadingState.jsx'
import LoadMoreSentinel from '../../shared/componentes/LoadMoreSentinel.jsx'
import { sellerBtnPrimary, sellerBtnPrimaryCompact, sellerChip, sellerFocusRing, sellerPageWrap, sellerSectionGap } from '../componentes/sellerStyles.js'
import {
  createSellerManualOrder,
  deleteSellerOrder,
  downloadSellerOrderInvoice,
  fetchSellerOrders,
  updateSellerOrder,
} from '../../seller/api.js'
import { getSellerToken } from '../utils/sellerAuth.js'
import { runSectionRefresh } from '../../session/sectionStore'
import { useRegisterSectionRefresh } from '../../session/useSectionRefresh'
import { useSectionSnapshot } from '../../session/useSectionSnapshot'
import { SELLER_ORDERS_REFRESH_EVENT } from '../utils/sellerOrdersRefresh.js'
import { getUserFacingMessage } from '../../shared/utils/userFacingError.js'
import { rangeForPeriod } from '../../admin/componentes/AdminDateRangeControls.jsx'
import { acceptSellerQvaPayOrder, refundSellerQvaPayOrder, rejectSellerQvaPayOrder, submitSellerOrderEvidence } from '../../auth/api.js'
import FilterModal from '../../shared/componentes/FilterModal.jsx'
import AssignCourierModal from '../../mensajeros/componentes/AssignCourierModal.jsx'
import { sellerHasMensajeros } from '../../subscriptions/utils/constants.js'
import { guardPlugin } from '../../subscriptions/utils/planPluginGate.js'
import { clearedDateFilter, countActiveFilters } from '../../shared/componentes/filterState.js'
import { isAssignableOrder, orderCanBeReassigned, unpaidQvaPayOrder } from '../utils/courierReassign.js'
import SellerSelect from '../componentes/SellerSelect.jsx'
import { fetchSellerMensajeros } from '../../mensajeros/api.js'
import { isNetworkOffline, NETWORK_STATUS_EVENT } from '../../syncManager/index.js'
import { ensureSellerCatalogCached } from '../../products/api.js'

const SELLER_ORDERS_PAGE_SIZE = 15

const ORDER_SEARCH_HINTS = [
  'buscar por cliente',
  'buscar por teléfono',
  'buscar por correo',
  'buscar por pedido',
]

function orderFilterDate(order, tab) {
  const value = tab === 'completed'
    ? order.completed_at ?? order.updated_at ?? order.created_at
    : order.created_at
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

function isInRange(order, tab, range) {
  if (!range?.from || !range?.to) return true
  const date = orderFilterDate(order, tab)
  if (!date) return false
  const from = new Date(range.from)
  from.setHours(0, 0, 0, 0)
  const to = new Date(range.to)
  to.setHours(23, 59, 59, 999)
  return date >= from && date <= to
}

function normalizeClientLabel(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('es')
}

function orderIdentifier(order) {
  return String(order?.id ?? '').slice(-6).toUpperCase()
}

function orderMatchesQuery(order, query) {
  const needle = String(query || '').trim().toLocaleLowerCase('es')
  if (!needle) return false
  const code = orderIdentifier(order).toLocaleLowerCase('es')
  const id = String(order?.id || '').toLocaleLowerCase('es')
  return code === needle || id === needle || id.endsWith(needle)
}

function tabForOrderStatus(status) {
  if (status === 'completed' || status === 'cancelled') return 'completed'
  if (status) return 'pending'
  return ''
}

function getOrderClientLabels(order) {
  return [...new Set([
    order.buyer_name,
    order.delivery?.recipient_name,
    order.buyer_phone,
    order.delivery?.phone_primary,
  ].map((value) => String(value || '').trim().replace(/\s+/g, ' ')).filter(Boolean))]
}

const PendingIcon = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
    <circle cx="12" cy="12" r="10" />
    <path d="M12 6v6l4 2" />
  </svg>
)

const CompletedIcon = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
    <path d="M20 6 9 17l-5-5" />
  </svg>
)

const EmptyOrdersIcon = (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
    <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
    <path d="M3 6h18M16 10a4 4 0 0 1-8 0" />
  </svg>
)

export default function SellerOrders() {
  const { profile, orderSearch, orderSearchStatus = '', orderSearchToken, clearOrderSearch, sectionsReady } = useSellerPanel()
  const navigate = useNavigate()
  const canAssignCouriers = sellerHasMensajeros(profile) && profile?.subscription_active !== false
  const readOnly = useSellerReadOnly()
  const catalogBlocked = profile?.subscription_active === false
  const [searchParams, setSearchParams] = useSearchParams()
  const orderSearchTarget = (orderSearch || searchParams.get('search') || '').trim()
  const { snapshot, commit, skipInitialRef } = useSectionSnapshot('seller', 'orders')
  const cachedOrders = snapshot?.data
  const [orders, setOrders] = useState(cachedOrders?.items ?? [])
  const [ordersHasMore, setOrdersHasMore] = useState(cachedOrders?.hasMore ?? false)
  const [orderStatusCounts, setOrderStatusCounts] = useState(cachedOrders?.counts ?? { pending: 0, completed: 0 })
  const [loadingMoreOrders, setLoadingMoreOrders] = useState(false)
  const loadedOrdersCount = useRef(cachedOrders?.loadedCount ?? cachedOrders?.items?.length ?? 0)
  const [loading, setLoading] = useState(() => !cachedOrders && !isNetworkOffline())
  const [error, setError] = useState('')
  const [activeTab, setActiveTab] = useState('pending')
  const [tabDirection, setTabDirection] = useState(1)
  const [tabMotion, setTabMotion] = useState(false)
  const reducedMotion = useReducedMotion()
  const [tabInitialized, setTabInitialized] = useState(Boolean(cachedOrders))
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [saving, setSaving] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [downloading, setDownloading] = useState(null)
  const [saveError, setSaveError] = useState('')
  const [notice, setNotice] = useState(null)
  const [manualOrderOpen, setManualOrderOpen] = useState(false)
  const [search, setSearch] = useState(() => orderSearchTarget)
  const [seenSearchToken, setSeenSearchToken] = useState(0)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [clientFilter, setClientFilter] = useState('')
  const [productFilters, setProductFilters] = useState([])
  const [currencyFilter, setCurrencyFilter] = useState('')
  const [sortOrder, setSortOrder] = useState('desc')
  const [deliveryFilter, setDeliveryFilter] = useState('')
  const [mensajeroFilter, setMensajeroFilter] = useState('')
  const [mensajeros, setMensajeros] = useState([])
  const [datePeriod, setDatePeriod] = useState('daily')
  const [dateRange, setDateRange] = useState(() => rangeForPeriod('daily'))
  const [dateFilterEnabled, setDateFilterEnabled] = useState(false)
  const [resultFilter, setResultFilter] = useState('')
  const [selectingOrders, setSelectingOrders] = useState(false)
  const [selectedOrderIds, setSelectedOrderIds] = useState([])
  const [assignOpen, setAssignOpen] = useState(false)
  const [assignNotice, setAssignNotice] = useState('')

  useEffect(() => {
    if (!cachedOrders?.items?.length || orders.length) return
    setOrders(cachedOrders.items)
    setOrdersHasMore(Boolean(cachedOrders.hasMore))
    setOrderStatusCounts(cachedOrders.counts ?? { pending: 0, completed: 0 })
    loadedOrdersCount.current = cachedOrders.loadedCount ?? cachedOrders.items.length
    setLoading(false)
  }, [cachedOrders, orders.length])

  useEffect(() => {
    let active = true
    if (!canAssignCouriers) return undefined
    fetchSellerMensajeros(getSellerToken())
      .then((data) => {
        if (active) setMensajeros(data.items || [])
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [canAssignCouriers])

  const loadOrders = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true)
      setError('')
    }

    try {
      const token = getSellerToken()
      const data = await fetchSellerOrders(token, {
        offset: 0,
        limit: silent ? Math.max(SELLER_ORDERS_PAGE_SIZE, Math.min(loadedOrdersCount.current, 100)) : SELLER_ORDERS_PAGE_SIZE,
      })
      loadedOrdersCount.current = data.items.length
      setOrders(data.items)
      setOrdersHasMore(data.has_more)
      setOrderStatusCounts({ pending: data.pending_count ?? 0, completed: data.completed_count ?? 0 })
      setSelectedOrder((current) =>
        current ? data.items.find((order) => order.id === current.id) ?? null : null,
      )
    } catch (err) {
      if (!silent) {
        loadedOrdersCount.current = 0
        setOrders([])
        setOrdersHasMore(false)
        setError(getUserFacingMessage(err, 'No pudimos cargar los pedidos. Inténtalo de nuevo.'))
      }
    } finally {
      if (!silent) {
        setLoading(false)
      }
    }
  }, [])

  const loadMoreOrders = useCallback(async () => {
    if (loadingMoreOrders || !ordersHasMore) return
    setLoadingMoreOrders(true)
    try {
      const data = await fetchSellerOrders(getSellerToken(), { offset: loadedOrdersCount.current, limit: SELLER_ORDERS_PAGE_SIZE })
      loadedOrdersCount.current += data.items.length
      setOrders((current) => [...current, ...data.items])
      setOrdersHasMore(Boolean(data.has_more) && data.items.length > 0)
    } catch (err) {
      setError(getUserFacingMessage(err, 'No pudimos cargar más pedidos. Inténtalo de nuevo.'))
    } finally {
      setLoadingMoreOrders(false)
    }
  }, [loadingMoreOrders, ordersHasMore])

  useEffect(() => {
    const token = getSellerToken()
    if (!token) return undefined
    let active = true
    let wasOffline = isNetworkOffline()
    const cacheCatalog = async () => {
      if (!active || isNetworkOffline() || catalogBlocked) return
      try {
        await ensureSellerCatalogCached(token)
      } catch {
        // El registro manual continúa disponible con los datos ya guardados.
      }
    }
    const onNetworkStatus = (event) => {
      if (event.detail?.online) {
        void cacheCatalog()
        if (wasOffline) void loadOrders({ silent: true })
        wasOffline = false
      } else {
        wasOffline = true
        setLoading(false)
      }
    }
    void cacheCatalog()
    window.addEventListener(NETWORK_STATUS_EVENT, onNetworkStatus)
    return () => {
      active = false
      window.removeEventListener(NETWORK_STATUS_EVENT, onNetworkStatus)
    }
  }, [catalogBlocked, loadOrders])

  useEffect(() => {
    if (!sectionsReady || skipInitialRef.current || snapshot?.data || isNetworkOffline()) return undefined
    const timer = window.setTimeout(() => { void loadOrders() }, 0)
    return () => window.clearTimeout(timer)
  }, [loadOrders, sectionsReady, skipInitialRef, snapshot])

  useEffect(() => {
    const remap = (event) => {
      const { from, to } = event.detail || {}
      if (!from || !to) return
      setOrders((current) => current.map((item) => item.id === from ? { ...item, id: to, offline_pending: false } : item))
      setSelectedOrder((current) => current?.id === from ? { ...current, id: to, offline_pending: false } : current)
    }
    const onWriteSynced = (event) => {
      const path = String(event.detail?.path || '')
      if (path.startsWith('/api/auth/me/orders') || path.startsWith('/api/auth/me/mensajeros/batches') || path.startsWith('/api/auth/me/mensajeros/orders/')) {
        void loadOrders({ silent: true })
      }
    }
    const onWriteFailed = (event) => {
      const path = String(event.detail?.path || '')
      if (path.startsWith('/api/auth/me/orders')) void loadOrders({ silent: true })
    }
    window.addEventListener('pala-jaba:offline-id-remapped', remap)
    window.addEventListener('pala-jaba:queued-write-sent', onWriteSynced)
    window.addEventListener('pala-jaba:queued-write-failed', onWriteFailed)
    return () => {
      window.removeEventListener('pala-jaba:offline-id-remapped', remap)
      window.removeEventListener('pala-jaba:queued-write-sent', onWriteSynced)
      window.removeEventListener('pala-jaba:queued-write-failed', onWriteFailed)
    }
  }, [loadOrders])

  useEffect(() => {
    if (loading && orders.length === 0) return
    commit({
      items: orders,
      hasMore: ordersHasMore,
      counts: orderStatusCounts,
      loadedCount: loadedOrdersCount.current,
    })
  }, [orders, ordersHasMore, orderStatusCounts, loading, commit])

  useRegisterSectionRefresh(() => runSectionRefresh('seller', 'orders', () => loadOrders({ silent: true })))

  useEffect(() => {
    function refreshSilently() {
      loadOrders({ silent: true })
    }

    function handleVisible() {
      if (document.visibilityState === 'visible') {
        refreshSilently()
      }
    }

    window.addEventListener(SELLER_ORDERS_REFRESH_EVENT, refreshSilently)
    document.addEventListener('visibilitychange', handleVisible)

    return () => {
      window.removeEventListener(SELLER_ORDERS_REFRESH_EVENT, refreshSilently)
      document.removeEventListener('visibilitychange', handleVisible)
    }
  }, [loadOrders])

  const { pendingOrders, completedOrders } = useMemo(() => {
    const pending = []
    const completed = []

    for (const order of orders) {
      const qvaStillOpen = order.payment_method === 'qvapay'
        && order.qvapay?.payment_status === 'paid'
        && order.qvapay?.release_status !== 'released'
        && order.status === 'completed'
      if (order.status === 'cancelled' || (order.status === 'completed' && !qvaStillOpen)) {
        completed.push(order)
      } else {
        pending.push(order)
      }
    }

    return { pendingOrders: pending, completedOrders: completed }
  }, [orders])

  const pendingOrderSearch = Boolean(orderSearchToken) && seenSearchToken !== orderSearchToken
  const shownSearch = pendingOrderSearch ? orderSearch : search

  useEffect(() => {
    if (loading || error || !orderSearchTarget) return undefined
    if (orders.some((order) => orderMatchesQuery(order, orderSearchTarget)) || !ordersHasMore) return undefined
    const timer = window.setTimeout(() => { void loadMoreOrders() }, 0)
    return () => window.clearTimeout(timer)
  }, [loading, error, orderSearchTarget, orders, ordersHasMore, loadMoreOrders])

  useEffect(() => {
    if (loading || tabInitialized || error) return undefined
    if (orderSearchTarget) {
      const targetOrder = orders.find((order) => orderMatchesQuery(order, orderSearchTarget))
      if (!targetOrder) return undefined
      const tab = tabForOrderStatus(targetOrder.status)
      const timer = window.setTimeout(() => {
        setActiveTab(tab || 'pending')
        setResultFilter(targetOrder.status === 'cancelled' ? 'cancelled' : targetOrder.status === 'completed' ? 'completed' : '')
        setTabInitialized(true)
      }, 0)
      return () => window.clearTimeout(timer)
    }
    const timer = window.setTimeout(() => {
      setActiveTab(pendingOrders.length > 0 ? 'pending' : 'completed')
      setTabInitialized(true)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [loading, tabInitialized, pendingOrders.length, orders, orderSearchTarget, error])

  const visibleOrders = useMemo(() => {
    const tabOrders = activeTab === 'pending' ? pendingOrders : completedOrders
    const query = shownSearch.trim().toLocaleLowerCase('es')
    return tabOrders.filter((order) => {
      const clientLabels = getOrderClientLabels(order)
      const searchable = [...clientLabels, order.buyer_email, orderIdentifier(order)]
        .filter(Boolean).join(' ').toLocaleLowerCase('es')
      if (query && !searchable.includes(query)) return false
      if (clientFilter && !clientLabels.some((label) => normalizeClientLabel(label) === normalizeClientLabel(clientFilter))) return false
      if (productFilters.length && !order.items?.some((item) => productFilters.includes(item.name))) return false
      if (currencyFilter && order.payment_currency !== currencyFilter) return false
      if (deliveryFilter === 'yes' && !order.delivery_requested) return false
      if (deliveryFilter === 'no' && order.delivery_requested) return false
      if (mensajeroFilter && String(order.mensajeria?.mensajero_id ?? '') !== String(mensajeroFilter)) return false
      if (activeTab === 'completed' && resultFilter && order.status !== resultFilter) return false
      const exactOrderMatch = orderIdentifier(order).toLocaleLowerCase('es') === query
      return exactOrderMatch || !dateFilterEnabled || isInRange(order, activeTab, dateRange)
    }).sort((left, right) => {
      const difference = new Date(left.created_at || 0).getTime() - new Date(right.created_at || 0).getTime()
      return (Number.isFinite(difference) ? difference : 0) * (sortOrder === 'asc' ? 1 : -1)
    })
  }, [activeTab, pendingOrders, completedOrders, shownSearch, clientFilter, productFilters, currencyFilter, deliveryFilter, mensajeroFilter, dateRange, dateFilterEnabled, resultFilter, sortOrder])

  const tabRemaining = Math.max(
    0,
    (activeTab === 'pending' ? orderStatusCounts.pending : orderStatusCounts.completed) - (activeTab === 'pending' ? pendingOrders.length : completedOrders.length),
  )
  const nextPageCount = Math.min(SELLER_ORDERS_PAGE_SIZE, tabRemaining)

  const filterOptions = useMemo(() => {
    const allOrders = [...pendingOrders, ...completedOrders]
    const messengerOptions = new Map(mensajeros
      .filter((item) => item.id != null)
      .map((item) => [String(item.id), {
        value: String(item.id),
        label: `${item.first_name || ''} ${item.last_name || ''}`.trim() || item.username || 'Mensajero',
      }]))
    allOrders.forEach((order) => {
      const assignment = order.mensajeria
      const id = String(assignment?.mensajero_id ?? '')
      const label = String(assignment?.mensajero_name || '').trim()
      if (id && label && !messengerOptions.has(id)) messengerOptions.set(id, { value: id, label })
    })
    return {
      clients: [...new Map(allOrders.flatMap(getOrderClientLabels).map((label) => [normalizeClientLabel(label), label])).values()].sort((a, b) => a.localeCompare(b, 'es')),
      products: [...new Set(allOrders.flatMap((order) => (order.items || []).map((item) => item.name).filter(Boolean)))].sort((a, b) => a.localeCompare(b, 'es')),
      currencies: [...new Set(allOrders.map((order) => order.payment_currency).filter(Boolean))].sort(),
      mensajeros: [
        { value: '', label: 'Todos los mensajeros' },
        ...[...messengerOptions.values()].sort((a, b) => a.label.localeCompare(b.label, 'es')),
      ],
    }
  }, [pendingOrders, completedOrders, mensajeros])

  if (pendingOrderSearch) {
    const knownTab = tabForOrderStatus(orderSearchStatus)
    const loadedOrder = orders.find((order) => orderMatchesQuery(order, orderSearch))
    const loadedTab = loadedOrder ? tabForOrderStatus(loadedOrder.status) : ''
    const nextTab = knownTab || loadedTab
    setSeenSearchToken(orderSearchToken)
    setSearch(orderSearch)
    setClientFilter('')
    setProductFilters([])
    setCurrencyFilter('')
    setDeliveryFilter('')
    setMensajeroFilter('')
    setDateFilterEnabled(false)
    if (nextTab) {
      setActiveTab(nextTab)
      setResultFilter(
        (orderSearchStatus || loadedOrder?.status) === 'cancelled'
          ? 'cancelled'
          : (orderSearchStatus || loadedOrder?.status) === 'completed'
            ? 'completed'
            : '',
      )
      setTabInitialized(true)
    } else {
      setResultFilter('')
      setTabInitialized(false)
    }
  }

  const orderFilterValues = {
    client: clientFilter,
    products: productFilters,
    currency: currencyFilter,
    delivery: deliveryFilter,
    mensajero: mensajeroFilter,
    datePeriod,
    dateRange,
    dateEnabled: dateFilterEnabled,
    sortOrder,
  }
  const emptyOrderFilters = {
    client: '',
    products: [],
    currency: '',
    delivery: '',
    mensajero: '',
    sortOrder: 'desc',
    ...clearedDateFilter(),
  }

  function updateOrderFilters(next) {
    setClientFilter(next.client)
    setProductFilters(next.products)
    setCurrencyFilter(next.currency)
    setDeliveryFilter(next.delivery)
    setMensajeroFilter(next.mensajero)
    setSortOrder(next.sortOrder === 'asc' ? 'asc' : 'desc')
    setDatePeriod(next.datePeriod)
    setDateRange(next.dateRange)
    setDateFilterEnabled(next.dateEnabled)
  }

  async function handleDownloadInvoice(type) {
    if (!selectedOrder) return

    setDownloading(type)
    setSaveError('')

    try {
      const token = getSellerToken()
      await downloadSellerOrderInvoice(token, selectedOrder.id, type)
    } catch (err) {
      setSaveError(getUserFacingMessage(err, 'No pudimos generar la factura. Inténtalo de nuevo.'))
    } finally {
      setDownloading(null)
    }
  }

  async function handleCancelOrder() {
    if (!selectedOrder) return

    setCancelling(true)
    setSaveError('')

    try {
      const token = getSellerToken()
      const result = await deleteSellerOrder(token, selectedOrder.id)
      if (result?.queuedOffline) {
        const pendingOrder = { ...selectedOrder, ...result, offline_pending: true, offline_pending_cancel: true }
        setOrders((current) => current.map((item) => String(item.id) === String(selectedOrder.id) ? pendingOrder : item))
        setSelectedOrder(null)
        setNotice({
          id: `${Date.now()}`,
          title: 'Cancelación pendiente de enviar',
          content: 'El pedido se cancelará cuando vuelva la conexión.',
        })
        return
      }
      setOrders((current) => current.filter((item) => item.id !== selectedOrder.id))
      loadedOrdersCount.current = Math.max(0, loadedOrdersCount.current - 1)
      setOrderStatusCounts((current) => ({
        ...current,
        [selectedOrder.status === 'completed' ? 'completed' : 'pending']: Math.max(0, current[selectedOrder.status === 'completed' ? 'completed' : 'pending'] - 1),
      }))
      setSelectedOrder(null)
    } catch (err) {
      setSaveError(getUserFacingMessage(err, 'No pudimos cancelar el pedido. Inténtalo de nuevo.'))
    } finally {
      setCancelling(false)
    }
  }

  async function handleSaveOrder(payload) {
    if (!selectedOrder) return

    setSaving(true)
    setSaveError('')

    try {
      const token = getSellerToken()
      const response = await updateSellerOrder(token, selectedOrder.id, payload)
      const updated = response?.queuedOffline ? { ...selectedOrder, ...response } : response
      setOrders((current) => current.map((item) => (item.id === updated.id ? updated : item)))
      setSelectedOrder(updated)

      if (selectedOrder.status !== updated.status) {
        setOrderStatusCounts((current) => ({
          pending: Math.max(0, current.pending + (updated.status === 'pending_confirmation' || updated.status === 'in_transit' ? 1 : 0) - (selectedOrder.status === 'pending_confirmation' || selectedOrder.status === 'in_transit' ? 1 : 0)),
          completed: Math.max(0, current.completed + (updated.status === 'completed' ? 1 : 0) - (selectedOrder.status === 'completed' ? 1 : 0)),
        }))
      }

      if (updated.status === 'completed') {
        selectTab('completed')
      }
    } catch (err) {
      setSaveError(getUserFacingMessage(err, 'No pudimos actualizar el pedido. Inténtalo de nuevo.'))
    } finally {
      setSaving(false)
    }
  }

  async function handleCreateManualOrder(payload) {
    try {
      const token = getSellerToken()
      const created = await createSellerManualOrder(token, payload)
      const order = created?.queuedOffline
        ? (created.localOrder || (() => {
            const now = new Date().toISOString()
            const totals = new Map()
            for (const item of payload.items || []) {
              totals.set(item.currency, (totals.get(item.currency) || 0) + Number(item.unit_price || 0) * Number(item.quantity || 0))
            }
            return {
              id: `offline-${created.requestId}`,
              status: 'completed',
              origin: 'manual',
              buyer_name: 'Venta registrada sin conexión',
              items: payload.items || [],
              subtotals: [...totals].map(([currency, amount]) => ({ currency, amount })),
              payment_currency: totals.size === 1 ? [...totals.keys()][0] : null,
              delivery_requested: Boolean(payload.delivery),
              delivery: payload.delivery || null,
              created_at: now,
              completed_at: now,
              updated_at: now,
              offline_pending: true,
            }
          })())
        : created
      if (!order) return
      setOrders((current) => [order, ...current])
      loadedOrdersCount.current += 1
      setOrderStatusCounts((current) => ({ ...current, completed: current.completed + 1 }))
      selectTab('completed')
      if (!created?.queuedOffline) setSelectedOrder(order)
    } catch (err) {
      throw new Error(getUserFacingMessage(err, 'No pudimos registrar el pedido.'), { cause: err })
    }
  }

  async function handleQvaAccept(payload) {
    if (!selectedOrder) return
    setSaving(true); setSaveError('')
    try {
      await acceptSellerQvaPayOrder(getSellerToken(), selectedOrder.id, payload)
      await loadOrders({ silent: true })
      setNotice({
        id: `${Date.now()}`,
        title: 'La factura QvaPay se envió al cliente.',
      })
    } catch (err) {
      setSaveError(getUserFacingMessage(err, 'No pudimos aceptar el pago QvaPay.'))
    } finally { setSaving(false) }
  }

  async function handleQvaRefund(payload) {
    if (!selectedOrder) return
    setSaving(true); setSaveError('')
    try {
      await refundSellerQvaPayOrder(getSellerToken(), selectedOrder.id, payload)
      await loadOrders({ silent: true })
    } catch (err) {
      setSaveError(getUserFacingMessage(err, 'No pudimos reembolsar al comprador.'))
      throw err
    } finally { setSaving(false) }
  }

  async function handleQvaReject() {
    if (!selectedOrder) return
    setCancelling(true); setSaveError('')
    try {
      await rejectSellerQvaPayOrder(getSellerToken(), selectedOrder.id)
      setOrders((current) => current.filter((order) => order.id !== selectedOrder.id))
      setSelectedOrder(null)
      setOrderStatusCounts((current) => ({ ...current, pending: Math.max(0, current.pending - 1) }))
    } catch (err) {
      setSaveError(getUserFacingMessage(err, 'No pudimos rechazar el pedido.'))
    } finally { setCancelling(false) }
  }

  async function handleSubmitEvidence(content) {
    if (!selectedOrder) return
    setSaving(true); setSaveError('')
    try {
      await submitSellerOrderEvidence(getSellerToken(), selectedOrder.id, content)
      await loadOrders({ silent: true })
    } catch (err) {
      setSaveError(getUserFacingMessage(err, 'No pudimos enviar la evidencia.'))
      throw err
    } finally { setSaving(false) }
  }

  function selectTab(next) {
    if (next === activeTab) return
    setTabDirection(next === 'pending' ? -1 : 1)
    setTabMotion(true)
    setActiveTab(next)
  }

  const tabShift = monthPageShift(tabDirection, reducedMotion || !tabMotion)

  return (
    <section className={`${sellerPageWrap} ${sellerSectionGap}`}>
      <SellerPageHeader
        eyebrow="Pedidos"
        action={readOnly || catalogBlocked ? null : (
          <button
            type="button"
            className={`${sellerBtnPrimary} w-full`}
            onClick={() => { if (!guardPlugin(profile, 'manual_orders', navigate)) setManualOrderOpen(true) }}
          >
            Registrar venta
          </button>
        )}
      />

      {loading ? (
        <LoadingState message="Cargando pedidos…" />
      ) : null}

      {!loading && error ? (
        <StatePanel
          variant="seller"
          title="No se pudieron cargar los pedidos"
          message={error}
          serviceError
          onRetry={loadOrders}
          retrying={loading}
        />
      ) : null}

      {!loading && !error && orders.length === 0 ? (
        <SellerEmptyState
          icon={EmptyOrdersIcon}
          title="Sin pedidos por ahora"
          description="Cuando un cliente solicite un pedido desde Pa' La Jaba, aparecerá en la pestaña Por procesar."
          badge={null}
        />
      ) : null}

      {!loading && !error && orders.length > 0 ? (
        <>
          <PillTabs
            ariaLabel="Tipo de pedidos"
            value={activeTab}
            onChange={selectTab}
            className="mb-4 shadow-[0_2px_10px_rgba(89,128,44,0.05)]"
            options={[
              {
                id: 'pending',
                label: 'Por procesar',
                badge: orderStatusCounts.pending,
                badgeClassName: (selected) => (
                  selected
                    ? 'bg-brand-yellow/30 text-brand-carmelita'
                    : 'bg-brand-yellow/15 text-brand-carmelita/80'
                ),
              },
              { id: 'completed', label: 'Realizadas', badge: orderStatusCounts.completed },
            ]}
          />

          <div className="mb-3">
            <SearchBar
              id="seller-orders-search"
              value={shownSearch}
              onChange={(event) => setSearch(event.target.value)}
              onClear={() => {
                setSearch('')
                clearOrderSearch()
                if (searchParams.has('search')) {
                  const nextParams = new URLSearchParams(searchParams)
                  nextParams.delete('search')
                  setSearchParams(nextParams, { replace: true })
                }
              }}
              label="Buscar pedidos"
              phrases={ORDER_SEARCH_HINTS}
              filter={{
                count: countActiveFilters({ ...orderFilterValues, sortOrder: sortOrder === 'asc' ? 'asc' : '' }, ['client', 'products', 'currency', 'delivery', 'mensajero', 'sortOrder']),
                label: 'Filtrar pedidos',
                expanded: filtersOpen,
                onClick: () => setFiltersOpen(true),
              }}
            />
          </div>

          <div className="relative min-w-0">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div key={activeTab} className={tabMotion && !reducedMotion ? 'screen-step' : ''} {...tabShift}>
          {activeTab === 'completed' ? (
            <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Filtrar pedidos realizados">
              {[
                { id: '', label: 'Todos' },
                { id: 'completed', label: 'Realizados' },
                { id: 'cancelled', label: 'Cancelados' },
              ].map((option) => (
                <button
                  key={option.id || 'all'}
                  type="button"
                  aria-pressed={resultFilter === option.id}
                  onClick={() => setResultFilter(option.id)}
                  className={option.id === 'cancelled'
                    ? `min-h-9 rounded-full border px-3.5 text-xs font-semibold touch-manipulation ${sellerFocusRing} ${resultFilter === 'cancelled' ? 'border-[#6b2430] bg-[#6b2430] text-brand-white' : 'border-[#6b2430]/35 bg-brand-white text-[#6b2430]'}`
                    : `${sellerChip(resultFilter === option.id)} min-h-9 px-3.5 ${sellerFocusRing}`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          ) : null}

          {activeTab === 'pending' && canAssignCouriers ? (
            <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
              {selectingOrders ? (
                <button type="button" className="min-h-10 rounded-full border border-brand-green/20 px-4 text-sm font-semibold text-brand-green" onClick={() => { setSelectingOrders(false); setSelectedOrderIds([]); setAssignNotice('') }}>Cancelar</button>
              ) : null}
              <button
                type="button"
                className={`${sellerBtnPrimaryCompact} !w-auto !min-w-0`}
                disabled={readOnly || !visibleOrders.some(isAssignableOrder)}
                onClick={() => {
                  if (!canAssignCouriers || guardPlugin(profile, 'mensajeros', navigate)) return
                  const selected = orders.filter((order) => selectedOrderIds.includes(order.id))
                  if (selected.length === 0) {
                    setSelectingOrders(true)
                    setAssignNotice('Presiona sobre un pedido con domicilio para seleccionarlo.')
                    return
                  }
                  const unpaid = selected.some(unpaidQvaPayOrder)
                  if (unpaid) {
                    setAssignNotice('El cliente todavía no pagó este pedido por QvaPay.')
                    return
                  }
                  setAssignNotice('')
                  setAssignOpen(true)
                }}
              >
                Asignar a
              </button>
            </div>
          ) : null}

          <FlashNotice message={assignNotice} tone="warning" onClear={() => setAssignNotice('')} />

          <SellerOrdersGroup
            count={visibleOrders.length}
            emptyIcon={activeTab === 'pending' ? PendingIcon : CompletedIcon}
            emptyTitle={
              activeTab === 'pending'
                ? 'Nada pendiente'
                : resultFilter === 'cancelled'
                  ? 'Sin pedidos cancelados'
                  : resultFilter === 'completed'
                    ? 'Sin pedidos realizados'
                    : 'Aún sin ventas cerradas'
            }
            emptyDescription={
              activeTab === 'pending'
                ? 'Cuando llegue un pedido nuevo desde la jaba, lo verás en esta pestaña.'
                : resultFilter === 'cancelled'
                  ? 'Los pedidos cancelados de esta pestaña aparecerán aquí.'
                  : resultFilter === 'completed'
                    ? 'Los pedidos marcados como realizados aparecerán aquí.'
                    : 'Al marcar un pedido como realizado, aparecerá aquí.'
            }
          >
            {visibleOrders.map((order) => (
              <SellerOrderItem
                key={order.id}
                order={order}
                variant={activeTab === 'pending' ? 'pending' : 'completed'}
                selecting={selectingOrders && activeTab === 'pending'}
                selected={selectedOrderIds.includes(order.id)}
                onLongPress={(item) => {
                  if (!canAssignCouriers) {
                    guardPlugin(profile, 'mensajeros', navigate)
                    return
                  }
                  if (unpaidQvaPayOrder(item)) {
                    setAssignNotice('El cliente todavía no pagó este pedido por QvaPay.')
                    return
                  }
                  if (activeTab !== 'pending' || !orderCanBeReassigned(item)) return
                  setAssignNotice('')
                  setSelectingOrders(true)
                  setSelectedOrderIds((current) => current.includes(item.id) ? current : [...current, item.id])
                }}
                onToggle={(item) => {
                  if (!canAssignCouriers) {
                    guardPlugin(profile, 'mensajeros', navigate)
                    return
                  }
                  if (unpaidQvaPayOrder(item)) {
                    setAssignNotice('El cliente todavía no pagó este pedido por QvaPay.')
                    return
                  }
                  if (!orderCanBeReassigned(item)) return
                  setAssignNotice('')
                  setSelectedOrderIds((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id])
                }}
                onOpen={setSelectedOrder}
              />
            ))}
          </SellerOrdersGroup>
          <LoadMoreSentinel
            active={ordersHasMore && nextPageCount > 0}
            loading={loadingMoreOrders}
            onLoad={loadMoreOrders}
            resetKey={orders.length}
            message="Cargando más pedidos"
          />
              </motion.div>
            </AnimatePresence>
          </div>

          <FilterModal
            open={filtersOpen}
            onClose={() => setFiltersOpen(false)}
            title="Filtrar pedidos"
            description="Combina los criterios que quieras aplicar."
            titleId="seller-order-filters-title"
            applyLabel="Ver pedidos"
            fields={[
              { key: 'client', label: 'Cliente', placeholder: 'Todos los clientes', options: filterOptions.clients },
              { key: 'products', label: 'Productos · selección múltiple', placeholder: 'Todos los productos', options: filterOptions.products, multiple: true },
              { key: 'currency', label: 'Moneda', placeholder: 'Todas las monedas', options: filterOptions.currencies },
              { key: 'delivery', label: 'Domicilio', placeholder: 'Todos', options: [{ value: 'yes', label: 'Sí' }, { value: 'no', label: 'No' }] },
              { key: 'sortOrder', label: 'Ordenar por fecha', placeholder: 'Más reciente', options: [{ value: 'desc', label: 'Más reciente' }, { value: 'asc', label: 'Menos reciente' }] },
              {
                key: 'mensajero',
                label: 'Mensajero',
                render: (value, onChange) => (
                  <SellerSelect
                    value={value}
                    onChange={onChange}
                    options={filterOptions.mensajeros}
                    modal
                    ariaLabel="Filtrar por mensajero"
                  />
                ),
              },
            ]}
            values={orderFilterValues}
            onValuesChange={updateOrderFilters}
            dateLabel="Fecha del pedido"
            emptyValues={emptyOrderFilters}
          />
        </>
      ) : null}

      {assignOpen ? (
        <AssignCourierModal
          orders={orders.filter((order) => selectedOrderIds.includes(order.id))}
          onClose={() => setAssignOpen(false)}
          onDone={() => {
            setAssignOpen(false)
            setSelectingOrders(false)
            setSelectedOrderIds([])
            loadOrders()
          }}
        />
      ) : null}

      {manualOrderOpen ? (
        <SellerManualOrderModal
          onClose={() => setManualOrderOpen(false)}
          onCreated={handleCreateManualOrder}
        />
      ) : null}

      {notice && typeof document !== 'undefined'
        ? createPortal(
          <SellerNotificationToast
            toast={notice}
            placement="top"
            className="!z-[320]"
            onDone={() => setNotice(null)}
          />,
          document.body,
        )
        : null}

      {selectedOrder ? (
        <SellerOrderDetailModal
          order={selectedOrder}
          saving={saving}
          cancelling={cancelling}
          downloading={downloading}
          error={saveError}
          onClose={() => {
            setSelectedOrder(null)
            setSaveError('')
            setDownloading(null)
          }}
          onSave={handleSaveOrder}
          onCancel={handleCancelOrder}
          onDownloadInvoice={handleDownloadInvoice}
          onQvaAccept={handleQvaAccept}
          onQvaReject={handleQvaReject}
          onQvaRefund={handleQvaRefund}
          onSubmitEvidence={handleSubmitEvidence}
          onAssignmentCancelled={() => {
            const orderId = selectedOrder?.id
            setOrders((current) => current.map((item) => String(item.id) === String(orderId) ? { ...item, mensajeria: null } : item))
            setSelectedOrder(null)
            loadOrders()
          }}
        />
      ) : null}

    </section>
  )
}
