export const REJECTION_REASON =
  'No pudimos confirmar el pago de la transferencia.'

export const BILLING_LABELS = {
  monthly: 'Mensual',
  quarterly: 'Trimestral',
  yearly: 'Anual',
}

export const PLAN_TIER_LABELS = {
  trial: 'Prueba',
  standard: 'Básico',
  pro: 'Pro',
  premium: 'Premium',
}

export const STATUS_LABELS = {
  pending: 'Pendiente',
  approved: 'Aprobada',
  rejected: 'Rechazada',
  expired: 'Vencida',
}

export const NOTIFICATION_AUDIENCE_OPTIONS = [
  { id: 'all', label: 'Todos los vendedores activos' },
  { id: 'premium_monthly', label: 'Premium · Mensual' },
  { id: 'premium_quarterly', label: 'Premium · Trimestral' },
  { id: 'premium_yearly', label: 'Premium · Anual' },
  { id: 'pro_monthly', label: 'Pro · Mensual' },
  { id: 'pro_quarterly', label: 'Pro · Trimestral' },
  { id: 'pro_yearly', label: 'Pro · Anual' },
  { id: 'standard_monthly', label: 'Básico · Mensual' },
  { id: 'standard_quarterly', label: 'Básico · Trimestral' },
  { id: 'standard_yearly', label: 'Básico · Anual' },
  { id: 'customers', label: 'Clientes' },
  { id: 'pending_confirmation', label: 'Usuarios pendientes de confirmación' },
]

export const NOTIFICATION_AUDIENCE_LABELS = {
  ...Object.fromEntries(NOTIFICATION_AUDIENCE_OPTIONS.map(({ id, label }) => [id, label])),
  premium: 'Plan Premium (cualquier periodo)',
  pro: 'Plan Pro (cualquier periodo)',
  standard: 'Plan Básico (cualquier periodo)',
  mixed: 'Selección múltiple',
  single: 'Negocios específicos',
  pending_confirmation: 'Usuarios pendientes de confirmación',
}

export function notificationAudienceDetails(item) {
  const selected = (item?.audiences ?? []).filter((id) => id && id !== 'single')
  const plans = selected.map((id) => NOTIFICATION_AUDIENCE_LABELS[id] ?? id)
  if (
    !plans.length &&
    item?.audience &&
    item.audience !== 'single' &&
    item.audience !== 'mixed'
  ) {
    const label = NOTIFICATION_AUDIENCE_LABELS[item.audience]
    if (label) plans.push(label)
  }
  const stores = [...(item?.target_store_names ?? [])].map((name) => String(name).trim()).filter(Boolean)
  if (!stores.length && item?.target_store_name) {
    stores.push(String(item.target_store_name).trim())
  }
  const pending = [...(item?.target_pending_names ?? [])].map((name) => String(name).trim()).filter(Boolean)
  return { plans, stores: stores.filter(Boolean), pending }
}

export function notificationAudienceDisplay(item) {
  const { plans, stores, pending } = notificationAudienceDetails(item)
  const parts = [...plans, ...stores, ...(pending ?? [])]
  if (parts.length) return parts.join(' · ')
  if (item?.audience === 'single' && item?.recipient_count > 1) {
    return `${item.recipient_count} negocios`
  }
  return NOTIFICATION_AUDIENCE_LABELS[item?.audience] ?? NOTIFICATION_AUDIENCE_LABELS.all
}

export const FILTER_TABS = [
  { id: 'pending', label: 'Pendientes' },
  { id: 'approved', label: 'Aprobadas' },
  { id: 'expired', label: 'Vencidas' },
  { id: 'rejected', label: 'Rechazadas' },
  { id: 'all', label: 'Todas' },
]
