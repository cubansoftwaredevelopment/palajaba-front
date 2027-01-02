import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { sellerFocusRing } from '../../seller/componentes/sellerStyles.js'
import { prefersReducedMotion } from './usePaneScroller.js'

export default function ConfigMenu({ open, onToggle, onClose, items = [], onChoose, onLogout, lockedIds = [], lockHint = 'Disponible con un plan superior', onLocked, alert = false, direction = 'down' }) {
  const buttonRef = useRef(null)
  const menuRef = useRef(null)
  const openRef = useRef(open)
  const [place, setPlace] = useState(null)
  const [shown, setShown] = useState(open)
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    openRef.current = open
  }, [open])

  useLayoutEffect(() => {
    if (!open) return undefined
    function placeMenu() {
      const button = buttonRef.current
      if (!button) return
      const rect = button.getBoundingClientRect()
      if (direction === 'up') {
        setPlace({
          top: 'auto',
          bottom: window.innerHeight - rect.top + 8,
          right: Math.max(8, window.innerWidth - rect.right),
        })
        return
      }
      setPlace({
        top: rect.bottom + 6,
        bottom: 'auto',
        right: Math.max(8, window.innerWidth - rect.right),
      })
    }
    placeMenu()
    window.addEventListener('resize', placeMenu)
    return () => window.removeEventListener('resize', placeMenu)
  }, [direction, open])

  useEffect(() => {
    if (!open) return undefined
    function onPointer(event) {
      const target = event.target
      if (!(target instanceof Node)) return
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) return
      onClose()
    }
    function onKey(event) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  if (open) {
    if (!shown || leaving) {
      setShown(true)
      setLeaving(false)
    }
  } else if (shown && !leaving) {
    if (prefersReducedMotion()) setShown(false)
    else setLeaving(true)
  }

  function finishLeave(event) {
    if (event.target !== event.currentTarget) return
    if (event.animationName !== 'seller-config-menu-out') return
    if (openRef.current) return
    setShown(false)
    setLeaving(false)
  }

  const menu = shown && place ? createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label="Configuración"
      aria-hidden={leaving || undefined}
      style={{ top: place.top, bottom: place.bottom, right: place.right, width: 'calc(max-content + 10px)' }}
      onAnimationEnd={finishLeave}
      className={`fixed z-[80] overflow-hidden rounded-2xl border border-brand-green/12 bg-brand-white py-1 shadow-[0_16px_40px_rgba(89,128,44,0.18)] ${direction === 'up' ? 'origin-bottom' : 'origin-top'} ${
        leaving
          ? 'pointer-events-none motion-safe:animate-seller-config-menu-out'
          : 'motion-safe:animate-seller-config-menu-in'
      }`}
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="menuitem"
          title={lockedIds.includes(item.id) ? lockHint : undefined}
          onClick={() => {
            onClose?.()
            if (lockedIds.includes(item.id)) onLocked?.(item)
            else onChoose?.(item.id)
          }}
          className={`flex w-full items-center justify-between gap-5 whitespace-nowrap py-2 pl-3 pr-3 text-left text-xs font-semibold touch-manipulation active:bg-brand-green/8 ${sellerFocusRing} ${lockedIds.includes(item.id) ? 'text-zinc-400' : 'text-brand-carmelita'}`}
        >
          {item.label}
          {lockedIds.includes(item.id) ? (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <rect x="4" y="10" width="16" height="11" rx="2" />
              <path d="M8 10V7a4 4 0 0 1 8 0v3" />
            </svg>
          ) : null}
        </button>
      ))}
      <button
        type="button"
        role="menuitem"
        onClick={onLogout}
        className={`block w-full whitespace-nowrap py-2 pl-3 pr-5 text-left text-xs font-semibold text-brand-carmelita touch-manipulation active:bg-brand-green/8 ${sellerFocusRing}`}
      >
        Cerrar sesión
      </button>
    </div>,
    document.body,
  ) : null

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={onToggle}
        className={`relative inline-flex shrink-0 items-center justify-center transition-colors touch-manipulation active:bg-brand-green/8 active:text-brand-green ${sellerFocusRing} ${direction === 'up' ? 'h-[42px] w-[42px] rounded-lg' : 'h-9 w-9 rounded-full'} ${
          open ? 'bg-brand-green/10 text-brand-green' : 'text-brand-carmelita/70'
        }`}
        aria-label="Configuración"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="12" cy="5" r="1.6" />
          <circle cx="12" cy="12" r="1.6" />
          <circle cx="12" cy="19" r="1.6" />
        </svg>
        {alert ? <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-red-600" aria-label="Pedidos que requieren atención" /> : null}
      </button>
      {menu}
    </div>
  )
}
