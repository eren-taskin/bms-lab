import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { GLOSSARY } from './glossary'

interface Props {
  /** Sozluk anahtari (GLOSSARY icinde). */
  termKey?: string
  /** Sozlukte olmayan ozel baslik/aciklama icin dogrudan metin. */
  title?: string
  text?: string
  provenanceLabel?: string
  /** Kisa rozet olarak mi yoksa yalniz ? dugmesi olarak mi gosterilsin. */
  label?: string
}

const PROVENANCE_TEXT: Record<string, string> = {
  report: 'Ara rapor (30.11.2026)',
  assumption: 'Lab varsayımı',
  concept: 'Temel kavram',
}

interface PopoverPos {
  top: number
  left: number
  width: number
}

/**
 * Tablo basliklarina, sayilara ve kisaltmalara eklenen "bu ne demek?" bilgi balonu.
 * Portal + viewport sinir hesabi kullanir; hicbir kartin overflow:hidden kenari tarafindan kesilmez
 * ve ekran kenarlarindan tasmaz.
 */
export function InfoTip({ termKey, title, text, provenanceLabel, label }: Props) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<PopoverPos | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const popRef = useRef<HTMLDivElement>(null)
  const id = useId()
  const entry = termKey ? GLOSSARY[termKey] : undefined

  const heading = title ?? (entry ? `${entry.term} — ${entry.expansion}` : 'Bilgi')
  const body = text ?? entry?.short ?? ''
  const detail = entry?.detail
  const badge = provenanceLabel ?? (entry ? PROVENANCE_TEXT[entry.provenance] : undefined)

  const updatePosition = useCallback(() => {
    const btn = btnRef.current
    if (!btn) return
    const rect = btn.getBoundingClientRect()
    const margin = 12
    const popWidth = Math.min(320, window.innerWidth - margin * 2)
    const measuredH = popRef.current?.offsetHeight ?? 170

    let left = rect.left
    if (left + popWidth > window.innerWidth - margin) {
      left = window.innerWidth - margin - popWidth
    }
    if (left < margin) left = margin

    const spaceBelow = window.innerHeight - rect.bottom - margin
    const spaceAbove = rect.top - margin
    let top = rect.bottom + 8
    if (spaceBelow < measuredH && spaceAbove > spaceBelow) {
      top = Math.max(margin, rect.top - measuredH - 8)
    } else if (top + measuredH > window.innerHeight - margin) {
      top = Math.max(margin, window.innerHeight - margin - measuredH)
    }

    setPos({ top, left, width: popWidth })
  }, [])

  useLayoutEffect(() => {
    if (!open) return
    updatePosition()
    // Popover gercek yuksekligi DOM'a yazildiktan sonra bir kez daha hassas hizala.
    const raf = window.requestAnimationFrame(updatePosition)
    return () => window.cancelAnimationFrame(raf)
  }, [open, updatePosition])

  useEffect(() => {
    if (!open) return
    function onDocMouseDown(e: MouseEvent) {
      const target = e.target as Node
      if (btnRef.current?.contains(target) || popRef.current?.contains(target)) return
      setOpen(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    function onViewportChange() {
      updatePosition()
    }
    document.addEventListener('mousedown', onDocMouseDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', onViewportChange)
    window.addEventListener('scroll', onViewportChange, true)
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onViewportChange)
      window.removeEventListener('scroll', onViewportChange, true)
    }
  }, [open, updatePosition])

  return (
    <span className="infotip-wrap">
      <button
        ref={btnRef}
        type="button"
        className={label ? 'infotip-trigger infotip-trigger-label' : 'infotip-trigger'}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={`Bu ne demek: ${heading}`}
        title={entry ? `${entry.term}: ${entry.short}` : body}
        onClick={(e) => {
          e.stopPropagation()
          setOpen((v) => !v)
        }}
      >
        {label ? (
          <>
            <span>{label}</span>
            <span className="infotip-q" aria-hidden="true">
              ?
            </span>
          </>
        ) : (
          '?'
        )}
      </button>
      {open &&
        createPortal(
          <div
            ref={popRef}
            id={id}
            role="tooltip"
            className="infotip-popover"
            style={
              pos
                ? { top: `${pos.top}px`, left: `${pos.left}px`, width: `${pos.width}px` }
                : { top: '-9999px', left: '-9999px', width: '320px' }
            }
            onClick={(e) => e.stopPropagation()}
          >
            <div className="infotip-head">
              <strong>{heading}</strong>
              {badge && <span className={`infotip-tag infotip-tag-${entry?.provenance ?? 'concept'}`}>{badge}</span>}
            </div>
            <div className="infotip-body">{body}</div>
            {detail && <div className="infotip-detail">{detail}</div>}
          </div>,
          document.body,
        )}
    </span>
  )
}
