import { useEffect, useState } from 'react'
import { version as webVersion } from '../../../package.json'
import Logo from '../../shared/componentes/Logo.jsx'
import SlideOffcanvas from '../../shared/componentes/SlideOffcanvas.jsx'
import { prefersReducedMotion } from '../../shared/componentes/usePaneScroller.js'
import { getNativeAppVersion } from '../utils/releases.js'

export default function AboutAppOffcanvas({ open, onClose }) {
  const [present, setPresent] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [version, setVersion] = useState('')

  useEffect(() => {
    if (open) {
      setPresent(true)
      setLeaving(false)
      return
    }
    if (!present) return
    if (prefersReducedMotion()) {
      setPresent(false)
      setLeaving(false)
      return
    }
    setLeaving(true)
  }, [open, present])

  useEffect(() => {
    if (!present) return undefined
    let active = true
    getNativeAppVersion().then((value) => {
      if (active) setVersion(String(value || webVersion || '').trim())
    })
    return () => {
      active = false
    }
  }, [present])

  if (!present) return null

  return (
    <SlideOffcanvas
      title="Acerca de"
      onBack={onClose}
      leaving={leaving}
      onExited={() => {
        if (open) return
        setPresent(false)
        setLeaving(false)
      }}
      contentClassName="mx-auto flex min-h-full w-full max-w-lg flex-col items-center justify-center px-5 py-10 text-center"
    >
      <Logo className="h-28 w-28" priority />
      <p className="mt-6 text-xs font-semibold uppercase tracking-[0.08em] text-brand-carmelita/70">Versión</p>
      <p className="mt-1 font-display text-3xl font-bold tabular-nums text-brand-green">{version || '…'}</p>
    </SlideOffcanvas>
  )
}
