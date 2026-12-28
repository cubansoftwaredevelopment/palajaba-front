import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useReducedMotion } from 'framer-motion'
import { isCustomerAuthenticated } from '../../customer/utils/customerAuth.js'
import { isSellerAuthenticated } from '../../seller/utils/sellerAuth.js'
import { markPitchSeen } from '../../onboarding/utils/welcomeOnboarding.js'

const COVER_LOGO = '/app-logo.PNG'
const PITCH_ACTION = 'pitch-action pointer-events-auto relative flex min-h-11 w-full overflow-hidden rounded-full shadow-[0_6px_20px_rgba(89,128,44,0.3)]'
const PITCH_BACK = 'absolute inset-y-0 left-0 z-10 flex w-1/5 items-center justify-center bg-brand-white text-brand-green touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-green/30'
const PITCH_NEXT = 'flex min-h-11 min-w-0 flex-1 items-center justify-center bg-brand-green px-3 text-center text-sm font-semibold leading-tight text-brand-white touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/40'

const BEATS = [
  'Pa\' la jaba, mi socio',
  'Catálogo',
  'Gestores',
  'Envíos',
  'Pagos',
  'Tu tienda',
]

function PitchBrand() {
  return <span className="font-script text-[1.45em] leading-none text-brand-carmelita">Pa' La Jaba</span>
}

function PitchQvaPay() {
  return <span className="font-semibold text-[#6d28d9]">QvaPay</span>
}

const FEATURES = [
  {
    src: '/images/pitch/catalogo.webp',
    phrase: (
      <>
        Con <PitchBrand /> dejas de enviar las mismas fotos todos los días
      </>
    ),
  },
  {
    src: '/images/pitch/gestores.webp',
    phrase: (
      <>
        Ten <PitchStrong> gestores </PitchStrong> que venden por ti y siempre con el catálogo al día
      </>
    ),
  },
  {
    src: '/images/pitch/envios.webp',
    phrase: (
      <>
        Tu cliente ve en vivo por dónde va tu <PitchStrong>mensajero</PitchStrong>.
      </>
    ),
  },
  {
    src: '/images/pitch/pagos.webp',
    phrase: (
      <>
        Puedes hacer <PitchStrong>pagos electrónicos</PitchStrong> por <PitchQvaPay /> más rápidos y antiestafas
      </>
    ),
  },
  {
    src: '/images/pitch/closing_pitch.webp',
    phrase: (
      <>
        <PitchBrand /> es como tener tu sitio web, pero más barato y <PitchStrong>sin complicaciones. </PitchStrong>
      </>
    ),
  },
]

function PitchStrong({ children }) {
  return <strong className="font-bold text-brand-green">{children}</strong>
}

function PitchMark({ children }) {
  return <strong className="font-bold text-brand-green">{children}</strong>
}

function CoverLogo() {
  return (
    <img
      src={COVER_LOGO}
      alt="Pa' La Jaba"
      className="h-72 max-h-[38vh] w-auto object-contain"
    />
  )
}

function Cover() {
  return (
    <section className="flex h-full w-full shrink-0 snap-start snap-always flex-col items-center justify-center bg-brand-white px-6 pb-[calc(var(--buyer-nav-space)+6.5rem)] pt-[max(1rem,var(--safe-top))] text-center">
      <CoverLogo />
      <h1 className="font-script text-[clamp(3.4rem,8vw,6.5rem)] leading-none text-brand-carmelita">Pa&apos; la jaba, mi socio</h1>
      <p className="mt-4 max-w-md text-base leading-relaxed text-brand-carmelita sm:text-xl">El que quiere <PitchStrong>vender</PitchStrong> vende y el que quiere <PitchMark>comprar</PitchMark> resuelve.</p>
    </section>
  )
}

function placeFeatureSlide(section, img, phraseEl, stage) {
  const pills = document.querySelector('[aria-label="Diapositivas"]')
  if (!pills) return
  const sectionBox = section.getBoundingClientRect()
  const phraseHeight = phraseEl.getBoundingClientRect().height
  const phraseCenter = window.innerHeight * 0.2
  phraseEl.style.top = `${phraseCenter - sectionBox.top - phraseHeight / 2}px`
  const phraseBox = phraseEl.getBoundingClientRect()
  const pillBox = pills.getBoundingClientRect()
  stage.style.top = `${phraseBox.bottom - sectionBox.top}px`
  stage.style.bottom = `${sectionBox.bottom - pillBox.top}px`
}

function bindFeatureSlideLayout(section, img, phraseEl, stage) {
  const place = () => placeFeatureSlide(section, img, phraseEl, stage)
  place()
  const frame = window.requestAnimationFrame(place)
  const later = window.setTimeout(place, 80)
  document.fonts?.ready.then(place)
  const observer = new ResizeObserver(place)
  observer.observe(section)
  observer.observe(img)
  observer.observe(phraseEl)
  observer.observe(stage)
  const pills = document.querySelector('[aria-label="Diapositivas"]')
  if (pills) observer.observe(pills)
  const scroller = section.parentElement
  window.addEventListener('resize', place)
  scroller?.addEventListener('scroll', place, { passive: true })
  img.addEventListener('load', place)
  return () => {
    window.cancelAnimationFrame(frame)
    window.clearTimeout(later)
    observer.disconnect()
    window.removeEventListener('resize', place)
    scroller?.removeEventListener('scroll', place)
    img.removeEventListener('load', place)
  }
}

function FeatureSlide({ src, phrase, pillsVisible, active }) {
  const sectionRef = useRef(null)
  const imgRef = useRef(null)
  const phraseRef = useRef(null)
  const stageRef = useRef(null)

  useLayoutEffect(() => {
    const section = sectionRef.current
    const img = imgRef.current
    const phraseEl = phraseRef.current
    const stage = stageRef.current
    if (!section || !img || !phraseEl || !stage) return undefined
    return bindFeatureSlideLayout(section, img, phraseEl, stage)
  }, [src, phrase, pillsVisible, active])

  return (
    <section
      ref={sectionRef}
      className="relative flex h-full w-full shrink-0 snap-start snap-always flex-col items-center bg-brand-white px-5 text-center"
    >
      <p
        ref={phraseRef}
        className="absolute inset-x-5 z-10 mx-auto max-w-md text-lg leading-relaxed text-black sm:text-xl"
      >
        {phrase}
      </p>
      <div
        ref={stageRef}
        className="absolute inset-x-5 flex items-center justify-center"
      >
        <img
          ref={imgRef}
          src={src}
          alt=""
          className="mx-auto max-h-full w-full max-w-sm object-contain"
        />
      </div>
    </section>
  )
}

function Pitch() {
  const reduced = useReducedMotion()
  const navigate = useNavigate()
  const location = useLocation()
  const scrollerRef = useRef(null)
  const tipRef = useRef(null)
  const [index, setIndex] = useState(0)
  const slideCount = BEATS.length
  const last = index >= slideCount - 1

  useEffect(() => {
    markPitchSeen()
  }, [])

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('pitch-cover', index === 0)
    return () => root.classList.remove('pitch-cover')
  }, [index])

  function syncIndex(element) {
    const width = element.clientWidth || 1
    setIndex(Math.round(element.scrollLeft / width))
  }

  function goTo(dot) {
    const scroller = scrollerRef.current
    if (!scroller) return
    scroller.scrollTo({ left: scroller.clientWidth * dot, behavior: reduced ? 'auto' : 'smooth' })
  }

  function goNext() {
    goTo(Math.min(index + 1, slideCount - 1))
  }

  function goBack() {
    if (index > 0) {
      goTo(index - 1)
      return
    }
    if (location.key !== 'default') navigate(-1)
    else navigate('/marketplace')
  }

  useLayoutEffect(() => {
    const tip = tipRef.current
    const place = () => {
      if (!tip) return
      tip.style.transform = ''
      const box = tip.getBoundingClientRect()
      const pad = 16
      let shift = 0
      if (box.left < pad) shift = pad - box.left
      else if (box.right > window.innerWidth - pad) shift = window.innerWidth - pad - box.right
      tip.style.transform = `translateX(${shift}px)`
    }
    place()
    window.addEventListener('resize', place)
    const observer = tip ? new ResizeObserver(place) : null
    if (tip) observer?.observe(tip)
    return () => {
      window.removeEventListener('resize', place)
      observer?.disconnect()
    }
  }, [index])

  return (
    <div className="relative h-full overflow-hidden bg-brand-white">
      <div
        ref={scrollerRef}
        onScroll={(event) => syncIndex(event.currentTarget)}
        className="flex h-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <Cover />
        {FEATURES.map((feature, featureIndex) => (
          <FeatureSlide
            key={feature.src}
            src={feature.src}
            phrase={feature.phrase}
            pillsVisible={index !== 0}
            active={index === featureIndex + 1}
          />
        ))}
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-[calc(var(--buyer-nav-space)+1.25rem)] z-20 px-5">
        {index === 0 ? null : (
        <div className="mb-2.5 flex items-center justify-center gap-0.5" aria-label="Diapositivas">
          {BEATS.map((line, dot) => {
            const active = dot === index
            return (
              <button
                key={line}
                type="button"
                onClick={() => goTo(dot)}
                aria-current={active ? 'true' : undefined}
                aria-label={line}
                className={`pointer-events-auto relative grid h-7 place-items-center touch-manipulation transition-[width] duration-300 ${active ? 'w-6' : 'w-3'}`}
              >
                {active ? (
                  <span className="pointer-events-none absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2">
                    <span
                      ref={tipRef}
                      data-pitch-dots-label
                      aria-hidden="true"
                      className="block whitespace-nowrap rounded-lg border border-brand-carmelita/10 bg-white px-2.5 py-1 text-xs font-semibold text-brand-carmelita shadow-[0_8px_18px_rgba(61,43,31,0.16)]"
                    >
                      {line}
                    </span>
                    <span className="absolute left-1/2 top-full -translate-x-1/2 border-x-[5px] border-t-[6px] border-x-transparent border-t-white" />
                  </span>
                ) : null}
                <span className={`h-1.5 rounded-full bg-brand-green transition-[width,opacity] duration-300 ${active ? 'w-5' : 'w-1.5 opacity-40'}`} />
              </button>
            )
          })}
        </div>
        )}
        <div className={PITCH_ACTION}>
          <button
            type="button"
            onClick={goBack}
            aria-label="Atrás"
            aria-hidden={index === 0}
            tabIndex={index === 0 ? -1 : 0}
            className={`${PITCH_BACK} ${index === 0 ? 'pointer-events-none -translate-x-full' : 'translate-x-0'} ${reduced ? '' : 'transition-transform duration-300 ease-out'}`}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" aria-hidden="true">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
          <div className={`flex min-w-0 flex-1 ${index === 0 ? 'pl-0' : 'pl-[20%]'} ${reduced ? '' : 'transition-[padding] duration-300 ease-out'}`}>
            {last ? (
              <Link to="/registro/planes" className={PITCH_NEXT}>
                Quiero tener mi tienda online
              </Link>
            ) : (
              <button type="button" onClick={goNext} className={PITCH_NEXT}>
                Siguiente
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default function BuyerPitchPage() {
  if (isSellerAuthenticated()) return <Navigate to="/tienda" replace />
  if (isCustomerAuthenticated()) return <Navigate to="/comprar" replace />
  return <Pitch />
}
