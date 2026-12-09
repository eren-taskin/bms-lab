import { useState } from 'react'
import { InfoTip } from '../help/InfoTip'
import type { CommFrame, FieldProvenance } from './commFrames'

interface Props {
  frames: readonly CommFrame[]
  selectedFrameId: string
  onSelectFrame: (id: string) => void
  playing: boolean
  onTogglePlay: () => void
  aliveCounter: number
}

const PROV_LABEL: Record<FieldProvenance, { text: string; cls: string }> = {
  report: { text: 'Ara rapor', cls: 'tag-report' },
  assumption: { text: 'Lab vars.', cls: 'tag-assumption' },
  proposal: { text: 'Lab önerisi', cls: 'tag-uncertain' },
}

/**
 * Haberlesme gorunumu alt paneli: Slave->Master ve Master->Arac CAN paket akisi
 * ve tiklaninca 8 bayti alan alan cozen Cerceve Cozucu (Frame Inspector).
 */
export function FrameInspector({
  frames,
  selectedFrameId,
  onSelectFrame,
  playing,
  onTogglePlay,
  aliveCounter,
}: Props) {
  const [hoverByte, setHoverByte] = useState<number | null>(null)
  const selected = frames.find((f) => f.id === selectedFrameId) ?? frames[0]
  const slaveFrames = frames.filter((f) => f.link === 'slave_to_master')
  const canFrames = frames.filter((f) => f.link === 'master_to_vehicle')

  return (
    <section className="comm-panel" aria-label="Haberleşme paketleri ve çerçeve çözücü">
      {/* Kural 2 & 3 uyarisi: CAN ID ve Slave AFE protokolu raporda henuz tanimsiz */}
      <div className="comm-disclaimer" role="note">
        <span className="detail-prov-badge tag-uncertain">Lab önerisi · raporda tanımsız</span>
        <span>
          Ara raporda yalnız <strong>5 slave kartı</strong> ve <strong>100 ms CAN görev periyodu</strong> tanımlıdır. Aşağıdaki
          mesaj ID&apos;leri (<code>0x180–0x183</code>) ve bayt yerleşimi eğitim amaçlı taslak öneridir (<code>bms_task_can_step</code>{' '}
          henüz bilerek boştur).
        </span>
      </div>

      <div className="comm-grid">
        {/* Sol: Akan paket listesi */}
        <div className="trace-card comm-list-card">
          <div className="trace-head">
            <div className="trace-head-left">
              <span className="pack-section-label">Paket Akışı</span>
              <InfoTip termKey="CAN" />
            </div>
            <div className="pack-pills">
              <span className="pack-muted">Sayaç #{aliveCounter & 0x0f}</span>
              <button type="button" className={`pack-pill ${playing ? 'active' : ''}`} onClick={onTogglePlay}>
                {playing ? '⏸ Akışı duraklat' : '▶ Akışı oynat'}
              </button>
            </div>
          </div>

          <div className="comm-group">
            <div className="comm-group-label">Slave (AFE) → İzolasyon → Master</div>
            <div className="comm-packet-list">
              {slaveFrames.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`comm-packet-btn ${selected?.id === f.id ? 'selected' : ''}`}
                  onClick={() => onSelectFrame(f.id)}
                >
                  <span className="comm-packet-top">
                    <code className="comm-id-chip chip-slave">{f.frameIdHex}</code>
                    <strong>{f.name}</strong>
                    <span className="pack-muted">{f.period_ms} ms</span>
                  </span>
                  <span className="comm-packet-summary">{f.summary}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="comm-group">
            <div className="comm-group-label">Master MCU → CAN → Araç (VCU / Sürücü)</div>
            <div className="comm-packet-list">
              {canFrames.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`comm-packet-btn ${selected?.id === f.id ? 'selected' : ''}`}
                  onClick={() => onSelectFrame(f.id)}
                >
                  <span className="comm-packet-top">
                    <code className="comm-id-chip chip-can">{f.frameIdHex}</code>
                    <strong>{f.name}</strong>
                    <span className="pack-muted">{f.period_ms} ms</span>
                  </span>
                  <span className="comm-packet-summary">{f.summary}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Sag: Secili cercevenin 8 baytlik cozucusu */}
        {selected && (
          <div className="trace-card comm-inspector-card">
            <div className="comm-inspector-head">
              <div>
                <div className="comm-inspector-title">
                  <code className={`comm-id-chip ${selected.link === 'slave_to_master' ? 'chip-slave' : 'chip-can'}`}>
                    {selected.frameIdHex}
                  </code>
                  <h3>{selected.name}</h3>
                  <span className="pack-muted">DLC {selected.dlc} bayt</span>
                </div>
                <p className="pack-sub">
                  {selected.directionLabel} · {selected.periodNote}
                </p>
              </div>
            </div>

            {/* 8 baytlik ham hex seridi */}
            <div className="comm-hex-strip" role="list" aria-label="Çerçeve veri baytları">
              {selected.hexBytes.map((hex, idx) => {
                const ownerField = selected.fields.find((fld) => fld.byteIndices.includes(idx))
                const isHover = hoverByte === idx
                return (
                  <button
                    key={idx}
                    type="button"
                    role="listitem"
                    className={`comm-byte-cell ${isHover ? 'active' : ''}`}
                    title={ownerField ? `B${idx}: ${ownerField.name} (${ownerField.physicalValue})` : `B${idx}`}
                    onMouseEnter={() => setHoverByte(idx)}
                    onMouseLeave={() => setHoverByte(null)}
                    onClick={() => setHoverByte(idx === hoverByte ? null : idx)}
                  >
                    <span className="comm-byte-idx">B{idx}</span>
                    <strong className="comm-byte-val">{hex}</strong>
                  </button>
                )
              })}
            </div>

            {/* Alan alan cozum tablosu */}
            <table className="pack-table comm-fields-table">
              <thead>
                <tr>
                  <th>Bayt</th>
                  <th>Alan</th>
                  <th>Ham</th>
                  <th>Ölçek / Kural</th>
                  <th>Değer</th>
                </tr>
              </thead>
              <tbody>
                {selected.fields.map((fld) => {
                  const isHighlighted = hoverByte !== null && fld.byteIndices.includes(hoverByte)
                  const prov = PROV_LABEL[fld.provenance]
                  return (
                    <tr
                      key={fld.byteRange + fld.name}
                      className={isHighlighted ? 'selected' : undefined}
                      onMouseEnter={() => setHoverByte(fld.byteIndices[0] ?? null)}
                      onMouseLeave={() => setHoverByte(null)}
                    >
                      <td className="comm-mono">{fld.byteRange}</td>
                      <td>
                        <strong>{fld.name}</strong>{' '}
                        <span className={`detail-mini-tag ${prov.cls}`}>{prov.text}</span>
                      </td>
                      <td className="comm-mono">{fld.rawHex}</td>
                      <td className="pack-muted">{fld.formula}</td>
                      <td className="num">
                        <strong>{fld.physicalValue}</strong>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}
