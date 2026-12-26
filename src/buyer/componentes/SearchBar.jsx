import { useDeviceBackHandler } from '../../shared/componentes/useDeviceBackToHome.js'
import { FeedFilterIconButton } from './BuyerFeedFilter.jsx'
import { SearchHint, useTypingPlaceholder } from './useTypingPlaceholder.jsx'

const SEARCH_ICON = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-3.5-3.5" />
  </svg>
)

const ACTION_CLASS =
  'absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-brand-green text-brand-white shadow-[0_4px_12px_rgba(89,128,44,0.28)] touch-manipulation active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/40'

export default function SearchBar({
  id,
  value,
  onChange,
  onClear,
  label,
  phrases,
  filter = null,
  onGo = null,
  action = null,
}) {
  const hint = useTypingPlaceholder(phrases)
  const insideAction = Boolean(onGo || action)
  const searching = Boolean(String(value || '').trim())

  useDeviceBackHandler({
    active: searching,
    onBack: () => {
      if (onClear) {
        onClear()
        return
      }
      onChange?.({ target: { value: '' } })
    },
  })

  const field = (
    <div className="relative min-w-0 flex-1">
      <label className="sr-only" htmlFor={id}>{label}</label>
      {value && onClear ? (
        <button
          type="button"
          onClick={onClear}
          aria-label="Limpiar búsqueda"
          title="Limpiar búsqueda"
          className="absolute left-1 top-1/2 z-10 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-brand-carmelita/70 touch-manipulation active:bg-brand-green/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/25"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      ) : (
        <span className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-brand-green">
          {SEARCH_ICON}
        </span>
      )}
      <input
        id={id}
        type="text"
        inputMode="search"
        enterKeyHint="search"
        value={value}
        onChange={onChange}
        placeholder=""
        autoComplete="off"
        className={`h-12 w-full rounded-full border border-brand-green/15 bg-brand-white pl-9 text-sm text-brand-green shadow-[0_2px_10px_rgba(89,128,44,0.08)] focus:border-brand-green/35 focus:outline-none focus:ring-2 focus:ring-brand-green/10 ${insideAction ? 'pr-14' : 'pr-4'}`}
      />
      {value ? null : <SearchHint text={hint} className={`left-9 top-0 h-full ${insideAction ? 'right-14' : 'right-4'}`} />}
      {action ? (
        <div className="absolute right-1 top-1/2 z-10 -translate-y-1/2">{action}</div>
      ) : onGo ? (
        <button type="button" onClick={onGo} className={ACTION_CLASS} aria-label="Buscar">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </button>
      ) : null}
    </div>
  )

  if (!filter) return field

  return (
    <div className="flex w-full items-center gap-2">
      {field}
      <FeedFilterIconButton
        label={filter.label}
        count={filter.count}
        expanded={filter.expanded}
        onClick={filter.onClick}
      />
    </div>
  )
}
