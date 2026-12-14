import { useEffect, useState } from 'react'
import Checkbox from '../../shared/componentes/Checkbox.jsx'
import { EXCHANGE_RATES_ATTRIBUTION } from '../../shared/utils/currencies.js'
import { getCupPerUnit, loadExchangeRates } from '../../shared/utils/exchangeRates.js'
import SellerModalPortal from '../../seller/componentes/SellerModalPortal.jsx'
import SellerMotionSheet, { useSellerSheet } from '../../motion/SellerMotionSheet'
import {
  sellerAlertError,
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

const RATE_FIELDS = [
  { code: 'USD', label: 'Dólar' },
  { code: 'EUR', label: 'Euro' },
  { code: 'MLC', label: 'MLC' },
]

function rateText(value) {
  const number = Number(value)
  if (!Number.isFinite(number) || number <= 0) return ''
  return String(Math.round(number * 100) / 100)
}

function initialChoices(profile) {
  const platform = getCupPerUnit()
  const saved = profile?.exchange_rates
  const legacyManual = profile?.exchange_rate_source === 'manual' && saved && typeof saved.USD === 'number'
  return Object.fromEntries(RATE_FIELDS.map(({ code }) => {
    const choice = saved?.[code]
    const perCurrency = choice && typeof choice === 'object' && choice.source === 'manual'
    const manualAmount = perCurrency
      ? rateText(choice.amount)
      : legacyManual
        ? rateText(saved[code])
        : ''
    const eltoque = !(perCurrency || (legacyManual && manualAmount))
    return [code, { eltoque, manual: manualAmount, shown: eltoque ? rateText(platform[code]) : manualAmount }]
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
          return [code, item.eltoque ? { ...item, shown: rateText(platform[code]) } : item]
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

  function toggleEltoque(code, checked) {
    setError('')
    setChoices((current) => {
      const item = current[code]
      const shown = checked ? rateText(getCupPerUnit()[code]) : (item.manual || rateText(getCupPerUnit()[code]))
      return {
        ...current,
        [code]: { ...item, eltoque: checked, shown: checked ? shown : item.manual || shown, manual: item.manual || (checked ? item.manual : shown) },
      }
    })
  }

  function editManual(code, value) {
    setChoices((current) => ({
      ...current,
      [code]: { ...current[code], manual: value, shown: value },
    }))
  }

  async function save() {
    const payload = {}
    for (const { code, label } of RATE_FIELDS) {
      const item = choices[code]
      if (item.eltoque) {
        payload[code] = { source: 'eltoque', amount: null }
        continue
      }
      const amount = Number(item.shown)
      if (!Number.isFinite(amount) || amount <= 0) {
        setError(`Escribe la tasa de ${label} en CUP.`)
        return
      }
      payload[code] = { source: 'manual', amount }
    }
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
            <p className={`mt-1 ${sellerHint}`}>Cada moneda puede usar la tasa de elTOQUE o una tasa manual en CUP. QvaPay usa la misma tasa que el dólar.</p>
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
            return (
              <div key={field.code} className="rounded-2xl border border-brand-green/12 px-3 py-3">
                <div className="flex items-center justify-between gap-3">
                  <span className={sellerLabel}>{field.label}</span>
                  <label className="flex items-center gap-2">
                    <Checkbox
                      checked={item.eltoque}
                      onChange={(event) => toggleEltoque(field.code, event.target.checked)}
                      aria-label={`Usar la tasa de elTOQUE para ${field.label}`}
                    />
                    <span className="text-xs font-semibold text-brand-green">elTOQUE</span>
                  </label>
                </div>
                <label className="mt-2 block">
                  <span className={sellerHint}>1 {field.code} en CUP</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    step="0.01"
                    disabled={item.eltoque || saving}
                    value={item.shown}
                    onChange={(event) => editManual(field.code, event.target.value)}
                    className={`${sellerModalInput} mt-1 disabled:bg-brand-green/[0.04] disabled:text-brand-carmelita`}
                  />
                </label>
              </div>
            )
          })}
          <p className={sellerHint}>{EXCHANGE_RATES_ATTRIBUTION}</p>
          {error ? <p className={sellerAlertError}>{error}</p> : null}
          <button type="button" onClick={save} disabled={saving} className={sellerBtnPrimary}>
            {saving ? 'Guardando…' : 'Guardar tasas'}
          </button>
        </div>
      </SellerMotionSheet>
    </SellerModalPortal>
  )
}
