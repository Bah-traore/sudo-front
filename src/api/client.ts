export class ApiError extends Error {
  status: number
  code?: string
  details?: Record<string, unknown>

  constructor(message: string, status = 0, code?: string, details?: Record<string, unknown>) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

type RequestOptions = Omit<RequestInit, 'credentials'>
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')
let csrfToken: string | null = null
let refreshPromise: Promise<void> | null = null

function resolveApiPath(path: string) {
  return /^https?:\/\//.test(path) ? path : API_BASE_URL + path
}

function isAuthEndpoint(path: string) {
  const pathname = new URL(resolveApiPath(path), window.location.origin).pathname
  return pathname === '/api/auth/csrf/' || [
    '/api/superadmin/auth/login/',
    '/api/superadmin/auth/login/totp/',
    '/api/superadmin/auth/refresh/',
    '/api/superadmin/auth/logout/',
    '/api/superadmin/auth/session/bootstrap/',
  ].includes(pathname)
}

function isLegacySuperadminPath(path: string) {
  const pathname = new URL(resolveApiPath(path), window.location.origin).pathname
  return pathname.startsWith('/superadmin/')
}

function describeError(payload: unknown, fallback: string) {
  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>
    if (typeof record.error === 'string') return record.error
    if (record.error && typeof record.error === 'object') {
      const error = record.error as Record<string, unknown>
      if (typeof error.message === 'string') return error.message
    }
    if (typeof record.detail === 'string') return record.detail
    if (typeof record.message === 'string') return record.message
    const errors = record.errors
    if (errors && typeof errors === 'object') {
      const messages = Object.values(errors as Record<string, unknown>).flatMap((value) =>
        Array.isArray(value) ? value.map(String) : [String(value)],
      )
      if (messages.length) return messages.join(' ')
    }
  }
  return fallback
}

async function requestJSON<T>(path: string, options: RequestOptions = {}, retried = false): Promise<T> {
  const response = await fetch(resolveApiPath(path), {
    credentials: 'include',
    ...options,
    headers: {
      Accept: 'application/json',
      ...options.headers,
    },
  })

  if (response.status === 401 && !retried && !isAuthEndpoint(path)) {
    try {
      await refreshAdminSession()
      return requestJSON<T>(path, options, true)
    } catch {
      window.dispatchEvent(new Event('gestscolaire:auth-expired'))
    }
  }

  const contentType = response.headers.get('content-type') || ''
  const body = await response.text()
  let payload: unknown = null

  if (contentType.includes('application/json')) {
    try {
      payload = body ? JSON.parse(body) : null
    } catch {
      throw new ApiError('Le serveur a renvoyé une réponse JSON invalide.', response.status)
    }
  } else if (response.redirected || /<\s*(html|!doctype)/i.test(body)) {
    // Les vues legacy /superadmin/... utilisent sessionid_superadmin, distinct du
    // JWT utilisé par /api/superadmin/.... Si la session Django a expiré pendant
    // que le JWT reste valide, on la restaure puis on relance une seule fois.
    if (!retried && isLegacySuperadminPath(path)) {
      try {
        await postJSON('/api/superadmin/auth/session/bootstrap/', {})
        return requestJSON<T>(path, options, true)
      } catch {
        // Le JWT n'est plus valide ou le compte ne permet pas la session legacy.
      }
    }
    throw new ApiError('Connecte-toi avec un compte superadmin, puis recharge cette page.', response.status)
  } else if (body) {
    payload = { detail: body.replace(/<[^>]*>/g, ' ').trim().slice(0, 260) }
  }

  if (!response.ok) {
    const record = payload && typeof payload === 'object' ? payload as Record<string, unknown> : null
    const errorRecord = record?.error && typeof record.error === 'object'
      ? record.error as Record<string, unknown>
      : null
    const code = typeof record?.code === 'string'
      ? record.code
      : typeof errorRecord?.code === 'string' ? errorRecord.code : undefined
    throw new ApiError(
      describeError(payload, 'La requête a échoué. Réessaie dans un instant.'),
      response.status,
      code,
      record || undefined,
    )
  }

  if (response.status === 204) return undefined as T

  const pathname = new URL(resolveApiPath(path), window.location.origin).pathname
  if (pathname === '/api/superadmin/auth/login/' || pathname === '/api/superadmin/auth/logout/') {
    // Django fait tourner le jeton CSRF quand sa session est ouverte ou fermée.
    csrfToken = null
  }

  if (!contentType.includes('application/json')) {
    throw new ApiError('La session superadmin est requise pour accéder à ces données.', response.status)
  }

  return payload as T
}

export function getJSON<T>(path: string) {
  return requestJSON<T>(path)
}

async function getCsrfToken() {
  if (csrfToken) return csrfToken
  const payload = await requestJSON<{ csrf_token: string }>('/api/auth/csrf/')
  csrfToken = payload.csrf_token
  return csrfToken
}

export async function postForm<T>(path: string, values: Record<string, string>, extraHeaders: Record<string, string> = {}) {
  const token = await getCsrfToken()
  const body = new URLSearchParams(values)
  return requestJSON<T>(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      'X-CSRFToken': token,
      ...extraHeaders,
    },
    body,
  })
}

export async function postJSON<T>(path: string, payload: unknown, extraHeaders: Record<string, string> = {}) {
  const token = await getCsrfToken()
  return requestJSON<T>(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json;charset=UTF-8',
      'X-CSRFToken': token,
      ...extraHeaders,
    },
    body: JSON.stringify(payload),
  })
}

export async function patchJSON<T>(path: string, payload: unknown) {
  const token = await getCsrfToken()
  return requestJSON<T>(path, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json;charset=UTF-8',
      'X-CSRFToken': token,
    },
    body: JSON.stringify(payload),
  })
}

export async function deleteJSON<T = void>(path: string) {
  const token = await getCsrfToken()
  return requestJSON<T>(path, {
    method: 'DELETE',
    headers: { 'X-CSRFToken': token },
  })
}

export async function postMultipart<T>(path: string, payload: FormData, extraHeaders: Record<string, string> = {}) {
  const token = await getCsrfToken()
  return requestJSON<T>(path, {
    method: 'POST',
    headers: { 'X-CSRFToken': token, ...extraHeaders },
    body: payload,
  })
}

export async function patchMultipart<T>(path: string, payload: FormData) {
  const token = await getCsrfToken()
  return requestJSON<T>(path, {
    method: 'PATCH',
    headers: { 'X-CSRFToken': token },
    body: payload,
  })
}

async function refreshAdminSession() {
  if (!refreshPromise) {
    refreshPromise = postJSON<{ message: string }>('/api/superadmin/auth/refresh/', {})
      .then(() => undefined)
      .finally(() => {
        refreshPromise = null
      })
  }
  return refreshPromise
}
