import { shallowRef } from 'vue'
import { withBrowserLock } from './browserLock'
import { sklandCache } from './sklandCache'

type SessionChange = 'changed' | 'binding' | 'logout' | 'expired'
const channelName = 'eason-session'
let channel: BroadcastChannel | undefined

// Each event also identifies a new generation. No user data leaves this tab.
export const sessionChange = shallowRef<{ reason: SessionChange }>()
export function invalidateSession(reason: SessionChange) {
  sklandCache.clear()
  sessionChange.value = { reason }
}

export function startSessionSync() {
  const receive = (value: unknown) => {
    if (value === 'changed' || value === 'logout') invalidateSession(value)
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === channelName) receive(event.newValue)
  }
  try {
    channel = new BroadcastChannel(channelName)
    channel.onmessage = (event) => receive(event.data)
  } catch {
    window.addEventListener('storage', onStorage)
  }
  return () => {
    channel?.close()
    channel = undefined
    window.removeEventListener('storage', onStorage)
  }
}

export async function sessionChangedAfter<T>(
  operation: Promise<T>,
  reason: 'changed' | 'binding' | 'logout',
) {
  const result = await operation
  invalidateSession(reason)
  const message = reason === 'logout' ? 'logout' : 'changed'
  try {
    if (channel) channel.postMessage(message)
    else if (typeof window !== 'undefined') {
      localStorage.setItem(channelName, message)
      localStorage.removeItem(channelName)
    }
  } catch {
    // Storage can be blocked. Writes still verify the current session.
  }
  return result
}

// Serialize a cookie change against verification + submission in cooperating tabs.
export function withSessionLock<T>(action: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  return withBrowserLock(channelName, action, signal)
}
