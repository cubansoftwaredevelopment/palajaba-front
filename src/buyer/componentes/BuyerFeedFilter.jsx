import { useEffect, useState } from 'react'
import { DISPLAY_CURRENCIES } from '../../shared/utils/currencies.js'
import BuyerMotionFrame from '../../motion/BuyerMotionFrame'
import { useSheetExitMs } from '../../motion/presets'
import { useBuyerDisplayCurrency } from '../context/context.js'
import BuyerModalPortal from './BuyerModalPortal.jsx'
import { buyerProductBtnBuy, buyerProductDetailModal, buyerProductDetailOverlay } from './buyerStyles.js'
import { useDismissibleModal } from './useOrderModalPresence.js'

const FILTER_BUTTON_CLASS =
  'relative grid h-12 w-12 shrink-0 place-items-center rounded-full border border-brand-white/25 bg-brand-green text-brand-white shadow-md touch-manipulation active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/40'

function FilterMark() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M4 7h16" />
      <path d="M4 12h16" />
      <path d="M4 17h16" />
      <circle cx="9" cy="7" r="2.1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="12" r="2.1" fill="currentColor" stroke="none" />
      <circle cx="11" cy="17" r="2.1" fill="currentColor" stroke="none" />
    </svg>
  )
}

function FeedFilterSheet({ onClose }) {
  const { feedCurrencies, feedSort, setFeedCurrencies, setFeedSort } = useBuyerDisplayCurrency()
  const [draftCurrency, setDraftCurrency] = useState(feedCurrencies[0] || '')
  const [draftSort, setDraftSort] = useState(feedSort)
  const exitMs = useSheetExitMs()
  const { dismiss, closing, sheetProps } = useDismissibleModal(onClose, exitMs, { motion: true })

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape') dismiss()
    }
    document.addEventListener('keydown', onKeyDown)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previous
    }
  }, [dismiss])

  function chooseCurrency(code) {
    setDraftCurrency(code)
  }

  function apply() {
    setFeedCurrencies(draftCurrency ? [draftCurrency] : [])
    setFeedSort(draftSort)
    dismiss()
  }

  return (
    <BuyerModalPortal>
      <BuyerMotionFrame
        variant="detail"
        onClose={dismiss}
        closing={closing}
        sheetProps={sheetProps}
        overlayClassName={buyerProductDetailOverlay}
        panelClassName={`${buyerProductDetailModal} h-auto max-h-[min(92dvh,44rem)]`}
        overlayProps={{
          role: 'presentation',
          onMouseDown: (event) => {
            if (event.target === event.currentTarget) dismiss()
          },
        }}
        panelProps={{
          role: 'dialog',
          'aria-modal': true,
          'aria-labelledby': 'feed-filter-title',
        }}
      >
        <div className="shrink-0 px-5 pt-3">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-brand-green/15 sm:hidden" aria-hidden="true" />
          <div className="flex items-center justify-between gap-3">
            <h2 id="feed-filter-title" className="font-display text-lg font-bold text-brand-green">Filtros</h2>
            <button
              type="button"
              onClick={dismiss}
              className="flex h-10 w-10 items-center justify-center rounded-full text-brand-carmelita touch-manipulation active:bg-brand-green/8"
              aria-label="Cerrar filtros"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <fieldset>
            <legend className="text-xs font-semibold text-brand-green">Moneda</legend>
            <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Moneda">
              {[{ code: '', label: 'Todas las monedas' }, ...DISPLAY_CURRENCIES].map((item) => {
                const selected = draftCurrency === item.code
                return (
                  <button
                    key={item.code || 'all'}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => chooseCurrency(item.code)}
                    className={`min-h-9 rounded-full px-3 text-xs font-bold touch-manipulation ${selected ? 'bg-brand-green text-brand-white' : 'border border-brand-green/20 text-brand-green'}`}
                  >
                    {item.label}
                  </button>
                )
              })}
            </div>
          </fieldset>
          <fieldset>
            <legend className="text-xs font-semibold text-brand-green">Orden</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {[{ id: 'popularity', label: 'Popularidad' }, { id: 'price', label: 'Precio, menor a mayor' }, { id: 'price_desc', label: 'Precio, mayor a menor' }].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={draftSort === item.id}
                  onClick={() => setDraftSort(item.id)}
                  className={`min-h-9 rounded-full px-3 text-xs font-bold touch-manipulation ${draftSort === item.id ? 'bg-brand-green text-brand-white' : 'border border-brand-green/20 text-brand-green'}`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
        <div className="shrink-0 border-t border-brand-green/8 bg-brand-white/95 px-5 py-4 pb-[max(1rem,var(--safe-bottom))] backdrop-blur-sm">
          <button type="button" onClick={apply} className={`${buyerProductBtnBuy} !min-h-11 !text-sm`}>
            Aplicar
          </button>
        </div>
      </BuyerMotionFrame>
    </BuyerModalPortal>
  )
}

export function FeedFilterIconButton({ label, count = 0, expanded, onClick, className = '' }) {
  return (
    <button
      type="button"
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={`${FILTER_BUTTON_CLASS} ${className}`}
      aria-label={label}
      aria-expanded={expanded}
      aria-haspopup="dialog"
    >
      <FilterMark />
      {count > 0 ? (
        <span className="absolute -right-1 -top-1 grid h-6 min-w-6 place-items-center rounded-full border border-brand-white bg-brand-yellow px-1 text-[12px] font-bold leading-none text-brand-green shadow-sm">
          {count}
        </span>
      ) : null}
    </button>
  )
}

export default function BuyerFeedFilterButton({ className = '' }) {
  const { feedCurrencies, feedSort } = useBuyerDisplayCurrency()
  const [open, setOpen] = useState(false)
  const priceSort = feedSort === 'price' || feedSort === 'price_desc'
  const active = Boolean(feedCurrencies[0]) || priceSort
  const count = (feedCurrencies[0] ? 1 : 0) + (priceSort ? 1 : 0)

  return (
    <>
      <FeedFilterIconButton
        label="Filtros del feed"
        count={active ? count : 0}
        expanded={open}
        onClick={() => setOpen(true)}
        className={className}
      />
      {open ? <FeedFilterSheet onClose={() => setOpen(false)} /> : null}
    </>
  )
}
