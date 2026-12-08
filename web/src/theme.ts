import { useSyncExternalStore } from 'react'

// Gunduz / gece gorunumu (robot-kol-sanal-lab lib/theme.ts ile birebir).
// Secim tarayicida saklanir (localStorage); varsayilan gunduz ("beyaz laboratuvar").
// Sayfanin renkleri index.css'teki degiskenlerden gelir: <html class="dark"> olunca hepsi gece degerine gecer.

export type Theme = 'light' | 'dark'

const KEY = 'bms-lab-tema'

function initial(): Theme {
  if (typeof window === 'undefined') return 'light'
  try {
    const v = window.localStorage.getItem(KEY)
    if (v === 'light' || v === 'dark') return v
  } catch {
    // gizli pencere vb.: varsayilan gunduz
  }
  return 'light'
}

let current: Theme = initial()
const listeners = new Set<() => void>()

function apply() {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.classList.toggle('dark', current === 'dark')
  root.style.colorScheme = current
}
apply()

export function setTheme(t: Theme) {
  if (t === current) return
  current = t
  try {
    window.localStorage.setItem(KEY, t)
  } catch {
    // saklanamazsa yalniz bu oturumda gecerli
  }
  if (typeof document !== 'undefined') {
    const root = document.documentElement
    root.classList.add('theme-fade')
    apply()
    window.setTimeout(() => root.classList.remove('theme-fade'), 500)
  }
  listeners.forEach((l) => l())
}

const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, () => current, () => 'light')
}
