import { useEffect, useRef, useState } from 'react'

const SHEET_CORNER = 28

export default function BuyerOffersSheet({ hero = '55dvh', chips, children, resetKey = '' }) {
  const sheetRef = useRef(null)
  const scrollerRef = useRef(null)
  const liftRef = useRef(0)
  const cancelScrollRef = useRef(null)
  const [docked, setDocked] = useState(false)

  useEffect(() => {
    const sheet = sheetRef.current
    const scroller = scrollerRef.current
    const stage = sheet?.parentElement
    if (!sheet || !scroller || !stage) return undefined

    function metrics() {
      const stageTop = stage.getBoundingClientRect().top
      const search = document.querySelector('[data-buyer-search]')
      const searchBottom = search ? search.getBoundingClientRect().bottom : stageTop + 72
      const dockedTop = Math.max(0, searchBottom + 20 - stageTop)
      const heroNode = stage.querySelector('[data-offers-hero]')
      const heroBottom = heroNode
        ? heroNode.getBoundingClientRect().bottom - stageTop
        : stage.clientHeight * 0.55
      const restTop = Math.max(dockedTop + 1, heroBottom - SHEET_CORNER)
      return { restTop, travel: Math.max(1, restTop - dockedTop) }
    }

    function apply(lift) {
      const { restTop, travel } = metrics()
      const clamped = Math.min(1, Math.max(0, lift))
      liftRef.current = clamped
      sheet.style.top = `${restTop - travel * clamped}px`
      const banner = stage.querySelector('[data-offers-banner]')
      if (banner) {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        banner.style.filter = !reduced && clamped > 0.001 ? `blur(${(clamped * 16).toFixed(2)}px)` : ''
      }
      const nextDocked = clamped >= 0.995
      setDocked((current) => (current === nextDocked ? current : nextDocked))
    }

    function consume(deltaY) {
      if (!deltaY) return 'inner'
      if (deltaY > 0 && liftRef.current < 1) {
        const { travel } = metrics()
        apply(liftRef.current + deltaY / travel)
        return 'sheet'
      }
      if (deltaY < 0 && scroller.scrollTop <= 0 && liftRef.current > 0) {
        const { travel } = metrics()
        apply(liftRef.current + deltaY / travel)
        return 'sheet'
      }
      return 'inner'
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let velocity = 0
    let coastFrame = 0
    let coastTimer = 0
    let lastSample = 0
    let sheetGesture = false

    function stopCoast() {
      if (coastFrame) cancelAnimationFrame(coastFrame)
      coastFrame = 0
      window.clearTimeout(coastTimer)
      coastTimer = 0
    }

    function sampleVelocity(deltaPx) {
      const now = performance.now()
      const dt = Math.max(8, lastSample ? now - lastSample : 16)
      lastSample = now
      const instant = deltaPx / dt
      velocity = Math.max(-2.4, Math.min(2.4, velocity * 0.35 + instant * 0.65))
    }

    function fling(initial) {
      if (reducedMotion.matches) return
      let speed = Math.max(-2.4, Math.min(2.4, initial))
      let last = performance.now()
      function frame(now) {
        const dt = Math.min(34, now - last)
        last = now
        const { travel } = metrics()
        const delta = speed * dt
        if (delta > 0 && liftRef.current < 1) {
          const room = (1 - liftRef.current) * travel
          if (delta < room) apply(liftRef.current + delta / travel)
          else {
            apply(1)
            scroller.scrollTop += delta - room
          }
        } else if (delta < 0 && scroller.scrollTop <= 0 && liftRef.current > 0) {
          const room = liftRef.current * travel
          if (-delta < room) apply(liftRef.current + delta / travel)
          else apply(0)
        } else if (delta > 0 && liftRef.current >= 1) {
          scroller.scrollTop += delta
        } else {
          speed = 0
        }
        speed *= Math.pow(0.92, dt / 16)
        if (Math.abs(speed) < 0.04) return
        coastFrame = window.requestAnimationFrame(frame)
      }
      coastFrame = window.requestAnimationFrame(frame)
    }

    function releaseSheet() {
      if (!sheetGesture || reducedMotion.matches || Math.abs(velocity) < 0.12) return
      const speed = velocity
      velocity = 0
      fling(speed)
    }

    function fromChipRail(event) {
      const target = event.target
      return target instanceof Element && Boolean(target.closest('[data-chip-rail]'))
    }

    function onWheel(event) {
      if (fromChipRail(event)) return
      stopCoast()
      cancelScrollRef.current?.()
      const mode = consume(event.deltaY)
      if (mode === 'sheet') {
        sheetGesture = true
        sampleVelocity(event.deltaY)
        window.clearTimeout(coastTimer)
        coastTimer = window.setTimeout(releaseSheet, 70)
      } else {
        sheetGesture = false
        velocity = 0
      }
      if (mode === 'sheet' || !scroller.contains(event.target)) {
        if (mode === 'inner' && liftRef.current >= 1) scroller.scrollTop += event.deltaY
        event.preventDefault()
      }
    }

    let lastY = 0
    let touching = false
    let chipGesture = false

    function onTouchStart(event) {
      if (event.touches.length !== 1) return
      stopCoast()
      cancelScrollRef.current?.()
      touching = true
      chipGesture = fromChipRail(event)
      sheetGesture = false
      velocity = 0
      lastSample = performance.now()
      lastY = event.touches[0].clientY
    }

    function onTouchMove(event) {
      if (!touching || event.touches.length !== 1 || chipGesture) return
      const y = event.touches[0].clientY
      const delta = lastY - y
      lastY = y
      const mode = consume(delta)
      if (mode === 'sheet') {
        sheetGesture = true
        sampleVelocity(delta)
        event.preventDefault()
        return
      }
      sheetGesture = false
      velocity = 0
      if (!scroller.contains(event.target)) {
        scroller.scrollTop += delta
        event.preventDefault()
      }
    }

    function onTouchEnd() {
      const shouldRelease = touching && !chipGesture
      touching = false
      chipGesture = false
      if (shouldRelease) releaseSheet()
    }

    apply(liftRef.current)
    stage.addEventListener('wheel', onWheel, { passive: false })
    stage.addEventListener('touchstart', onTouchStart, { passive: true })
    stage.addEventListener('touchmove', onTouchMove, { passive: false })
    stage.addEventListener('touchend', onTouchEnd)
    stage.addEventListener('touchcancel', onTouchEnd)
    const onResize = () => apply(liftRef.current)
    window.addEventListener('resize', onResize)
    return () => {
      stopCoast()
      const banner = stage.querySelector('[data-offers-banner]')
      if (banner) banner.style.filter = ''
      stage.removeEventListener('wheel', onWheel)
      stage.removeEventListener('touchstart', onTouchStart)
      stage.removeEventListener('touchmove', onTouchMove)
      stage.removeEventListener('touchend', onTouchEnd)
      stage.removeEventListener('touchcancel', onTouchEnd)
      window.removeEventListener('resize', onResize)
    }
  }, [])

  useEffect(() => {
    const node = scrollerRef.current
    if (!node) return undefined
    const start = node.scrollTop
    if (start <= 1) return undefined
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      node.scrollTop = 0
      return undefined
    }
    const duration = Math.min(560, 220 + start * 0.28)
    const started = performance.now()
    let frame = 0
    function step(now) {
      const progress = Math.min(1, (now - started) / duration)
      const eased = 1 - (1 - progress) ** 3
      node.scrollTop = start * (1 - eased)
      if (progress < 1) frame = window.requestAnimationFrame(step)
    }
    frame = window.requestAnimationFrame(step)
    function cancel() {
      window.cancelAnimationFrame(frame)
    }
    cancelScrollRef.current = cancel
    return () => {
      cancel()
      if (cancelScrollRef.current === cancel) cancelScrollRef.current = null
    }
  }, [resetKey])

  return (
    <div
      ref={sheetRef}
      className="absolute inset-x-0 z-20 flex flex-col overflow-hidden rounded-t-[28px] bg-brand-white shadow-[0_-8px_24px_rgba(123,76,56,0.08)]"
      style={{ top: `calc(${hero} - ${SHEET_CORNER}px)`, bottom: 'var(--buyer-nav-space)' }}
    >
      {chips ? (
        <div className="relative z-20 shrink-0">
          {chips}
          <div className="pointer-events-none absolute inset-x-0 top-full h-[15px] bg-gradient-to-b from-brand-white to-transparent" aria-hidden="true" />
        </div>
      ) : null}
      <div
        ref={scrollerRef}
        data-offers-scroller
        className={`flex min-h-0 min-w-0 flex-1 flex-col overflow-x-clip overscroll-y-contain [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${chips ? 'pt-[15px]' : ''} ${docked ? 'overflow-y-auto' : 'overflow-y-hidden'}`}
      >
        <div className="flex min-h-full flex-col">
          {children}
        </div>
      </div>
      <div className="pointer-events-none absolute inset-y-0 left-0 z-20 w-8 bg-gradient-to-r from-brand-white to-transparent" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-20 w-8 bg-gradient-to-l from-brand-white to-transparent" aria-hidden="true" />
    </div>
  )
}
