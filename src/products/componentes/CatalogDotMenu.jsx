import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { sellerFocusRing } from '../../seller/componentes/sellerStyles.js'

export default function CatalogDotMenu({ label, items = [] }) {
  const visible = items.filter(Boolean)
  const [open, setOpen] = useState(false)
  const [shown, setShown] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [place, setPlace] = useState(null)
  const buttonRef = useRef(null)
  const menuRef = useRef(null)
  const openRef = useRef(false)
  const shownRef = useRef(false)

  useLayoutEffect(() => {
    if (!shown) return undefined
    function placeMenu() {
      const button = buttonRef.current
      if (!button) return
      const rect = button.getBoundingClientRect()
      const menuHeight = visible.length * 40 + 12
      const openUp = window.innerHeight - rect.bottom < menuHeight && rect.top > menuHeight
      setPlace({
        top: openUp ? 'auto' : rect.bottom + 6,
        bottom: openUp ? window.innerHeight - rect.top + 6 : 'auto',
        right: Math.max(8, window.innerWidth - rect.right),
        openUp,
      })
    }
    placeMenu()
    window.addEventListener('resize', placeMenu)
    window.addEventListener('scroll', placeMenu, true)
    return () => {
      window.removeEventListener('resize', placeMenu)
      window.removeEventListener('scroll', placeMenu, true)
    }
  }, [shown, visible.length])

  useEffect(() => {
    openRef.current = open
    if (open) {
      shownRef.current = true
      setShown(true)
      setLeaving(false)
      return
    }
    if (!shownRef.current) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      shownRef.current = false
      setShown(false)
      setLeaving(false)
      return
    }
    setLeaving(true)
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    function onPointer(event) {
      const target = event.target
      if (!(target instanceof Node)) return
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) return
      setOpen(false)
    }
    function onKey(event) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  function finishLeave(event) {
    if (event.target !== event.currentTarget) return
    if (event.animationName !== 'seller-config-menu-out') return
    if (openRef.current) return
    shownRef.current = false
    setShown(false)
    setLeaving(false)
  }

  if (!visible.length) return null

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-brand-green touch-manipulation active:bg-brand-yellow/20 ${sellerFocusRing}`}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation()
          setOpen((current) => !current)
        }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="12" cy="5" r="1.6" />
          <circle cx="12" cy="12" r="1.6" />
          <circle cx="12" cy="19" r="1.6" />
        </svg>
      </button>
      {shown && place ? createPortal(
        <div
          ref={menuRef}
          role="menu"
          aria-label={label}
          aria-hidden={leaving || undefined}
          onAnimationEnd={finishLeave}
          className={`fixed z-[80] min-w-44 overflow-hidden rounded-xl border border-brand-green/12 bg-brand-white py-1 shadow-[0_12px_32px_rgba(89,128,44,0.16)] ${place.openUp ? 'origin-bottom' : 'origin-top'} ${
            leaving
              ? 'pointer-events-none motion-safe:animate-seller-config-menu-out'
              : 'motion-safe:animate-seller-config-menu-in'
          }`}
          style={{ top: place.top, bottom: place.bottom, right: place.right }}
        >
          {visible.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              className={`flex w-full px-3 py-2.5 text-left text-xs font-semibold touch-manipulation disabled:cursor-not-allowed disabled:opacity-40 ${item.danger ? 'text-brand-carmelita' : 'text-brand-green'} active:bg-brand-yellow/20 ${sellerFocusRing}`}
              onClick={(event) => {
                event.stopPropagation()
                if (item.disabled) return
                setOpen(false)
                item.onSelect()
              }}
            >
              {item.label}
            </button>
          ))}
        </div>,
        document.body,
      ) : null}
    </>
  )
}
