const SHEET_CORNER = 28

function sheetMetrics(stage) {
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

function applySheetLift({ stage, sheet, liftRef, setDocked }, lift) {
  const { restTop, travel } = sheetMetrics(stage)
  const clamped = Math.min(1, Math.max(0, lift))
  liftRef.current = clamped
  sheet.dataset.offersLift = String(clamped)
  sheet.style.top = `${restTop - travel * clamped}px`
  const banner = stage.querySelector('[data-offers-banner]')
  if (banner) {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    banner.style.filter = !reduced && clamped > 0.001 ? `blur(${(clamped * 16).toFixed(2)}px)` : ''
  }
  const nextDocked = clamped >= 0.995
  setDocked((current) => (current === nextDocked ? current : nextDocked))
}

function consumeSheetDelta(ctx, deltaY) {
  if (!deltaY) return 'inner'
  if (deltaY > 0 && ctx.liftRef.current < 1) {
    applySheetLift(ctx, ctx.liftRef.current + deltaY / sheetMetrics(ctx.stage).travel)
    return 'sheet'
  }
  if (deltaY < 0 && ctx.scroller.scrollTop <= 0 && ctx.liftRef.current > 0) {
    applySheetLift(ctx, ctx.liftRef.current + deltaY / sheetMetrics(ctx.stage).travel)
    return 'sheet'
  }
  return 'inner'
}

function stopCoast(motion) {
  if (motion.coastFrame) cancelAnimationFrame(motion.coastFrame)
  motion.coastFrame = 0
  window.clearTimeout(motion.coastTimer)
  motion.coastTimer = 0
}

function sampleVelocity(motion, deltaPx) {
  const now = performance.now()
  const dt = Math.max(8, motion.lastSample ? now - motion.lastSample : 16)
  motion.lastSample = now
  const instant = deltaPx / dt
  motion.velocity = Math.max(-2.4, Math.min(2.4, motion.velocity * 0.35 + instant * 0.65))
}

function flingSheet(ctx, motion, initial) {
  if (motion.reducedMotion.matches) return
  let speed = Math.max(-2.4, Math.min(2.4, initial))
  let last = performance.now()
  function frame(now) {
    const dt = Math.min(34, now - last)
    last = now
    speed = stepFling(ctx, speed, dt)
    if (Math.abs(speed) < 0.04) return
    motion.coastFrame = window.requestAnimationFrame(frame)
  }
  motion.coastFrame = window.requestAnimationFrame(frame)
}

function stepFling(ctx, speed, dt) {
  const { travel } = sheetMetrics(ctx.stage)
  const delta = speed * dt
  if (delta > 0 && ctx.liftRef.current < 1) {
    const room = (1 - ctx.liftRef.current) * travel
    if (delta < room) applySheetLift(ctx, ctx.liftRef.current + delta / travel)
    else {
      applySheetLift(ctx, 1)
      ctx.scroller.scrollTop += delta - room
    }
  } else if (delta < 0 && ctx.scroller.scrollTop <= 0 && ctx.liftRef.current > 0) {
    const room = ctx.liftRef.current * travel
    if (-delta < room) applySheetLift(ctx, ctx.liftRef.current + delta / travel)
    else applySheetLift(ctx, 0)
  } else if (delta > 0 && ctx.liftRef.current >= 1) {
    ctx.scroller.scrollTop += delta
  } else {
    speed = 0
  }
  return speed * Math.pow(0.92, dt / 16)
}

function releaseSheet(ctx, motion) {
  if (!motion.sheetGesture || motion.reducedMotion.matches || Math.abs(motion.velocity) < 0.12) return
  const speed = motion.velocity
  motion.velocity = 0
  flingSheet(ctx, motion, speed)
}

function fromChipRail(event) {
  const target = event.target
  return target instanceof Element && Boolean(target.closest('[data-chip-rail]'))
}

function onSheetWheel(ctx, motion, event) {
  if (fromChipRail(event)) return
  stopCoast(motion)
  ctx.cancelScrollRef.current?.()
  const mode = consumeSheetDelta(ctx, event.deltaY)
  if (mode === 'sheet') {
    motion.sheetGesture = true
    sampleVelocity(motion, event.deltaY)
    window.clearTimeout(motion.coastTimer)
    motion.coastTimer = window.setTimeout(() => releaseSheet(ctx, motion), 70)
  } else {
    motion.sheetGesture = false
    motion.velocity = 0
  }
  if (mode === 'sheet' || !ctx.scroller.contains(event.target)) {
    if (mode === 'inner' && ctx.liftRef.current >= 1) ctx.scroller.scrollTop += event.deltaY
    event.preventDefault()
  }
}

function onSheetTouchStart(ctx, motion, event) {
  if (event.touches.length !== 1) return
  stopCoast(motion)
  ctx.cancelScrollRef.current?.()
  motion.touching = true
  motion.chipGesture = fromChipRail(event)
  motion.sheetGesture = false
  motion.velocity = 0
  motion.lastSample = performance.now()
  motion.lastY = event.touches[0].clientY
}

function onSheetTouchMove(ctx, motion, event) {
  if (!motion.touching || event.touches.length !== 1 || motion.chipGesture) return
  const y = event.touches[0].clientY
  const delta = motion.lastY - y
  motion.lastY = y
  const mode = consumeSheetDelta(ctx, delta)
  if (mode === 'sheet') {
    motion.sheetGesture = true
    sampleVelocity(motion, delta)
    event.preventDefault()
    return
  }
  motion.sheetGesture = false
  motion.velocity = 0
  if (!ctx.scroller.contains(event.target)) {
    ctx.scroller.scrollTop += delta
    event.preventDefault()
  }
}

function onSheetTouchEnd(ctx, motion) {
  const shouldRelease = motion.touching && !motion.chipGesture
  motion.touching = false
  motion.chipGesture = false
  if (shouldRelease) releaseSheet(ctx, motion)
}

export function bindOffersSheet({ sheet, scroller, stage, liftRef, cancelScrollRef, setDocked }) {
  const ctx = { sheet, scroller, stage, liftRef, cancelScrollRef, setDocked }
  const motion = {
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)'),
    velocity: 0,
    coastFrame: 0,
    coastTimer: 0,
    lastSample: 0,
    sheetGesture: false,
    lastY: 0,
    touching: false,
    chipGesture: false,
  }
  const onWheel = (event) => onSheetWheel(ctx, motion, event)
  const onTouchStart = (event) => onSheetTouchStart(ctx, motion, event)
  const onTouchMove = (event) => onSheetTouchMove(ctx, motion, event)
  const onTouchEnd = () => onSheetTouchEnd(ctx, motion)
  applySheetLift(ctx, liftRef.current)
  stage.addEventListener('wheel', onWheel, { passive: false })
  stage.addEventListener('touchstart', onTouchStart, { passive: true })
  stage.addEventListener('touchmove', onTouchMove, { passive: false })
  stage.addEventListener('touchend', onTouchEnd)
  stage.addEventListener('touchcancel', onTouchEnd)
  const onResize = () => applySheetLift(ctx, liftRef.current)
  window.addEventListener('resize', onResize)
  return () => {
    stopCoast(motion)
    const banner = stage.querySelector('[data-offers-banner]')
    if (banner) banner.style.filter = ''
    stage.removeEventListener('wheel', onWheel)
    stage.removeEventListener('touchstart', onTouchStart)
    stage.removeEventListener('touchmove', onTouchMove)
    stage.removeEventListener('touchend', onTouchEnd)
    stage.removeEventListener('touchcancel', onTouchEnd)
    window.removeEventListener('resize', onResize)
  }
}

export function resetOffersScroller(node, cancelScrollRef) {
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
}
