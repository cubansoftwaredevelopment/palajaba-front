export function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function snapPane(scroller, left, id, scrollingToRef, onArriveRef) {
  scrollingToRef.current = ''
  delete scroller.dataset.sliding
  scroller.scrollLeft = left
  onArriveRef.current?.(id)
}

function animatePane(scroller, { id, from, left, duration, slideFrameRef, scrollingToRef, onArriveRef }) {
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
    snapPane(scroller, left, id, scrollingToRef, onArriveRef)
  }
  slideFrameRef.current = requestAnimationFrame(step)
}

export function scrollScrollerToPane({ panes, id, scrollerRef, slideFrameRef, scrollingToRef, onStartRef, onArriveRef }) {
  const scroller = scrollerRef.current
  const index = panes.findIndex((item) => item.id === id)
  if (!scroller || index < 0) return
  const width = scroller.clientWidth || 1
  const left = width * index
  const from = scroller.scrollLeft
  cancelAnimationFrame(slideFrameRef.current)
  onStartRef.current?.(id)
  if (Math.abs(from - left) <= 2 || prefersReducedMotion()) {
    snapPane(scroller, left, id, scrollingToRef, onArriveRef)
    return
  }
  const distance = Math.abs(index - Math.round(from / width))
  const duration = Math.min(520, 280 + Math.max(0, distance - 1) * 80)
  animatePane(scroller, { id, from, left, duration, slideFrameRef, scrollingToRef, onArriveRef })
}

export function canScrollPaneX(scroller, paneAttr, rowSelector, node, scrollDelta) {
  while (node && node !== scroller) {
    if (node instanceof HTMLElement && !node.classList.contains('page-scroll') && !(paneAttr && node.dataset[paneAttr])) {
      if (rowSelector && node.closest(rowSelector)) return true
      const style = getComputedStyle(node)
      const overflowX = style.overflowX
      const scrollsX = (overflowX === 'auto' || overflowX === 'scroll' || overflowX === 'overlay') && node.scrollWidth > node.clientWidth + 1
      if (scrollsX) {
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

export function paneBlocked(target) {
  return target instanceof Element && Boolean(target.closest('[role="dialog"], [role="menu"]'))
}

export function paneAxisDelta(scroller, event, axis) {
  const raw = axis === 'x' ? event.deltaX : event.deltaY
  if (event.deltaMode === 1) return raw * 16
  if (event.deltaMode === 2) return raw * (scroller.clientWidth || 1)
  return raw
}
