import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSellerPanel } from '../../seller/componentes/sellerPanel.js'
import ConfirmModal from '../../shared/componentes/ConfirmModal.jsx'
import SearchBar from '../../buyer/componentes/SearchBar.jsx'
import FilterModal from '../../shared/componentes/FilterModal.jsx'
import SellerModalPortal from '../../seller/componentes/SellerModalPortal.jsx'
import SellerPageHeader from '../../seller/componentes/SellerPageHeader.jsx'
import {
  sellerBtnPrimary,
  sellerBtnSecondary,
  sellerLabel,
  sellerModalBody,
  sellerModalFooter,
  sellerModalInput,
  sellerModalTitle,
  sellerPageWrap,
} from '../../seller/componentes/sellerStyles.js'
import { useFormErrorToast } from '../../shared/componentes/useFormErrorToast.jsx'
import { getUserFacingMessage } from '../../shared/utils/userFacingError.js'
import { getSellerToken } from '../../seller/utils/sellerAuth.js'
import SellerMotionSheet, { useSellerSheet } from '../../motion/SellerMotionSheet'
import { createSellerMensajero, deleteSellerMensajero, fetchSellerMensajeros, updateSellerMensajero } from '../api'
import { runSectionRefresh } from '../../session/sectionStore'
import { useRegisterSectionRefresh } from '../../session/useSectionRefresh'
import { useSectionSnapshot } from '../../session/useSectionSnapshot'
import { VEHICLE_TYPES, vehicleLabel } from '../utils/constants.js'
import { sellerHasMensajeros } from '../../subscriptions/utils/constants.js'
import { guardPlugin, pluginCap } from '../../subscriptions/utils/planPluginGate.js'
import { MENSAJEROS_QUOTA_MESSAGE } from '../../subscriptions/utils/planPlugins.js'
import { getMessengerAccessUrl } from '../../seller/utils/storeShare.js'

const SEARCH_HINTS = ['buscar por nombre', 'buscar por apellido']

function CreateMensajeroModal({ messenger = null, onClose: requestClose, onCreated }) {
  const editing = Boolean(messenger)
  const { dismiss: onClose, closing, sheetProps } = useSellerSheet(requestClose)
  const [form, setForm] = useState({
    name: messenger ? `${messenger.first_name} ${messenger.last_name}`.trim() : '',
    phone: messenger?.phone || '',
    username: messenger?.username || '',
  })
  const [saving, setSaving] = useState(false)
  const { showError, toastNode } = useFormErrorToast({ aboveNav: true, layerClassName: '!z-[260]' })

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [onClose])

  function update(key, value) {
    setForm((current) => ({ ...current, [key]: value }))
    showError('')
  }

  async function create(event) {
    event.preventDefault()
    const parts = form.name.trim().split(/\s+/).filter(Boolean)
    const firstName = parts[0] || ''
    const lastName = parts.slice(1).join(' ')
    if (!firstName || !lastName) {
      showError('Escribe el nombre y el apellido.')
      return
    }
    setSaving(true)
    showError('')
    try {
      const result = await (editing
        ? updateSellerMensajero(getSellerToken(), messenger.id, {
          first_name: firstName,
          last_name: lastName,
          phone: form.phone,
          username: form.username,
        })
        : createSellerMensajero(getSellerToken(), {
          first_name: firstName,
          last_name: lastName,
          phone: form.phone,
          username: form.username,
        }))
      onCreated({
        queuedOffline: Boolean(result?.queuedOffline),
        messenger: result?.messenger || (editing
          ? { ...messenger, first_name: firstName, last_name: lastName, phone: form.phone, username: form.username }
          : { id: `offline-${result?.requestId || Date.now()}`, first_name: firstName, last_name: lastName, phone: form.phone, username: form.username, vehicle_types: [], open_assignments: 0 }),
      })
    } catch (err) {
      showError(getUserFacingMessage(err, editing ? 'No se pudo guardar el mensajero.' : 'No se pudo crear el mensajero.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <SellerModalPortal>
      <SellerMotionSheet
        onClose={onClose}
        closing={closing}
        sheetProps={sheetProps}
        labelledBy="create-mensajero-title"
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-brand-green/10 px-5 py-4">
          <h2 id="create-mensajero-title" className={sellerModalTitle}>{editing ? 'Editar mensajero' : 'Nuevo mensajero'}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-2xl leading-none text-brand-carmelita/65 hover:bg-brand-green/8"
          >
            ×
          </button>
        </header>
        <form onSubmit={create} className="flex min-h-0 flex-1 flex-col">
          <div className={`${sellerModalBody} space-y-3`}>
            <div>
              <label htmlFor="mensajero-name" className={sellerLabel}>Nombre y apellido</label>
              <input id="mensajero-name" className={`mt-1.5 ${sellerModalInput}`} required value={form.name} onChange={(event) => update('name', event.target.value)} autoComplete="name" />
            </div>
            <div>
              <label htmlFor="mensajero-phone" className={sellerLabel}>Teléfono</label>
              <input id="mensajero-phone" className={`mt-1.5 ${sellerModalInput}`} required inputMode="tel" value={form.phone} onChange={(event) => update('phone', event.target.value)} autoComplete="tel" />
            </div>
            <div>
              <label htmlFor="mensajero-alias" className={sellerLabel}>Alias</label>
              <input id="mensajero-alias" className={`mt-1.5 ${sellerModalInput}`} required value={form.username} onChange={(event) => update('username', event.target.value)} autoComplete="off" />
            </div>
          </div>
          <div className={`${sellerModalFooter} grid grid-cols-2 gap-2`}>
            <button type="button" onClick={onClose} disabled={saving} className={sellerBtnSecondary}>Cancelar</button>
            <button aria-busy={saving || undefined} type="submit" disabled={saving} className={sellerBtnPrimary}>{saving ? <ButtonSpinner /> : null}{saving ? 'Guardando…' : editing ? 'Guardar' : 'Crear mensajero'}</button>
          </div>
        </form>
      </SellerMotionSheet>
      {toastNode}
    </SellerModalPortal>
  )
}

export default function SellerMensajeros() {
  const { profile, sectionsReady } = useSellerPanel()
  const navigate = useNavigate()
  const enabled = sellerHasMensajeros(profile)
  const { snapshot, commit, skipInitialRef } = useSectionSnapshot('seller', 'mensajeros')
  const [items, setItems] = useState(snapshot?.data ?? [])
  const [search, setSearch] = useState(snapshot?.query?.search ?? '')
  const [vehicleType, setVehicleType] = useState(snapshot?.query?.vehicleType ?? '')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [toDelete, setToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')
  const { showError, showSuccess, toastNode } = useFormErrorToast({ layerClassName: '!z-[260]' })

  const load = useCallback(async () => {
    const data = await fetchSellerMensajeros(getSellerToken(), { search, vehicleType })
    const next = data.items || []
    setItems(next)
    commit(next, { search, vehicleType })
  }, [search, vehicleType, commit])

  useEffect(() => {
    if (!enabled || !sectionsReady || skipInitialRef.current || snapshot?.data) return undefined
    const timer = window.setTimeout(() => { load().catch((err) => setError(err.message)) }, 200)
    return () => window.clearTimeout(timer)
  }, [enabled, load, sectionsReady, skipInitialRef, snapshot])

  useRegisterSectionRefresh(() => {
    if (!enabled) return undefined
    return runSectionRefresh('seller', 'mensajeros', () => load().catch((err) => setError(err.message)))
  })

  useEffect(() => {
    const onWriteSynced = (event) => {
      if (!String(event.detail?.path || '').startsWith('/api/auth/me/mensajeros')) return
      load().catch((err) => setError(err.message))
    }
    window.addEventListener('pala-jaba:queued-write-sent', onWriteSynced)
    return () => window.removeEventListener('pala-jaba:queued-write-sent', onWriteSynced)
  }, [load])

  async function confirmDelete() {
    if (!toDelete || deleting) return
    const target = toDelete
    const name = `${target.first_name} ${target.last_name}`.trim()
    setDeleting(true)
    setError('')
    try {
      const result = await deleteSellerMensajero(getSellerToken(), target.id)
      setToDelete(null)
      if (result?.queuedOffline) {
        const next = items.filter((item) => item.id !== target.id)
        setItems(next)
        commit(next, { search, vehicleType })
        showSuccess(
          'Eliminación pendiente',
          `La eliminación de ${name} se enviará cuando vuelva la conexión.`,
        )
      } else {
        await load()
        showSuccess('Mensajero eliminado', `${name} ya no tiene acceso.`)
      }
    } catch (err) {
      showError(getUserFacingMessage(err, 'No se pudo eliminar el mensajero.'))
      setToDelete(null)
    } finally {
      setDeleting(false)
    }
  }

  async function copyAccessLink(username) {
    const url = getMessengerAccessUrl(username)
    try {
      await navigator.clipboard.writeText(url)
      showSuccess(
        'Enlace copiado',
        'Compártelo con tu mensajero para que pueda acceder a la plataforma.',
      )
    } catch {
      showError('No se pudo copiar el enlace.')
    }
  }

  return (
    <div className={sellerPageWrap}>
      {toastNode}
      <SellerPageHeader eyebrow="Mensajeros" subtitle="Crea el alias con el que entra cada mensajero." />
      <div className="mb-4">
        <SearchBar
          id="seller-mensajeros-search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onClear={() => setSearch('')}
          label="Buscar mensajeros"
          phrases={SEARCH_HINTS}
          filter={{
            count: vehicleType ? 1 : 0,
            label: 'Filtrar por vehículo',
            expanded: filtersOpen,
            onClick: () => setFiltersOpen(true),
          }}
        />
      </div>
      <button type="button" className={`${sellerBtnPrimary} mb-4 max-w-xs`} onClick={() => {
        if (guardPlugin(profile, 'mensajeros', navigate)) return
        const cap = pluginCap(profile, 'mensajeros')
        if (cap != null && items.length >= cap) {
          setError(MENSAJEROS_QUOTA_MESSAGE)
          return
        }
        setError('')
        setOpen(true)
      }}>Agregar mensajero</button>
      {error ? <p className="mb-3 text-sm font-semibold text-red-700">{error}</p> : null}
      <ul className="divide-y divide-brand-green/15">
        {items.map((item) => (
          <li key={item.id} className="px-1 py-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold text-brand-carmelita">{item.first_name} {item.last_name}</p>
                {item.pending_send ? <p className="text-xs font-semibold text-brand-green">Pendiente de enviar</p> : null}
                <p className="mt-1 text-sm text-brand-carmelita">{item.phone} · {item.username}</p>
                <p className="text-xs text-brand-green">{(item.vehicle_types || []).map(vehicleLabel).join(', ') || 'Sin vehículo'}</p>
                <button type="button" className="mt-1 text-sm font-semibold text-brand-green" onClick={() => { void copyAccessLink(item.username) }}>Copiar enlace</button>
              </div>
              <div className="flex shrink-0 gap-1">
                <button type="button" className="flex h-10 w-10 items-center justify-center rounded-xl text-brand-green touch-manipulation active:bg-brand-green/10" aria-label={`Editar a ${item.first_name}`} onClick={() => setEditing(item)}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
                </button>
                <button
                  type="button"
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-brand-carmelita/70 touch-manipulation active:bg-brand-carmelita/10"
                  aria-label={`Eliminar a ${item.first_name}`}
                  title="Eliminar"
                  onClick={() => setToDelete(item)}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" /><path d="M10 11v6M14 11v6" /></svg>
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {open ? (
        <CreateMensajeroModal
          onClose={() => setOpen(false)}
          onCreated={({ queuedOffline, messenger }) => {
            setOpen(false)
            if (queuedOffline) {
              const next = [messenger, ...items]
              setItems(next)
              commit(next, { search, vehicleType })
            } else load().catch((err) => setError(err.message))
          }}
        />
      ) : null}
      {editing ? (
        <CreateMensajeroModal
          messenger={editing}
          onClose={() => setEditing(null)}
          onCreated={({ queuedOffline, messenger }) => {
            setEditing(null)
            if (queuedOffline) {
              const next = items.map((item) => item.id === messenger.id ? messenger : item)
              setItems(next)
              commit(next, { search, vehicleType })
            } else load().catch((err) => setError(err.message))
          }}
        />
      ) : null}
      {toDelete ? (
        <ConfirmModal
          title={`¿Eliminar a ${toDelete.first_name} ${toDelete.last_name}?`}
          description={toDelete.open_assignments ? 'Se le avisa y su acceso deja de servir, aunque tenga una ruta abierta. Los pedidos que no cerró se pueden volver a asignar.' : 'Se le avisa y su acceso deja de servir. Los pedidos ya cerrados se conservan.'}
          confirmLabel={deleting ? 'Eliminando…' : 'Sí, eliminar'}
          loading={deleting}
          confirmVariant="tertiary"
          onClose={() => { if (!deleting) setToDelete(null) }}
          onConfirm={confirmDelete}
        />
      ) : null}
      <FilterModal
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Filtrar mensajeros"
        description="Entra quien tenga al menos un vehículo de ese tipo."
        titleId="mensajeros-filter-title"
        applyLabel="Aplicar"
        columns={1}
        fields={[{
          key: 'vehicle',
          label: 'Tipo de vehículo',
          placeholder: 'Todos los vehículos',
          options: VEHICLE_TYPES.map((item) => ({ value: item.id, label: item.label })),
        }]}
        values={{ vehicle: vehicleType }}
        emptyValues={{ vehicle: '' }}
        onApply={(next) => setVehicleType(next.vehicle || '')}
      />
    </div>
  )
}
