import { useState } from 'react'
import type { HintLadder as HintLadderType } from './types'

interface Props {
  ladder: HintLadderType
}

const LEVEL_TITLES = [
  'Seviye 1 · Nasıl düşünmeli?',
  'Seviye 2 · Kavram ve fonksiyon',
  'Seviye 3 · Sözde kod (Pseudocode)',
  'Seviye 4 · Eksik kod parçası',
  'Seviye 5 · Tam çözüm ve açıklama',
]

/**
 * 5 seviyeli asamali ipucu bileseni (OGRETIM-PLANI.md Bolum 5.8).
 * Hazir cozum varsayilan olarak gizlidir; ogrenci istedigi seviyeye kadar kademeli acar.
 */
export function HintLadder({ ladder }: Props) {
  const [revealed, setRevealed] = useState(0)

  return (
    <section className="edu-card">
      <div className="edu-card-head">
        <div>
          <span className="edu-pill-tag edu-pill-muted">Aşamalı İpucu (5 Seviye)</span>
          <h3>{ladder.title}</h3>
        </div>
        <div className="pack-pills">
          <button
            type="button"
            className="pack-pill active"
            disabled={revealed >= 5}
            onClick={() => setRevealed((r) => Math.min(5, r + 1))}
          >
            {revealed === 0 ? 'İpucu 1’i Göster' : revealed < 5 ? `Seviye ${revealed + 1}’i Aç` : 'Tüm seviyeler açık'}
          </button>
          {revealed > 0 && (
            <button type="button" className="pack-pill" onClick={() => setRevealed(0)}>
              Gizle
            </button>
          )}
        </div>
      </div>

      <p className="edu-body-text">{ladder.problemStatement}</p>

      <pre className="edu-code-block">{ladder.starterCode}</pre>

      {revealed === 0 ? (
        <p className="edu-muted-line">
          Tam çözüm varsayılan olarak gizlidir. Önce kendin düşün; takıldığın yerde tek tek seviye açabilirsin.
        </p>
      ) : (
        <ol className="edu-hint-list">
          {ladder.levels.slice(0, revealed).map((text, idx) => (
            <li key={idx} className={`edu-hint-item ${idx === 4 ? 'full-solution' : ''}`}>
              <div className="edu-hint-title">{LEVEL_TITLES[idx]}</div>
              <pre className="edu-hint-body">{text}</pre>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
