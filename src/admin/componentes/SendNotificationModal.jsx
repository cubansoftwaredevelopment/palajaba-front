import { useEffect, useMemo, useState } from 'react'
import AdminButton from './AdminButton.jsx'
import AdminModal from './AdminModal.jsx'
import AdminMultiSelect from './AdminMultiSelect.jsx'
import AdminRecipientPickerModal from './AdminRecipientPickerModal.jsx'
import { useDismissibleModal } from '../../buyer/componentes/useOrderModalPresence.js'
import { adminInput, adminLabel, adminMuted } from './adminStyles.js'
import { NOTIFICATION_AUDIENCE_LABELS, NOTIFICATION_AUDIENCE_OPTIONS } from '../utils/admin.js'
import {
  buildAdminNotificationPayload,
  matchesCustomerQuery,
  matchesPendingQuery,
  matchesStoreQuery,
} from '../utils/adminNotificationStores.js'
import { fetchAdminCustomers, fetchAdminPendingConfirmations, fetchRegistrations } from '../../auth/api.js'
import { getAdminToken } from '../utils/adminAuth.js'
import { getUserFacingMessage } from '../../shared/utils/userFacingError.js'
import { useFormErrorToast } from '../../shared/componentes/useFormErrorToast.jsx'

function extraAudienceIds(list) {
  return list.filter((id) => id === 'customers' || id === 'pending_confirmation')
}

function selectionLabel(count, singular, plural, empty) {
  if (count === 1) return `1 ${singular} seleccionado`
  if (count > 1) return `${count} ${plural} seleccionados`
  return empty
}

export default function SendNotificationModal({ onClose: requestClose, onSubmit }) {
  const { dismiss: onClose, motionClass } = useDismissibleModal(requestClose)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [audiences, setAudiences] = useState([])
  const [stores, setStores] = useState([])
  const [storesLoading, setStoresLoading] = useState(false)
  const [storesError, setStoresError] = useState('')
  const [selectedSellerIds, setSelectedSellerIds] = useState([])
  const [customers, setCustomers] = useState([])
  const [customersLoading, setCustomersLoading] = useState(false)
  const [customersError, setCustomersError] = useState('')
  const [selectedCustomerIds, setSelectedCustomerIds] = useState([])
  const [pendingUsers, setPendingUsers] = useState([])
  const [pendingLoading, setPendingLoading] = useState(false)
  const [pendingError, setPendingError] = useState('')
  const [selectedPendingIds, setSelectedPendingIds] = useState([])
  const [picker, setPicker] = useState(null)
  const [loading, setLoading] = useState(false)
  const { showError, toastNode } = useFormErrorToast({ variant: 'admin', layerClassName: '!z-[260]' })

  const selectedStores = useMemo(
    () => stores.filter((store) => selectedSellerIds.includes(store.id)),
    [selectedSellerIds, stores],
  )

  const selectedCustomers = useMemo(
    () => customers.filter((customer) => selectedCustomerIds.includes(customer.id)),
    [customers, selectedCustomerIds],
  )

  const selectedPending = useMemo(
    () => pendingUsers.filter((user) => selectedPendingIds.includes(user.id)),
    [pendingUsers, selectedPendingIds],
  )

  const audienceSummary = useMemo(() => {
    const groupLabels = audiences.map((id) => NOTIFICATION_AUDIENCE_LABELS[id]).filter(Boolean)
    const storeLabel =
      selectedStores.length === 1
        ? selectedStores[0].store_name
        : selectedStores.length > 1
          ? `${selectedStores.length} negocios`
          : ''
    const customerLabel =
      selectedCustomers.length === 1
        ? selectedCustomers[0].full_name
        : selectedCustomers.length > 1
          ? `${selectedCustomers.length} clientes`
          : ''
    const pendingLabel =
      selectedPending.length === 1
        ? selectedPending[0].display_name
        : selectedPending.length > 1
          ? `${selectedPending.length} pendientes`
          : ''
    return [...groupLabels, storeLabel, customerLabel, pendingLabel].filter(Boolean).join(' · ') || 'elige destinatarios'
  }, [audiences, selectedCustomers, selectedPending, selectedStores])

  useEffect(() => {
    let cancelled = false
    async function loadStores() {
      setStoresError('')
      setStoresLoading(true)
      try {
        const token = getAdminToken()
        const [approved, expired] = await Promise.all([
          fetchRegistrations(token, 'approved'),
          fetchRegistrations(token, 'expired'),
        ])
        if (cancelled) return
        const merged = [...(approved ?? []), ...(expired ?? [])].sort((a, b) =>
          String(a.store_name || '').localeCompare(String(b.store_name || ''), 'es'),
        )
        setStores(merged)
      } catch (err) {
        if (!cancelled) {
          setStores([])
          setStoresError(getUserFacingMessage(err, 'No pudimos cargar los negocios.'))
        }
      } finally {
        if (!cancelled) setStoresLoading(false)
      }
    }

    loadStores()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    async function loadCustomers() {
      setCustomersError('')
      setCustomersLoading(true)
      try {
        const data = await fetchAdminCustomers(getAdminToken())
        if (cancelled) return
        const list = Array.isArray(data) ? data : []
        list.sort((a, b) => String(a.full_name || '').localeCompare(String(b.full_name || ''), 'es'))
        setCustomers(list)
      } catch (err) {
        if (!cancelled) {
          setCustomers([])
          setCustomersError(getUserFacingMessage(err, 'No pudimos cargar los clientes.'))
        }
      } finally {
        if (!cancelled) setCustomersLoading(false)
      }
    }

    loadCustomers()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    async function loadPending() {
      setPendingError('')
      setPendingLoading(true)
      try {
        const data = await fetchAdminPendingConfirmations(getAdminToken())
        if (cancelled) return
        const list = Array.isArray(data) ? data : []
        list.sort((a, b) => String(a.display_name || '').localeCompare(String(b.display_name || ''), 'es'))
        setPendingUsers(list)
      } catch (err) {
        if (!cancelled) {
          setPendingUsers([])
          setPendingError(getUserFacingMessage(err, 'No pudimos cargar los usuarios pendientes.'))
        }
      } finally {
        if (!cancelled) setPendingLoading(false)
      }
    }

    loadPending()
    return () => {
      cancelled = true
    }
  }, [])

  function handleAudiencesChange(next) {
    const extras = extraAudienceIds(next)
    const hadAll = audiences.includes('all')
    const hasAll = next.includes('all')
    if (hasAll && !hadAll) {
      setAudiences(['all', ...extras])
      return
    }
    if (hasAll && hadAll) {
      const plans = next.filter((id) => id !== 'all' && id !== 'customers' && id !== 'pending_confirmation')
      if (plans.length) {
        setAudiences([...plans, ...extras])
        return
      }
      setAudiences(['all', ...extras])
      return
    }
    setAudiences(next.filter((id) => id !== 'all'))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    showError('')

    const trimmedTitle = title.trim()
    const trimmedContent = content.trim()
    if (!trimmedTitle || !trimmedContent) {
      showError('Completa el título y el contenido.')
      return
    }

    if (
      !audiences.length
      && !selectedSellerIds.length
      && !selectedCustomerIds.length
      && !selectedPendingIds.length
    ) {
      showError('Elige al menos un grupo, un negocio, un cliente o un usuario pendiente.')
      return
    }

    setLoading(true)
    try {
      await onSubmit(
        buildAdminNotificationPayload({
          title: trimmedTitle,
          content: trimmedContent,
          audiences,
          sellerIds: selectedSellerIds,
          customerIds: audiences.includes('customers') ? [] : selectedCustomerIds,
          pendingIds: audiences.includes('pending_confirmation') ? [] : selectedPendingIds,
        }),
      )
      onClose()
    } catch (err) {
      showError(getUserFacingMessage(err, 'No pudimos enviar la notificación.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
    <AdminModal
      title="Nueva notificación"
      subtitle={`Destinatarios: ${audienceSummary}`}
      onClose={onClose}
      presenceClass={motionClass}
      closeOnEscape={!picker}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <label htmlFor="notification-audience" className={adminLabel}>
            Enviar a
          </label>
          <AdminMultiSelect
            id="notification-audience"
            values={audiences}
            onChange={handleAudiencesChange}
            ariaLabel="Grupos de destinatarios"
            placeholder="Selecciona uno o varios grupos…"
            options={NOTIFICATION_AUDIENCE_OPTIONS.map((option) => ({
              value: option.id,
              label: option.label,
            }))}
          />
          <p className={`mt-2 text-xs ${adminMuted}`}>
            Puedes marcar varios. Un plan mensual y anual juntos cubren a todos los vendedores de ese plan. Clientes envía el aviso a todas las cuentas de cliente. Pendientes de confirmación cubre a quienes empezaron el alta y no la terminaron.
          </p>
        </div>

        <div>
          <p className={adminLabel}>Negocios específicos</p>
          <AdminButton type="button" variant="secondary" onClick={() => setPicker('stores')}>
            {selectionLabel(selectedStores.length, 'negocio', 'negocios', 'Elegir negocios')}
          </AdminButton>
          {selectedStores.length ? (
            <p className={`mt-2 text-xs ${adminMuted}`}>
              {selectedStores.map((store) => store.store_name).join(' · ')}
            </p>
          ) : null}
        </div>

        <div>
          <p className={adminLabel}>Clientes específicos</p>
          <AdminButton
            type="button"
            variant="secondary"
            disabled={audiences.includes('customers')}
            onClick={() => setPicker('customers')}
          >
            {selectionLabel(selectedCustomers.length, 'cliente', 'clientes', 'Elegir clientes')}
          </AdminButton>
          {audiences.includes('customers') ? (
            <p className={`mt-2 text-xs ${adminMuted}`}>
              Ya envías el aviso a todos los clientes. Quita ese grupo para elegir algunos.
            </p>
          ) : selectedCustomers.length ? (
            <p className={`mt-2 text-xs ${adminMuted}`}>
              {selectedCustomers.map((customer) => customer.full_name || 'Cliente').join(' · ')}
            </p>
          ) : null}
        </div>

        <div>
          <p className={adminLabel}>Usuarios pendientes de confirmación</p>
          <AdminButton
            type="button"
            variant="secondary"
            disabled={audiences.includes('pending_confirmation')}
            onClick={() => setPicker('pending')}
          >
            {selectionLabel(selectedPending.length, 'usuario', 'usuarios', 'Elegir usuarios pendientes')}
          </AdminButton>
          {audiences.includes('pending_confirmation') ? (
            <p className={`mt-2 text-xs ${adminMuted}`}>
              Ya envías el aviso a todos los pendientes de confirmación. Quita ese grupo para elegir algunos.
            </p>
          ) : selectedPending.length ? (
            <p className={`mt-2 text-xs ${adminMuted}`}>
              {selectedPending.map((user) => user.display_name).join(' · ')}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="notification-title" className={adminLabel}>
            Título
          </label>
          <input
            id="notification-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={adminInput}
            placeholder="Ej. Mantenimiento programado"
            maxLength={120}
            required
          />
        </div>

        <div>
          <label htmlFor="notification-content" className={adminLabel}>
            Contenido
          </label>
          <textarea
            id="notification-content"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className={`${adminInput} min-h-32 resize-y py-3`}
            placeholder="Este texto llega a los destinatarios del aviso…"
            maxLength={2000}
            required
          />
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <AdminButton loading={loading} type="submit" disabled={loading || storesLoading || customersLoading || pendingLoading}>
            {loading ? 'Enviando…' : 'Enviar aviso'}
          </AdminButton>
          <AdminButton type="button" variant="ghost" onClick={onClose} disabled={loading}>
            Cancelar
          </AdminButton>
        </div>
      </form>
    </AdminModal>
    {picker === 'stores' ? (
      <AdminRecipientPickerModal
        title="Negocios específicos"
        subtitle="Busca y marca los negocios que recibirán el aviso."
        searchPlaceholder="Nombre, teléfono o transferencia…"
        emptyLabel="No hay negocios que coincidan."
        loadingLabel="Cargando negocios…"
        items={stores}
        selectedIds={selectedSellerIds}
        loading={storesLoading}
        error={storesError}
        getId={(store) => store.id}
        getTitle={(store) => store.store_name}
        getMeta={(store) => `${store.status === 'expired' ? 'Vencida · ' : ''}${store.phone || 'Sin teléfono'}`}
        matchesQuery={matchesStoreQuery}
        onConfirm={(ids) => {
          setSelectedSellerIds(ids)
          setPicker(null)
        }}
        onClose={() => setPicker(null)}
      />
    ) : null}
    {picker === 'customers' ? (
      <AdminRecipientPickerModal
        title="Clientes específicos"
        subtitle="Busca y marca los clientes que recibirán el aviso."
        searchPlaceholder="Nombre, teléfono o correo…"
        emptyLabel="No hay clientes que coincidan."
        loadingLabel="Cargando clientes…"
        items={customers}
        selectedIds={selectedCustomerIds}
        loading={customersLoading}
        error={customersError}
        getId={(customer) => customer.id}
        getTitle={(customer) => customer.full_name || 'Cliente'}
        getMeta={(customer) => `${customer.phone || 'Sin teléfono'}${customer.email ? ` · ${customer.email}` : ''}`}
        matchesQuery={matchesCustomerQuery}
        onConfirm={(ids) => {
          setSelectedCustomerIds(ids)
          setPicker(null)
        }}
        onClose={() => setPicker(null)}
      />
    ) : null}
    {picker === 'pending' ? (
      <AdminRecipientPickerModal
        title="Usuarios pendientes de confirmación"
        subtitle="Busca y marca a quienes empezaron el alta y no la terminaron."
        searchPlaceholder="Nombre, teléfono o correo…"
        emptyLabel="No hay usuarios pendientes que coincidan."
        loadingLabel="Cargando usuarios pendientes…"
        items={pendingUsers}
        selectedIds={selectedPendingIds}
        loading={pendingLoading}
        error={pendingError}
        getId={(user) => user.id}
        getTitle={(user) => user.display_name}
        getMeta={(user) => `${user.kind === 'seller' ? 'Negocio' : 'Cliente'} · ${user.phone || 'Sin teléfono'}${user.email ? ` · ${user.email}` : ''}`}
        matchesQuery={matchesPendingQuery}
        onConfirm={(ids) => {
          setSelectedPendingIds(ids)
          setPicker(null)
        }}
        onClose={() => setPicker(null)}
      />
    ) : null}
    {toastNode}
    </>
  )
}
