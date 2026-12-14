import { motion, useReducedMotion } from 'framer-motion'
import { badgeSpring } from '../../motion/presets'
import { useOptionalBuyerJaba } from '../context/context.js'
import { buyerJabaBadge } from './buyerStyles.js'

function JabaMark({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M16 6V5a4 4 0 00-8 0v1H4a1 1 0 00-1 1v13a2 2 0 002 2h14a2 2 0 002-2V7a1 1 0 00-1-1h-4zm-6-1a2 2 0 114 0v1h-4V5z" />
    </svg>
  )
}

export default function BuyerJabaButton({ floating = false }) {
  const reduced = useReducedMotion()
  const jaba = useOptionalBuyerJaba()
  if (!jaba) return null
  const { count, open, togglePanel } = jaba

  return (
    <button
      type="button"
      onClick={togglePanel}
      className={floating
        ? 'fixed right-4 z-40 grid h-14 w-14 place-items-center rounded-full border border-brand-white/20 bg-brand-green text-brand-white shadow-[0_8px_24px_rgba(89,128,44,0.28)] touch-manipulation active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/40'
        : 'relative grid h-12 w-12 shrink-0 place-items-center rounded-full border border-brand-white/20 bg-brand-green text-brand-white shadow-md touch-manipulation active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/40'}
      style={floating ? { bottom: 'calc(var(--buyer-nav-space) + 0.75rem)' } : undefined}
      aria-label={count > 0 ? `Tu jaba, ${count} productos` : 'Abrir tu jaba'}
      aria-expanded={open}
    >
      <JabaMark className={floating ? 'h-7 w-7' : 'h-6 w-6'} />
      {count > 0 ? (
        <motion.span
          key={count}
          className={buyerJabaBadge}
          aria-hidden="true"
          initial={reduced ? false : { scale: 0.4, rotate: -16 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={reduced ? { duration: 0 } : badgeSpring}
        >
          {count > 99 ? '99+' : count}
        </motion.span>
      ) : null}
    </button>
  )
}
