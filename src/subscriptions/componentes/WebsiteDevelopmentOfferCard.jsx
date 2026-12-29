import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { openExternalUrl } from '../../appReleases/utils/nativeApp.js'
import { buildWhatsAppUrl } from '../../orders/utils/whatsappOrder.js'
import { fetchRenewalContactPhone } from '../api.js'

const SOFTWARE_QUOTE_MESSAGE =
  "Hola, quiero solicitar una cotización para el software de gestión de mi tienda en Pa' La Jaba."

export default function WebsiteDevelopmentOfferCard() {
  const [supportBusy, setSupportBusy] = useState(false)
  const [supportError, setSupportError] = useState('')

  async function requestSoftwareQuote() {
    if (supportBusy) return
    setSupportBusy(true)
    setSupportError('')
    try {
      const data = await fetchRenewalContactPhone()
      const url = buildWhatsAppUrl(data?.renewal_contact_phone, SOFTWARE_QUOTE_MESSAGE)
      if (!url) {
        setSupportError('El teléfono de soporte no está configurado todavía.')
        return
      }
      openExternalUrl(url)
    } catch (error) {
      setSupportError(error instanceof Error ? error.message : 'No se pudo abrir WhatsApp. Inténtalo nuevamente.')
    } finally {
      setSupportBusy(false)
    }
  }

  return (
    <article className="@container min-w-0 rounded-2xl bg-brand-green p-5 text-brand-white sm:p-6">
      <span className="inline-flex rounded-full bg-brand-yellow px-3 py-1 text-xs font-bold text-brand-green">
        Servicio de desarrollo
      </span>
      <h3 className="mt-3 font-display text-xl font-bold leading-tight sm:text-2xl">
        Tu propia tienda web y gestión
      </h3>
      <p className="mt-1 text-sm leading-relaxed text-brand-white/90 sm:text-base">
        ¿Vendes por WhatsApp y el chat ya no te alcanza? Te hacemos el dominio, la tienda y el panel.
      </p>
      <ul className="mt-3 flex flex-col gap-1.5 text-sm leading-relaxed sm:text-base">
        {[
          'Tienda web, panel y operación completa',
          'Mensajeros, proveedores y finanzas en orden',
          '3 meses de mantenimiento incluidos',
        ].map((feature) => (
          <li key={feature} className="flex items-start gap-2">
            <span aria-hidden="true" className="font-bold text-brand-yellow">✓</span>
            {feature}
          </li>
        ))}
      </ul>
      <div className="mt-4 grid grid-cols-1 gap-2 @min-[24rem]:grid-cols-2">
        <Link
          to="/oferta-especial"
          className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-brand-white/70 px-4 py-2 text-center text-sm font-bold leading-tight text-brand-white transition hover:bg-brand-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-white/50"
        >
          Ver presentación
        </Link>
        <button
          type="button"
          onClick={requestSoftwareQuote}
          disabled={supportBusy}
          aria-busy={supportBusy}
          className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-brand-yellow px-4 py-2 text-center text-sm font-bold leading-tight text-brand-green transition hover:bg-brand-yellow/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-white/50"
        >
          {supportBusy ? <ButtonSpinner /> : null}
          {supportBusy ? 'Abriendo WhatsApp…' : 'Solicitar cotización'}
        </button>
        {supportError ? (
          <p className="text-xs text-brand-white @min-[24rem]:col-span-2" role="alert">
            {supportError}
          </p>
        ) : null}
      </div>
    </article>
  )
}
