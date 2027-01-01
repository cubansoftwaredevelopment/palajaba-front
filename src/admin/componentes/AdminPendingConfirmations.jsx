import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AdminButton from './AdminButton.jsx'
import AdminPillSelect from './AdminPillSelect.jsx'
import AdminSelect from './AdminSelect.jsx'
import ConfirmDialog from './ConfirmDialog.jsx'
import TokenStatusDot from './TokenStatusDot.jsx'
import {
  adminAlertError,
  adminBadgePending,
  adminBadgeRejected,
  adminInput,
  adminSubtle,
} from './adminStyles.js'
import { deleteAdminPendingConfirmationToken, fetchAdminPendingConfirmations } from '../../auth/api.js'
import { formatDateTime } from '../../shared/utils/dates.js'
import { getUserFacingMessage, isSessionError } from '../../shared/utils/userFacingError.js'
import { clearAdminToken, getAdminToken } from '../utils/adminAuth.js'
import LoadingState from '../../shared/componentes/LoadingState.jsx'

const PAGE_SIZES = [10, 15, 20]
const PAGE_SIZE_OPTIONS = PAGE_SIZES.map((size) => ({ value: String(size), label: `${size} por página` }))
const pagerButton =
  'inline-flex min-h-9 items-center rounded-xl border border-zinc-800/90 bg-zinc-900/70 px-3 text-xs font-medium text-zinc-100 disabled:opacity-40'
const EMPTY_FILTERS = {
  user: '',
  phone: '',
  kind: 'all',
  status: '',
  created: '',
}

function includesText(value, query) {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  return String(value ?? '').toLowerCase().includes(needle)
}

function kindLabel(kind) {
  return kind === 'seller' ? 'Negocio' : 'Cliente'
}

const AdminPendingConfirmations = forwardRef(function AdminPendingConfirmations(_, ref) {
  const navigate = useNavigate()
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [pendingDelete, setPendingDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const loadUsers = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true)
    setError('')
    try {
      const data = await fetchAdminPendingConfirmations(getAdminToken())
      setUsers(Array.isArray(data) ? data : [])
    } catch (err) {
      if (isSessionError(err)) {
        clearAdminToken()
        navigate('/admin', { replace: true })
        return
      }
      setError(getUserFacingMessage(err, 'No pudimos cargar los usuarios pendientes. Inténtalo de nuevo.'))
    } finally {
      setLoading(false)
    }
  }, [navigate])

  useImperativeHandle(ref, () => ({
    reload: () => loadUsers({ silent: true }),
  }), [loadUsers])

  useEffect(() => {
    loadUsers()
  }, [loadUsers])

  const filtered = useMemo(
    () => users.filter((item) => {
      if (!includesText(item.display_name, filters.user) && !includesText(item.email, filters.user)) return false
      if (!includesText(item.phone, filters.phone)) return false
      if (filters.kind !== 'all' && item.kind !== filters.kind) return false
      if (!includesText(item.status_label, filters.status)) return false
      if (!includesText(item.last_access_at ? formatDateTime(item.last_access_at) : '', filters.created)) return false
      return true
    }),
    [filters, users],
  )

  useEffect(() => {
    setPage(1)
  }, [pageSize, filters])

  function updateFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }))
    setPage(1)
  }

  async function confirmDeleteToken() {
    if (!pendingDelete) return
    setDeleting(true)
    setError('')
    try {
      const updated = await deleteAdminPendingConfirmationToken(getAdminToken(), pendingDelete.id)
      setUsers((current) => current.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)))
      setPendingDelete(null)
    } catch (err) {
      if (isSessionError(err)) {
        clearAdminToken()
        navigate('/admin', { replace: true })
        return
      }
      setError(getUserFacingMessage(err, 'No pudimos eliminar el token. Inténtalo de nuevo.'))
    } finally {
      setDeleting(false)
    }
  }

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const pageStart = filtered.length === 0 ? 0 : (currentPage - 1) * pageSize
  const pageItems = filtered.slice(pageStart, pageStart + pageSize)
  const filterInput = `${adminInput} min-h-9 px-2 py-1.5 text-xs`

  return (
    <>
      <p className={`mb-4 text-sm leading-relaxed ${adminSubtle}`}>
        {loading
          ? 'Cargando usuarios pendientes…'
          : filtered.length === 0
            ? `0 de ${users.length} usuarios pendientes de confirmación`
            : `${pageStart + 1}–${pageStart + pageItems.length} de ${filtered.length} usuarios pendientes de confirmación`}
      </p>
      <p className={`mb-4 text-sm leading-relaxed ${adminSubtle}`}>
        Dieron sus datos para crear la cuenta y no terminaron la confirmación. Puedes avisarles desde Avisos.
      </p>

      {error ? (
        <p className={`mb-4 ${adminAlertError}`} role="alert">{error}</p>
      ) : null}

      {loading ? <LoadingState variant="admin" message="Cargando usuarios pendientes…" /> : (
        <div className="overflow-x-auto rounded-2xl border border-brand-green/10">
          <table className="w-full min-w-[52rem] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-800 text-[0.65rem] font-semibold uppercase tracking-wide text-zinc-400">
                <th className="px-3 py-2">Usuario</th>
                <th className="px-3 py-2">Teléfono</th>
                <th className="px-3 py-2">Tipo</th>
                <th className="px-3 py-2">Estado</th>
                <th className="px-3 py-2">Último acceso</th>
                <th className="px-3 py-2">Token</th>
              </tr>
              <tr className="border-b border-zinc-800 bg-zinc-950/40">
                <th className="px-2 py-2">
                  <input
                    value={filters.user}
                    onChange={(event) => updateFilter('user', event.target.value)}
                    className={filterInput}
                    placeholder="Filtrar usuario"
                    aria-label="Filtrar por usuario"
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
                  <AdminPillSelect
                    value={filters.kind === 'all' ? '' : filters.kind}
                    onChange={(value) => updateFilter('kind', value || 'all')}
                    allLabel="Todos"
                    ariaLabel="Filtrar por tipo"
                    options={[
                      { value: 'customer', label: 'Cliente' },
                      { value: 'seller', label: 'Negocio' },
                    ]}
                  />
                </th>
                <th className="px-2 py-2">
                  <input
                    value={filters.status}
                    onChange={(event) => updateFilter('status', event.target.value)}
                    className={filterInput}
                    placeholder="Filtrar estado"
                    aria-label="Filtrar por estado"
                  />
                </th>
                <th className="px-2 py-2">
                  <input
                    value={filters.created}
                    onChange={(event) => updateFilter('created', event.target.value)}
                    className={filterInput}
                    placeholder="Filtrar fecha"
                    aria-label="Filtrar por fecha"
                  />
                </th>
                <th className="px-2 py-2" />
              </tr>
            </thead>
            <tbody>
              {pageItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className={`px-3 py-8 text-center text-sm ${adminSubtle}`}>
                    {users.length === 0
                      ? 'Aún no hay usuarios pendientes de confirmación.'
                      : 'Ningún usuario coincide con este filtro.'}
                  </td>
                </tr>
              ) : pageItems.map((item) => (
                <tr key={item.id} className="border-b border-zinc-800/80 align-top">
                  <td className="px-3 py-3 font-medium text-zinc-50">
                    <div className="flex items-start gap-2">
                      <TokenStatusDot active={Boolean(item.has_valid_token)} />
                      <div className="min-w-0">
                        <div>{item.display_name}</div>
                        {item.email ? (
                          <div className="mt-1 text-xs font-normal break-all text-zinc-400">{item.email}</div>
                        ) : null}
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-zinc-300">{item.phone || '—'}</td>
                  <td className="px-3 py-3 text-zinc-300">{kindLabel(item.kind)}</td>
                  <td className="px-3 py-3">
                    <span className={item.status_label === 'Email/número invalidado' ? adminBadgeRejected : adminBadgePending}>{item.status_label}</span>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-zinc-300">
                    {item.last_access_at ? formatDateTime(item.last_access_at) : '—'}
                  </td>
                  <td className="px-3 py-3">
                    <AdminButton
                      type="button"
                      variant="danger"
                      size="xs"
                      disabled={!item.has_valid_token}
                      onClick={() => setPendingDelete(item)}
                    >
                      Eliminar token
                    </AdminButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && filtered.length > 0 ? (
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className={`text-sm ${adminSubtle}`}>Página {currentPage} de {pageCount}</p>
          <div className="flex flex-wrap items-center gap-2">
            <AdminSelect
              className="w-[9.5rem]"
              triggerClassName="min-h-9 py-1.5 text-xs"
              ariaLabel="Usuarios por página"
              value={String(pageSize)}
              onChange={(value) => setPageSize(Number(value))}
              options={PAGE_SIZE_OPTIONS}
            />
            <button type="button" className={pagerButton} disabled={currentPage <= 1} onClick={() => setPage((current) => current - 1)}>
              Anterior
            </button>
            <button type="button" className={pagerButton} disabled={currentPage >= pageCount} onClick={() => setPage((current) => current + 1)}>
              Siguiente
            </button>
          </div>
        </div>
      ) : null}

      {pendingDelete ? (
        <ConfirmDialog
          title="Eliminar token"
          subtitle={pendingDelete.display_name}
          confirmLabel="Eliminar token"
          confirmVariant="danger"
          loading={deleting}
          onConfirm={confirmDeleteToken}
          onClose={() => { if (!deleting) setPendingDelete(null) }}
        >
          <p className="text-sm text-zinc-300">
            Se invalidarán los códigos de verificación de este usuario. Tendrá que volver a empezar el alta.
          </p>
        </ConfirmDialog>
      ) : null}
    </>
  )
})

export default AdminPendingConfirmations
