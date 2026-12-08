/**
 * Fiziksel paket paneli. Şimdilik ara rapordaki yapının özeti; hücre yerleşimi,
 * sıcaklıklar ve sürüklenebilir NTC'ler bir sonraki adımda (2c) gelecek.
 */
export function PackPanel() {
  return (
    <section className="pack-panel">
      <h2>Fiziksel paket</h2>
      <p className="small">
        35S8P, 280 × Molicel P30B. Modüller <strong>4 × 8S8P + 1 × 3S8P</strong> (ara rapor Tablo 1).
      </p>
      <p className="small">
        Modül başına en az iki NTC: merkez ve kenar (Tablo 2). Şarjda 0–45 °C, deşarjda ≤ 60 °C.
      </p>
      <p className="muted small">
        <span className="badge">Planlı</span> Hücre yerleşimi, hücre sıcaklıkları, NTC sürükle-bırak ve OT koruması 2c adımında
        eklenecek. Şu an bu panel yalnız bilgi gösteriyor.
      </p>
    </section>
  )
}
