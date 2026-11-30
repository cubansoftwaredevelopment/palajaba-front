import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { openExternalUrl } from '../../appReleases/utils/nativeApp.js'
import { buildWhatsAppUrl } from '../../orders/utils/whatsappOrder.js'
import { fetchRenewalContactPhone } from '../../subscriptions/api.js'

const SUPPORT_MESSAGE =
  'Hola, vendo por WhatsApp y me interesa el sistema de tienda y gestión (como BanderaExpress). Quiero saber precios.'

export default function OfertaEspecialPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [supportPhone, setSupportPhone] = useState('')
  const [supportBusy, setSupportBusy] = useState(false)

  function goBack() {
    if (location.key !== 'default') navigate(-1)
    else navigate('/inicio')
  }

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

  function bindFrame(frame) {
    const doc = frame?.contentDocument
    if (!doc) return
    const safeAreaProbe = document.createElement('div')
    safeAreaProbe.style.cssText = 'position:absolute;visibility:hidden;padding-top:var(--safe-top)'
    document.body.append(safeAreaProbe)
    const safeTop = getComputedStyle(safeAreaProbe).paddingTop
    safeAreaProbe.remove()
    if (safeTop) doc.documentElement.style.setProperty('--safe-top', safeTop)
    doc.querySelectorAll('[data-support-link]').forEach((link) => {
      link.onclick = (event) => {
        event.preventDefault()
        contactSupport(event)
      }
    })
    const nav = doc.querySelector('.nav')
    const button = nav?.querySelector('#oferta-back')
    if (!button) return
    button.onclick = (event) => {
      event.preventDefault()
      goBack()
    }
  }

  return (
    <iframe
      title="Pa' La Jaba — Tu negocio creció. Toma el control."
      src="/oferta-especial.html?v=tienda-panel-safe-area-3"
      onLoad={(event) => bindFrame(event.currentTarget)}
      className="block h-dvh w-full border-0 bg-[#fffaf0]"
    />
  )
}
