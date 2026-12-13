import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import { easeMapCamera, MAP_PITCH_MAX } from './createAppMap.js'

const BEARING_MAX = 360

const CARDINALS = [
  { id: 'N', label: 'N', name: 'Norte', bearing: 0, place: 'left-1/2 top-0 -translate-x-1/2' },
  { id: 'E', label: 'E', name: 'Este', bearing: 90, place: 'right-0 top-1/2 -translate-y-1/2' },
  { id: 'S', label: 'S', name: 'Sur', bearing: 180, place: 'bottom-0 left-1/2 -translate-x-1/2' },
  { id: 'O', label: 'O', name: 'Oeste', bearing: 270, place: 'left-0 top-1/2 -translate-y-1/2' },
]

function activeCardinal(bearing) {
  const normalized = ((bearing % 360) + 360) % 360
  let best = null
  let bestDelta = 13
  for (const item of CARDINALS) {
    const delta = Math.min(Math.abs(normalized - item.bearing), 360 - Math.abs(normalized - item.bearing))
    if (delta < bestDelta) {
      best = item.id
      bestDelta = delta
    }
  }
  return best
}

function normalizeBearing(value) {
  return Math.round(((value % 360) + 360) % 360)
}

function valueFromPointer(event, max) {
  const rect = event.currentTarget.getBoundingClientRect()
  if (!rect.height) return 0
  const ratio = 1 - (event.clientY - rect.top) / rect.height
  return Math.round(Math.min(max, Math.max(0, ratio * max)))
}

function AngleSlider({ open, label, maxLabel, value, max, trackClass, fillClass, labelClass, pointer, onNudge, nudge }) {
  return (
    <div className="flex h-full w-11 flex-col items-center gap-1">
      <span className={labelClass}>{maxLabel}</span>
      <div
        role="slider"
        tabIndex={open ? 0 : -1}
        aria-label={label}
        aria-orientation="vertical"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        className="relative w-11 flex-1 touch-none"
        onKeyDown={(event) => {
          if (event.key === 'ArrowUp' || event.key === 'ArrowRight') {
            event.preventDefault()
            onNudge(nudge)
          } else if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') {
            event.preventDefault()
            onNudge(-nudge)
          }
        }}
        {...pointer}
      >
        <div className={`pointer-events-none absolute inset-y-0 left-1/2 w-3.5 -translate-x-1/2 rounded-full ${trackClass}`} />
        <div className={`pointer-events-none absolute bottom-0 left-1/2 w-3.5 -translate-x-1/2 rounded-full ${fillClass}`} style={{ height: `${(value / max) * 100}%` }} />
      </div>
      <span className={labelClass}>0</span>
    </div>
  )
}

export default function MapViewControls({
  map,
  tone = 'brand',
  compassClassName = 'left-3 top-[max(0.75rem,var(--safe-top))]',
  pitchClassName = 'bottom-[max(0.75rem,var(--safe-bottom))] left-3',
  pitchPanelClassName = 'left-0',
}) {
  const reduced = useReducedMotion()
  const draggingRef = useRef(false)
  const bearingShownRef = useRef(0)
  const compassRef = useRef(null)
  const pitchRef = useRef(null)
  const [pitchOpen, setPitchOpen] = useState(false)
  const [compassOpen, setCompassOpen] = useState(false)
  const [pitch, setPitch] = useState(0)
  const [bearing, setBearing] = useState(0)
  const admin = tone === 'admin'
  const buttonClass = admin
    ? 'grid h-11 w-11 place-items-center border border-white/15 shadow-lg backdrop-blur transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50'
    : 'grid h-11 w-11 place-items-center border border-brand-green/15 shadow-lg backdrop-blur transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/40'
  const restClass = admin ? 'bg-zinc-950/85 text-zinc-100 hover:bg-zinc-900' : 'bg-brand-white/95 text-brand-green hover:bg-white'
  const activeClass = admin ? 'bg-white text-zinc-950' : 'bg-brand-green text-white'
  const labelClass = admin ? 'text-[0.62rem] font-semibold text-white' : 'text-[0.62rem] font-semibold text-brand-green'
  const trackClass = admin ? 'bg-zinc-500' : 'bg-[#8ea56a]'
  const fillClass = admin ? 'bg-white' : 'bg-brand-green'
  const barClass = admin ? 'bg-zinc-950 text-white' : 'bg-brand-white text-brand-green'
  const motionClass = reduced ? '' : 'transition-[height,opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'

  useEffect(() => {
    if (!map) return undefined
    const sync = () => {
      if (draggingRef.current) return
      setPitch(Math.round(map.getPitch()))
      const reported = normalizeBearing(map.getBearing())
      const shown = bearingShownRef.current === BEARING_MAX && reported === 0 ? BEARING_MAX : reported
      bearingShownRef.current = shown
      setBearing(shown)
    }
    sync()
    map.on('pitch', sync)
    map.on('rotate', sync)
    return () => {
      map.off('pitch', sync)
      map.off('rotate', sync)
    }
  }, [map])

  useEffect(() => {
    if (!compassOpen && !pitchOpen) return undefined
    function onPointerDown(event) {
      const target = event.target
      if (!(target instanceof Node)) return
      if (compassOpen && !compassRef.current?.contains(target)) setCompassOpen(false)
      if (pitchOpen && !pitchRef.current?.contains(target)) setPitchOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [compassOpen, pitchOpen])

  if (!map) return null

  function applyPitch(next) {
    setPitch(next)
    map.jumpTo({ pitch: next })
  }

  function applyBearing(next) {
    bearingShownRef.current = next
    setBearing(next)
    map.jumpTo({ bearing: next % BEARING_MAX })
  }

  function bindSlider(max, apply) {
    return {
      onPointerDown(event) {
        event.stopPropagation()
        draggingRef.current = true
        event.currentTarget.setPointerCapture(event.pointerId)
        apply(valueFromPointer(event, max))
      },
      onPointerMove(event) {
        if (!draggingRef.current) return
        apply(valueFromPointer(event, max))
      },
      onPointerUp(event) {
        if (!draggingRef.current) return
        draggingRef.current = false
        apply(valueFromPointer(event, max))
      },
      onPointerCancel(event) {
        if (!draggingRef.current) return
        draggingRef.current = false
        apply(valueFromPointer(event, max))
      },
    }
  }

  function nudgePitch(delta) {
    const next = Math.round(Math.min(MAP_PITCH_MAX, Math.max(0, pitch + delta)))
    setPitch(next)
    easeMapCamera(map, { pitch: next }, reduced)
  }

  function nudgeBearing(delta) {
    const next = normalizeBearing(bearing + delta)
    bearingShownRef.current = next
    setBearing(next)
    easeMapCamera(map, { bearing: next }, reduced)
  }

  const current = activeCardinal(bearing)

  return (
    <div className="pointer-events-none absolute inset-0 z-[1000]" data-swipe-ignore>
      <div ref={compassRef} className={`pointer-events-auto absolute ${compassClassName} ${compassOpen ? 'h-[8.5rem] w-[8.5rem]' : 'h-11 w-11'} ${reduced ? '' : 'transition-[width,height,opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'}`}>
        <div className="relative h-full w-full">
          {CARDINALS.map((item) => (
            <div key={item.id} aria-hidden={compassOpen ? undefined : true} className={`absolute ${item.place}`}>
              <button
                type="button"
                aria-label={item.name}
                aria-pressed={current === item.id}
                onClick={() => easeMapCamera(map, { bearing: item.bearing }, reduced)}
                className={`${buttonClass} h-9 w-9 rounded-xl text-xs font-bold ${current === item.id ? activeClass : restClass} ${motionClass} ${compassOpen ? 'scale-100 opacity-100' : 'pointer-events-none scale-50 opacity-0'}`}
                tabIndex={compassOpen ? 0 : -1}
              >
                {item.label}
              </button>
            </div>
          ))}
          <button
            type="button"
            className={`${buttonClass} rounded-xl ${restClass} absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2`}
            aria-label="Puntos cardinales"
            aria-expanded={compassOpen}
            onClick={() => setCompassOpen((open) => !open)}
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" style={{ transform: `rotate(${-bearing}deg)` }} fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
              <circle cx="12" cy="12" r="8.5" />
              <path d="M12 4.2 14.1 12 12 10.4 9.9 12Z" fill="currentColor" stroke="none" />
            </svg>
          </button>
        </div>
      </div>

      <div ref={pitchRef} className={`pointer-events-auto absolute w-11 ${pitchClassName}`}>
        <div aria-hidden={pitchOpen ? undefined : true} className={`absolute bottom-full mb-2 overflow-hidden ${pitchPanelClassName} ${motionClass}`} style={{ height: pitchOpen ? 156 : 0, opacity: pitchOpen ? 1 : 0 }}>
          <div className={`flex h-[156px] gap-1 rounded-2xl px-1 py-1 shadow-lg ${barClass}`}>
            <AngleSlider
              open={pitchOpen}
              label="Rotación"
              maxLabel="360"
              value={bearing}
              max={BEARING_MAX}
              trackClass={trackClass}
              fillClass={fillClass}
              labelClass={labelClass}
              pointer={bindSlider(BEARING_MAX, applyBearing)}
              onNudge={nudgeBearing}
              nudge={15}
            />
            <AngleSlider
              open={pitchOpen}
              label="Inclinación"
              maxLabel="85"
              value={pitch}
              max={MAP_PITCH_MAX}
              trackClass={trackClass}
              fillClass={fillClass}
              labelClass={labelClass}
              pointer={bindSlider(MAP_PITCH_MAX, applyPitch)}
              onNudge={nudgePitch}
              nudge={5}
            />
          </div>
        </div>
        <button
          type="button"
          className={`${buttonClass} rounded-full ${restClass}`}
          aria-label="Inclinación y rotación"
          aria-expanded={pitchOpen}
          onClick={() => setPitchOpen((open) => !open)}
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        </button>
      </div>
    </div>
  )
}
