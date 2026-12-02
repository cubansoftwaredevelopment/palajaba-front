import { drainOutbox, enqueueAccountSync, setAccountSyncRunner } from '../syncManager/index.js'
import { clearSyncNotice, showSyncFailedNotice, showSyncingNotice } from './notify.js'
import { compareSectionDates, pullSection, pushData, pushSection, ROLE_SECTIONS } from './sections.js'
import { accountIdFromToken, readAccount, sectionDate, writeAccount } from './store.js'
import { revokeMensajeroSession } from '../mensajeros/utils/session.js'

let active = null
let running = false

function remember(record, name, updatedAt, data, query) {
  const previous = record.sections[name] || {}
  const next = { updatedAt: updatedAt || previous.updatedAt || null, data }
  const savedQuery = query === undefined ? previous.query : query
  if (savedQuery) next.query = savedQuery
  record.sections[name] = next
}

const KEEP_LOCAL = {
  seller: new Set(['pedidos', 'clientes', 'avisos', 'estadisticas', 'gestores', 'mensajeros', 'banners', 'descuentos']),
}

function mergedSection(local, saved) {
  if (saved?.data == null) return local?.data
  if (
    local?.data &&
    !Array.isArray(local.data) &&
    !Array.isArray(saved.data) &&
    typeof saved.data === 'object'
  ) {
    return { ...local.data, ...saved.data }
  }
  return saved.data
}

export async function syncAccount({ role, token, onAccount }) {
  const accountId = accountIdFromToken(token)
  if (!role || !token || !accountId) return null
  const record = (await readAccount(role, accountId)) || { sections: {} }
  record.sections ||= {}
  const dates = {}
  for (const name of ROLE_SECTIONS[role]) dates[name] = sectionDate(record, name)
  let verdicts
  try {
    verdicts = await compareSectionDates(role, token, dates)
  } catch (error) {
    if (error?.status !== 404) throw error
    verdicts = Object.fromEntries(ROLE_SECTIONS[role].map((name) => [name, false]))
  }
  const pulling = ROLE_SECTIONS[role].some((name) => verdicts?.[name] === false || (verdicts?.[name] == null && record.sections[name]?.data == null))
  if (pulling) await showSyncingNotice()
  const bag = {}
  for (const name of ROLE_SECTIONS[role]) {
    const verdict = verdicts?.[name]
    const local = record.sections[name]
    const incompleteCustomerDirectory = role === 'seller' && name === 'clientes' && local?.data?.directoryComplete !== true
    if (verdict === true && local?.data != null && !incompleteCustomerDirectory) {
      if (KEEP_LOCAL[role]?.has(name)) {
        remember(record, name, local.updatedAt, local.data, local.query)
        continue
      }
      try {
        const saved = await pushSection(role, token, name, local.updatedAt, pushData(role, name, local))
        remember(record, name, saved?.updated_at || local.updatedAt, mergedSection(local, saved), local.query)
      } catch (error) {
        if (error?.status === 404) {
          remember(record, name, local.updatedAt, local.data)
        } else {
          throw error
        }
      }
      continue
    }
    if (verdict === false || (verdict == null && local?.data == null) || incompleteCustomerDirectory) {
      try {
        const pulled = await pullSection(role, token, name, bag)
        remember(record, name, pulled?.updatedAt, pulled?.data, pulled?.query)
        for (const [sibling, value] of Object.entries(pulled?.siblings || {})) {
          if (sibling !== name) remember(record, sibling, value?.updatedAt, value?.data, value?.query)
        }
      } catch (error) {
        if (!error?.status || error.status >= 500 || error.status === 401) throw error
        remember(record, name, local?.updatedAt || null, local?.data ?? null)
      }
    }
  }
  await writeAccount(role, accountId, record.sections)
  onAccount?.(record)
  await clearSyncNotice()
  return record
}

async function runQueuedAccountSync(row) {
  if (running || !active || active.role !== row.role) return 'wait'
  running = true
  const job = active
  try {
    await syncAccount(job)
    return 'done'
  } catch (error) {
    if (error?.status === 401 && job.role === 'mensajero') {
      revokeMensajeroSession()
      return 'done'
    }
    await showSyncFailedNotice()
    job.onError?.()
    return 'retry'
  } finally {
    running = false
  }
}

setAccountSyncRunner(runQueuedAccountSync)

export function startAccountSync(job) {
  active = job
  const accountId = accountIdFromToken(job.token)
  window.__palaJabaSyncRetry = () => {
    void enqueueAccountSync({ role: job.role, accountId }).then(() => drainOutbox())
  }
  void enqueueAccountSync({ role: job.role, accountId }).then(() => drainOutbox())
}
