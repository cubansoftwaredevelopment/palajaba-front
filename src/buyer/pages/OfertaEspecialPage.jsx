import { useState } from 'react'
import { openExternalUrl } from '../../appReleases/utils/nativeApp.js'
import { buildWhatsAppUrl } from '../../orders/utils/whatsappOrder.js'
import { fetchRenewalContactPhone } from '../../subscriptions/api.js'

const SUPPORT_MESSAGE =
  'Hola, vendo por WhatsApp y me interesa el sistema de tienda y gestión (como BanderaExpress). Quiero saber precios.'

export default function OfertaEspecialPage() {
  const [supportPhone, setSupportPhone] = useState('')
  const [supportBusy, setSupportBusy] = useState(false)

  async function contactSupport(event) {
    event?.preventDefault()
    if (supportBusy) return
    let phone = supportPhone
    if (!phone) {
      setSupportBusy(true)
      try {
        const data = await fetchRenewalContactPhone()
        phone = data?.renewal_contact_phone || ''
        setSupportPhone(phone)
      } catch {
        setSupportBusy(false)
        return
      }
      setSupportBusy(false)
    }
    const url = buildWhatsAppUrl(phone, SUPPORT_MESSAGE)
    if (url) openExternalUrl(url)
  }

  function bindSupport(frame) {
    const doc = frame?.contentDocument
    if (!doc) return
    doc.querySelectorAll('[data-support-link]').forEach((link) => {
      link.onclick = (event) => {
        event.preventDefault()
        contactSupport(event)
      }
    })
  }

  return (
    <iframe
      title="Pa' La Jaba — Tu negocio creció. Toma el control."
      src="/oferta-especial.html"
      onLoad={(event) => bindSupport(event.currentTarget)}
      className="block h-dvh w-full border-0 bg-[#fffaf0]"
    />
  )
}
