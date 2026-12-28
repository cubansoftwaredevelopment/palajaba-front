import { useCallback, useEffect, useRef } from 'react'
import {
  canScrollPaneX,
  paneAxisDelta,
  paneBlocked,
  prefersReducedMotion,
  scrollScrollerToPane,
} from './paneScrollerMotion.js'

export { prefersReducedMotion }

export function usePaneScroller(panes, { swipe = false, paneAttr = '', rowSelector = '', onStart, onArrive, onCommit } = {}) {
  const scrollerRef = useRef(null)
  const slideFrameRef = useRef(0)
  const scrollingToRef = useRef('')
  const onStartRef = useRef(onStart)
  const onArriveRef = useRef(onArrive)
  const onCommitRef = useRef(onCommit)

  useEffect(() => {
    onStartRef.current = onStart
    onArriveRef.current = onArrive
    onCommitRef.current = onCommit
  }, [onStart, onArrive, onCommit])

  const scrollToPane = useCallback((id) => {
    scrollScrollerToPane({ panes, id, scrollerRef, slideFrameRef, scrollingToRef, onStartRef, onArriveRef })
  }, [panes])

  useEffect(() => () => cancelAnimationFrame(slideFrameRef.current), [])

  useEffect(() => {
    if (!swipe) return undefined
    const scroller = scrollerRef.current
    if (!scroller) return undefined
    return bindPaneSwipe({ scroller, panes, paneAttr, rowSelector, scrollToPane, onCommitRef })
  }, [swipe, panes, paneAttr, rowSelector, scrollToPane])

  return { scrollerRef, scrollingToRef, scrollToPane }
}

function bindPaneSwipe({ scroller, panes, paneAttr, rowSelector, scrollToPane, onCommitRef }) {
  const gesture = { startX: 0, startY: 0, lastX: 0, mode: '', origin: -1, idleTimer: 0 }
  const canScrollX = (node, delta) => canScrollPaneX(scroller, paneAttr, rowSelector, node, delta)
  const finishGesture = () => finishPaneGesture({ scroller, panes, gesture, scrollToPane, onCommitRef })
  const onWheel = (event) => onPaneWheel({ event, scroller, gesture, canScrollX, finishGesture })
  const onStartTouch = (event) => onPaneTouchStart(event, gesture)
  const onMove = (event) => onPaneTouchMove({ event, scroller, gesture, canScrollX })
  const onEnd = () => {
    if (gesture.mode === 'pane') finishGesture()
    gesture.mode = ''
  }
  scroller.addEventListener('wheel', onWheel, { passive: false, capture: true })
  scroller.addEventListener('touchstart', onStartTouch, { passive: true, capture: true })
  scroller.addEventListener('touchmove', onMove, { passive: false, capture: true })
  scroller.addEventListener('touchend', onEnd, { capture: true })
  scroller.addEventListener('touchcancel', onEnd, { capture: true })
  return () => unbindPaneSwipe(scroller, gesture, { onWheel, onStartTouch, onMove, onEnd })
}

function beginPaneGesture(scroller, gesture) {
  if (scroller.dataset.gesture === '1') return
  const width = scroller.clientWidth || 1
  gesture.origin = Math.round(scroller.scrollLeft / width)
  scroller.dataset.gesture = '1'
  void scroller.offsetWidth
}

function finishPaneGesture({ scroller, panes, gesture, scrollToPane, onCommitRef }) {
  window.clearTimeout(gesture.idleTimer)
  if (scroller.dataset.gesture !== '1' || gesture.origin < 0) return
  const width = scroller.clientWidth || 1
  const moved = scroller.scrollLeft - gesture.origin * width
  let index = gesture.origin
  if (moved > 48) index = Math.min(panes.length - 1, gesture.origin + 1)
  else if (moved < -48) index = Math.max(0, gesture.origin - 1)
  const id = panes[index]?.id
  if (id) {
    scrollToPane(id)
    onCommitRef.current?.(id)
  }
  delete scroller.dataset.gesture
  gesture.origin = -1
}

function onPaneWheel({ event, scroller, gesture, canScrollX, finishGesture }) {
  if (scroller.dataset.sliding || paneBlocked(event.target)) return
  let deltaX = paneAxisDelta(scroller, event, 'x')
  let deltaY = paneAxisDelta(scroller, event, 'y')
  if (event.shiftKey && deltaX === 0) {
    deltaX = deltaY
    deltaY = 0
  }
  if (Math.abs(deltaX) <= Math.abs(deltaY) || canScrollX(event.target, deltaX)) return
  event.preventDefault()
  beginPaneGesture(scroller, gesture)
  scroller.scrollLeft += deltaX
  window.clearTimeout(gesture.idleTimer)
  gesture.idleTimer = window.setTimeout(finishGesture, 140)
}

function onPaneTouchStart(event, gesture) {
  if (event.touches.length !== 1 || paneBlocked(event.target)) {
    gesture.mode = 'row'
    return
  }
  const touch = event.touches[0]
  gesture.startX = gesture.lastX = touch.clientX
  gesture.startY = touch.clientY
  gesture.mode = ''
}

function onPaneTouchMove({ event, scroller, gesture, canScrollX }) {
  if (gesture.mode === 'row' || event.touches.length !== 1 || scroller.dataset.sliding) return
  const touch = event.touches[0]
  const dx = touch.clientX - gesture.startX
  const dy = touch.clientY - gesture.startY
  if (!gesture.mode) {
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
    gesture.mode = Math.abs(dx) > Math.abs(dy) ? (canScrollX(event.target, -dx) ? 'row' : 'pane') : 'vertical'
  }
  if (gesture.mode !== 'pane') return
  event.preventDefault()
  beginPaneGesture(scroller, gesture)
  scroller.scrollLeft += gesture.lastX - touch.clientX
  gesture.lastX = touch.clientX
}

function unbindPaneSwipe(scroller, gesture, handlers) {
  window.clearTimeout(gesture.idleTimer)
  scroller.removeEventListener('wheel', handlers.onWheel, { capture: true })
  scroller.removeEventListener('touchstart', handlers.onStartTouch, { capture: true })
  scroller.removeEventListener('touchmove', handlers.onMove, { capture: true })
  scroller.removeEventListener('touchend', handlers.onEnd, { capture: true })
  scroller.removeEventListener('touchcancel', handlers.onEnd, { capture: true })
}
