import { isAxiosError } from 'axios'
import { accountKey, sklandCache } from '../sklandCache'
import { invalidateSession, sessionChange, sessionChangedAfter, withSessionLock } from '../session'
import { apiFailureKind } from './errors'
import { getData, postData } from './client'
import { parseCurrentUser } from './validation'
export type { ApiResponse } from './client'

export interface CurrentUser {
  id: number
  username: string
  email: string | null
  phone: string | null
  isAdmin: boolean
  createdAt: string
  updatedAt: string
  hypergryphAccount: { phone: string; userId: number; createdAt: string; updatedAt: string } | null
  postAdmin: {
    id: number
    email: string
    organization: string
    role: string
    userId: number | null
    createdAt: string
    updatedAt: string
  } | null
}

export async function getCurrentUserAPI(signal?: AbortSignal): Promise<CurrentUser | null> {
  try {
    return parseCurrentUser(await getData<unknown>('user/current', undefined, { signal }))
  } catch (error) {
    if (isAxiosError(error) && [401, 404].includes(error.response?.status ?? 0)) {
      sklandCache.clear()
      return null
    }
    throw error
  }
}

export async function logoutAPI(): Promise<void> {
  await sessionChangedAfter(postData('user/logout'), 'logout')
}

/** A confirmation belongs to the identity and binding that opened it. */
export function withVerifiedSession<T>(
  expected: CurrentUser,
  signal: AbortSignal,
  submit: () => Promise<T>,
) {
  const generation = sessionChange.value
  const key = accountKey(expected)
  const stale = () => signal.aborted || generation !== sessionChange.value
  return withSessionLock(async () => {
    if (stale()) return
    const current = await getCurrentUserAPI(signal)
    if (stale()) return
    if (!current || accountKey(current) !== key) {
      invalidateSession(current ? 'changed' : 'expired')
      return
    }
    try {
      return await submit()
    } catch (error) {
      if (!stale() && apiFailureKind(error) === 'session') invalidateSession('expired')
      throw error
    }
  }, signal)
}
