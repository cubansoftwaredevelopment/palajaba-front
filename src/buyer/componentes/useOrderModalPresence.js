import { useCallback, useEffect, useRef, useState } from 'react'

export const ORDER_MODAL_EXIT_MS = 200

export function orderModalMotionClass(closing) {
  return closing
    ? 'pointer-events-none motion-safe:animate-order-modal-out'
    : 'motion-safe:animate-order-modal-in'
}

export function useOrderModalPresence(open, exitMs = ORDER_MODAL_EXIT_MS) {
  const presentRef = useRef(open)
  const [present, setPresent] = useState(open)
  const [closing, setClosing] = useState(false)

  useEffect(() => {
    if (open) {
      presentRef.current = true
      setPresent(true)
      setClosing(false)
      return undefined
    }

    if (!presentRef.current) return undefined

    setClosing(true)
    const timer = window.setTimeout(() => {
      presentRef.current = false
      setPresent(false)
      setClosing(false)
    }, exitMs)

    return () => window.clearTimeout(timer)
  }, [open, exitMs])

  return { present, closing }
}

const SWIPE_MEDIA = '(max-width: 1023px)'
const SWIPE_DISTANCE = 80
const SWIPE_FLICK = 0.65
const SWIPE_IGNORE =
  'button, a, input, textarea, select, label, [role="slider"], [draggable="true"], .maplibregl-map, [data-swipe-ignore]'

function swipeEnabled(media = SWIPE_MEDIA) {
  return window.matchMedia(media).matches
}

function scrollable(element) {
  const overflowY = getComputedStyle(element).overflowY
  return (
    (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') &&
    element.scrollHeight > element.clientHeight + 1
  )
}

function findScroller(node, sheet) {
  let current = node instanceof Element ? node : null
  while (current && current !== sheet) {
    if (scrollable(current)) return current
    current = current.parentElement
  }
  if (sheet instanceof Element && scrollable(sheet)) return sheet
  return null
}

function withDrag(base, dy) {
  if (!base || base === 'none') return `0 ${dy}px`
  const parts = base.trim().split(/\s+/)
  const x = parts[0] || '0px'
  const y = parts[1] || '0px'
  return `${x} calc(${y} + ${dy}px)`
}

function swipePointerDown(event, { swipeForced, swipeMedia, dragRef }) {
  if (swipeForced === false) return
  if (swipeForced !== true && !swipeEnabled(swipeMedia)) return
  if (event.pointerType === 'mouse' || event.button !== 0) return
  const sheet = event.currentTarget
  const target = event.target
  if (!(target instanceof Element)) return
  if (target.closest(SWIPE_IGNORE)) return
  const scroller = findScroller(target, sheet)
  if (scroller && scroller.scrollTop > 1) return
  dragRef.current = {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    lastY: event.clientY,
    lastT: event.timeStamp,
    velocity: 0,
    active: false,
    scroller,
  }
}

function beginSwipeDrag(event, drag, { dragRef, activeRef, baseTranslateRef, setDragging }) {
  const dx = event.clientX - drag.x
  const dy = event.clientY - drag.y
  if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return false
  const blocked = drag.scroller && drag.scroller.scrollTop > 1
  if (dy <= 0 || Math.abs(dx) > dy || blocked) {
    dragRef.current = null
    return false
  }
  drag.active = true
  activeRef.current = true
  baseTranslateRef.current = getComputedStyle(event.currentTarget).translate || 'none'
  setDragging(true)
  try {
    event.currentTarget.setPointerCapture?.(event.pointerId)
  } catch {
    // El puntero puede soltarse antes de capturarlo.
  }
  return true
}

function swipePointerMove(event, refs) {
  const drag = refs.dragRef.current
  if (!drag || drag.id !== event.pointerId) return
  if (!drag.active && !beginSwipeDrag(event, drag, refs)) return
  const dy = event.clientY - drag.y
  const dt = event.timeStamp - drag.lastT
  if (dt > 0) drag.velocity = (event.clientY - drag.lastY) / dt
  drag.lastY = event.clientY
  drag.lastT = event.timeStamp
  refs.setOffset(Math.max(0, dy))
  event.preventDefault()
}

function swipePointerUp(event, refs) {
  const drag = refs.dragRef.current
  if (!drag || drag.id !== event.pointerId) return
  refs.dragRef.current = null
  refs.activeRef.current = false
  if (!drag.active) return
  refs.setDragging(false)
  const dy = Math.max(0, event.clientY - drag.y)
  if (dy >= SWIPE_DISTANCE || drag.velocity > SWIPE_FLICK) {
    refs.onDismissRef.current?.()
    return
  }
  refs.setSettling(true)
  refs.setOffset(0)
  window.clearTimeout(refs.settleTimer.current)
  refs.settleTimer.current = window.setTimeout(() => refs.setSettling(false), 220)
}

function swipeSheetResult({ motion, pointer, offset, dragging, settling, baseTranslateRef }) {
  if (motion) return { ...pointer, offset, dragging }
  const translate = offset > 0 || settling ? withDrag(baseTranslateRef.current, offset) : undefined
  const moving = offset > 0 || dragging || settling
  return {
    ...pointer,
    style: {
      translate,
      transition: !moving ? undefined : dragging ? 'none' : 'translate 200ms ease',
    },
  }
}

function useSwipeSheetGuards(activeRef, settleTimer) {
  const [node, setNode] = useState(null)
  const ref = useCallback((element) => setNode(element), [])
  useEffect(() => () => window.clearTimeout(settleTimer.current), [settleTimer])
  useEffect(() => {
    if (!node) return undefined
    function blockScroll(event) {
      if (activeRef.current) event.preventDefault()
    }
    node.addEventListener('touchmove', blockScroll, { passive: false })
    return () => node.removeEventListener('touchmove', blockScroll)
  }, [activeRef, node])
  return ref
}

/** Arrastre hacia abajo para cerrar la hoja en móvil y tablet. */
export function useSwipeDownSheet(onDismiss, options = {}) {
  const motion = options.motion === true
  const onDismissRef = useRef(onDismiss)
  onDismissRef.current = onDismiss
  const dragRef = useRef(null)
  const activeRef = useRef(false)
  const baseTranslateRef = useRef('none')
  const settleTimer = useRef(0)
  const ref = useSwipeSheetGuards(activeRef, settleTimer)
  const [offset, setOffset] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [settling, setSettling] = useState(false)
  const swipeMedia = options.media || SWIPE_MEDIA
  const swipeForced = options.enabled
  const refs = { dragRef, activeRef, baseTranslateRef, onDismissRef, settleTimer, setOffset, setDragging, setSettling }

  const onPointerDown = useCallback((event) => {
    swipePointerDown(event, { swipeForced, swipeMedia, dragRef })
  }, [swipeForced, swipeMedia])
  const onPointerMove = useCallback((event) => {
    swipePointerMove(event, refs)
  }, [])
  const onPointerUp = useCallback((event) => {
    swipePointerUp(event, refs)
  }, [])

  return swipeSheetResult({
    motion,
    pointer: { ref, onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp },
    offset,
    dragging,
    settling,
    baseTranslateRef,
  })
}

/** Mantiene el modal montado el tiempo de la salida antes de avisar al padre. */
export function useDismissibleModal(onClose, exitMs = ORDER_MODAL_EXIT_MS, options = {}) {
  const [closing, setClosing] = useState(false)
  const onCloseRef = useRef(onClose)
  const closingRef = useRef(false)
  const beforeDismissRef = useRef(options.beforeDismiss)

  useEffect(() => {
    onCloseRef.current = onClose
    beforeDismissRef.current = options.beforeDismiss
  })

  const dismiss = useCallback(() => {
    if (closingRef.current) return
    const proceed = () => {
      if (closingRef.current) return
      closingRef.current = true
      setClosing(true)
      window.setTimeout(() => onCloseRef.current?.(), exitMs)
    }
    const gate = beforeDismissRef.current?.()
    if (gate && typeof gate.then === 'function') {
      void gate.finally(proceed)
      return
    }
    if (gate === false) return
    proceed()
  }, [exitMs])

  const sheetProps = useSwipeDownSheet(dismiss, { motion: options.motion === true })

  return { dismiss, motionClass: orderModalMotionClass(closing), closing, sheetProps }
}
