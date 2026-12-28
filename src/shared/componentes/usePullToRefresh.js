import { useEffect, useRef, useState } from 'react'

const PULL_DISTANCE = 70
let pullToRefreshPaused = false

export function pausePullToRefresh() {
  pullToRefreshPaused = true
}

export function resumePullToRefresh() {
  pullToRefreshPaused = false
}

function pullTouchStart(event, start) {
  if (pullToRefreshPaused) {
    start.current = null
    return
  }
  const el = event.currentTarget
  if (!el || el.scrollTop > 0) {
    start.current = null
    return
  }
  const touch = event.touches[0]
  start.current = { x: touch.clientX, y: touch.clientY, dx: 0, dy: 0 }
}

function pullTouchMove(event, start) {
  if (pullToRefreshPaused) {
    start.current = null
    return
  }
  const gesture = start.current
  if (!gesture) return
  const touch = event.touches[0]
  gesture.dx = touch.clientX - gesture.x
  gesture.dy = touch.clientY - gesture.y
  if (Math.abs(gesture.dx) > Math.abs(gesture.dy)) start.current = null
}

function pullTouchEnd(start, onRefreshRef, setStatus) {
  const gesture = start.current
  start.current = null
  if (pullToRefreshPaused || !gesture || gesture.dy < PULL_DISTANCE) return
  const run = onRefreshRef.current
  if (!run) return
  setStatus('Actualizando…')
  Promise.resolve(run()).finally(() => setStatus(''))
}

export function usePullToRefresh(onRefresh) {
  const start = useRef(null)
  const onRefreshRef = useRef(onRefresh)
  useEffect(() => {
    onRefreshRef.current = onRefresh
  }, [onRefresh])
  const [status, setStatus] = useState('')

  const handlers = {
    onTouchStart(event) {
      pullTouchStart(event, start)
    },
    onTouchMove(event) {
      pullTouchMove(event, start)
    },
    onTouchEnd() {
      pullTouchEnd(start, onRefreshRef, setStatus)
    },
    onTouchCancel() {
      start.current = null
    },
  }

  return { handlers, status }
}
