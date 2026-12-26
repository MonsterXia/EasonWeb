import { isAxiosError } from 'axios'
import { sessionChangedAfter, withSessionLock } from '../session'
import { i18n, tr } from '../../i18n'
import gatewayManager from '../gatewayManager/gatewayManager'
import { getData, postData, ACCOUNT_REQUEST_TIMEOUT } from './client'
import { parseAvailability, parseCheckIn, parseGameAccounts } from './validation'
import { ApiResponseError } from './errors'

const gateway = gatewayManager.getInstance()
const url = (path: string) => gateway.buildStandardURL(path)
async function post<T = null>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  return postData<T>(path, body, { timeout: ACCOUNT_REQUEST_TIMEOUT, signal })
}
export const loginAPI = (username: string, password: string, signal?: AbortSignal) =>
  withSessionLock(
    () => sessionChangedAfter(post('user/login', { username, password }, signal), 'changed'),
    signal,
  )
export const registerAPI = (
  data: {
    username: string
    email: string
    password: string
    registrationCode: string
  },
  signal?: AbortSignal,
) =>
  withSessionLock(() => sessionChangedAfter(post('user/register', data, signal), 'changed'), signal)
export const usernameExistsAPI = (username: string, signal?: AbortSignal) =>
  getData<unknown>(`user/username/${encodeURIComponent(username)}/exist`, undefined, {
    signal,
  }).then(parseAvailability)
export const registrationCodeAPI = (email: string, signal?: AbortSignal) =>
  post('user/email/verify', { email, type: 'register' }, signal)
export const resetCodeAPI = (username: string, email: string, signal?: AbortSignal) =>
  post('user/password/reset/code', { username, email }, signal)
export const resetPasswordAPI = (
  data: {
    username: string
    email: string
    code: string
    password: string
  },
  signal?: AbortSignal,
) =>
  withSessionLock(
    () => sessionChangedAfter(post('user/password/reset', data, signal), 'changed'),
    signal,
  )
export const postLoginAPI = (email: string, password: string) =>
  post('post/admin/login', { email, password })
export const bindPostAPI = () => post('post/admin/binding')
export const unbindPostAPI = () => gateway.delete(url('post/admin/binding'))
export const hypergryphSmsAPI = (phone: string) => post('game/hypergryph/account/sms', { phone })
export const bindHypergryphAPI = (data: {
  phone: string
  method: 'password' | 'sms'
  password?: string
  code?: string
}) => sessionChangedAfter(post('game/hypergryph/account', data), 'binding')
export const unbindHypergryphAPI = () =>
  sessionChangedAfter(gateway.delete(url('game/hypergryph/account')), 'binding')
export interface GameAccount {
  appCode: string
  nickName: string
  uid: string
  gameId: string
  serverName?: string
}
export interface CheckInRoleResult {
  account: GameAccount
  status: 'success' | 'already_checked_in' | 'failed'
  rewards: { id: string | null; name: string | null; count: number | null; type: string | null }[]
  rewardsComplete: boolean
  errorCode:
    | 'clock_skew'
    | 'timeout'
    | 'network_error'
    | 'auth_expired'
    | 'rate_limited'
    | 'upstream_error'
    | 'invalid_response'
    | 'unsupported_game'
    | null
  retryable: boolean
  upstreamCode: number | null
}
export interface CheckInResults {
  results?: CheckInRoleResult[]
  requestId?: string
  completedAt?: number
  durationMs?: number
  summary?: { total: number; success: number; alreadyCheckedIn: number; failed: number }
  checkInResults: string[]
  errorResults: (GameAccount & { error: string })[]
}
export const gameAccountsAPI = (signal?: AbortSignal) =>
  getData<unknown>('game/hypergryph/account/games', undefined, {
    signal,
    timeout: ACCOUNT_REQUEST_TIMEOUT,
  }).then(parseGameAccounts)
export const checkInAPI = (roles?: GameAccount[]) =>
  postData<unknown>(
    'game/hypergryph/account/check-in',
    roles
      ? { roles: roles.map(({ appCode, uid, gameId }) => ({ appCode, uid, gameId })) }
      : undefined,
    { timeout: 120000 },
  ).then(parseCheckIn)

export function checkInErrorMessage(error: unknown) {
  if (isAxiosError(error)) {
    if (
      error.code === 'ECONNABORTED' ||
      error.code === 'ETIMEDOUT' ||
      error.response?.status === 408 ||
      error.response?.status === 504
    )
      return tr('game.skland.attendance.errors.timeout')
    if (!error.response) return tr('game.skland.attendance.errors.network_error')
  }
  return apiError(error)
}

// Server messages are external text; show a localized fallback when Chinese has no English equivalent.
function canDisplayMessage(message: string): boolean {
  return i18n.global.locale.value !== 'en' || !/[\u3400-\u9fff]/.test(message)
}

export function apiError(error: unknown): string {
  if (error instanceof ApiResponseError) return tr('account.error.invalidResponse')
  if (!isAxiosError(error)) {
    return tr('account.error.failed')
  }
  const status = error.response?.status
  if (status === 401) return tr('account.error.expired')
  if (status === 403) return tr('account.error.unauthorized')
  if (status === 409) return tr('account.error.conflict')
  if (status === 429) return tr('account.error.rateLimit')
  if (status === 502) return tr('account.error.upstream')
  if (status === 400)
    return typeof error.response?.data?.error === 'string' &&
      error.response.data.error !== 'Unknown error' &&
      canDisplayMessage(error.response.data.error)
      ? error.response.data.error
      : tr('account.error.invalidInput')
  return tr('account.error.unavailable')
}
export function passwordErrorKey(password: string): string {
  if (password.length < 6 || new TextEncoder().encode(password).length > 72)
    return 'account.error.passwordLength'
  if (
    !/[A-Z]/.test(password) ||
    !/[a-z]/.test(password) ||
    !/[!@#$%^&*(),.?":{}|<>]/.test(password)
  )
    return 'account.error.passwordComplexity'
  return ''
}

export function passwordError(password: string): string {
  const key = passwordErrorKey(password)
  return key ? tr(key) : ''
}
