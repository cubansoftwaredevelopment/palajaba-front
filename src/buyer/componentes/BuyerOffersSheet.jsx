import { useEffect, useRef, useState } from 'react'

export default function BuyerOffersSheet({ hero = '58dvh', chips, children, resetKey = '' }) {
  const sheetRef = useRef(null)
  const scrollerRef = useRef(null)
  const liftRef = useRef(0)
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
      const restTop = Math.max(dockedTop + 1, heroBottom - 28)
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

    function fromChipRail(event) {
      const target = event.target
      return target instanceof Element && Boolean(target.closest('[data-chip-rail]'))
    }

    function onWheel(event) {
      if (fromChipRail(event)) return
      const mode = consume(event.deltaY)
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
      touching = true
      chipGesture = fromChipRail(event)
      lastY = event.touches[0].clientY
    }

    function onTouchMove(event) {
      if (!touching || event.touches.length !== 1 || chipGesture) return
      const y = event.touches[0].clientY
      const delta = lastY - y
      lastY = y
      const mode = consume(delta)
      if (mode === 'sheet') {
        event.preventDefault()
        return
      }
      if (!scroller.contains(event.target)) {
        scroller.scrollTop += delta
        event.preventDefault()
      }
    }

    function onTouchEnd() {
      touching = false
      chipGesture = false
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
    if (scrollerRef.current) scrollerRef.current.scrollTop = 0
  }, [resetKey])

  return (
    <div
      ref={sheetRef}
      className="absolute inset-x-0 z-20 flex flex-col overflow-hidden rounded-t-[28px] bg-brand-white shadow-[0_-8px_24px_rgba(123,76,56,0.08)]"
      style={{ top: `calc(${hero} - 1.75rem)`, bottom: 'var(--buyer-nav-space)' }}
    >
      {chips ? <div className="shrink-0">{chips}</div> : null}
      <div
        ref={scrollerRef}
        data-offers-scroller
        className={`min-h-0 min-w-0 flex-1 overflow-x-clip overscroll-y-contain [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${docked ? 'overflow-y-auto' : 'overflow-y-hidden'}`}
      >
        {children}
      </div>
    </div>
  )
}
