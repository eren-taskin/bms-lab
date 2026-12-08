import { sfx } from './sound'
import { setTheme, useTheme, type Theme } from './theme'

const SUN =
  'M6 3.7a2.3 2.3 0 1 0 0 4.6a2.3 2.3 0 1 0 0-4.6M6 .8v1M6 10.2v1M.8 6h1M10.2 6h1M2.3 2.3l.7.7M9 9l.7.7M2.3 9.7l.7-.7M9 3l.7-.7'
const MOON = 'M10.2 7.4A4.6 4.6 0 0 1 4.6 1.8a4.6 4.6 0 1 0 5.6 5.6z'

const THEMES: { key: Theme; label: string; icon: string }[] = [
  { key: 'light', label: 'Gündüz', icon: SUN },
  { key: 'dark', label: 'Gece', icon: MOON },
]

/** Gunduz / gece secici: secili tarafa kayan Apple tarzi bolmeli denetim (robot-kol-sanal-lab TopBar.tsx). */
export function ThemeSwitch() {
  const theme = useTheme()
  return (
    <div role="radiogroup" aria-label="Görünüm" className="theme-switch">
      <span
        aria-hidden="true"
        className="theme-switch-thumb"
        style={{ transform: theme === 'dark' ? 'translateX(100%)' : 'none' }}
      />
      {THEMES.map((t) => {
        const active = theme === t.key
        return (
          <button
            key={t.key}
            type="button"
            role="radio"
            aria-checked={active}
            title={t.label}
            aria-label={t.label}
            className={`theme-switch-btn ${active ? 'active' : ''}`}
            onClick={() => {
              if (theme !== t.key) sfx.theme(t.key === 'dark')
              setTheme(t.key)
            }}
          >
            <svg
              viewBox="0 0 12 12"
              width="12"
              height="12"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d={t.icon} />
            </svg>
          </button>
        )
      })}
    </div>
  )
}
