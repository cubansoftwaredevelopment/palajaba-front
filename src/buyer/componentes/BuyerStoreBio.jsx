import { useEffect, useRef, useState } from 'react'
import BuyerModalPortal from './BuyerModalPortal.jsx'
import BuyerMotionFrame from '../../motion/BuyerMotionFrame'
import { useSheetExitMs } from '../../motion/presets'
import { useDismissibleModal } from './useOrderModalPresence.js'
import { buyerStorePageBio, buyerStorePageBioLink } from './buyerStyles.js'

function StoreBioModal({ text, onClose }) {
  const exitMs = useSheetExitMs()
  const { dismiss, closing, sheetProps } = useDismissibleModal(onClose, exitMs, { motion: true })

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape') dismiss()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [dismiss])

  return (
    <BuyerModalPortal>
      <BuyerMotionFrame
        variant="detail"
        onClose={dismiss}
        closing={closing}
        sheetProps={sheetProps}
        overlayClassName="fixed inset-0 z-[110] flex items-end justify-center bg-brand-green/25 p-0 backdrop-blur-[3px] sm:items-center sm:p-4"
        panelClassName="relative flex max-h-[80dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[2rem] bg-brand-white shadow-[0_24px_60px_rgba(89,128,44,0.22)] sm:rounded-[2rem]"
        overlayProps={{
          role: 'presentation',
          onMouseDown: (event) => {
            if (event.target === event.currentTarget) dismiss()
          },
        }}
        panelProps={{ role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'store-bio-title' }}
      >
        <div className="flex min-h-0 flex-1 flex-col px-5 pb-6 pt-3">
          <div className="mx-auto mb-3 h-1 w-10 shrink-0 rounded-full bg-brand-green/15 sm:hidden" aria-hidden="true" />
          <div className="flex shrink-0 items-start justify-between gap-3">
            <h2 id="store-bio-title" className="font-display text-lg font-bold text-brand-green">Descripción</h2>
            <button
              type="button"
              onClick={dismiss}
              className="flex h-10 w-10 items-center justify-center rounded-full text-brand-carmelita touch-manipulation active:bg-brand-green/8"
              aria-label="Cerrar"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="mt-3 min-h-0 flex-1 overflow-y-auto">
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-brand-carmelita">{text}</p>
          </div>
        </div>
      </BuyerMotionFrame>
    </BuyerModalPortal>
  )
}

export default function BuyerStoreBio({ biography, storeSlug }) {
  const text = biography?.trim()
  const [openFor, setOpenFor] = useState(null)
  const [isTruncated, setIsTruncated] = useState(false)
  const previewRef = useRef(null)
  const isOpen = openFor?.storeSlug === storeSlug && openFor?.text === text

  useEffect(() => {
    const preview = previewRef.current
    if (!preview) return undefined

    const updateTruncation = () => {
      const truncated = preview.scrollHeight > preview.clientHeight + 1
      setIsTruncated((current) => current === truncated ? current : truncated)
    }
    updateTruncation()

    const observer = new ResizeObserver(updateTruncation)
    observer.observe(preview)
    return () => observer.disconnect()
  }, [text])

  if (!text) return null

  return (
    <div className="relative mt-3">
      <p ref={previewRef} className={`${buyerStorePageBio} mt-0 line-clamp-2 whitespace-pre-wrap pr-20`}>{text}</p>
      {isTruncated ? (
        <button
          type="button"
          onClick={() => setOpenFor({ storeSlug, text })}
          className={`${buyerStorePageBioLink} absolute bottom-0 right-0 mt-0 bg-brand-white pl-1`}
        >
          Leer más
        </button>
      ) : null}
      {isOpen ? <StoreBioModal text={text} onClose={() => setOpenFor(null)} /> : null}
    </div>
  )
}
