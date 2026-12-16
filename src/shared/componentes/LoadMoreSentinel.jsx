import { useEffect, useRef } from 'react'
import LoadingState from './LoadingState.jsx'

function scrollParent(node, axis) {
  const prop = axis === 'x' ? 'overflowX' : 'overflowY'
  let current = node.parentElement
  while (current && current !== document.body) {
    const value = getComputedStyle(current)[prop]
    if (value === 'auto' || value === 'scroll' || value === 'overlay') return current
    current = current.parentElement
  }
  return null
}

function isNearEnd(node, root, axis) {
  const rect = node.getBoundingClientRect()
  if (rect.width === 0 && rect.height === 0) return false
  const margin = axis === 'x' ? 160 : 280
  const bounds = root
    ? root.getBoundingClientRect()
    : { top: 0, left: 0, right: window.innerWidth, bottom: window.innerHeight }
  const inView = rect.top < window.innerHeight + (axis === 'y' ? margin : 0)
    && rect.bottom > (axis === 'y' ? -margin : 0)
    && rect.left < window.innerWidth + (axis === 'x' ? margin : 0)
    && rect.right > (axis === 'x' ? -margin : 0)
  if (!inView) return false
  if (axis === 'x') {
    return rect.left <= bounds.right + margin && rect.right >= bounds.left && rect.bottom > bounds.top && rect.top < bounds.bottom
  }
  return rect.top <= bounds.bottom + margin && rect.bottom >= bounds.top && rect.right > bounds.left && rect.left < bounds.right
}

export default function LoadMoreSentinel({
  active,
  loading,
  onLoad,
  resetKey,
  message = 'Cargando más',
  axis = 'y',
}) {
  const ref = useRef(null)
  const onLoadRef = useRef(onLoad)
  const attemptKey = useRef(null)
  onLoadRef.current = onLoad

  useEffect(() => {
    const node = ref.current
    if (!node || !active || loading) return undefined
    const root = scrollParent(node, axis)
    let frame = 0

    const check = () => {
      if (attemptKey.current === resetKey) return
      if (!isNearEnd(node, root, axis)) {
        attemptKey.current = null
        return
      }
      attemptKey.current = resetKey
      onLoadRef.current()
    }

    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(check)
    }

    check()
    frame = requestAnimationFrame(check)
    window.addEventListener('scroll', schedule, { passive: true, capture: true })
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule, true)
      window.removeEventListener('resize', schedule)
    }
  }, [active, axis, loading, resetKey])

  if (!active) return null

  return (
    <div
      ref={ref}
      className={axis === 'x'
        ? 'flex w-16 shrink-0 items-center justify-center self-center'
        : 'flex min-h-16 items-center justify-center py-2'}
    >
      {loading ? (
        <LoadingState
          size={axis === 'x' ? 'xs' : 'sm'}
          variant="compact"
          halo
          showMessage={false}
          message={message}
          className="!py-0"
        />
      ) : null}
    </div>
  )
}
