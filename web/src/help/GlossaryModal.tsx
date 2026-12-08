import { useEffect, useMemo, useState } from 'react'
import { GLOSSARY_CATEGORIES, GLOSSARY_LIST, type GlossaryCategory } from './glossary'

interface Props {
  open: boolean
  onClose: () => void
}

const PROV_LABEL = {
  report: 'Ara rapor',
  assumption: 'Lab varsayımı',
  concept: 'Temel kavram',
} as const

/** Aranabilir, kategori filtreli BMS ve Gomulu Kisaltmalar Sozlugu. */
export function GlossaryModal({ open, onClose }: Props) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<GlossaryCategory | 'all'>('all')

  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR')
    return GLOSSARY_LIST.filter((e) => {
      if (category !== 'all' && e.category !== category) return false
      if (!q) return true
      return (
        e.term.toLocaleLowerCase('tr-TR').includes(q) ||
        e.expansion.toLocaleLowerCase('tr-TR').includes(q) ||
        e.short.toLocaleLowerCase('tr-TR').includes(q) ||
        e.detail.toLocaleLowerCase('tr-TR').includes(q)
      )
    })
  }, [query, category])

  if (!open) return null

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="BMS Sözlük" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <h2>BMS &amp; Gömülü Sözlüğü</h2>
            <p className="pack-sub">Kısaltmalar, sensörler ve koruma terimleri — BMS bilmeyen bir mühendis için sade rehber</p>
          </div>
          <button type="button" className="pack-pill" onClick={onClose}>
            Kapat (Esc)
          </button>
        </header>

        <div className="modal-controls">
          <input
            type="search"
            className="modal-search"
            placeholder="Ara… (ör. WCET, şönt, AFE, OCV, VDDA)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          <div className="pack-pills">
            <button
              type="button"
              className={`pack-pill ${category === 'all' ? 'active' : ''}`}
              onClick={() => setCategory('all')}
            >
              Tümü ({GLOSSARY_LIST.length})
            </button>
            {(Object.entries(GLOSSARY_CATEGORIES) as [GlossaryCategory, string][]).map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={`pack-pill ${category === k ? 'active' : ''}`}
                onClick={() => setCategory(k)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="glossary-grid">
          {filtered.map((entry) => (
            <article key={entry.key} className="glossary-item">
              <div className="glossary-item-head">
                <strong>{entry.term}</strong>
                <span className={`infotip-tag infotip-tag-${entry.provenance}`}>{PROV_LABEL[entry.provenance]}</span>
              </div>
              <div className="glossary-expansion">{entry.expansion}</div>
              <p className="glossary-short">{entry.short}</p>
              <p className="glossary-detail">{entry.detail}</p>
            </article>
          ))}
          {filtered.length === 0 && <p className="pack-note">Aramanla eşleşen terim bulunamadı.</p>}
        </div>
      </div>
    </div>
  )
}
