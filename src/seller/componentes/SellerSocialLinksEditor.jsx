import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import SellerSelect from './SellerSelect.jsx'
import SocialPlatformIcon from './SocialPlatformIcon.jsx'
import { sellerFocusRing, sellerInput } from './sellerStyles.js'
import {
  SOCIAL_LINK_LIMIT,
  SOCIAL_PLATFORMS,
  createSocialLink,
} from '../utils/socialLinks.js'

const PLATFORM_OPTIONS = SOCIAL_PLATFORMS.map((platform) => ({
  ...platform,
  icon: <SocialPlatformIcon platform={platform.value} />,
}))

const ROW_SPRING = { type: 'spring', stiffness: 420, damping: 32, mass: 0.7 }

function iconButtonClass(extra = '') {
  return `grid h-10 w-10 shrink-0 place-items-center rounded-full border border-brand-green/20 bg-brand-white text-brand-green touch-manipulation active:bg-brand-yellow/15 disabled:opacity-50 ${sellerFocusRing} ${extra}`
}

export default function SellerSocialLinksEditor({ links, onChange }) {
  const reduced = useReducedMotion()

  function updateLink(id, patch) {
    onChange(links.map((link) => (link.id === id ? { ...link, ...patch } : link)))
  }

  function removeLink(id) {
    onChange(links.filter((link) => link.id !== id))
  }

  return (
    <div className="flex flex-col gap-3">
      <AnimatePresence initial={false}>
        {links.map((link, index) => {
          const platform = SOCIAL_PLATFORMS.find((item) => item.value === link.platform) ?? SOCIAL_PLATFORMS[0]
          const generic = link.platform === 'other'
          return (
            <motion.div
              key={link.id}
              layout={!reduced}
              initial={reduced ? false : { opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.96, height: 0, marginBottom: 0 }}
              transition={reduced ? { duration: 0 } : ROW_SPRING}
              className="flex flex-col gap-2 overflow-hidden"
            >
              <div className="flex items-center gap-2">
                <div className="relative min-w-0 flex-1">
                  <div className="absolute inset-y-0 left-1 z-10 flex items-center">
                    <SellerSelect
                      value={link.platform}
                      onChange={(platformId) => updateLink(link.id, { platform: platformId })}
                      options={PLATFORM_OPTIONS}
                      iconOnly
                      ariaLabel={`Tipo de la red ${index + 1}`}
                    />
                  </div>
                  <input
                    type="text"
                    value={generic ? link.label : link.value}
                    onChange={(event) => updateLink(
                      link.id,
                      generic ? { label: event.target.value } : { value: event.target.value },
                    )}
                    placeholder={generic ? 'Nombre de la red' : platform.placeholder}
                    maxLength={generic ? 40 : 200}
                    className={`${sellerInput} pl-11`}
                    aria-label={generic ? `Nombre de la red ${index + 1}` : `Usuario o enlace de la red ${index + 1}`}
                  />
                </div>
                <motion.button
                  type="button"
                  onClick={() => removeLink(link.id)}
                  className={iconButtonClass('text-brand-carmelita')}
                  aria-label={`Quitar red ${index + 1}`}
                  title="Quitar"
                  whileTap={reduced ? undefined : { scale: 0.88 }}
                >
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M4 7h16" />
                    <path d="M9 7V5h6v2" />
                    <path d="M7 7l1 12h8l1-12" />
                  </svg>
                </motion.button>
              </div>
              <AnimatePresence initial={false}>
                {generic ? (
                  <motion.input
                    key={`${link.id}-url`}
                    type="text"
                    value={link.value}
                    onChange={(event) => updateLink(link.id, { value: event.target.value })}
                    placeholder="https://…"
                    maxLength={200}
                    className={sellerInput}
                    aria-label={`Enlace de la red ${index + 1}`}
                    initial={reduced ? false : { opacity: 0, height: 0, y: -6 }}
                    animate={{ opacity: 1, height: 'auto', y: 0 }}
                    exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0, y: -6 }}
                    transition={reduced ? { duration: 0 } : { duration: 0.2 }}
                  />
                ) : null}
              </AnimatePresence>
            </motion.div>
          )
        })}
      </AnimatePresence>

      <motion.button
        type="button"
        onClick={() => onChange([...links, createSocialLink()])}
        disabled={links.length >= SOCIAL_LINK_LIMIT}
        className={`${iconButtonClass()} mx-auto`}
        aria-label="Agregar red social"
        title="Agregar red social"
        whileTap={reduced ? undefined : { scale: 0.88, rotate: 90 }}
        animate={reduced ? undefined : { scale: 1, rotate: 0 }}
        transition={reduced ? { duration: 0 } : ROW_SPRING}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </motion.button>
    </div>
  )
}
