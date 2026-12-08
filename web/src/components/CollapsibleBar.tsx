import { useState, type ReactNode } from 'react'

interface Props {
  title: string
  /** Kapaliyken (ve acikken) basligin yaninda gorunen canli tek satir ozet. */
  summary?: string
  /** Varsayilan acik mi (kontrolsuz kullanim icin). */
  defaultOpen?: boolean
  /** Kontrollu kullanim icin. */
  open?: boolean
  onToggle?: (next: boolean) => void
  /** Baslik saginda ek dugmeler (or. Kaydiricilar / Canli kosu). */
  actions?: ReactNode
  children: ReactNode
  className?: string
}

/**
 * robot-kol-sanal-lab Disclosure.tsx ile ayni yumusak 0fr <-> 1fr acilir-kapanir bar.
 * Ekrani kalabaliklastirmadan ileri ayar ve tablolari tek tikla acar/kapatir.
 */
export function CollapsibleBar({
  title,
  summary,
  defaultOpen = false,
  open: controlledOpen,
  onToggle,
  actions,
  children,
  className = '',
}: Props) {
  const [innerOpen, setInnerOpen] = useState(defaultOpen)
  const isOpen = controlledOpen ?? innerOpen

  function toggle() {
    const next = !isOpen
    if (controlledOpen === undefined) setInnerOpen(next)
    onToggle?.(next)
  }

  return (
    <section className={`cbar ${isOpen ? 'open' : ''} ${className}`}>
      <div className="cbar-head">
        <button type="button" className="cbar-trigger" aria-expanded={isOpen} onClick={toggle}>
          <svg
            viewBox="0 0 12 12"
            className={`cbar-chevron ${isOpen ? 'open' : ''}`}
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4.2 2.4 7.8 6 4.2 9.6" />
          </svg>
          <span className="cbar-title">{title}</span>
          {summary && <span className="cbar-summary">{summary}</span>}
        </button>
        {actions && (
          <div className="cbar-actions" onClick={(e) => e.stopPropagation()}>
            {actions}
          </div>
        )}
      </div>

      <div className={`cbar-collapse ${isOpen ? 'open' : ''}`}>
        <div className="cbar-collapse-inner">
          <div className="cbar-body">{children}</div>
        </div>
      </div>
    </section>
  )
}
