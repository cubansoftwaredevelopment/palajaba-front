import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatPrice } from '../../shared/utils/money.js'

const SERIES = [
  { key: 'store_gain', label: 'Ganancia de la tienda', color: '#59802c' },
  { key: 'courier_expense', label: 'Gasto en mensajero', color: '#7b4c38' },
  { key: 'total', label: 'Total', color: '#c9970a' },
]

export default function MensajeroDeliveryChart({ chart }) {
  const series = chart?.series || []
  if (!series.length) {
    return <p className="mt-4 rounded-2xl border border-brand-green/10 bg-brand-white/70 p-4 text-sm text-brand-carmelita/75">No hay mensajerías realizadas en el rango de fechas seleccionado.</p>
  }

  return (
    <section className="mt-4 space-y-3" aria-label="Estadísticas de mensajerías realizadas">
      <div>
        <h2 className="font-display text-lg font-bold text-brand-green">Resumen de mensajerías</h2>
        <p className="mt-1 text-xs text-brand-carmelita/75">
          Ganancia de la tienda, gasto del mensajero y total por día. Cada moneda se muestra por separado.
        </p>
        {chart?.mixed_currency_orders > 0 ? (
          <p className="mt-1 text-xs text-brand-carmelita/75">
            El total excluye {chart.mixed_currency_orders} mensajería{chart.mixed_currency_orders === 1 ? '' : 's'} con monedas distintas.
          </p>
        ) : null}
      </div>
      {series.map((currencySeries) => (
        <article key={currencySeries.currency} className="overflow-hidden rounded-2xl border border-brand-green/10 bg-brand-white/80 p-3">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="font-display font-bold text-brand-green">{currencySeries.currency}</h3>
            <div className="flex flex-wrap justify-end gap-x-3 gap-y-1 text-[0.65rem] text-brand-carmelita/80">
              {SERIES.map((item) => (
                <span key={item.key} className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                  {item.label}
                </span>
              ))}
            </div>
          </div>
          <div className="h-56 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={currencySeries.points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#59802c14" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#7b4c38aa', fontSize: 10 }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={24} />
                <YAxis tickFormatter={(value) => formatPrice(value, currencySeries.currency)} tick={{ fill: '#7b4c38aa', fontSize: 10 }} axisLine={false} tickLine={false} width={76} />
                <Tooltip
                  cursor={{ stroke: '#59802c33', strokeWidth: 1 }}
                  labelFormatter={(label) => label}
                  formatter={(value, name) => [formatPrice(value, currencySeries.currency), SERIES.find((item) => item.key === name)?.label || name]}
                />
                {SERIES.map((item) => (
                  <Line key={item.key} type="monotone" dataKey={item.key} name={item.key} stroke={item.color} strokeWidth={2.25} dot={{ r: 2.5 }} activeDot={{ r: 4 }} connectNulls={false} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </article>
      ))}
    </section>
  )
}
