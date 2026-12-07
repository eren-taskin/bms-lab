// Laboratuvar bolumleri. Durumlar plandaki faz takvimini yansitir; hicbiri
// henuz uygulanmis degildir (Faz 0 iskeleti).
export type LabStatus = 'planned' | 'in-progress' | 'available'

export interface LabSection {
  id: string
  title: string
  targetRelease: string
  status: LabStatus
}

export const labSections: readonly LabSection[] = [
  { id: 'embedded', title: 'Gömülü Sistemler Labı', targetRelease: 'v0.1', status: 'planned' },
  { id: 'battery-model', title: 'Batarya Modelleme Labı', targetRelease: 'v0.1', status: 'planned' },
  { id: 'estimation-control', title: 'Kestirim ve Kontrol Labı', targetRelease: 'v0.1', status: 'planned' },
  { id: 'physical-bms', title: 'Fiziksel BMS', targetRelease: 'v0.2', status: 'planned' },
  { id: 'hardware', title: 'Donanım Bağlantısı', targetRelease: 'v0.3', status: 'planned' },
  { id: 'journal', title: 'Gelişim ve Araştırma', targetRelease: 'v0.1', status: 'planned' },
]

export function statusLabel(status: LabStatus): string {
  switch (status) {
    case 'planned':
      return 'Planlı'
    case 'in-progress':
      return 'Geliştiriliyor'
    case 'available':
      return 'Kullanılabilir'
  }
}
