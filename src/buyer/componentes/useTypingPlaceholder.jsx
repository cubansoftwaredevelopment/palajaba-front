import { useEffect, useState } from 'react'

const TYPE_MS = 58
const ERASE_MS = 32
const HOLD_MS = 1400
const GAP_MS = 320

function prefersReducedMotion() {
  return typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function typingStep(state, phrases, setText) {
  const phrase = phrases[state.phraseIndex] || ''
  if (!state.erasing) {
    state.count += 1
    setText(phrase.slice(0, state.count))
    if (state.count >= phrase.length) {
      state.erasing = true
      state.timer = window.setTimeout(state.step, HOLD_MS)
      return
    }
    state.timer = window.setTimeout(state.step, TYPE_MS)
    return
  }
  state.count -= 1
  setText(phrase.slice(0, Math.max(0, state.count)))
  if (state.count <= 0) {
    state.erasing = false
    state.phraseIndex = (state.phraseIndex + 1) % phrases.length
    state.timer = window.setTimeout(state.step, GAP_MS)
    return
  }
  state.timer = window.setTimeout(state.step, ERASE_MS)
}

function startTypingPlaceholder(phrases, setText) {
  const state = { phraseIndex: 0, count: 0, erasing: false, timer: 0, step: null }
  state.step = () => typingStep(state, phrases, setText)
  state.timer = window.setTimeout(state.step, 360)
  return () => window.clearTimeout(state.timer)
}

export function useTypingPlaceholder(phrases) {
  const [text, setText] = useState('')

  useEffect(() => {
    if (prefersReducedMotion()) {
      setText(phrases[0] || '')
      return undefined
    }
    return startTypingPlaceholder(phrases, setText)
  }, [phrases])

  return text
}

export function SearchHint({ text, className }) {
  return (
    <span
      className={`pointer-events-none absolute flex items-center overflow-hidden text-sm text-brand-carmelita/45 ${className}`}
      aria-hidden="true"
    >
      <span className="truncate">{text}</span>
      <span className="ml-px inline-block h-4 w-px shrink-0 bg-brand-carmelita/40 motion-safe:animate-pulse" />
    </span>
  )
}
