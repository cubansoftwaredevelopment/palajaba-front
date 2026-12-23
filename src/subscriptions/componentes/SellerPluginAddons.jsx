import { useSellerPanel } from '../../seller/componentes/sellerPanel.js'

export default function SellerPluginAddons() {
  const { openPlanCustomize } = useSellerPanel()
  return (
    <button
      type="button"
      onClick={openPlanCustomize}
      className="group flex min-w-0 flex-col items-start rounded-2xl border border-brand-green/35 bg-brand-white p-5 text-left transition hover:border-brand-green/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/40 sm:p-6"
    >
      <span className="font-display text-xl font-bold text-brand-green sm:text-2xl">Arma tu plan</span>
      <span className="mt-1 block text-sm leading-relaxed text-brand-carmelita/85 sm:text-base">
        Paga solo por lo que tu tienda va a usar.
      </span>
      <span className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full border border-brand-green px-5 py-2 text-sm font-bold text-brand-green transition group-hover:bg-brand-green/5">
        Personalizar mi plan
      </span>
    </button>
  )
}
