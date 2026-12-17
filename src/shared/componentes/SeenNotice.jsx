import { cloneElement, isValidElement, useEffect, useRef } from 'react'

function scrollParent(node) {
  let current = node.parentElement
  while (current && current !== document.body) {
    const style = getComputedStyle(current)
    const scrollsY = (style.overflowY === 'auto' || style.overflowY === 'scroll') && current.scrollHeight > current.clientHeight + 1
    const scrollsX = (style.overflowX === 'auto' || style.overflowX === 'scroll') && current.scrollWidth > current.clientWidth + 1
    if (scrollsY && !scrollsX) return current
    current = current.parentElement
  }
  return null
}

function inView(node, root) {
  const box = node.getBoundingClientRect()
  if (box.width < 1 || box.height < 1) return false
  const frame = root
    ? root.getBoundingClientRect()
    : { top: 0, left: 0, bottom: window.innerHeight, right: window.innerWidth }
  return box.bottom > frame.top + 1 && box.top < frame.bottom - 1 && box.right > frame.left + 1 && box.left < frame.right - 1
}

export default function SeenNotice({ active = true, noticeId, onSeen, children }) {
  const ref = useRef(null)
  const reported = useRef(false)
  const onSeenRef = useRef(onSeen)
  onSeenRef.current = onSeen

  useEffect(() => {
    reported.current = false
  }, [noticeId])

  useEffect(() => {
    const node = ref.current
    if (!active || !node || !noticeId) return undefined
    let stopped = false
    const root = scrollParent(node)

    function report() {
      if (stopped || reported.current || !inView(node, root)) return
      reported.current = true
      onSeenRef.current?.(noticeId)
    }

    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) report()
    }, { root, threshold: 0 })
    observer.observe(node)
    const frame = requestAnimationFrame(report)
    root?.addEventListener('scroll', report, { passive: true })
    window.addEventListener('resize', report)
    return () => {
      stopped = true
      cancelAnimationFrame(frame)
      observer.disconnect()
      root?.removeEventListener('scroll', report)
      window.removeEventListener('resize', report)
    }
  }, [active, noticeId])

  if (isValidElement(children) && typeof children.type === 'string') return cloneElement(children, { ref })
  return <div ref={ref}>{children}</div>
}
