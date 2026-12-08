import { useMemo, useState } from 'react'
import { useFirmware } from '../code/firmwareStore'
import { ALL_ROLE_TASKS, OWNER_META, SYSTEM_BLOCKS, type BlockOwner, type RoleChecklistItem } from './systemBlocks'

interface Props {
  completedIds: ReadonlySet<string>
  onToggleTask: (taskId: string) => void
  onSelectBlock: (blockId: string) => void
  selectedBlockId: string
}

type FilterOwner = 'all' | BlockOwner

const KIND_LABELS: Record<RoleChecklistItem['kind'], { label: string; cls: string }> = {
  design: { label: 'TASARLA', cls: 'kind-design' },
  measure: { label: 'ÖLÇ', cls: 'kind-measure' },
  control: { label: 'KONTROL ET', cls: 'kind-control' },
  hardware: { label: 'DONANIM', cls: 'kind-hardware' },
}

/**
 * "Benim Rolum" gorunumu: Kontrol ve gomulu muhendisi olarak neyi tasarlayacagim,
 * neyi olcecegim ve neyi kontrol edecegim; donanim ekibinin isiyle renk kodlu olarak
 * tek sayfada blok blok yapilacaklar listesi.
 */
export function MyRoleView({ completedIds, onToggleTask, onSelectBlock, selectedBlockId }: Props) {
  const fw = useFirmware()
  const [filter, setFilter] = useState<FilterOwner>('all')

  const counts = useMemo(() => {
    const byOwner: Record<BlockOwner, { total: number; done: number }> = {
      embedded: { total: 0, done: 0 },
      shared: { total: 0, done: 0 },
      hardware: { total: 0, done: 0 },
    }
    const byKind = { design: 0, measure: 0, control: 0 }
    for (const t of ALL_ROLE_TASKS) {
      byOwner[t.owner].total += 1
      if (completedIds.has(t.id)) byOwner[t.owner].done += 1
      if (t.owner !== 'hardware' && t.kind !== 'hardware') {
        byKind[t.kind] += 1
      }
    }
    return { byOwner, byKind }
  }, [completedIds])

  const filteredBlocks = useMemo(() => {
    return SYSTEM_BLOCKS.map((block) => ({
      block,
      tasks: block.roleTasks.filter((t) => filter === 'all' || t.owner === filter),
    })).filter((g) => g.tasks.length > 0)
  }, [filter])

  return (
    <section className="role-view" aria-label="Benim rolüm yapılacaklar listesi">
      {/* 3+1 ozet karolari: Tasarla / Olc / Kontrol et + Donanim */}
      <div className="role-summary-grid">
        <div className="role-summary-card" style={{ borderColor: OWNER_META.embedded.color }}>
          <div className="role-summary-kicker" style={{ color: OWNER_META.embedded.color }}>
            BENİM İŞİM · KONTROL &amp; GÖMÜLÜ
          </div>
          <div className="role-summary-nums">
            <strong>
              {counts.byOwner.embedded.done}/{counts.byOwner.embedded.total}
            </strong>
            <span>tamamlandı</span>
          </div>
          <p className="role-summary-desc">
            {counts.byKind.design} tasarım · {counts.byKind.measure} ölçüm · {counts.byKind.control} kontrol görevi (ortak
            arayüzler dahil).
          </p>
        </div>

        <div className="role-summary-card" style={{ borderColor: OWNER_META.shared.color }}>
          <div className="role-summary-kicker" style={{ color: OWNER_META.shared.color }}>
            ORTAK ARAYÜZ · DONANIM + GÖMÜLÜ
          </div>
          <div className="role-summary-nums">
            <strong>
              {counts.byOwner.shared.done}/{counts.byOwner.shared.total}
            </strong>
            <span>tamamlandı</span>
          </div>
          <p className="role-summary-desc">
            Şönt, gerilim bölücü, NTC yerleşimi ve AFE seçimi: donanım ekibiyle birlikte netleştireceğin sınır noktaları.
          </p>
        </div>

        <div className="role-summary-card" style={{ borderColor: OWNER_META.hardware.color }}>
          <div className="role-summary-kicker" style={{ color: OWNER_META.hardware.color }}>
            DONANIM / MEKANİK EKİBİ
          </div>
          <div className="role-summary-nums">
            <strong>
              {counts.byOwner.hardware.done}/{counts.byOwner.hardware.total}
            </strong>
            <span>hazır</span>
          </div>
          <p className="role-summary-desc">
            Hücre puntalama, modül mekaniği, baralar, 100 A sigorta, HV/LV izolasyon PCB ve kontaktör güç katı.
          </p>
        </div>
      </div>

      {/* Filtre cubugu */}
      <div className="role-filter-bar">
        <span className="pack-section-label">Blok Blok Yapılacaklar Listesi</span>
        <div className="pack-pills">
          <button type="button" className={`pack-pill ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>
            Tümü ({ALL_ROLE_TASKS.length})
          </button>
          <button
            type="button"
            className={`pack-pill ${filter === 'embedded' ? 'active' : ''}`}
            onClick={() => setFilter('embedded')}
          >
            Benim işim ({counts.byOwner.embedded.total})
          </button>
          <button
            type="button"
            className={`pack-pill ${filter === 'shared' ? 'active-violet' : ''}`}
            onClick={() => setFilter('shared')}
          >
            Ortak arayüz ({counts.byOwner.shared.total})
          </button>
          <button
            type="button"
            className={`pack-pill ${filter === 'hardware' ? 'active-amber' : ''}`}
            onClick={() => setFilter('hardware')}
          >
            Donanım ekibi ({counts.byOwner.hardware.total})
          </button>
        </div>
      </div>

      {/* Blok blok gorev kartlari */}
      <div className="role-blocks-grid">
        {filteredBlocks.map(({ block, tasks }) => {
          const isSelected = selectedBlockId === block.id
          return (
            <article
              key={block.id}
              className={`role-block-card ${isSelected ? 'selected' : ''}`}
              style={{ borderLeftColor: OWNER_META[block.owner].color }}
            >
              <div className="role-block-head">
                <button type="button" className="role-block-title-btn" onClick={() => onSelectBlock(block.id)}>
                  <strong>{block.shortName}</strong>
                  <span className="pack-muted"> · {block.title}</span>
                </button>
                <span className="role-owner-pill" style={{ color: OWNER_META[block.owner].color }}>
                  {OWNER_META[block.owner].short}
                </span>
              </div>

              <ul className="role-task-list">
                {tasks.map((task) => {
                  const checked = completedIds.has(task.id)
                  const kind = KIND_LABELS[task.kind]
                  return (
                    <li key={task.id} className={`role-task-item owner-${task.owner} ${checked ? 'done' : ''}`}>
                      <label className="role-task-check">
                        <input type="checkbox" checked={checked} onChange={() => onToggleTask(task.id)} />
                        <span className={`role-kind-tag ${kind.cls}`}>{kind.label}</span>
                        <span className="role-task-text">{task.text}</span>
                      </label>
                      {(task.codeFile || task.lessonId) && (
                        <div className="role-task-links">
                          {task.codeFile && (
                            <button
                              type="button"
                              className="role-mini-link"
                              onClick={() => fw.openCodeFile(task.codeFile!)}
                            >
                              {'</>'} {task.codeFile.split('/')[1]}
                            </button>
                          )}
                          {task.lessonId && (
                            <button
                              type="button"
                              className="role-mini-link"
                              onClick={() => fw.openLesson(task.lessonId!)}
                            >
                              📖 Ders
                            </button>
                          )}
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </article>
          )
        })}
      </div>
    </section>
  )
}
