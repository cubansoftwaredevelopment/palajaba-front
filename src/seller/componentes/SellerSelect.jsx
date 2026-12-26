import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { sellerFocusRing, sellerInput, sellerModalInput } from './sellerStyles.js'

export default function SellerSelect({
  id,
  value,
  onChange,
  options,
  disabled = false,
  modal = false,
  dropdownZIndex = 220,
  ariaLabel,
  iconOnly = false,
  className = '',
}) {
  const listId = useId()
  const rootRef = useRef(null)
  const panelRef = useRef(null)
  const triggerRef = useRef(null)
  const [open, setOpen] = useState(false)
  const [panelStyle, setPanelStyle] = useState(null)
  const [openUp, setOpenUp] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)

  const selectedIndex = options.findIndex((option) => option.value === value)
  const selected = selectedIndex >= 0 ? options[selectedIndex] : null
  const inputClassName = modal ? sellerModalInput : sellerInput
  const reduced = useReducedMotion()

  useEffect(() => {
    if (!open) return undefined

    function updatePosition() {
      const trigger = triggerRef.current
      if (!trigger) return
      const rect = trigger.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom
      const nextOpenUp = spaceBelow < 200 && rect.top > spaceBelow
      setOpenUp(nextOpenUp)
      setPanelStyle({
        position: 'fixed',
        left: rect.left,
        width: iconOnly ? Math.max(rect.width, 176) : rect.width,
        zIndex: dropdownZIndex,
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
  }, [open, dropdownZIndex, iconOnly])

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

  function openList() {
    if (disabled) return
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0)
    setOpen(true)
  }

  function choose(option) {
    onChange(option.value)
    setOpen(false)
    triggerRef.current?.focus()
  }

  function handleTriggerKeyDown(event) {
    if (disabled) return
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (!open) openList()
      else if (event.key === 'ArrowDown') {
        setActiveIndex((current) => Math.min(options.length - 1, current + 1))
      } else if (options[activeIndex]) {
        choose(options[activeIndex])
      }
      return
    }
    if (!open) return
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((current) => Math.max(0, current - 1))
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={handleTriggerKeyDown}
        className={`${iconOnly ? 'grid h-8 w-8 place-items-center rounded-lg text-brand-green' : `${inputClassName} flex items-center justify-between gap-2 text-left`} disabled:cursor-not-allowed disabled:opacity-60 ${sellerFocusRing} ${className}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel || selected?.label}
      >
        {iconOnly ? (
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={selected?.value ?? 'empty'}
              className="grid place-items-center"
              initial={reduced ? false : { opacity: 0, scale: 0.55, rotate: -18 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.55, rotate: 18 }}
              transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 28 }}
            >
              {selected?.icon ?? <span className="text-xs font-semibold">{selected?.label ?? '…'}</span>}
            </motion.span>
          </AnimatePresence>
        ) : (
          <>
            <span className={`flex min-w-0 items-center gap-2 ${selected ? 'font-semibold text-brand-green' : 'text-brand-carmelita/70'}`}>
              {selected?.icon}
              <span className="truncate">{selected?.label ?? 'Seleccionar…'}</span>
            </span>
            <svg
              width="16"
              height="16"
              viewBox="0 0 20 20"
              fill="currentColor"
              className={`shrink-0 text-brand-carmelita/70 transition-transform duration-200 ease-out motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
              aria-hidden
            >
              <path
                fillRule="evenodd"
                d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                clipRule="evenodd"
              />
            </svg>
          </>
        )}
      </button>

      {panelStyle
        ? createPortal(
        <AnimatePresence>
          {open ? (
            <motion.ul
              ref={panelRef}
              id={listId}
              role="listbox"
              aria-label={ariaLabel}
              style={{
                ...panelStyle,
                transformOrigin: openUp ? 'bottom center' : 'top center',
              }}
              initial={reduced ? false : { opacity: 0, y: openUp ? 8 : -8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: openUp ? 6 : -6, scale: 0.98 }}
              transition={reduced ? { duration: 0 } : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="max-h-52 overflow-y-auto rounded-xl border border-brand-green/15 bg-brand-white py-1 shadow-[0_12px_32px_rgba(89,128,44,0.18)]"
            >
              {options.map((option, index) => {
                const active = index === activeIndex
                const isSelected = option.value === value
                return (
                  <motion.li
                    key={option.value || 'empty'}
                    role="presentation"
                    initial={reduced ? false : { opacity: 0, y: openUp ? 4 : -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={reduced ? { duration: 0 } : { duration: 0.16, delay: Math.min(index, 5) * 0.03, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => choose(option)}
                      className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-brand-green touch-manipulation ${
                        active || isSelected ? 'bg-brand-green/10' : 'active:bg-brand-yellow/15'
                      } ${isSelected ? 'font-semibold' : ''}`}
                    >
                      {option.icon}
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
