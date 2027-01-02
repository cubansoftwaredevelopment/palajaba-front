import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import FlashNotice from '../../shared/componentes/FlashNotice.jsx'
import { useNavigate } from 'react-router-dom'
import AdminAppDownloadsCell, { formatAppDownloadsText } from '../componentes/AdminAppDownloadsCell.jsx'
import {
  AdminStoreLocationsButton,
  AdminStoreLocationsModal,
  storeLocationsFilterText,
} from '../componentes/AdminStoreLocationsCell.jsx'
import { CustomPlanFeaturesButton, CustomPlanFeaturesModal, customPlanFeatureLines, fixedPlanFeatureItem } from '../componentes/CustomPlanFeaturesButton.jsx'
import AdminPillSelect from '../componentes/AdminPillSelect.jsx'
import AdminSelect from '../componentes/AdminSelect.jsx'
import ConfirmDialog from '../componentes/ConfirmDialog.jsx'
import PaymentModal from '../componentes/PaymentModal.jsx'
import RegistrationActionsMenu from '../componentes/RegistrationActionsMenu.jsx'
import SubscriptionModal from '../../subscriptions/componentes/SubscriptionModal.jsx'
import AdminButton from '../componentes/AdminButton.jsx'
import AdminCustomers from '../componentes/AdminCustomers.jsx'
import AdminPendingConfirmations from '../componentes/AdminPendingConfirmations.jsx'
import TokenStatusDot from '../componentes/TokenStatusDot.jsx'
import {
  adminAlertError,
  adminBadgeApproved,
  adminBadgeExpired,
  adminBadgePending,
  adminBadgeRejected,
  adminChoice,
  adminInput,
  adminSection,
  adminSubtle,
} from '../componentes/adminStyles.js'
import { BILLING_LABELS, REJECTION_REASON, STATUS_LABELS } from '../utils/admin.js'
import { getSellerPlan, isTrialSeller, normalizePlanTier } from '../../subscriptions/utils/constants.js'
import { fixedCounterMap, includedUnlimitedPluginIds } from '../../subscriptions/utils/planPlugins.js'
import { fetchRegistrations, rejectRegistration, deleteRegistration } from '../../auth/api.js'
import { revokeRegistrationSubscription } from '../../subscriptions/api.js'
import { approvePluginAddon, rejectPluginAddon } from '../api.js'
import StorePlanUpgradeCell from '../componentes/StorePlanUpgradeCell.jsx'
import { formatDateTime } from '../../shared/utils/dates.js'
import { formatPrice } from '../../shared/utils/money.js'
import { usePlanPricing } from '../../subscriptions/utils/usePlanPricing.js'
import { getUserFacingMessage, isSessionError } from '../../shared/utils/userFacingError.js'
import { clearAdminToken, getAdminToken } from '../utils/adminAuth.js'
import { accountIdFromToken, readAccount, writeAccount } from '../../syncManager/accountCache.js'
import LoadingState from '../../shared/componentes/LoadingState.jsx'

const PAGE_SIZES = [10, 15, 20]
const PAGE_SIZE_OPTIONS = PAGE_SIZES.map((size) => ({ value: String(size), label: `${size} por página` }))
const pagerButton =
  'inline-flex min-h-9 items-center rounded-xl border border-zinc-800/90 bg-zinc-900/70 px-3 text-xs font-medium text-zinc-100 disabled:opacity-40'

const EMPTY_FILTERS = {
  store: '',
  phone: '',
  qvapay: '',
  transfer: '',
  status: 'all',
  approved: '',
  plan: 'all',
  billing: 'all',
  productos: '',
  ubicaciones: '',
  gestores: '',
  transportistas: '',
  viajes: '',
  app: '',
}

const STATUS_BADGES = {
  pending: adminBadgePending,
  approved: adminBadgeApproved,
  rejected: adminBadgeRejected,
  expired: adminBadgeExpired,
}

function includesText(value, query) {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  return String(value ?? '').toLowerCase().includes(needle)
}

function subscriptionTime(item) {
  const period = item.is_trial
    ? 'Prueba'
    : (BILLING_LABELS[item.billing_period] ?? item.billing_period)
  if (item.subscription_starts_at && item.subscription_ends_at) {
    return `${period} · ${formatDateTime(item.subscription_starts_at)} – ${formatDateTime(item.subscription_ends_at)}`
  }
  if (item.subscription_ends_at) return `${period} · hasta ${formatDateTime(item.subscription_ends_at)}`
  return period
}

function inCurrentMonth(value) {
  const day = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(day.getTime())) return false
  const now = new Date()
  return day.getFullYear() === now.getFullYear() && day.getMonth() === now.getMonth()
}

export default function AdminDashboard() {
  const navigate = useNavigate()
  const { getPlanPrice, pluginPrices, cupPerUnit } = usePlanPricing()
  const [registrations, setRegistrations] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [toast, setToast] = useState(null)
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [actionId, setActionId] = useState(null)
  const [openActionsId, setOpenActionsId] = useState(null)
  const [subscriptionModal, setSubscriptionModal] = useState(null)
  const [paymentModal, setPaymentModal] = useState(null)
  const [rejectTarget, setRejectTarget] = useState(null)
  const [revokeTarget, setRevokeTarget] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [planFeatures, setPlanFeatures] = useState(null)
  const [upgradeReview, setUpgradeReview] = useState(null)
  const [locationsModal, setLocationsModal] = useState(null)
  const [section, setSection] = useState('businesses')
  const [refreshing, setRefreshing] = useState(false)
  const adminSectionsRef = useRef({})
  const customersRef = useRef(null)
  const pendingRef = useRef(null)

  const loadRegistrations = useCallback(
    async (showFullLoader = true) => {
      if (showFullLoader) setLoading(true)
      setError('')

      try {
        const token = getAdminToken()
        const data = await fetchRegistrations(token, 'all')
        setRegistrations(data)
        const accountId = accountIdFromToken(token)
        if (accountId) {
          await writeAccount('admin', accountId, {
            ...(adminSectionsRef.current || {}),
            cuentas: { ...(adminSectionsRef.current?.cuentas || {}), data },
          })
          adminSectionsRef.current = {
            ...(adminSectionsRef.current || {}),
            cuentas: { ...(adminSectionsRef.current?.cuentas || {}), data },
          }
        }
      } catch (err) {
        if (isSessionError(err)) {
          clearAdminToken()
          navigate('/admin', { replace: true })
          return
        }
        setError(getUserFacingMessage(err, 'No pudimos cargar las solicitudes. Inténtalo de nuevo.'))
      } finally {
        setLoading(false)
      }
    },
    [navigate],
  )

  useEffect(() => {
    const token = getAdminToken()
    if (!token) return undefined
    let cancelled = false
    readAccount('admin', accountIdFromToken(token)).then((cached) => {
      adminSectionsRef.current = cached?.sections || {}
      const rows = cached?.sections?.cuentas?.data
      if (!cancelled && Array.isArray(rows)) {
        setRegistrations(rows)
        setLoading(false)
      }
      if (!cancelled) void loadRegistrations(false)
    })
    return () => { cancelled = true }
  }, [loadRegistrations])

  function handleMutationSuccess(message) {
    setToast({ message, type: 'success' })
    loadRegistrations(false)
  }

  async function refreshUsers() {
    if (refreshing) return
    setRefreshing(true)
    try {
      if (section === 'customers') await customersRef.current?.reload()
      else if (section === 'pending') await pendingRef.current?.reload()
      else await loadRegistrations(false)
    } finally {
      setRefreshing(false)
    }
  }

  async function confirmReject() {
    if (!rejectTarget) return
    setActionId(rejectTarget.id)

    try {
      const token = getAdminToken()
      await rejectRegistration(token, rejectTarget.id)
      setRejectTarget(null)
      handleMutationSuccess('Solicitud rechazada.')
    } catch (err) {
      setError(getUserFacingMessage(err, 'No pudimos completar la acción. Inténtalo de nuevo.'))
    } finally {
      setActionId(null)
    }
  }

  async function decideUpgrade(approve) {
    const purchaseId = upgradeReview?.plan_upgrade?.purchase_id
    if (!purchaseId) return
    setActionId(purchaseId)
    try {
      if (approve) await approvePluginAddon(getAdminToken(), purchaseId)
      else await rejectPluginAddon(getAdminToken(), purchaseId)
      setUpgradeReview(null)
      handleMutationSuccess(approve ? 'Mejora aprobada.' : 'Mejora no aprobada.')
    } catch (err) {
      setError(getUserFacingMessage(err, approve
        ? 'No pudimos aprobar la mejora. Inténtalo de nuevo.'
        : 'No pudimos rechazar la mejora. Inténtalo de nuevo.'))
    } finally {
      setActionId(null)
    }
  }

  async function confirmRevoke() {
    if (!revokeTarget) return
    setActionId(revokeTarget.id)

    try {
      const token = getAdminToken()
      await revokeRegistrationSubscription(token, revokeTarget.id)
      setRevokeTarget(null)
      setOpenActionsId(null)
      handleMutationSuccess('Suscripción revocada.')
    } catch (err) {
      setError(getUserFacingMessage(err, 'No pudimos revocar la suscripción. Inténtalo de nuevo.'))
    } finally {
      setActionId(null)
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    setActionId(deleteTarget.id)

    try {
      const token = getAdminToken()
      const result = await deleteRegistration(token, deleteTarget.id)
      setDeleteTarget(null)
      setOpenActionsId(null)
      handleMutationSuccess(result?.message ?? 'Tienda eliminada.')
    } catch (err) {
      setError(getUserFacingMessage(err, 'No pudimos eliminar la tienda. Inténtalo de nuevo.'))
    } finally {
      setActionId(null)
    }
  }

  const subscriptionTotals = useMemo(() => {
    let paidAmount = 0
    let expectedAmount = 0
    for (const item of registrations) {
      const dueThisMonth =
        (item.status === 'approved' || item.status === 'expired') &&
        inCurrentMonth(item.subscription_ends_at)
      const renewedThisMonth =
        item.status === 'approved' &&
        inCurrentMonth(item.subscription_starts_at) &&
        !inCurrentMonth(item.created_at)
      if ((dueThisMonth || renewedThisMonth) && !isTrialSeller(item)) {
        const planAmount = getPlanPrice(normalizePlanTier(item.plan_tier), item.billing_period)?.amount
        const amount = Number(item.expected_payment_cup ?? planAmount ?? 0)
        expectedAmount += Number.isFinite(amount) ? amount : 0
      }
      if (item.payment_amount_cup == null) continue
      if (!inCurrentMonth(item.approved_at || item.created_at)) continue
      paidAmount += Number(item.payment_amount_cup) || 0
    }
    return { paidAmount, expectedAmount }
  }, [getPlanPrice, registrations])

  const filteredRegistrations = useMemo(
    () =>
      registrations.filter((item) => {
        if (
          !includesText(item.store_name, filters.store) &&
          !includesText(item.email || '', filters.store)
        ) return false
        if (!includesText(item.phone, filters.phone)) return false
        if (!includesText(item.qvapay_username || '', filters.qvapay)) return false
        const transferLabel = item.is_trial
          ? `Prueba ${item.transfer_id}`
          : item.is_launch_promo
          ? `Promoción ${item.transfer_id}`
          : item.transfer_id
        if (!includesText(transferLabel, filters.transfer)) return false
        if (filters.status !== 'all' && item.status !== filters.status) return false
        if (!includesText(item.approved_at ? formatDateTime(item.approved_at) : '', filters.approved)) return false
        if (filters.plan !== 'all' && getSellerPlan(item).id !== filters.plan) return false
        if (filters.billing !== 'all' && item.billing_period !== filters.billing) return false
        if (!includesText(String(item.total_product_count ?? 0), filters.productos)) return false
        if (!includesText(storeLocationsFilterText(item), filters.ubicaciones)) return false
        if (!includesText(String(item.gestor_count ?? 0), filters.gestores)) return false
        if (!includesText(String(item.mensajero_count ?? 0), filters.transportistas)) return false
        if (!includesText(String(item.trip_count ?? 0), filters.viajes)) return false
        if (!includesText(formatAppDownloadsText(item.app_downloads), filters.app)) return false
        return true
      }),
    [filters, registrations],
  )

  useEffect(() => {
    setPage(1)
  }, [pageSize])

  const pageCount = Math.max(1, Math.ceil(filteredRegistrations.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const pageStart = filteredRegistrations.length === 0 ? 0 : (currentPage - 1) * pageSize
  const pageItems = filteredRegistrations.slice(pageStart, pageStart + pageSize)

  function updateFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }))
    setPage(1)
  }

  const filterInput = `${adminInput} min-h-9 px-2 py-1.5 text-xs`

  function closeActions() {
    setOpenActionsId(null)
  }

  return (
    <>
      <main className={adminSection}>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Usuarios">
            <button
              type="button"
              role="tab"
              aria-selected={section === 'businesses'}
              className={adminChoice(section === 'businesses')}
              onClick={() => setSection('businesses')}
            >
              Negocios
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === 'customers'}
              className={adminChoice(section === 'customers')}
              onClick={() => setSection('customers')}
            >
              Clientes
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === 'pending'}
              className={adminChoice(section === 'pending')}
              onClick={() => setSection('pending')}
            >
              Pendientes de confirmación
            </button>
          </div>
          <AdminButton
            type="button"
            variant="secondary"
            size="sm"
            loading={refreshing}
            onClick={() => { void refreshUsers() }}
          >
            Actualizar
          </AdminButton>
        </div>

        {section === 'customers' ? <AdminCustomers ref={customersRef} /> : null}
        {section === 'pending' ? <AdminPendingConfirmations ref={pendingRef} /> : null}

        {section === 'businesses' ? (
        <>
        <p className={`mb-4 text-sm leading-relaxed ${adminSubtle}`}>
          {loading
            ? 'Cargando solicitudes…'
            : filteredRegistrations.length === 0
              ? `0 de ${registrations.length} negocios`
              : `${pageStart + 1}–${pageStart + pageItems.length} de ${filteredRegistrations.length} negocios`}
        </p>

        {!loading ? (
          <div className="mb-4 flex flex-wrap gap-2">
            <span className="rounded-full border border-brand-green/25 bg-brand-green/10 px-2.5 py-1 text-xs font-semibold tabular-nums text-zinc-100">
              Pagado este mes {formatPrice(subscriptionTotals.paidAmount, 'CUP')}
            </span>
            <span className="rounded-full border border-brand-yellow/30 bg-brand-yellow/10 px-2.5 py-1 text-xs font-semibold tabular-nums text-zinc-100">
              A renovar este mes {formatPrice(subscriptionTotals.expectedAmount, 'CUP')}
            </span>
          </div>
        ) : null}

        {error ? (
          <p className={`mb-4 ${adminAlertError}`} role="alert">
            {error}
          </p>
        ) : null}

        {loading ? <LoadingState variant="admin" message="Cargando solicitudes…" /> : null}

        {!loading ? (
          <div className="overflow-x-auto rounded-2xl border border-brand-green/10">
            <table className="w-full min-w-[92rem] border-collapse text-left text-sm xl:min-w-full">
              <thead>
                <tr className="border-b border-zinc-800 text-[0.65rem] font-semibold uppercase tracking-wide text-zinc-400">
                  <th className="px-3 py-2">Negocio</th>
                  <th className="px-3 py-2">Teléfono</th>
                  <th className="px-3 py-2">QvaPay</th>
                  <th className="px-3 py-2">ID transferencia</th>
                  <th className="px-3 py-2">Suscripción</th>
                  <th className="px-3 py-2">Aprobada</th>
                  <th className="px-3 py-2">Plan</th>
                  <th className="px-3 py-2">Mejoras</th>
                  <th className="px-3 py-2">Tiempo de suscripción</th>
                  <th className="px-3 py-2">Pedidos pendientes / confirmados</th>
                  <th className="px-3 py-2">Productos</th>
                  <th className="px-3 py-2">Ubicaciones</th>
                  <th className="px-3 py-2">Gestores</th>
                  <th className="px-3 py-2">Transportistas</th>
                  <th className="px-3 py-2">Viajes</th>
                  <th className="px-3 py-2">Dispositivo</th>
                  <th className="px-3 py-2">Acciones</th>
                </tr>
                <tr className="border-b border-zinc-800 bg-zinc-950/40">
                  <th className="px-2 py-2">
                    <input
                      value={filters.store}
                      onChange={(event) => updateFilter('store', event.target.value)}
                      className={filterInput}
                      placeholder="Filtrar negocio"
                      aria-label="Filtrar por negocio"
                    />
                  </th>
                  <th className="px-2 py-2">
                    <input
                      value={filters.phone}
                      onChange={(event) => updateFilter('phone', event.target.value)}
                      className={filterInput}
                      placeholder="Filtrar teléfono"
                      aria-label="Filtrar por teléfono"
                    />
                  </th>
                  <th className="px-2 py-2">
                    <input
                      value={filters.qvapay}
                      onChange={(event) => updateFilter('qvapay', event.target.value)}
                      className={filterInput}
                      placeholder="Filtrar QvaPay"
                      aria-label="Filtrar por usuario de QvaPay"
                    />
                  </th>
                  <th className="px-2 py-2">
                    <input
                      value={filters.transfer}
                      onChange={(event) => updateFilter('transfer', event.target.value)}
                      className={filterInput}
                      placeholder="Filtrar ID"
                      aria-label="Filtrar por ID de transferencia"
                    />
                  </th>
                  <th className="px-2 py-2">
                    <AdminPillSelect
                      value={filters.status === 'all' ? '' : filters.status}
                      onChange={(value) => updateFilter('status', value || 'all')}
                      allLabel="Todas"
                      ariaLabel="Filtrar por estado de suscripción"
                      options={[
                        { value: 'pending', label: 'Pendiente' },
                        { value: 'approved', label: 'Aprobada' },
                        { value: 'expired', label: 'Vencida' },
                        { value: 'rejected', label: 'Rechazada' },
                      ]}
                    />
                  </th>
                  <th className="px-2 py-2">
                    <input
                      value={filters.approved}
                      onChange={(event) => updateFilter('approved', event.target.value)}
                      className={filterInput}
                      placeholder="Filtrar fecha"
                      aria-label="Filtrar por fecha de aprobación"
                    />
                  </th>
                  <th className="px-2 py-2">
                    <AdminPillSelect
                      value={filters.plan === 'all' ? '' : filters.plan}
                      onChange={(value) => updateFilter('plan', value || 'all')}
                      allLabel="Todos"
                      ariaLabel="Filtrar por plan"
                      options={[
                        { value: 'trial', label: 'Prueba' },
                        { value: 'standard', label: 'Básico' },
                        { value: 'pro', label: 'Pro' },
                        { value: 'premium', label: 'Premium' },
                        { value: 'custom', label: 'Personalizado' },
                      ]}
                    />
                  </th>
                  <th className="px-2 py-2" />
                  <th className="px-2 py-2">
                    <AdminPillSelect
                      value={filters.billing === 'all' ? '' : filters.billing}
                      onChange={(value) => updateFilter('billing', value || 'all')}
                      allLabel="Todos"
                      ariaLabel="Filtrar por tiempo de suscripción"
                      options={[
                        { value: 'monthly', label: 'Mensual' },
                        { value: 'quarterly', label: 'Trimestral' },
                        { value: 'yearly', label: 'Anual' },
                      ]}
                    />
                  </th>
                  <th className="px-2 py-2" />
                  <th className="px-2 py-2">
                    <input
                      value={filters.productos}
                      onChange={(event) => updateFilter('productos', event.target.value)}
                      className={filterInput}
                      placeholder="Cantidad"
                      aria-label="Filtrar por cantidad de productos"
                      inputMode="numeric"
                    />
                  </th>
                  <th className="px-2 py-2">
                    <input
                      value={filters.ubicaciones}
                      onChange={(event) => updateFilter('ubicaciones', event.target.value)}
                      className={filterInput}
                      placeholder="Municipio"
                      aria-label="Filtrar por ubicación"
                    />
                  </th>
                  <th className="px-2 py-2">
                    <input
                      value={filters.gestores}
                      onChange={(event) => updateFilter('gestores', event.target.value)}
                      className={filterInput}
                      placeholder="Cantidad"
                      aria-label="Filtrar por cantidad de gestores"
                      inputMode="numeric"
                    />
                  </th>
                  <th className="px-2 py-2">
                    <input
                      value={filters.transportistas}
                      onChange={(event) => updateFilter('transportistas', event.target.value)}
                      className={filterInput}
                      placeholder="Cantidad"
                      aria-label="Filtrar por cantidad de transportistas"
                      inputMode="numeric"
                    />
                  </th>
                  <th className="px-2 py-2">
                    <input
                      value={filters.viajes}
                      onChange={(event) => updateFilter('viajes', event.target.value)}
                      className={filterInput}
                      placeholder="Cantidad"
                      aria-label="Filtrar por cantidad de viajes"
                      inputMode="numeric"
                    />
                  </th>
                  <th className="px-2 py-2">
                    <input
                      value={filters.app}
                      onChange={(event) => updateFilter('app', event.target.value)}
                      className={filterInput}
                      placeholder="Android / iOS"
                      aria-label="Filtrar por dispositivo"
                    />
                  </th>
                  <th className="px-2 py-2" />
                </tr>
              </thead>
              <tbody>
                {pageItems.length === 0 ? (
                  <tr>
                    <td colSpan={17} className={`px-3 py-8 text-center text-sm ${adminSubtle}`}>
                      Ningún negocio coincide con estos filtros.
                    </td>
                  </tr>
                ) : (
                  pageItems.map((item) => (
                    <tr key={item.id} className="border-b border-zinc-800/80 align-top">
                      <td className="px-3 py-3 font-medium break-words text-zinc-50">
                        <div className="flex items-start gap-2">
                          <TokenStatusDot active={Boolean(item.has_valid_token)} />
                          <div className="min-w-0">
                            <div>{item.store_name}</div>
                            {item.email ? (
                              <div className="mt-1 text-xs font-normal text-zinc-400 break-all">
                                {item.email}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-zinc-300">{item.phone}</td>
                      <td className="px-3 py-3 font-mono text-xs break-all text-zinc-300">{item.qvapay_username || '—'}</td>
                      <td className="px-3 py-3 font-mono text-xs break-all text-zinc-300">
                        {item.is_trial ? 'Prueba' : item.is_launch_promo ? 'Promoción' : item.transfer_id}
                      </td>
                      <td className="px-3 py-3">
                        <span className={STATUS_BADGES[item.status] ?? adminBadgePending}>
                          {STATUS_LABELS[item.status] ?? item.status}
                        </span>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-zinc-300">
                        {item.approved_at ? formatDateTime(item.approved_at) : '—'}
                      </td>
                      <td className="px-3 py-3 text-zinc-300">
                        <div className="flex flex-col items-start gap-1.5">
                          <span>{getSellerPlan(item).name}</span>
                          {item.plan_tier === 'custom' && customPlanFeatureLines(item, pluginPrices).length > 0 ? (
                            <CustomPlanFeaturesButton
                              count={customPlanFeatureLines(item, pluginPrices).length}
                              onClick={() => setPlanFeatures(item)}
                            />
                          ) : null}
                          {item.plan_tier !== 'custom' && customPlanFeatureLines(fixedPlanFeatureItem(item), pluginPrices).length > 0 ? (
                            <CustomPlanFeaturesButton
                              count={customPlanFeatureLines(fixedPlanFeatureItem(item), pluginPrices).length}
                              onClick={() => setPlanFeatures(fixedPlanFeatureItem(item))}
                            />
                          ) : null}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <StorePlanUpgradeCell
                          upgrade={item.plan_upgrade}
                          store={item}
                          planName={getSellerPlan(item).name}
                          unlimitedIds={includedUnlimitedPluginIds(item)}
                          onView={() => setUpgradeReview(item)}
                        />
                      </td>
                      <td className="px-3 py-3 text-zinc-300">{subscriptionTime(item)}</td>
                      <td className="px-3 py-3 tabular-nums text-zinc-100">
                        <div>{item.unconfirmed_orders_count ?? 0} sin confirmar</div>
                        <div className="mt-1 text-xs text-zinc-400">
                          {item.completed_orders_count ?? 0} confirmados
                        </div>
                      </td>
                      <td className="px-3 py-3 tabular-nums text-zinc-100">
                        {item.total_product_count ?? 0}
                      </td>
                      <td className="px-3 py-3">
                        <AdminStoreLocationsButton
                          item={item}
                          onOpen={() => setLocationsModal(item)}
                        />
                      </td>
                      <td className="px-3 py-3 tabular-nums text-zinc-100">
                        {item.gestor_count ?? 0}
                      </td>
                      <td className="px-3 py-3 tabular-nums text-zinc-100">
                        {item.mensajero_count ?? 0}
                      </td>
                      <td className="px-3 py-3 tabular-nums text-zinc-100">
                        {item.trip_count ?? 0}
                      </td>
                      <td className="px-3 py-3">
                        <AdminAppDownloadsCell downloads={item.app_downloads} />
                      </td>
                      <td className="px-3 py-3">
                        <RegistrationActionsMenu
                          item={item}
                          open={openActionsId === item.id}
                          onToggle={() =>
                            setOpenActionsId((current) => (current === item.id ? null : item.id))
                          }
                          onClose={closeActions}
                          onApprove={(reg) => {
                            closeActions()
                            setSubscriptionModal({ registration: reg, mode: 'approve' })
                          }}
                          onReject={(reg) => {
                            closeActions()
                            setRejectTarget(reg)
                          }}
                          onEditSubscription={(reg) => {
                            closeActions()
                            setSubscriptionModal({ registration: reg, mode: 'edit' })
                          }}
                          onEditPayment={(reg) => {
                            closeActions()
                            setPaymentModal(reg)
                          }}
                          onRenew={(reg) => {
                            closeActions()
                            setSubscriptionModal({ registration: reg, mode: 'renew' })
                          }}
                          onRevoke={(reg) => {
                            closeActions()
                            setRevokeTarget(reg)
                          }}
                          onDelete={(reg) => {
                            closeActions()
                            setDeleteTarget(reg)
                          }}
                        />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : null}

        {!loading && filteredRegistrations.length > 0 ? (
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className={`text-sm ${adminSubtle}`}>
              Página {currentPage} de {pageCount}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <AdminSelect
                className="w-[9.5rem]"
                triggerClassName="min-h-9 py-1.5 text-xs"
                ariaLabel="Negocios por página"
                value={String(pageSize)}
                onChange={(value) => setPageSize(Number(value))}
                options={PAGE_SIZE_OPTIONS}
              />
              <button
                type="button"
                className={pagerButton}
                disabled={currentPage <= 1}
                onClick={() => setPage(currentPage - 1)}
              >
                Anterior
              </button>
              <button
                type="button"
                className={pagerButton}
                disabled={currentPage >= pageCount}
                onClick={() => setPage(currentPage + 1)}
              >
                Siguiente
              </button>
            </div>
          </div>
        ) : null}
        </>
        ) : null}
      </main>

      {upgradeReview ? (
        <CustomPlanFeaturesModal
          item={{
            store_name: upgradeReview.store_name,
            billing_period: upgradeReview.plan_upgrade?.billing_period,
            plan_plugins: upgradeReview.plan_upgrade?.plan_plugins,
            unlimited_plugins: includedUnlimitedPluginIds(upgradeReview),
            fixed_counters: fixedCounterMap(upgradeReview),
            plan_name: getSellerPlan(upgradeReview)?.name || '',
          }}
          pluginPrices={pluginPrices}
          cupPerUsd={Number(cupPerUnit?.USD) || 0}
          busy={actionId === upgradeReview.plan_upgrade?.purchase_id}
          onApprove={() => decideUpgrade(true)}
          onReject={() => decideUpgrade(false)}
          onClose={() => {
            if (actionId) return
            setUpgradeReview(null)
          }}
        />
      ) : null}

      {planFeatures ? (
        <CustomPlanFeaturesModal
          item={planFeatures}
          pluginPrices={pluginPrices}
          cupPerUsd={Number(cupPerUnit?.USD) || 0}
          onClose={() => setPlanFeatures(null)}
        />
      ) : null}

      {locationsModal ? (
        <AdminStoreLocationsModal
          item={locationsModal}
          onClose={() => setLocationsModal(null)}
        />
      ) : null}

      {paymentModal && (
        <PaymentModal
          registration={paymentModal}
          onClose={() => setPaymentModal(null)}
          onSuccess={() => handleMutationSuccess('Monto de pago registrado.')}
        />
      )}

      {subscriptionModal && (
        <SubscriptionModal
          registration={subscriptionModal.registration}
          mode={subscriptionModal.mode}
          onClose={() => setSubscriptionModal(null)}
          onSuccess={() =>
            handleMutationSuccess(
              subscriptionModal.mode === 'renew'
                ? 'Suscripción renovada.'
                : subscriptionModal.mode === 'edit'
                  ? 'Suscripción actualizada.'
                  : 'Tienda aprobada.',
            )
          }
        />
      )}

      {rejectTarget && (
        <ConfirmDialog
          title="Rechazar solicitud"
          subtitle={rejectTarget.store_name}
          confirmLabel="Confirmar rechazo"
          confirmVariant="danger"
          loading={actionId === rejectTarget.id}
          onClose={() => setRejectTarget(null)}
          onConfirm={confirmReject}
        >
          <p className={`text-sm ${adminSubtle}`}>Motivo que recibirá la tienda:</p>
          <p className="mt-3 rounded-lg border border-zinc-800 bg-zinc-950 px-4 py-3 text-sm text-zinc-300">
            {REJECTION_REASON}
          </p>
        </ConfirmDialog>
      )}

      {revokeTarget && (
        <ConfirmDialog
          title="Revocar suscripción"
          subtitle={revokeTarget.store_name}
          confirmLabel="Revocar suscripción"
          confirmVariant="danger"
          loading={actionId === revokeTarget.id}
          onClose={() => setRevokeTarget(null)}
          onConfirm={confirmRevoke}
        >
          <p className={`text-sm ${adminSubtle}`}>
            La tienda quedará vencida. Seguirá visible y podrá atender pedidos, pero el catálogo, clientes, estadísticas, gestores y mensajeros se cierran hasta renovar.
          </p>
        </ConfirmDialog>
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Eliminar tienda"
          subtitle={deleteTarget.store_name}
          confirmLabel="Eliminar definitivamente"
          confirmVariant="danger"
          loading={actionId === deleteTarget.id}
          onClose={() => setDeleteTarget(null)}
          onConfirm={confirmDelete}
        >
          <p className={`text-sm ${adminSubtle}`}>
            Se borrará la cuenta de <span className="font-medium text-zinc-200">{deleteTarget.store_name}</span>{' '}
            y todos sus datos:
          </p>
          <ul className={`mt-3 list-inside list-disc space-y-1 text-sm ${adminSubtle}`}>
            <li>Catálogo y productos</li>
            <li>Pedidos registrados</li>
            <li>Notificaciones del vendedor</li>
            <li>Estadísticas de visitas al perfil</li>
          </ul>
          <p className="mt-3 text-sm font-medium text-orange-200">
            Esta acción no se puede deshacer.
          </p>
        </ConfirmDialog>
      )}

      <FlashNotice
        message={toast?.message || ''}
        tone={toast?.type === 'error' ? 'error' : 'success'}
        variant="admin"
        onClear={() => setToast(null)}
      />
    </>
  )
}
