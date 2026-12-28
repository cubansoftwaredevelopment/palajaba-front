import { useEffect, useRef, useState } from 'react'
import { useDrag } from '@use-gesture/react'
import { resolveMediaUrl } from '../../shared/utils/media.js'
import PhotoLightbox from '../../shared/componentes/PhotoLightbox.jsx'

const AUTO_SLIDE_MS = 5000
const AUTO_PAUSE_MS = 20000
const SWIPE_TRAVEL = 16
const FLICK_TRAVEL = 8
const FLICK_VELOCITY = 0.22
const DRAG_GAIN = 5
const SETTLE_MS = 160

export function galleryImages(product) {
  const images = Array.isArray(product?.images) && product.images.length
    ? product.images
    : product?.image_url
      ? [{ id: 'frontal', image_url: product.image_url, is_frontal: true }]
      : []
  return [...images].sort(
    (left, right) => Number(Boolean(right.is_frontal)) - Number(Boolean(left.is_frontal)),
  )
}

function Chevron({ direction }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      {direction === 'left' ? <path d="M15 6 9 12l6 6" /> : <path d="M9 6l6 6-6 6" />}
    </svg>
  )
}

function pageStep(node, fill) {
  if (fill) return node.clientWidth
  const card = node.querySelector('[data-photo-card]')
  return (card?.getBoundingClientRect().width ?? node.clientWidth * 0.7) + 8
}

function galleryDragCommit({ mx, vx, dirX, canceled, startIndex, maxIndex, step, dragOrigin, settleTo, node, flyingRef, cancel }) {
  const sign = Math.sign(mx) || dirX
  const flicked = Math.abs(mx) >= FLICK_TRAVEL && vx >= FLICK_VELOCITY
  const commit = !canceled && sign !== 0 && (Math.abs(mx) >= SWIPE_TRAVEL || flicked)
  if (!commit) return false
  const index = Math.min(maxIndex, Math.max(0, startIndex + (sign > 0 ? -1 : 1)))
  flyingRef.current = true
  cancel()
  settleTo(node, index === startIndex ? dragOrigin : index * step)
  return true
}

function onGalleryDrag(state, refs) {
  const { first, last, tap, canceled, movement: [mx], velocity: [vx], direction: [dirX], axis, event, cancel } = state
  const node = refs.rowRef.current
  if (!refs.fill || !node || refs.images.length < 2) {
    cancel()
    return
  }
  if (first) {
    refs.flyingRef.current = false
    refs.settleToken.current += 1
    refs.programmaticRef.current = false
    refs.dragOrigin.current = node.scrollLeft
    node.style.scrollSnapType = 'none'
    if (Math.abs(mx) < SWIPE_TRAVEL) return
  }
  if (refs.flyingRef.current) return
  if (tap || axis === 'y') {
    if (last) node.style.scrollSnapType = ''
    return
  }
  if (axis !== 'x' && !last) return
  event?.stopPropagation?.()
  const step = pageStep(node, true) || node.clientWidth || 1
  const max = Math.max(0, node.scrollWidth - node.clientWidth)
  const startIndex = Math.round(refs.dragOrigin.current / step)
  const maxIndex = Math.max(0, Math.round(max / step))
  refs.swipedRef.current = Math.abs(mx) > 6
  refs.userDroveRef.current = true
  refs.resumeAtRef.current = Date.now() + AUTO_PAUSE_MS
  if (galleryDragCommit({
    mx, vx, dirX, canceled, startIndex, maxIndex, step,
    dragOrigin: refs.dragOrigin.current, settleTo: refs.settleTo, node,
    flyingRef: refs.flyingRef, cancel,
  })) return
  const shifted = refs.dragOrigin.current - mx * DRAG_GAIN
  node.scrollLeft = Math.min(max, Math.max(0, shifted))
  if (last) refs.settleTo(node, refs.dragOrigin.current)
}

export default function ProductPhotoGallery({
  product,
  imageClassName = '',
  emptyLabel = 'Sin foto',
  overlay = null,
  fill = false,
  autoplay = false,
}) {
  const images = galleryImages(product)
  const rowRef = useRef(null)
  const [canPrev, setCanPrev] = useState(false)
  const [canNext, setCanNext] = useState(false)
  const [viewerIndex, setViewerIndex] = useState(null)
  const resumeAtRef = useRef(0)
  const programmaticRef = useRef(false)
  const userDroveRef = useRef(false)
  const swipedRef = useRef(false)
  const settleToken = useRef(0)
  const dragOrigin = useRef(0)
  const flyingRef = useRef(false)
  const viewerRef = useRef(null)
  const wasOpenRef = useRef(false)
  viewerRef.current = viewerIndex
  const imageKey = images.map((image) => image.id).join('|')

  function updateEdges() {
    const node = rowRef.current
    if (!node) return
    setCanPrev(node.scrollLeft > 8)
    setCanNext(node.scrollLeft + node.clientWidth < node.scrollWidth - 8)
  }

  function pauseAutoplay() {
    if (!autoplay) return
    resumeAtRef.current = Date.now() + AUTO_PAUSE_MS
  }

  function noteUser() {
    userDroveRef.current = true
    pauseAutoplay()
  }

  function markProgrammatic() {
    const node = rowRef.current
    programmaticRef.current = true
    const clear = () => {
      programmaticRef.current = false
    }
    node?.addEventListener('scrollend', clear, { once: true })
    window.setTimeout(clear, 1200)
  }

  function settleTo(node, left) {
    const token = ++settleToken.current
    const start = node.scrollLeft
    const change = left - start
    node.style.scrollSnapType = 'none'
    if (Math.abs(change) < 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      node.scrollLeft = left
      node.style.scrollSnapType = ''
      programmaticRef.current = false
      return
    }
    programmaticRef.current = true
    const started = performance.now()
    function frame(now) {
      if (token !== settleToken.current) return
      const t = Math.min(1, (now - started) / SETTLE_MS)
      const eased = 1 - (1 - t) ** 3
      node.scrollLeft = start + change * eased
      if (t < 1) requestAnimationFrame(frame)
      else {
        programmaticRef.current = false
        node.style.scrollSnapType = ''
      }
    }
    requestAnimationFrame(frame)
  }

  useEffect(() => {
    updateEdges()
    const node = rowRef.current
    if (!node) return undefined
    function onScroll() {
      updateEdges()
      if (!programmaticRef.current && userDroveRef.current) pauseAutoplay()
    }
    node.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', updateEdges)
    return () => {
      node.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', updateEdges)
    }
  }, [imageKey, autoplay])

  useEffect(() => {
    if (viewerIndex != null) wasOpenRef.current = true
    else if (wasOpenRef.current) {
      wasOpenRef.current = false
      pauseAutoplay()
    }
  }, [viewerIndex, autoplay])

  useEffect(() => {
    if (!autoplay || images.length < 2) return undefined
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    let timer = 0
    let stopped = false
    function arm(delay) {
      window.clearTimeout(timer)
      timer = window.setTimeout(step, delay)
    }
    function step() {
      if (stopped) return
      if (viewerRef.current != null) {
        arm(500)
        return
      }
      const wait = resumeAtRef.current - Date.now()
      if (wait > 0) {
        arm(wait)
        return
      }
      const node = rowRef.current
      if (!node) return
      const atEnd = node.scrollLeft + node.clientWidth >= node.scrollWidth - 8
      markProgrammatic()
      if (atEnd) node.scrollTo({ left: 0, behavior: 'smooth' })
      else node.scrollBy({ left: pageStep(node, fill), behavior: 'smooth' })
      arm(AUTO_SLIDE_MS)
    }
    arm(AUTO_SLIDE_MS)
    return () => {
      stopped = true
      window.clearTimeout(timer)
    }
  }, [autoplay, fill, imageKey])

  useDrag((state) => {
    onGalleryDrag(state, {
      rowRef, fill, images, flyingRef, settleToken, programmaticRef, dragOrigin,
      swipedRef, userDroveRef, resumeAtRef, settleTo,
    })
  }, {
    target: rowRef,
    enabled: fill && images.length > 1,
    axis: 'lock',
    filterTaps: true,
    threshold: 1,
    axisThreshold: { touch: 4, mouse: 4 },
    swipe: { distance: 8, velocity: 0.12, duration: 700 },
    pointer: { touch: false, capture: false },
    eventOptions: { passive: false },
  })

  function onRowPointerDown(event) {
    noteUser()
    swipedRef.current = false
    const startX = event.clientX
    const startLeft = rowRef.current?.scrollLeft ?? 0
    function onMove(moveEvent) {
      const moved = Math.abs(moveEvent.clientX - startX) > 8
        || Math.abs((rowRef.current?.scrollLeft ?? 0) - startLeft) > 8
      if (moved) swipedRef.current = true
    }
    function onUp() {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  function openPhoto(index) {
    if (swipedRef.current) {
      swipedRef.current = false
      return
    }
    pauseAutoplay()
    setViewerIndex(index)
  }

  function scrollByCard(direction) {
    const node = rowRef.current
    if (!node) return
    pauseAutoplay()
    const step = pageStep(node, fill) || node.clientWidth || 1
    const max = Math.max(0, node.scrollWidth - node.clientWidth)
    const next = Math.min(max, Math.max(0, node.scrollLeft + direction * step))
    if (fill) settleTo(node, next)
    else {
      markProgrammatic()
      node.scrollBy({ left: direction * step, behavior: 'smooth' })
    }
  }

  if (images.length === 0) {
    return (
      <div className={fill ? 'relative h-full w-full' : 'relative'}>
        <div className={`flex w-full items-center justify-center bg-[#e8e9de] text-sm font-semibold text-brand-carmelita/60 ${fill ? 'h-full' : 'aspect-[4/5] rounded-2xl bg-brand-white'}`}>
          {emptyLabel}
        </div>
        {overlay ? (
          <div className="pointer-events-none absolute inset-0 z-[1]">{overlay}</div>
        ) : null}
      </div>
    )
  }

  const several = images.length > 1

  return (
    <div className={fill ? 'relative h-full w-full' : 'relative'}>
      <div
        ref={rowRef}
        data-photo-row={several ? '' : undefined}
        onPointerDown={onRowPointerDown}
        onWheel={noteUser}
        className={`flex [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${fill ? 'h-full w-full' : 'gap-2'} ${several ? `snap-x snap-mandatory overflow-x-auto overscroll-x-contain ${fill ? 'touch-none' : ''}` : 'justify-center'}`}
      >
        {images.map((image, index) => {
          const src = resolveMediaUrl(image.image_url, { width: 800 })
          return (
            <div
              key={image.id}
              data-photo-card
              onClick={() => openPhoto(index)}
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget) return
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  setViewerIndex(index)
                }
              }}
              role="button"
              tabIndex={0}
              className={`relative shrink-0 snap-start overflow-hidden ${fill ? `h-full w-full ${several ? 'touch-none' : 'touch-manipulation'}` : `touch-manipulation rounded-2xl bg-brand-white shadow-[0_8px_28px_rgba(89,128,44,0.12)] ring-1 ring-brand-green/10 ${several ? 'aspect-[4/5] w-[68%]' : 'aspect-[4/5] w-full max-w-[11rem]'}`}`}
              aria-label={image.is_frontal ? 'Ampliar foto frontal' : 'Ampliar foto'}
            >
              {src ? (
                <img src={src} alt="" onLoad={updateEdges} className={`h-full w-full object-cover object-center ${fill && several ? 'pointer-events-none' : ''} ${imageClassName}`} />
              ) : (
                <span className="flex h-full items-center justify-center text-sm font-semibold text-brand-carmelita/60">
                  {emptyLabel}
                </span>
              )}
              {index === 0 && overlay ? (
                <div className="pointer-events-none absolute inset-0 z-[1]">{overlay}</div>
              ) : null}
            </div>
          )
        })}
      </div>

      {several ? (
        <>
          <button
            type="button"
            onClick={() => scrollByCard(-1)}
            disabled={!canPrev}
            className="absolute left-3 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-brand-white/95 text-brand-green shadow touch-manipulation disabled:opacity-35"
            aria-label="Desplazar a la foto anterior"
          >
            <Chevron direction="left" />
          </button>
          <button
            type="button"
            onClick={() => scrollByCard(1)}
            disabled={!canNext}
            className="absolute right-3 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-brand-white/95 text-brand-green shadow touch-manipulation disabled:opacity-35"
            aria-label="Desplazar a la foto siguiente"
          >
            <Chevron direction="right" />
          </button>
        </>
      ) : null}

      {viewerIndex != null ? (
        <PhotoLightbox
          images={images}
          index={viewerIndex}
          onIndex={setViewerIndex}
          onClose={() => setViewerIndex(null)}
          label="Foto del producto"
          imageClassName={imageClassName}
        />
      ) : null}
    </div>
  )
}
