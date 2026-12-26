import { onBeforeUnmount, ref } from 'vue'

type ThemePreference = 'light' | 'dark' | 'system'

declare global {
  interface Window {
    EasonTheme?: {
      readonly preference: ThemePreference
      setPreference(value: ThemePreference): void
    }
  }
}

export function useTheme() {
  const preference = ref<ThemePreference>(window.EasonTheme?.preference ?? 'system')
  const isDark = ref(document.documentElement.classList.contains('dark'))
  // The navigation remains usable even when the early bootstrap script fails to load.
  const media = window.EasonTheme ? undefined : window.matchMedia?.('(prefers-color-scheme: dark)')
  const sync = () => {
    if (window.EasonTheme) preference.value = window.EasonTheme.preference
    else {
      const dark =
        preference.value === 'dark' || (preference.value === 'system' && !!media?.matches)
      document.documentElement.classList.toggle('dark', dark)
      document.documentElement.dataset.themePreference = preference.value
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', dark ? '#160f16' : '#fff7fa')
    }
    isDark.value = document.documentElement.classList.contains('dark')
  }
  if (!window.EasonTheme) sync()
  media?.addEventListener('change', sync)
  window.addEventListener('eason-theme-change', sync)
  onBeforeUnmount(() => {
    media?.removeEventListener('change', sync)
    window.removeEventListener('eason-theme-change', sync)
  })

  return {
    preference,
    isDark,
    setTheme(value: ThemePreference) {
      if (window.EasonTheme) window.EasonTheme.setPreference(value)
      else {
        preference.value = value
        sync()
      }
    },
  }
}
