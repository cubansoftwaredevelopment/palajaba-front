import { useCallback, useEffect, useRef } from 'react'

export function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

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
    const scroller = scrollerRef.current
    const index = panes.findIndex((item) => item.id === id)
    if (!scroller || index < 0) return
    const width = scroller.clientWidth || 1
    const left = width * index
    const from = scroller.scrollLeft
    cancelAnimationFrame(slideFrameRef.current)
    onStartRef.current?.(id)
    if (Math.abs(from - left) <= 2) {
      scrollingToRef.current = ''
      delete scroller.dataset.sliding
      onArriveRef.current?.(id)
      return
    }
    if (prefersReducedMotion()) {
      scrollingToRef.current = ''
      delete scroller.dataset.sliding
      scroller.scrollLeft = left
      onArriveRef.current?.(id)
      return
    }
    const distance = Math.abs(index - Math.round(from / width))
    const duration = Math.min(520, 280 + Math.max(0, distance - 1) * 80)
    const start = performance.now()
    scrollingToRef.current = id
    scroller.dataset.sliding = '1'
    const step = (now) => {
      if (scrollingToRef.current !== id) return
      const progress = Math.min(1, (now - start) / duration)
      const eased = 1 - (1 - progress) ** 3
      scroller.scrollLeft = from + (left - from) * eased
      if (progress < 1) {
        slideFrameRef.current = requestAnimationFrame(step)
        return
      }
      scroller.scrollLeft = left
      delete scroller.dataset.sliding
      scrollingToRef.current = ''
      onArriveRef.current?.(id)
    }
    slideFrameRef.current = requestAnimationFrame(step)
  }, [panes])

  useEffect(() => () => cancelAnimationFrame(slideFrameRef.current), [])

  useEffect(() => {
    if (!swipe) return undefined
    const scroller = scrollerRef.current
    if (!scroller) return undefined
    let startX = 0
    let startY = 0
    let lastX = 0
    let mode = ''
    let origin = -1
    let idleTimer = 0

    function canScrollX(node, scrollDelta) {
      while (node && node !== scroller) {
        if (node instanceof HTMLElement && !node.classList.contains('page-scroll') && !(paneAttr && node.dataset[paneAttr])) {
          if (rowSelector && node.closest(rowSelector)) return true
          const style = getComputedStyle(node)
          const overflowX = style.overflowX
          const scrollsX = (overflowX === 'auto' || overflowX === 'scroll') && node.scrollWidth > node.clientWidth + 1
          const overflowY = style.overflowY
          const scrollsY = (overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 1
          if (scrollsX && !scrollsY) {
            const maxScrollLeft = node.scrollWidth - node.clientWidth
            const canScrollLeft = node.scrollLeft > 1
            const canScrollRight = node.scrollLeft < maxScrollLeft - 1
            if ((scrollDelta < 0 && canScrollLeft) || (scrollDelta > 0 && canScrollRight)) return true
          }
        }
        node = node.parentElement
      }
      return false
    }

    function blocked(target) {
      return target instanceof Element && Boolean(target.closest('[role="dialog"], [role="menu"]'))
    }

    function axisDelta(event, axis) {
      const raw = axis === 'x' ? event.deltaX : event.deltaY
      if (event.deltaMode === 1) return raw * 16
      if (event.deltaMode === 2) return raw * (scroller.clientWidth || 1)
      return raw
    }

    function beginGesture() {
      if (scroller.dataset.gesture === '1') return
      const width = scroller.clientWidth || 1
      origin = Math.round(scroller.scrollLeft / width)
      scroller.dataset.gesture = '1'
      void scroller.offsetWidth
    }

    function finishGesture() {
      window.clearTimeout(idleTimer)
      if (scroller.dataset.gesture !== '1' || origin < 0) return
      const width = scroller.clientWidth || 1
      const moved = scroller.scrollLeft - origin * width
      let index = origin
      if (moved > 48) index = Math.min(panes.length - 1, origin + 1)
      else if (moved < -48) index = Math.max(0, origin - 1)
      const id = panes[index]?.id
      if (id) {
        scrollToPane(id)
        onCommitRef.current?.(id)
      }
      delete scroller.dataset.gesture
      origin = -1
    }

    function onWheel(event) {
      if (scroller.dataset.sliding || blocked(event.target)) return
      let deltaX = axisDelta(event, 'x')
      let deltaY = axisDelta(event, 'y')
      if (event.shiftKey && deltaX === 0) {
        deltaX = deltaY
        deltaY = 0
      }
      if (Math.abs(deltaX) <= Math.abs(deltaY)) return
      if (canScrollX(event.target, deltaX)) return
      event.preventDefault()
      beginGesture()
      scroller.scrollLeft += deltaX
      window.clearTimeout(idleTimer)
      idleTimer = window.setTimeout(finishGesture, 140)
    }

    function onStartTouch(event) {
      if (event.touches.length !== 1 || blocked(event.target)) {
        mode = 'row'
        return
      }
      const touch = event.touches[0]
      startX = lastX = touch.clientX
      startY = touch.clientY
      mode = ''
    }

    function onMove(event) {
      if (mode === 'row' || event.touches.length !== 1 || scroller.dataset.sliding) return
      const touch = event.touches[0]
      const dx = touch.clientX - startX
      const dy = touch.clientY - startY
      if (!mode) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
        if (Math.abs(dx) > Math.abs(dy)) {
          mode = canScrollX(event.target, -dx) ? 'row' : 'pane'
        } else {
          mode = 'vertical'
        }
      }
      if (mode !== 'pane') return
      event.preventDefault()
      beginGesture()
      const step = lastX - touch.clientX
      scroller.scrollLeft += step
      lastX = touch.clientX
    }

    function onEnd() {
      if (mode === 'pane') finishGesture()
      mode = ''
    }

    scroller.addEventListener('wheel', onWheel, { passive: false, capture: true })
    scroller.addEventListener('touchstart', onStartTouch, { passive: true, capture: true })
    scroller.addEventListener('touchmove', onMove, { passive: false, capture: true })
    scroller.addEventListener('touchend', onEnd, { capture: true })
    scroller.addEventListener('touchcancel', onEnd, { capture: true })
    return () => {
      window.clearTimeout(idleTimer)
      scroller.removeEventListener('wheel', onWheel, { capture: true })
      scroller.removeEventListener('touchstart', onStartTouch, { capture: true })
      scroller.removeEventListener('touchmove', onMove, { capture: true })
      scroller.removeEventListener('touchend', onEnd, { capture: true })
      scroller.removeEventListener('touchcancel', onEnd, { capture: true })
    }
  }, [swipe, panes, paneAttr, rowSelector, scrollToPane])

  return { scrollerRef, scrollingToRef, scrollToPane }
}
