/** Serialize participating tabs when Web Locks are available in this context. */
export async function withBrowserLock<T>(
  name: string,
  action: () => T | Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  let started = false
  try {
    if (typeof navigator !== 'undefined' && navigator.locks) {
      return await navigator.locks.request(name, { signal }, () => {
        started = true
        return action()
      })
    }
  } catch (error) {
    // Only fall back when access to the lock manager itself was denied.
    // Never replay an action that failed or was cancelled after submission.
    if (started || !(error instanceof DOMException) || error.name !== 'SecurityError') throw error
  }
  signal?.throwIfAborted()
  return action()
}
