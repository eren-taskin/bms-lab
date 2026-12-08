import { useFirmware } from '../code/firmwareStore'
import { OWNER_META, type BlockProvenance, type SystemBlockInfo } from './systemBlocks'

interface Props {
  block: SystemBlockInfo
}

const PROV_META: Record<BlockProvenance, { label: string; cls: string }> = {
  report: { label: 'Ara rapor (30.11.2026)', cls: 'tag-report' },
  assumption: { label: 'Lab varsayımı', cls: 'tag-assumption' },
  uncertain: { label: 'Raporda belirsiz / seçilmedi', cls: 'tag-uncertain' },
}

/**
 * Haritada bir bloga tiklayinca acilan rehber yan paneli.
 * 6 temel soruyu cevaplar: Bu ne / Ne yapar / Neyi TASARLARIM / Neyi OLCERIM / Neyi KONTROL EDERIM / Hata olursa ne olur?
 * Altinda ilgili C dosyasina ve derse dogrudan baglantilar bulunur.
 */
export function BlockDetailPanel({ block }: Props) {
  const fw = useFirmware()
  const owner = OWNER_META[block.owner]
  const prov = PROV_META[block.provenance]

  return (
    <aside className="detail-panel" aria-label={`Blok detayı: ${block.title}`}>
      <header className="detail-header">
        <div className="detail-badges">
          <span className="detail-owner-badge" style={{ borderColor: owner.color, color: owner.color }}>
            <span className="detail-owner-dot" style={{ background: owner.color }} />
            {owner.label}
          </span>
          <span className={`detail-prov-badge ${prov.cls}`}>{prov.label}</span>
        </div>
        <h2>{block.title}</h2>
        <p className="pack-sub">{block.subtitle}</p>
      </header>

      <div className="detail-body">
        <section className="detail-section">
          <h3>Bu ne? Neden var?</h3>
          <p>{block.whatIsIt}</p>
        </section>

        <section className="detail-section">
          <h3>Ne ölçer / Ne yapar?</h3>
          <p>{block.whatItDoes}</p>
        </section>

        <section className="detail-section detail-role-grid">
          <div className="detail-role-card role-design">
            <h4>Neyi TASARLARIM?</h4>
            <p>{block.whatIDesign}</p>
          </div>
          <div className="detail-role-card role-measure">
            <h4>Neyi ÖLÇERİM?</h4>
            <p>{block.whatIMeasure}</p>
          </div>
          <div className="detail-role-card role-control">
            <h4>Neyi KONTROL EDERİM?</h4>
            <p>{block.whatIControl}</p>
          </div>
        </section>

        <section className="detail-section detail-failure">
          <h3>Hata olursa ne olur?</h3>
          <p>{block.onFailure}</p>
        </section>

        <section className="detail-section">
          <h3>Temel Değerler ve Kaynaklar</h3>
          <ul className="detail-kv-list">
            {block.keyValues.map((kv) => (
              <li key={kv.label}>
                <span className="detail-kv-label">{kv.label}</span>
                <span className="detail-kv-right">
                  <strong>{kv.value}</strong>
                  <span className={`detail-mini-tag ${PROV_META[kv.source].cls}`}>
                    {kv.source === 'report' ? 'Rapor' : kv.source === 'assumption' ? 'Lab vars.' : 'Belirsiz'}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="detail-section detail-links">
          <h3>Kod ve Ders Bağlantıları</h3>
          {block.codeFiles.length === 0 && block.lessons.length === 0 ? (
            <p className="pack-muted">Bu blok saf donanım/mekanik katmanında; doğrudan C dosyası yok.</p>
          ) : (
            <div className="detail-link-group">
              {block.codeFiles.map((f) => (
                <button key={f.path} type="button" className="pack-pill active" onClick={() => fw.openCodeFile(f.path)}>
                  {'</>'} {f.label}
                </button>
              ))}
              {block.lessons.map((l) => (
                <button key={l.id} type="button" className="pack-pill active-violet" onClick={() => fw.openLesson(l.id)}>
                  📖 {l.label}
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </aside>
  )
}
