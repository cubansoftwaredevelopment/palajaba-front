export default function ProfileProgressBar({ photo, location }) {
  const steps = [
    { done: photo, label: 'Foto' },
    { done: location, label: 'Zona' },
    { done: false, label: '5 productos' },
  ]

  return (
    <ol
      aria-label="Progreso de configuración de la tienda"
      className="grid grid-cols-3 gap-2.5"
    >
      {steps.map((step) => (
        <li key={step.label} aria-label={`${step.label}: ${step.done ? 'completado' : 'pendiente'}`}>
          <div className={`h-1.5 rounded-full ${step.done ? 'bg-brand-green' : 'bg-brand-green/15'}`} />
          <span className={`mt-1.5 block text-xs font-semibold ${step.done ? 'text-brand-green' : 'text-brand-carmelita/75'}`}>
            {step.label}
          </span>
        </li>
      ))}
    </ol>
  )
}
