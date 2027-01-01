import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { sellerFocusRing, sellerInput } from '../../seller/componentes/sellerStyles.js'
import {
  GESTOR_MARGIN_MODE_FIXED,
  GESTOR_MARGIN_MODE_PERCENT,
  normalizeGestorMarginMode,
} from '../utils/gestorCatalog.js'

const MODE_OPTIONS = [
  { value: GESTOR_MARGIN_MODE_FIXED, label: 'Precio fijo' },
  { value: GESTOR_MARGIN_MODE_PERCENT, label: '%' },
]

export default function GestorMarginField({
  id,
  value,
  mode,
  currency,
  onValueChange,
  onModeChange,
  placeholder = '0',
}) {
  const listId = useId()
  const rootRef = useRef(null)
  const panelRef = useRef(null)
  const triggerRef = useRef(null)
  const [open, setOpen] = useState(false)
  const [panelStyle, setPanelStyle] = useState(null)
  const [openUp, setOpenUp] = useState(false)
  const reduced = useReducedMotion()
  const currentMode = normalizeGestorMarginMode(mode)
  const selected = MODE_OPTIONS.find((option) => option.value === currentMode) ?? MODE_OPTIONS[0]
  const suffix = currentMode === GESTOR_MARGIN_MODE_PERCENT ? '%' : currency

  useEffect(() => {
    if (!open) return undefined

    function updatePosition() {
      const trigger = triggerRef.current
      if (!trigger) return
      const rect = trigger.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom
      const nextOpenUp = spaceBelow < 140 && rect.top > spaceBelow
      setOpenUp(nextOpenUp)
      setPanelStyle({
        position: 'fixed',
        right: Math.max(8, window.innerWidth - rect.right),
        minWidth: Math.max(rect.width, 132),
        zIndex: 80,
        ...(nextOpenUp
          ? { bottom: window.innerHeight - rect.top + 4 }
          : { top: rect.bottom + 4 }),
      })
    }

    updatePosition()
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open])

  useEffect(() => {
    if (!open) return undefined

    function handlePointerDown(event) {
      const target = event.target
      if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) return
      setOpen(false)
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') setOpen(false)
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  function choose(nextMode) {
    onModeChange(nextMode)
    setOpen(false)
    triggerRef.current?.focus()
  }

  return (
    <div ref={rootRef} className="relative min-w-0">
      <label htmlFor={id} className="sr-only">
        Margen {suffix}
      </label>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        className={`${sellerInput} pr-[7.25rem]`}
        placeholder={placeholder}
      />
      <div className="absolute inset-y-0 right-1 z-10 flex items-center">
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen((current) => !current)}
          className={`flex h-8 items-center gap-0.5 rounded-lg border border-brand-green/25 bg-brand-white px-2 text-xs font-semibold text-brand-green touch-manipulation ${sellerFocusRing}`}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listId}
          aria-label={`Tipo de margen: ${selected.label}`}
        >
          <span>{selected.label}</span>
          <svg
            width="14"
            height="14"
            viewBox="0 0 20 20"
            fill="currentColor"
            className={`text-brand-carmelita/70 transition-transform duration-200 ease-out motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
            aria-hidden
          >
            <path
              fillRule="evenodd"
              d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
              clipRule="evenodd"
            />
          </svg>
        </button>
      </div>

      {panelStyle
        ? createPortal(
            <AnimatePresence>
              {open ? (
                <motion.ul
                  ref={panelRef}
                  id={listId}
                  role="listbox"
                  aria-label="Tipo de margen"
                  style={{
                    ...panelStyle,
                    transformOrigin: openUp ? 'bottom right' : 'top right',
                  }}
                  initial={reduced ? false : { opacity: 0, y: openUp ? 8 : -8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, y: openUp ? 6 : -6, scale: 0.98 }}
                  transition={reduced ? { duration: 0 } : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden rounded-xl border border-brand-green/15 bg-brand-white py-1 shadow-[0_12px_32px_rgba(89,128,44,0.18)]"
                >
                  {MODE_OPTIONS.map((option, index) => {
                    const isSelected = option.value === currentMode
                    return (
                      <motion.li
                        key={option.value}
                        role="presentation"
                        initial={reduced ? false : { opacity: 0, y: openUp ? 4 : -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={
                          reduced
                            ? { duration: 0 }
                            : { duration: 0.16, delay: index * 0.03, ease: [0.22, 1, 0.36, 1] }
                        }
                      >
                        <button
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => choose(option.value)}
                          className={`flex w-full items-center px-3 py-2 text-left text-sm text-brand-green touch-manipulation ${
                            isSelected ? 'bg-brand-green/10 font-semibold' : 'active:bg-brand-yellow/15'
                          }`}
                        >
                          {option.label}
                        </button>
                      </motion.li>
                    )
                  })}
                </motion.ul>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </div>
  )
}
