import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { updateSellerStorePage, uploadSellerStorePageImage } from '../../auth/api'
import RichDocContent from '../../buyer/componentes/RichDocContent.jsx'
import { getSellerToken, updateSellerProfileCache } from '../utils/sellerAuth.js'
import { EMPTY_STORE_PAGE, STORE_PAGES } from '../utils/storePages.js'
import { getUserFacingMessage } from '../../shared/utils/userFacingError.js'
import { sellerBtnPrimary, sellerBtnSecondary, sellerModalBody, sellerModalSheet, sellerModalTitle } from './sellerStyles.js'
import FlashNotice from '../../shared/componentes/FlashNotice.jsx'
import SellerMotionSheet, { useSellerSheet } from '../../motion/SellerMotionSheet'
import SellerRichTextEditor from './SellerRichTextEditor.jsx'

function PagePreview({ title, content, onClose: requestClose }) {
  const { dismiss: onClose, closing, sheetProps } = useSellerSheet(requestClose)
  useEffect(() => {
    function onKey(event) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return createPortal(
    <SellerMotionSheet
      onClose={onClose}
      closing={closing}
      sheetProps={sheetProps}
      labelledBy="store-page-preview-title"
      panelClassName={`${sellerModalSheet} max-w-2xl`}
    >
        <div className="flex items-center justify-between gap-3 border-b border-brand-green/10 px-5 py-4">
          <div className="min-w-0">
            <p className="text-[0.65rem] font-bold uppercase tracking-[0.08em] text-brand-carmelita/70">Vista previa</p>
            <h2 id="store-page-preview-title" className={sellerModalTitle}>{title}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar vista previa" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-brand-carmelita hover:bg-brand-green/8">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <div
          className={`${sellerModalBody} bg-brand-white`}
          onClick={(event) => {
            if (event.target.closest('a')) event.preventDefault()
          }}
        >
          <article>
            <h1 className="font-display text-2xl font-bold text-brand-green">{title}</h1>
            <div className="mt-4">
              <RichDocContent content={content} />
            </div>
          </article>
        </div>
    </SellerMotionSheet>,
    document.body,
  )
}

function draftsFromProfile(profile) {
  const pages = profile?.store_pages || {}
  return Object.fromEntries(
    STORE_PAGES.map((page) => [page.key, pages[page.key] || EMPTY_STORE_PAGE]),
  )
}

export default function SellerStorePages({ profile, onUpdated, readOnly = false }) {
  const [pageKey, setPageKey] = useState(STORE_PAGES[0].key)
  const [drafts, setDrafts] = useState(() => draftsFromProfile(profile))
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [previewOpen, setPreviewOpen] = useState(false)
  const tabsRef = useRef(null)
  const activePage = STORE_PAGES.find((page) => page.key === pageKey) || STORE_PAGES[0]

  useEffect(() => {
    const tabs = tabsRef.current
    if (!tabs) return undefined
    function onWheel(event) {
      if (tabs.scrollWidth <= tabs.clientWidth + 1) return
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY
      if (!delta) return
      const next = tabs.scrollLeft + delta
      const max = tabs.scrollWidth - tabs.clientWidth
      if ((delta < 0 && tabs.scrollLeft <= 0) || (delta > 0 && tabs.scrollLeft >= max - 1)) return
      event.preventDefault()
      tabs.scrollLeft = Math.max(0, Math.min(max, next))
    }
    tabs.addEventListener('wheel', onWheel, { passive: false })
    return () => tabs.removeEventListener('wheel', onWheel)
  }, [])

  const uploadImage = useCallback(async (file) => {
    return uploadSellerStorePageImage(getSellerToken(), file)
  }, [])

  function updateDraft(next) {
    setDrafts((current) => ({ ...current, [pageKey]: next }))
    setSaved(false)
  }

  async function savePage() {
    if (saving) return
    const savingKey = pageKey
    const content = drafts[savingKey] || EMPTY_STORE_PAGE
    setSaving(true)
    setError('')
    setSaved(false)
    try {
      const updated = await updateSellerStorePage(getSellerToken(), savingKey, content)
      updateSellerProfileCache(updated)
      const savedDrafts = draftsFromProfile(updated)
      setDrafts((current) => ({
        ...current,
        [savingKey]: savedDrafts[savingKey] || EMPTY_STORE_PAGE,
      }))
      onUpdated?.(updated)
      setSaved(savingKey)
    } catch (cause) {
      setError(getUserFacingMessage(cause, 'No pudimos guardar la página.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div
        ref={tabsRef}
        role="tablist"
        aria-label="Páginas de servicio al cliente"
        data-swipe-ignore=""
        className="flex gap-2 overflow-x-auto overflow-y-hidden overscroll-x-contain touch-pan-x [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {STORE_PAGES.map((page) => {
          const selected = page.key === pageKey
          return (
            <button
              key={page.key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => {
                setPageKey(page.key)
                setSaved(false)
                setError('')
                setPreviewOpen(false)
              }}
              className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold touch-manipulation ${
                selected
                  ? 'bg-brand-green text-brand-white'
                  : 'bg-brand-green/8 text-brand-green'
              }`}
            >
              {page.label}
            </button>
          )
        })}
      </div>
      <SellerRichTextEditor
        key={pageKey}
        content={drafts[pageKey] || EMPTY_STORE_PAGE}
        editable={!readOnly}
        onChange={updateDraft}
        uploadImage={uploadImage}
        placeholder={`Escribe ${activePage.label.toLowerCase()}…`}
        framed={false}
      />
      <FlashNotice message={error} tone="error" onClear={() => setError('')} />
      <FlashNotice message={saved === pageKey ? 'Página guardada.' : ''} tone="success" onClear={() => setSaved(false)} />
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => setPreviewOpen(true)}
          className={`${sellerBtnSecondary} !min-h-8 !w-auto !px-3 !py-1.5 !text-xs`}
        >
          Vista previa
        </button>
        <button
          aria-busy={saving || undefined}
          type="button"
          onClick={savePage}
          disabled={readOnly || saving}
          className={`${sellerBtnPrimary} !min-h-8 !w-auto !px-3 !py-1.5 !text-xs`}
        >
          {saving ? <ButtonSpinner /> : null}
          {saving ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
      {previewOpen ? (
        <PagePreview
          title={activePage.label}
          content={drafts[pageKey] || EMPTY_STORE_PAGE}
          onClose={() => setPreviewOpen(false)}
        />
      ) : null}
    </div>
  )
}
