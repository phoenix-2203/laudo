// Dark (the default, "Midnight accord") or light. Remembered in this browser; set on <html data-theme>.
export type Theme = 'dark' | 'light'
const KEY = 'laudo.theme'

export function savedTheme(): Theme {
  try { return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark' } catch { return 'dark' }
}

export function applyTheme(t: Theme) {
  document.documentElement.dataset.theme = t
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'light' ? '#f7f4fb' : '#18121F')
  try { localStorage.setItem(KEY, t) } catch { /* storage blocked */ }
}
