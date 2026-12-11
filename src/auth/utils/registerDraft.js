const REGISTER_DRAFT_KEY = 'pala_jaba_register_draft'

export function clearRegisterDraft() {
  try {
    sessionStorage.removeItem(REGISTER_DRAFT_KEY)
  } catch {
    /* ignore */
  }
}

export function readRegisterDraft(kind) {
  try {
    const raw = sessionStorage.getItem(REGISTER_DRAFT_KEY)
    if (!raw) return null
    const draft = JSON.parse(raw)
    return draft?.kind === kind ? draft : null
  } catch {
    return null
  }
}

export function writeRegisterDraft(draft) {
  try {
    sessionStorage.setItem(REGISTER_DRAFT_KEY, JSON.stringify(draft))
  } catch {
    /* ignore */
  }
}
