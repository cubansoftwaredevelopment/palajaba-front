import { useMemo, useState } from 'react'
import LoadMoreSentinel from '../../shared/componentes/LoadMoreSentinel.jsx'
import SearchBar from '../../buyer/componentes/SearchBar.jsx'
import FilterModal from '../../shared/componentes/FilterModal.jsx'
import { clearedDateFilter, countActiveFilters } from '../../shared/componentes/filterState.js'
import { rangeForPeriod } from '../../admin/componentes/AdminDateRangeControls.jsx'
import CustomerCancelOrderModal from '../componentes/CustomerCancelOrderModal.jsx'
import QvaPayReleaseCountdown from '../componentes/QvaPayReleaseCountdown.jsx'
import OrderStatusMark from '../../orders/componentes/OrderStatusMark.jsx'
import { currentStep, orderProgress } from '../../orders/utils/orderProgress.js'
import { canCancelBuyerOrder, formatDate, getBuyerOrderStatusLabel, orderIsInRange } from '../utils/constants.js'
import { formatPhoneDisplay } from '../../shared/utils/phone.js'
import { useCustomerAccount } from '../context/CustomerAccountContext.jsx'

const CUSTOMER_ORDER_HINTS = [
  'buscar por tienda',
  'buscar por producto',
  'buscar por pedido',
]

function LineIcon({ children }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0" aria-hidden="true">
      {children}
    </svg>
  )
}

export default function CustomerOrdersPage() {
  const {
    orders,
    ordersHasMore,
    loadingMoreOrders,
    loadMoreOrders,
    setSelectedOrder,
    load,
  } = useCustomerAccount()
  const [orderSearch, setOrderSearch] = useState('')
  const [orderFiltersOpen, setOrderFiltersOpen] = useState(false)
  const [storeFilter, setStoreFilter] = useState('')
  const [productFilters, setProductFilters] = useState([])
  const [statusFilter, setStatusFilter] = useState('')
  const [currencyFilter, setCurrencyFilter] = useState('')
  const [deliveryFilter, setDeliveryFilter] = useState('')
  const [datePeriod, setDatePeriod] = useState('daily')
  const [dateRange, setDateRange] = useState(() => rangeForPeriod('daily'))
  const [dateFilterEnabled, setDateFilterEnabled] = useState(false)
  const [orderToCancel, setOrderToCancel] = useState(null)

  const orderFilterOptions = useMemo(() => ({
    stores: [...new Set(orders.map((order) => order.store_name).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')),
    products: [...new Set(orders.flatMap((order) => (order.items || []).map((item) => item.name).filter(Boolean)))].sort((a, b) => a.localeCompare(b, 'es')),
    statuses: [...new Set(orders.map(getBuyerOrderStatusLabel).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')),
    currencies: [...new Set(orders.flatMap((order) => [order.payment_currency, ...(order.subtotals || []).map((entry) => entry.currency)].filter(Boolean)))].sort(),
  }), [orders])

  const visibleCustomerOrders = useMemo(() => {
    const query = orderSearch.trim().toLocaleLowerCase('es')
    return orders.filter((order) => {
      const searchable = [
        order.store_name,
        order.id?.slice(-6),
        getBuyerOrderStatusLabel(order),
        ...(order.items || []).map((item) => item.name),
      ].filter(Boolean).join(' ').toLocaleLowerCase('es')
      if (query && !searchable.includes(query)) return false
      if (storeFilter && order.store_name !== storeFilter) return false
      if (productFilters.length && !order.items?.some((item) => productFilters.includes(item.name))) return false
      if (statusFilter && getBuyerOrderStatusLabel(order) !== statusFilter) return false
      if (currencyFilter && order.payment_currency !== currencyFilter && !order.subtotals?.some((entry) => entry.currency === currencyFilter)) return false
      if (deliveryFilter === 'yes' && !order.delivery_requested) return false
      if (deliveryFilter === 'no' && order.delivery_requested) return false
      if (dateFilterEnabled && !orderIsInRange(order, dateRange)) return false
      return true
    })
  }, [orders, orderSearch, storeFilter, productFilters, statusFilter, currencyFilter, deliveryFilter, dateFilterEnabled, dateRange])

  const orderFilterValues = {
    store: storeFilter,
    products: productFilters,
    status: statusFilter,
    currency: currencyFilter,
    delivery: deliveryFilter,
    datePeriod,
    dateRange,
    dateEnabled: dateFilterEnabled,
  }
  const emptyOrderFilters = {
    store: '',
    products: [],
    status: '',
    currency: '',
    delivery: '',
    ...clearedDateFilter(),
  }
  const activeOrderFilterCount = countActiveFilters(orderFilterValues, ['store', 'products', 'status', 'currency', 'delivery'])

  function updateOrderFilters(next) {
    setStoreFilter(next.store)
    setProductFilters(next.products)
    setStatusFilter(next.status)
    setCurrencyFilter(next.currency)
    setDeliveryFilter(next.delivery)
    setDatePeriod(next.datePeriod)
    setDateRange(next.dateRange)
    setDateFilterEnabled(next.dateEnabled)
  }

  return (
    <>
      <section className="space-y-3">
        <h1 className="py-2 text-center font-script text-7xl leading-[1.05] text-brand-carmelita sm:text-8xl">Pedidos</h1>
        {orders.length ? (
          <>
            <SearchBar
              id="customer-orders-search"
              value={orderSearch}
              onChange={(event) => setOrderSearch(event.target.value)}
              onClear={() => setOrderSearch('')}
              label="Buscar pedidos"
              phrases={CUSTOMER_ORDER_HINTS}
              filter={{
                count: activeOrderFilterCount,
                label: 'Filtrar pedidos',
                expanded: orderFiltersOpen,
                onClick: () => setOrderFiltersOpen(true),
              }}
            />
            {visibleCustomerOrders.length ? (
              <ul className="flex flex-col divide-y divide-neutral-300">
                {visibleCustomerOrders.map((order) => {
                  const evidenceStatus = order.payment_method === 'qvapay' ? order.qvapay?.evidence?.status : null
                  const statusLabel = currentStep(orderProgress(order))
                  const orderCode = String(order.id || '').slice(-6).toUpperCase()
                  const canCancel = canCancelBuyerOrder(order)
                  return (
                    <li key={order.id}>
                      <div className="flex w-full items-stretch">
                      <button type="button" onClick={() => setSelectedOrder(order)} aria-label={`Ver detalle del pedido de ${order.store_name}. ${statusLabel}`} className="flex min-w-0 flex-1 items-stretch text-left transition active:bg-black/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/40">
                        <OrderStatusMark step={statusLabel} />
                        <span className="flex min-w-0 flex-1 items-center gap-3 py-3.5 pl-3">
                          <span className="min-w-0 flex-1">
                            <span className="flex w-full items-center justify-between gap-3">
                              <span className="flex shrink-0 items-center gap-2">
                                <span className="rounded-full bg-brand-green/10 px-2 py-0.5 text-xs font-bold text-brand-green">#{orderCode}</span>
                                {order.delivery_requested ? (
                                  <span className="grid h-5 w-5 shrink-0 place-items-center text-brand-green" title="Envío">
                                    <span className="sr-only">Envío</span>
                                    <LineIcon>
                                      <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
                                      <path d="M15 18H9" />
                                      <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
                                      <circle cx="17" cy="18" r="2" />
                                      <circle cx="7" cy="18" r="2" />
                                    </LineIcon>
                                  </span>
                                ) : null}
                              </span>
                              <span className="shrink-0 text-xs text-brand-carmelita/60">{formatDate(order.created_at)}</span>
                            </span>
                            <strong className="mt-1 block break-words text-sm font-bold leading-snug text-brand-green">{order.store_name}</strong>
                            {order.store_phone || order.messenger_phone || evidenceStatus === 'pending' ? (
                              <span className="mt-1.5 flex w-full items-center justify-between gap-3">
                                {order.store_phone ? (
                                  <span title="Tienda" className="flex min-w-0 items-center gap-1.5 text-xs text-brand-green">
                                    <LineIcon><path d="M3 9l1.5-5h15L21 9" /><path d="M4 9h16v11H4z" /><path d="M9 20v-6h6v6" /></LineIcon>
                                    <span className="sr-only">Tienda</span>
                                    <span className="truncate font-semibold">{formatPhoneDisplay(order.store_phone)}</span>
                                  </span>
                                ) : null}
                                {order.messenger_phone ? (
                                  <span title="Mensajero" className="ml-auto flex min-w-0 items-center justify-end gap-1.5 text-xs text-brand-green">
                                    <LineIcon><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" /><path d="M15 18H9" /><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14" /><circle cx="17" cy="18" r="2" /><circle cx="7" cy="18" r="2" /></LineIcon>
                                    <span className="sr-only">Mensajero</span>
                                    <span className="truncate font-semibold">{formatPhoneDisplay(order.messenger_phone)}</span>
                                  </span>
                                ) : evidenceStatus === 'pending' ? (
                                  <span className="ml-auto"><QvaPayReleaseCountdown deadline={order.qvapay?.evidence?.deadline} compact /></span>
                                ) : null}
                              </span>
                            ) : null}
                          </span>
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0 text-brand-carmelita/45" aria-hidden="true">
                            <path d="m6 9 6 6 6-6" />
                          </svg>
                        </span>
                      </button>
                      {canCancel ? (
                        <button
                          type="button"
                          onClick={() => setOrderToCancel(order)}
                          aria-label={`Cancelar pedido ${orderCode}`}
                          title="Cancelar pedido"
                          className="my-3.5 mr-1 grid h-11 w-11 shrink-0 place-items-center self-center rounded-full text-red-700 touch-manipulation hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
                        >
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                            <circle cx="12" cy="12" r="9" />
                            <path d="M9 9l6 6M15 9l-6 6" />
                          </svg>
                        </button>
                      ) : null}
                      </div>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="rounded-2xl border border-brand-green/10 bg-brand-white p-4 text-sm text-brand-carmelita/70">No hay pedidos que coincidan con la búsqueda o los filtros.</p>
            )}
            <LoadMoreSentinel
              active={ordersHasMore}
              loading={loadingMoreOrders}
              onLoad={loadMoreOrders}
              resetKey={orders.length}
              message="Cargando más pedidos"
            />
          </>
        ) : (
          <p className="text-sm text-brand-carmelita/70">Aún no tienes pedidos.</p>
        )}
      </section>
      <FilterModal
        open={orderFiltersOpen}
        onClose={() => setOrderFiltersOpen(false)}
        title="Filtrar pedidos"
        description="Combina los criterios que quieras aplicar."
        titleId="customer-order-filters-title"
        applyLabel="Ver pedidos"
        fields={[
          { key: 'store', label: 'Tienda', placeholder: 'Todas las tiendas', options: orderFilterOptions.stores },
          { key: 'products', label: 'Productos · selección múltiple', placeholder: 'Todos los productos', options: orderFilterOptions.products, multiple: true },
          { key: 'status', label: 'Estado', placeholder: 'Todos los estados', options: orderFilterOptions.statuses },
          { key: 'currency', label: 'Moneda', placeholder: 'Todas las monedas', options: orderFilterOptions.currencies },
          { key: 'delivery', label: 'Domicilio', placeholder: 'Todos', options: [{ value: 'yes', label: 'Sí' }, { value: 'no', label: 'No' }] },
        ]}
        values={orderFilterValues}
        onValuesChange={updateOrderFilters}
        dateLabel="Fecha del pedido"
        emptyValues={emptyOrderFilters}
      />
      {orderToCancel ? (
        <CustomerCancelOrderModal
          order={orderToCancel}
          onClose={() => setOrderToCancel(null)}
          onCancelled={load}
        />
      ) : null}
    </>
  )
}
