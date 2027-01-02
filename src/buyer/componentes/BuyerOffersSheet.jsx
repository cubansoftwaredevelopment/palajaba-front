import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { bindOffersSheet, resetOffersScroller } from '../utils/buyerOffersSheetMotion.js'

const SHEET_CORNER = 28

export default function BuyerOffersSheet({ hero = '55dvh', chips, children, resetKey = '', restoreLift = 0, restoreScrollTop = 0, feedHome = false }) {
  const sheetRef = useRef(null)
  const scrollerRef = useRef(null)
  const liftRef = useRef(restoreLift)
  const cancelScrollRef = useRef(null)
  const skipResetRef = useRef(true)
  const [docked, setDocked] = useState(restoreLift >= 0.995)

  useLayoutEffect(() => {
    const scroller = scrollerRef.current
    if (scroller && restoreScrollTop > 0) scroller.scrollTop = restoreScrollTop
  }, [restoreScrollTop])

  useEffect(() => {
    const sheet = sheetRef.current
    const scroller = scrollerRef.current
    const stage = sheet?.parentElement
    if (!sheet || !scroller || !stage) return undefined
    if (restoreScrollTop > 0) scroller.scrollTop = restoreScrollTop
    return bindOffersSheet({ sheet, scroller, stage, liftRef, cancelScrollRef, setDocked })
  }, [restoreScrollTop])

  useEffect(() => {
    if (skipResetRef.current) {
      skipResetRef.current = false
      return undefined
    }
    return resetOffersScroller(scrollerRef.current, cancelScrollRef)
  }, [resetKey])

  return (
    <div
      ref={sheetRef}
      data-offers-sheet
      data-feed-home={feedHome ? '' : undefined}
      data-offers-lift={restoreLift}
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
