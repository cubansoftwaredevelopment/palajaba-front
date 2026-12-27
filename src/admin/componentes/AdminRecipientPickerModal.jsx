import { useMemo, useState } from 'react'
import AdminButton from './AdminButton.jsx'
import AdminModal from './AdminModal.jsx'
import { adminAlertError, adminInput, adminMuted, adminSubtle } from './adminStyles.js'

function toggleValue(list, value) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value]
}

export default function AdminRecipientPickerModal({
  title,
  subtitle,
  searchPlaceholder,
  emptyLabel,
  loadingLabel,
  items,
  selectedIds,
  loading,
  error,
  getId,
  getTitle,
  getMeta,
  matchesQuery,
  onConfirm,
  onClose,
}) {
  const [query, setQuery] = useState('')
  const [draftIds, setDraftIds] = useState(selectedIds)

  const filtered = useMemo(
    () => items.filter((item) => matchesQuery(item, query)),
    [items, matchesQuery, query],
  )

  return (
    <AdminModal
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      overlayClassName="z-[70]"
      panelClassName="max-w-lg"
    >
      <div className="flex flex-col gap-4">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className={adminInput}
          placeholder={searchPlaceholder}
          autoComplete="off"
          autoFocus
        />

        {loading ? <p className={`text-xs ${adminMuted}`}>{loadingLabel}</p> : null}
        {error ? (
          <p className={adminAlertError} role="alert">
            {error}
          </p>
        ) : null}

        {!loading && !error ? (
          <ul className="max-h-72 overflow-y-auto rounded-xl border border-zinc-800/90 bg-zinc-950/40">
            {filtered.length === 0 ? (
              <li className={`px-3 py-4 text-center text-xs ${adminSubtle}`}>{emptyLabel}</li>
            ) : (
              filtered.map((item) => {
                const id = getId(item)
                const active = draftIds.includes(id)
                return (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => setDraftIds((current) => toggleValue(current, id))}
                      className={`flex w-full items-start gap-2 px-3 py-2.5 text-left transition-colors ${
                        active ? 'bg-brand-green/15 text-zinc-50' : 'text-zinc-300 hover:bg-zinc-900/80'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          active ? 'border-brand-green bg-brand-green text-brand-white' : 'border-zinc-500'
                        }`}
                        aria-hidden="true"
                      >
                        {active ? (
                          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                            <path d="M5 12l5 5L20 7" />
                          </svg>
                        ) : null}
                      </span>
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="text-sm font-medium">{getTitle(item)}</span>
                        <span className={`text-[0.65rem] ${adminMuted}`}>{getMeta(item)}</span>
                      </span>
                    </button>
                  </li>
                )
              })
            )}
          </ul>
        ) : null}

        <p className={`text-xs ${adminMuted}`}>
          {draftIds.length === 0
            ? 'Ninguno seleccionado'
            : `${draftIds.length} seleccionado${draftIds.length === 1 ? '' : 's'}`}
        </p>

        <div className="flex flex-col gap-2">
          <AdminButton type="button" onClick={() => onConfirm(draftIds)}>
            Usar selección
          </AdminButton>
          <AdminButton type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </AdminButton>
        </div>
      </div>
    </AdminModal>
  )
}
