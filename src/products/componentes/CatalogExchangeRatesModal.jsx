import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import { useEffect, useState } from 'react'
import { EXCHANGE_RATES_ATTRIBUTION } from '../../shared/utils/currencies.js'
import { getCupPerUnit, loadExchangeRates } from '../../shared/utils/exchangeRates.js'
import SellerModalPortal from '../../seller/componentes/SellerModalPortal.jsx'
import SellerMotionSheet, { useSellerSheet } from '../../motion/SellerMotionSheet'
import SellerSelect from '../../seller/componentes/SellerSelect.jsx'
import FlashNotice from '../../shared/componentes/FlashNotice.jsx'
import {
  sellerBtnPrimary,
  sellerFocusRing,
  sellerHint,
  sellerLabel,
  sellerModalInput,
  sellerModalTitle,
} from '../../seller/componentes/sellerStyles.js'
import { updateCatalogExchangeRates } from '../api.js'
import { getSellerToken } from '../../seller/utils/sellerAuth.js'
import { getUserFacingMessage } from '../../shared/utils/userFacingError.js'
import {
  RATE_MODES,
  effectiveSellerRate,
  rateText,
  readSellerRateChoice,
} from '../utils/sellerExchangeRates.js'

const RATE_FIELDS = [
  { code: 'USD', label: 'Dólar' },
  { code: 'EUR', label: 'Euro' },
]

function initialChoices(profile) {
  const platform = getCupPerUnit()
  return Object.fromEntries(RATE_FIELDS.map(({ code }) => {
    const choice = readSellerRateChoice(profile, code)
    return [code, {
      source: choice.source,
      amount: choice.source === 'manual' ? choice.amount : (choice.source === 'eltoque' ? '' : choice.amount),
      platform: rateText(platform[code]),
    }]
  }))
}

export default function CatalogExchangeRatesModal({ profile, onClose: requestClose, onSaved }) {
  const { dismiss: onClose, closing, sheetProps } = useSellerSheet(requestClose)
  const [choices, setChoices] = useState(() => initialChoices(profile))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    loadExchangeRates()
      .then(() => {
        if (cancelled) return
        const platform = getCupPerUnit()
        setChoices((current) => Object.fromEntries(RATE_FIELDS.map(({ code }) => {
          const item = current[code]
          return [code, { ...item, platform: rateText(platform[code]) }]
        })))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
    }
  }, [onClose])

  function setMode(code, source) {
    setError('')
    setChoices((current) => {
      const item = current[code]
      const platform = item.platform || rateText(getCupPerUnit()[code])
      const amount = source === 'manual'
        ? (item.source === 'manual' ? item.amount : (rateText(effectiveSellerRate(item, platform)) || platform))
        : (source === 'eltoque' ? '' : (item.source === 'above' || item.source === 'below' ? item.amount : ''))
      return {
        ...current,
        [code]: { ...item, source, amount, platform },
      }
    })
  }

  function editAmount(code, value) {
    setError('')
    setChoices((current) => ({
      ...current,
      [code]: { ...current[code], amount: value },
    }))
  }

  function buildRatesPayload() {
    const payload = {}
    for (const { code, label } of RATE_FIELDS) {
      const item = choices[code]
      if (item.source === 'eltoque') {
        payload[code] = { source: 'eltoque', amount: null }
        continue
      }
      const amount = Number(item.amount)
      const platform = Number(item.platform)
      if (item.source === 'manual') {
        if (!Number.isFinite(amount) || amount <= 0) {
          setError(`Escribe la tasa de ${label} en CUP.`)
          return null
        }
        payload[code] = { source: 'manual', amount }
        continue
      }
      if (!Number.isFinite(amount) || amount < 0.01) {
        setError(`Escribe un margen de al menos 0.01 para el ${label.toLowerCase()}.`)
        return null
      }
      if (!Number.isFinite(platform) || platform <= 0) {
        setError(`No hay tasa de elTOQUE para el ${label.toLowerCase()}.`)
        return null
      }
      if (amount > platform) {
        setError(`El margen del ${label.toLowerCase()} no puede ser mayor que la tasa de elTOQUE.`)
        return null
      }
      if (item.source === 'below' && platform - amount <= 0) {
        setError(`El margen del ${label.toLowerCase()} debe dejar una tasa mayor que cero.`)
        return null
      }
      payload[code] = { source: item.source, amount }
    }
    return payload
  }

  async function save() {
    const payload = buildRatesPayload()
    if (!payload) return
    setSaving(true)
    setError('')
    try {
      const saved = await updateCatalogExchangeRates(getSellerToken(), payload)
      onSaved?.(saved)
      onClose()
    } catch (err) {
      setError(getUserFacingMessage(err, 'No se pudieron guardar las tasas.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <SellerModalPortal>
      <SellerMotionSheet onClose={onClose} closing={closing} sheetProps={sheetProps} labelledBy="catalog-rates-title">
        <div className="flex items-start justify-between gap-3 border-b border-brand-green/8 px-5 py-4">
          <div className="min-w-0">
            <h2 id="catalog-rates-title" className={sellerModalTitle}>Tasas</h2>
          </div>
          <button type="button" onClick={onClose} className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-brand-carmelita ${sellerFocusRing}`} aria-label="Cerrar tasas">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="space-y-4 px-5 py-4">
          {RATE_FIELDS.map((field) => {
            const item = choices[field.code]
            const effective = effectiveSellerRate(item, item.platform)
            const showAmount = item.source !== 'eltoque'
            const amountLabel = item.source === 'manual' ? `1 ${field.code} en CUP` : 'Margen en CUP'
            return (
              <div key={field.code} className="rounded-2xl border border-brand-green/12 px-3 py-3">
                <div className="flex items-center justify-between gap-3">
                  <span className={sellerLabel}>{field.label}</span>
                  <div className="w-[11.5rem] shrink-0">
                    <SellerSelect
                      modal
                      value={item.source}
                      options={RATE_MODES}
                      disabled={saving}
                      ariaLabel={`Modo de tasa para ${field.label}`}
                      onChange={(value) => setMode(field.code, value)}
                    />
                  </div>
                </div>
                {showAmount ? (
                  <label className="mt-2 block">
                    <span className={sellerHint}>{amountLabel}</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={item.source === 'manual' ? '0.01' : '0.01'}
                      max={item.source === 'manual' ? undefined : item.platform || undefined}
                      step="0.01"
                      disabled={saving}
                      value={item.amount}
                      onChange={(event) => editAmount(field.code, event.target.value)}
                      className={`${sellerModalInput} mt-1`}
                    />
                  </label>
                ) : (
                  <p className={`mt-2 ${sellerHint}`}>1 {field.code} = {item.platform || '—'} CUP según elTOQUE</p>
                )}
                {item.source !== 'manual' && item.source !== 'eltoque' ? (
                  <p className={`mt-2 ${sellerHint}`}>
                    Tasa efectiva: {effective ? `${rateText(effective)} CUP` : '—'}
                    {item.platform ? ` (elTOQUE ${item.platform})` : ''}
                  </p>
                ) : null}
              </div>
            )
          })}
          <p className={sellerHint}>{EXCHANGE_RATES_ATTRIBUTION}</p>
          <FlashNotice message={error} tone="error" onClear={() => setError('')} />
          <button aria-busy={saving || undefined} type="button" onClick={save} disabled={saving} className={sellerBtnPrimary}>
            {saving ? <ButtonSpinner /> : null}
            {saving ? 'Guardando…' : 'Guardar tasas'}
          </button>
        </div>
      </SellerMotionSheet>
    </SellerModalPortal>
  )
}
