import type { Company, UserAccount } from '@/domain/types'

export interface AccessInvitePayload {
  v: 1
  autoLogin: boolean
  user: UserAccount
  companies: Company[]
}

const CLIENT_INVITE_MODE_KEY = 'cero.client_invite_mode.v1'
const PREFILL_EMAIL_KEY = 'cero.prefill_login_email.v1'

function encodeBase64Url(json: string): string {
  const bytes = new TextEncoder().encode(json)
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function decodeBase64Url(token: string): string {
  const padded = token.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((token.length + 3) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new TextDecoder().decode(bytes)
}

export function buildAccessInviteUrl(
  user: UserAccount,
  allCompanies: Company[],
  options: { autoLogin: boolean },
): string {
  const relevantCompanies =
    user.companyIds.length > 0
      ? allCompanies.filter(c => user.companyIds.includes(c.id))
      : allCompanies

  const payload: AccessInvitePayload = {
    v: 1,
    autoLogin: options.autoLogin,
    user,
    companies: relevantCompanies,
  }

  const token = encodeBase64Url(JSON.stringify(payload))
  const base = `${window.location.origin}${window.location.pathname}`
  return `${base}?acceso=${token}`
}

export function consumeAccessInviteFromWindow(): AccessInvitePayload | null {
  if (typeof window === 'undefined') return null
  try {
    const url = new URL(window.location.href)
    const token = url.searchParams.get('acceso')
    if (!token) return null

    const decoded = decodeBase64Url(token)
    const parsed = JSON.parse(decoded) as AccessInvitePayload
    if (!parsed || parsed.v !== 1 || !parsed.user?.email) return null

    url.searchParams.delete('acceso')
    window.history.replaceState({}, '', url.pathname + (url.search ? url.search : '') + url.hash)

    return parsed
  } catch {
    return null
  }
}

export function isClientInviteMode(): boolean {
  try {
    return localStorage.getItem(CLIENT_INVITE_MODE_KEY) === 'true'
  } catch {
    return false
  }
}

export function setClientInviteMode(enabled: boolean): void {
  try {
    if (enabled) {
      localStorage.setItem(CLIENT_INVITE_MODE_KEY, 'true')
    } else {
      localStorage.removeItem(CLIENT_INVITE_MODE_KEY)
    }
  } catch {
    // ignore
  }
}

export function getPrefilledLoginEmail(): string {
  try {
    return sessionStorage.getItem(PREFILL_EMAIL_KEY) ?? ''
  } catch {
    return ''
  }
}

export function setPrefilledLoginEmail(email: string): void {
  try {
    if (email) {
      sessionStorage.setItem(PREFILL_EMAIL_KEY, email)
    } else {
      sessionStorage.removeItem(PREFILL_EMAIL_KEY)
    }
  } catch {
    // ignore
  }
}
