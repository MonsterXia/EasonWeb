import { onBeforeUnmount, onMounted, ref } from 'vue'
import { withBrowserLock } from '@/common/browserLock'
import {
  growthHistoryKey,
  parseGrowthHistory,
  type GrowthRecord,
} from '@/common/endfieldGrowthHistory'

export function useGrowthHistory() {
  const history = ref<GrowthRecord[]>([])
  const storageUnavailable = ref(false)
  let lastStored: string | null = null

  function refreshHistory() {
    try {
      const raw = localStorage.getItem(growthHistoryKey)
      // A read can succeed even when writes fail (e.g. a full quota). Keep local
      // calculations until another tab changes the stored history or we can save.
      if (storageUnavailable.value && raw === lastStored) {
        history.value = parseGrowthHistory(JSON.stringify(history.value))
      } else {
        history.value = parseGrowthHistory(raw)
        lastStored = raw
        storageUnavailable.value = false
      }
      return true
    } catch {
      storageUnavailable.value = true
      return false
    }
  }
  function sync(event: StorageEvent) {
    if (event.key === null || event.key === growthHistoryKey) refreshHistory()
  }
  onMounted(() => {
    window.addEventListener('storage', sync)
    refreshHistory()
  })
  onBeforeUnmount(() => window.removeEventListener('storage', sync))

  function updateHistory(record?: GrowthRecord) {
    // Capture the submitted plan before waiting on another tab's write.
    const saved = record && JSON.stringify(record)
    function commit() {
      const readable = refreshHistory()
      history.value = saved
        ? parseGrowthHistory(JSON.stringify([JSON.parse(saved), ...history.value]))
        : []
      if (!readable) return
      try {
        const next = saved ? JSON.stringify(history.value) : null
        if (next !== null) localStorage.setItem(growthHistoryKey, next)
        else localStorage.removeItem(growthHistoryKey)
        lastStored = next
        storageUnavailable.value = false
      } catch {
        storageUnavailable.value = true
      }
    }
    return withBrowserLock(growthHistoryKey, commit)
  }

  return { history, storageUnavailable, updateHistory, refreshHistory }
}
