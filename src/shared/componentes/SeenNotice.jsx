import { cloneElement, isValidElement, useEffect, useRef } from 'react'

export default function SeenNotice({ active = true, noticeId, onSeen, children }) {
  const ref = useRef(null)
  const reported = useRef(false)

  useEffect(() => {
    const node = ref.current
    if (!active || !node || reported.current || !noticeId) return undefined
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.5)
      if (!visible || reported.current) return
      reported.current = true
      onSeen(noticeId)
      observer.disconnect()
    }, { threshold: 0.5 })
    observer.observe(node)
    return () => observer.disconnect()
  }, [active, noticeId, onSeen])

  if (isValidElement(children) && typeof children.type === 'string') return cloneElement(children, { ref })
  return <div ref={ref}>{children}</div>
}
