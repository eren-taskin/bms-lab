export type BlockOwner = 'embedded' | 'hardware' | 'shared'
export type BlockZone = 'hv' | 'iso' | 'lv'
export type BlockProvenance = 'report' | 'assumption' | 'uncertain'

export interface BlockKeyValue {
  label: string
  value: string
  source: BlockProvenance
}

export interface RoleChecklistItem {
  id: string
  blockId: string
  owner: BlockOwner
  kind: 'design' | 'measure' | 'control' | 'hardware'
  text: string
  codeFile?: string
  lessonId?: string
}

export interface SystemBlockInfo {
  id: string
  shortName: string
  title: string
  subtitle: string
  zone: BlockZone
  owner: BlockOwner
  provenance: BlockProvenance
  /** 6 pedagojik soru */
  whatIsIt: string
  whatItDoes: string
  whatIDesign: string
  whatIMeasure: string
  whatIControl: string
  onFailure: string
  keyValues: BlockKeyValue[]
  codeFiles: { path: string; label: string }[]
  lessons: { id: string; label: string }[]
  roleTasks: RoleChecklistItem[]
}

export const OWNER_META: Record<BlockOwner, { label: string; short: string; color: string; description: string }> = {
  embedded: {
    label: 'Benim işim (Kontrol & Gömülü)',
    short: 'Gömülü & Kontrol',
    color: 'var(--owner-embedded)',
    description: 'STM32 yazılımı, ADC/DMA okuma, koruma mantığı, SOC algoritması, RTOS zamanlaması ve CAN haberleşmesi.',
  },
  shared: {
    label: 'Ortak arayüz (Donanım + Gömülü)',
    short: 'Ortak Arayüz',
    color: 'var(--owner-shared)',
    description: 'Donanımın ürettiği sinyali/bölücüyü/NTC yerleşimini ve eşik bütçesini birlikte belirlediğimiz sınır blokları.',
  },
  hardware: {
    label: 'Donanım / Mekanik ekibi',
    short: 'Donanım Ekibi',
    color: 'var(--owner-hardware)',
    description: 'Hücre montajı, puntalama, bara, sigorta, yüksek gerilim kablolaması ve PCB güç katı tasarımı.',
  },
}

/**
 * Sistem Haritasi uzerindeki 15 temel blogun BMS'e yeni baslayan bir kontrol/gomulu muhendisi
 * icin sade, gercek ara rapor verilerine dayali aciklamalari ve rol gorev listesi.
 */
export const SYSTEM_BLOCKS: readonly SystemBlockInfo[] = [
  {
    id: 'cells',
    shortName: '280 Hücre',
    title: 'Molicel P30B Hücreler (35S8P)',
    subtitle: '280 × 18650 · 3,0 Ah · 3,6 V nominal',
    zone: 'hv',
    owner: 'hardware',
    provenance: 'report',
    whatIsIt: 'Enerjiyi depolayan en küçük elektrokimyasal birim. Tek bir P30B hücresi 3,0 Ah kapasiteli ve 2,5–4,2 V aralığında çalışır.',
    whatItDoes: 'Deşarjda kimyasal enerjiyi elektriğe çevirip motora verir; şarjda geri depolar. İç direnci (R0) yüzünden akım geçtikçe ısınır.',
    whatIDesign: 'Hücre kimyasını seçmezsin; ama yazılımında hücrenin güvenli çalışma penceresini (2,50–4,22 V, 0–45 °C şarj, ≤ 60 °C deşarj) ve SOC modelini tasarlarsın.',
    whatIMeasure: 'Her 35 seri grubun gerilimini (±5 mV hedef), paket akımını ve modül sıcaklıklarını ölçersin.',
    whatIControl: 'Hücreyi doğrudan kontrol edemezsin; sınır aşılırsa kontaktörü açıp akımı keserek hücreyi korursun.',
    onFailure: '4,22 V üstünde lityum kaplama ve termal kaçak (yangın); 2,50 V altında bakır çözünmesi ve kalıcı kapasite kaybı; 0 °C altında şarjda iç kısa devre riski doğar.',
    keyValues: [
      { label: 'Hücre tipi', value: 'Molicel P30B (3,0 Ah)', source: 'report' },
      { label: 'Gerilim penceresi', value: '2,50 V – 4,20 V (OV 4,22 V)', source: 'report' },
      { label: 'İç direnç R0', value: '8,5 mΩ (Simscape varsayımı)', source: 'assumption' },
      { label: 'OCV eğrisi', value: 'Doğrusal 2,5–4,2 V (eğitim)', source: 'assumption' },
    ],
    codeFiles: [{ path: 'core/bms_params.h', label: 'bms_params.h (rapor sabitleri)' }],
    lessons: [{ id: '03-koruma-gecikme', label: 'Ders 03 · Koruma eşikleri' }],
    roleTasks: [
      {
        id: 'cells-hw-1',
        blockId: 'cells',
        owner: 'hardware',
        kind: 'hardware',
        text: '280 adet P30B hücresinin iç direnç/kapasite eşleştirmesi ve mekanik tutuculara dizilmesi.',
      },
      {
        id: 'cells-emb-1',
        blockId: 'cells',
        owner: 'embedded',
        kind: 'measure',
        text: 'HPPC/OCV deneyi yapıldığında eğitim varsayımı olan doğrusal OCV ve R0 tablosunu gerçek P30B verisiyle güncelle.',
        codeFile: 'core/bms_config.h',
      },
    ],
  },
  {
    id: 'modules',
    shortName: '5 Modül',
    title: 'Modüller (4×8S8P + 1×3S8P)',
    subtitle: 'Bakım ve izolasyon için 5 ayrı blok',
    zone: 'hv',
    owner: 'hardware',
    provenance: 'report',
    whatIsIt: '280 hücreyi tek dev blok yapmak tehlikeli ve bakımı zordur. Paket, her biri kendi slave kartına sahip 4 adet 8S8P ve 1 adet 3S8P modüle bölünür.',
    whatItDoes: '8 paralel hücre akımı paylaşır (8 × 3 Ah = 24 Ah, 8 × 9 A = 72 A şarj sınırı); 35 seri grup gerilimi 126 V nominal / 147 V maksimuma çıkarır.',
    whatIDesign: 'Yazılımda 5 modülün 35 seri kanalını ve modül bazlı NTC haritasını (hangi sensör hangi modülde) eşleştirirsin.',
    whatIMeasure: 'Her modülden 8 (son modülde 3) seri grup gerilimi ve en az 2 NTC sıcaklığı okursun.',
    whatIControl: 'Modüller arası gerilim farkı büyürse gelecekte pasif dengeleme (1 s görev) komutlarını yönetirsin.',
    onFailure: 'Bir seri gruptaki tek zayıf hücre tüm paketin sınırını belirler. Modül merkezinde soğutma zayıfsa komşu hücrelere ısı yayılır.',
    keyValues: [
      { label: 'Dizilim', value: '4×8S8P + 1×3S8P = 35S8P', source: 'report' },
      { label: 'Paket kapasitesi', value: '24 Ah (126 V nom / 147 V maks)', source: 'report' },
      { label: 'Isıl iletkenlik ağı', value: 'Lab varsayımı (raporda yok)', source: 'assumption' },
    ],
    codeFiles: [{ path: 'core/bms_config.h', label: 'bms_config.h' }],
    lessons: [{ id: '07-ntc-yerlesimi', label: 'Ders 07 · Fiziksel paket' }],
    roleTasks: [
      {
        id: 'mod-hw-1',
        blockId: 'modules',
        owner: 'hardware',
        kind: 'hardware',
        text: '4×8S8P + 1×3S8P modül mekaniği, yangın/izolasyon bölmeleri ve soğutma kanalının üretimi.',
      },
    ],
  },
  {
    id: 'busbar',
    shortName: 'Baralar',
    title: 'Bakır / Nikel Baralar ve HV Kablolar',
    subtitle: 'Yüksek akım taşıyıcı ana güç yolu',
    zone: 'hv',
    owner: 'hardware',
    provenance: 'report',
    whatIsIt: 'Hücreleri paralel/seri birleştiren ve modüller arasında 72–100 A düzeyinde akım taşıyan kalın metal şeritler.',
    whatItDoes: 'Akımı en düşük direnç ve ısı kaybıyla hücrelerden şönt, sigorta ve kontaktöre taşır.',
    whatIDesign: 'Bara kesitini donanım seçer; senin yazılımında bara gevşemesi/temas ısınması gibi anormallikleri sıcaklık ve gerilim düşümünden fark etme sorumluluğun vardır.',
    whatIMeasure: 'Doğrudan bara direncini ölçmezsin; ancak temas gevşerse yakın NTC\'de yerel sıcaklık sıçraması görürsün.',
    whatIControl: 'Bara kaynaklı aşırı ısınma OT sınırına ulaşırsa kontaktörü açarsın.',
    onFailure: 'Gevşek cıvata veya zayıf punta yerel temas direncini artırır (I²R ısınması), erime veya ark başlatabilir.',
    keyValues: [
      { label: 'Sürekli/şarj akımı', value: '≤ 72 A şarj · 100 A sigorta', source: 'report' },
      { label: 'Punta/bara ısı direnci', value: '16,5 mΩ ek ısı varsayımı', source: 'assumption' },
    ],
    codeFiles: [],
    lessons: [{ id: '07-ntc-yerlesimi', label: 'Ders 07 · Termal ağ' }],
    roleTasks: [
      {
        id: 'bus-hw-1',
        blockId: 'busbar',
        owner: 'hardware',
        kind: 'hardware',
        text: 'Yüksek akım baraları, torklu cıvata bağlantıları ve HV kablo izolasyonunun tamamlanması.',
      },
    ],
  },
  {
    id: 'shunt',
    shortName: 'Şönt 0,33 mΩ',
    title: 'Dört Uçlu (Kelvin) Akım Şöntü',
    subtitle: '0,33 mΩ · Ohm yasası ile akım → mV',
    zone: 'hv',
    owner: 'shared',
    provenance: 'report',
    whatIsIt: 'Ana güç hattına seri bağlanan, sıcaklıkla çok az değişen hassas 0,33 mΩ direnç.',
    whatItDoes: 'Üzerinden geçen paket akımını V = I · R ile milivolt sinyaline çevirir (50 A → 16,5 mV, 100 A → 33 mV).',
    whatIDesign: 'Donanımla birlikte şönt değerini (ısı kaybı vs ADC çözünürlüğü dengesi) doğrular, yazılımda gerçek şönt kalibrasyon katsayısını tanımlarsın.',
    whatIMeasure: 'Şöntün iki algılama (Kelvin) ucu arasındaki milivolt gerilimini AMC3302 + ADC üzerinden ölçersin.',
    whatIControl: 'Ölçülen şarj akımı 72 A\'i aşarsa kontaktörü açarsın; ayrıca bu akımı entegre ederek SOC hesaplarsın.',
    onFailure: 'Şönt direnci sıcaklıkla kayarsa veya Kelvin yerine 2 uçlu bağlanırsa akım ve SOC hesabında sürekli hata birikir.',
    keyValues: [
      { label: 'Direnç', value: '0,33 mΩ (4 uçlu Kelvin)', source: 'report' },
      { label: '50 A / 100 A çıkışı', value: '16,5 mV / 33,0 mV', source: 'report' },
      { label: 'Doğruluk hedefi', value: '≤ %1 (±122 A tam ölçek)', source: 'report' },
    ],
    codeFiles: [
      { path: 'core/bms_adc.c', label: 'bms_adc.c (Denklem 1)' },
      { path: 'core/bms_config.h', label: 'bms_config.h' },
    ],
    lessons: [{ id: '02-denklem1-kalibrasyon', label: 'Ders 02 · Denklem 1 ve kalibrasyon' }],
    roleTasks: [
      {
        id: 'shunt-sh-1',
        blockId: 'shunt',
        owner: 'shared',
        kind: 'design',
        text: '0,33 mΩ şöntün 4 uçlu Kelvin bağlantısı ve tam ölçek (±122 A) çözünürlüğünün (60 mA/LSB) doğrulanması.',
        codeFile: 'core/bms_config.h',
        lessonId: '02-denklem1-kalibrasyon',
      },
    ],
  },
  {
    id: 'divider',
    shortName: 'Bölücü 5M/62k',
    title: 'Paket Gerilim Bölücüsü',
    subtitle: '5×1 MΩ üst / 62 kΩ alt · k = 0,012248',
    zone: 'hv',
    owner: 'shared',
    provenance: 'report',
    whatIsIt: '147 V\'a ulaşan yüksek paket gerilimini AMC3311\'in 0–2 V girişine sığdıran direnç bölücü.',
    whatItDoes: 'Gerilimi k = 62 kΩ / 5062 kΩ ≈ 0,012248 oranında küçültür: 147 V → 1,80 V. Üstte 5 adet 1 MΩ direnç seri bağlanarak yüksek gerilim paylaşılır.',
    whatIDesign: 'Bölücü oranını k ve ADC adımını (66 mV/LSB) kontrol edip yazılım sabitini (BMS_DIVIDER_RATIO) ayarlarsın.',
    whatIMeasure: 'Bölünmüş paket gerilimini AMC3311 + ADC üzerinden okuyup 1/k ile çarparak gerçek paket gerilimine dönersin.',
    whatIControl: 'Toplam paket gerilimi ile 35 slave grubun toplamını karşılaştırarak ölçüm tutarlılığını denetlersin.',
    onFailure: 'Alt direnç çok büyük seçilirse (ör. 80 kΩ) 147 V\'ta AMC3311 2,0 V sınırında doyar ve BMS yükselen gerilimi göremez!',
    keyValues: [
      { label: 'Üst / alt direnç', value: '5×1 MΩ / 62 kΩ', source: 'report' },
      { label: 'Oran k', value: '0,012248 (147 V → 1,80 V)', source: 'report' },
      { label: 'Çözünürlük', value: '65,8 mV/LSB paket', source: 'report' },
    ],
    codeFiles: [
      { path: 'core/bms_adc.c', label: 'bms_adc.c' },
      { path: 'core/bms_params.h', label: 'bms_params.h' },
    ],
    lessons: [{ id: '02-denklem1-kalibrasyon', label: 'Ders 02 · Kalibrasyon' }],
    roleTasks: [
      {
        id: 'div-sh-1',
        blockId: 'divider',
        owner: 'shared',
        kind: 'design',
        text: 'Bölücü oranı (k = 0,012248) ve AMC3311 2,0 V doyum payının (147 V → 1,80 V) kalibrasyon katsayısıyla doğrulanması.',
        codeFile: 'core/bms_adc.c',
        lessonId: '02-denklem1-kalibrasyon',
      },
    ],
  },
  {
    id: 'analog_iso',
    shortName: 'AMC3302/3311',
    title: 'İzole Analog Ön Uç (AMC3302 & AMC3311)',
    subtitle: 'Galvanik izolasyon + ×41 akım kazancı + VDDA/2 ofset',
    zone: 'iso',
    owner: 'shared',
    provenance: 'report',
    whatIsIt: 'Yüksek gerilim (147 V) tarafındaki şönt ve bölücü sinyallerini elektrik bağlantısı olmadan düşük gerilim (3,3 V) MCU tarafına geçiren izole yükselteçler.',
    whatItDoes: 'AMC3302 şönt mV\'unu ×41 büyütür ve VDDA/2 (1,65 V) ofsetine oturtur. AMC3311 0–2 V bölücü gerilimini birebir izole aktarır.',
    whatIDesign: 'Yazılımda ofseti sabit 1,65 V yerine oranlı kod (2048) olarak çıkarmayı ve VREFINT ile VDDA kompanzasyonunu tasarlarsın.',
    whatIMeasure: 'AMC çıkışlarını STM32 12-bit ADC kanallarından okursun (0–3,3 V).',
    whatIControl: 'Sinyal 0 veya 4095 koduna dayanırsa (doyum/kopuk kablo) ölçümü geçersiz sayıp güvenli duruma geçersin.',
    onFailure: 'İzolasyon delinirse 147 V STM32 ve USB üzerinden bilgisayara ulaşabilir! Ofset yazılımda volt olarak çıkarılırsa VDDA = 3,20 V\'ta −3,7 A sahte akım oluşur.',
    keyValues: [
      { label: 'Akım yükselteci', value: 'AMC3302 (Kazanç ×41, 13,53 mV/A)', source: 'report' },
      { label: 'Sıfır akım ofseti', value: 'VDDA/2 = 1,65 V (47k/47k)', source: 'report' },
      { label: 'Gerilim yükselteci', value: 'AMC3311 (0–2,0 V giriş)', source: 'report' },
    ],
    codeFiles: [
      { path: 'core/bms_adc.c', label: 'bms_adc.c (oranlı ofset)' },
      { path: 'core/bms_config.h', label: 'bms_config.h' },
    ],
    lessons: [{ id: '02-denklem1-kalibrasyon', label: 'Ders 02 · VDDA ve ofset hatası' }],
    roleTasks: [
      {
        id: 'iso-emb-1',
        blockId: 'analog_iso',
        owner: 'embedded',
        kind: 'design',
        text: 'Akım ofsetinin kod biriminde (2048) çıkarılması ve VREFINT ile gerçek VDDA düzeltmesinin yazılım doğrulaması.',
        codeFile: 'core/bms_adc.c',
        lessonId: '02-denklem1-kalibrasyon',
      },
      {
        id: 'iso-hw-1',
        blockId: 'analog_iso',
        owner: 'hardware',
        kind: 'hardware',
        text: 'PCB\'de HV/LV sürünme ve hava açıklığı (creepage/clearance) kurallarıyla AMC3302/3311 yerleşimi.',
      },
    ],
  },
  {
    id: 'ntc',
    shortName: 'NTC Sensörler',
    title: 'NTC Sıcaklık Sensörleri (≥2 / modül)',
    subtitle: 'Merkez + Kenar yerleşimi (toplam ≥10 sensör)',
    zone: 'hv',
    owner: 'shared',
    provenance: 'report',
    whatIsIt: 'Hücre yüzeylerine yapıştırılan, ısındıkça direnci düşen sıcaklık sensörleri.',
    whatItDoes: 'BMS\'in paketin içindeki sıcaklığı görebildiği tek gözlerdir. Yazılım koruması yalnız NTC okumalarını görür.',
    whatIDesign: 'NTC direnç → °C dönüşüm tablosunu (Steinhart-Hart / LUT), sensör kopma algılamasını ve OT/UT koruma eşiklerini tasarlarsın.',
    whatIMeasure: 'En az 10 NTC kanalından T_maks ve T_min (°C) değerlerini ölçersin.',
    whatIControl: 'Şarjda <0 °C veya ≥45 °C, deşarjda ≥60 °C görünce kontaktörü açarsın.',
    onFailure: 'NTC\'ler yalnız modül kenarına konursa sıcak merkez hücreler görünmez (kör nokta ΔT); hücre 60 °C\'yi geçerken kontaktör açılmayabilir!',
    keyValues: [
      { label: 'Minimum sayı', value: 'Modül başına ≥ 2 NTC (merkez+kenar)', source: 'report' },
      { label: 'Şarj sıcaklık aralığı', value: '0 °C – 45 °C (Tablo 2)', source: 'report' },
      { label: 'Deşarj üst sınırı', value: '≤ 60 °C (Tablo 2)', source: 'report' },
      { label: 'NTC zaman sabiti', value: '1,5 s (lab varsayımı)', source: 'assumption' },
    ],
    codeFiles: [
      { path: 'core/bms_protect.c', label: 'bms_protect.c (OT/UT)' },
      { path: 'core/bms_hal.h', label: 'bms_hal.h (bms_hal_read_temps)' },
    ],
    lessons: [{ id: '07-ntc-yerlesimi', label: 'Ders 07 · NTC yerleşimi ve kör nokta' }],
    roleTasks: [
      {
        id: 'ntc-sh-1',
        blockId: 'ntc',
        owner: 'shared',
        kind: 'measure',
        text: 'Her modülde en az 1 merkez + 1 kenar NTC yerleşimini sabitle ve kör nokta ΔT bütçesini belirle.',
        lessonId: '07-ntc-yerlesimi',
      },
      {
        id: 'ntc-emb-1',
        blockId: 'ntc',
        owner: 'embedded',
        kind: 'control',
        text: 'Şarj (0–45 °C) ve deşarj (≤ 60 °C) sıcaklık koruması ile NTC kopuk/kısa devre teşhisini firmware\'de doğrula.',
        codeFile: 'core/bms_protect.c',
        lessonId: '07-ntc-yerlesimi',
      },
    ],
  },
  {
    id: 'fuse',
    shortName: 'Sigorta 100 A',
    title: 'Ana Donanım Sigortası (100 A)',
    subtitle: 'Yazılımdan bağımsız son çare güvenlik katmanı',
    zone: 'hv',
    owner: 'hardware',
    provenance: 'report',
    whatIsIt: 'Ana güç hattına seri takılan 100 A yüksek gerilim DC sigortası.',
    whatItDoes: 'Kısa devre veya kontaktör yapışması gibi felaket anlarında içindeki metal eriyerek akımı fiziksel olarak keser.',
    whatIDesign: 'Sigortayı yazılımla kontrol edemezsin; ama yazılım OC eşiklerinin (72 A şarj) sigortadan önce ve daha hızlı açmasını tasarlarsın.',
    whatIMeasure: 'Doğrudan sigorta durumunu ölçmezsin; sigorta atarsa yük tarafında gerilim sıfırlanır ve akım kesilir.',
    whatIControl: 'Kontrol edilmez (pasif donanım güvenliği). Kural: donanım güvenliği yazılım koruması değildir.',
    onFailure: 'Yanlış seçilmiş (AC tipi veya düşük kesme kapasiteli) sigorta 147 V DC arkını söndüremez ve yangına yol açar.',
    keyValues: [
      { label: 'Anma akımı', value: '100 A DC (Ara rapor Tablo 1)', source: 'report' },
      { label: 'Katman', value: 'Donanım güvenliği (MCU\'dan bağımsız)', source: 'report' },
    ],
    codeFiles: [],
    lessons: [{ id: '03-koruma-gecikme', label: 'Ders 03 · Donanım vs yazılım koruması' }],
    roleTasks: [
      {
        id: 'fuse-hw-1',
        blockId: 'fuse',
        owner: 'hardware',
        kind: 'hardware',
        text: '≥ 150 V DC kesme kapasiteli 100 A ana sigorta ve sigorta yuvasının seçimi/montajı.',
      },
    ],
  },
  {
    id: 'contactor',
    shortName: 'Kontaktör AIR+',
    title: 'Ana Yüksek Gerilim Kontaktörü (AIR+)',
    subtitle: 'BMS\'in gücü kestiği elektromekanik anahtar',
    zone: 'hv',
    owner: 'shared',
    provenance: 'report',
    whatIsIt: '147 V yüksek akım hattını motor sürücüsüne ve şarj cihazına bağlayıp ayıran ağır hizmet rölesi (normalde açık / fail-safe).',
    whatItDoes: 'MCU bobine enerji verince kapanır; herhangi bir hata (OV, UV, OC, OT, UT) veya MCU resetinde yay gücüyle anında açılır.',
    whatIDesign: 'INIT → READY → FAULT durum makinesini ve ön şarj (270 µF DC-link kondansatörünü kıvılcımsız doldurma) dizisini yazılımda tasarlarsın.',
    whatIMeasure: 'İleri aşamada kontaktör yardımcı kontağı veya çıkış gerilimi ile "komut verdim, gerçekten açıldı mı?" (yapışma teşhisi) izlenir.',
    whatIControl: 'bms_hal_contactor_set(bool) çıkışı üzerinden doğrudan kontaktörü sürersin (hedef: hata → güvenli durum ≤ 100 ms).',
    onFailure: 'Ön şarj yapılmadan kapanırsa 270 µF DC-link ani akımı kontakları kaynaklayabilir (yapışık kontaktör: BMS aç dese bile güç kesilmez!).',
    keyValues: [
      { label: 'Açma süresi hedefi', value: 'Hata → güvenli durum ≤ 100 ms', source: 'report' },
      { label: 'Motor sürücü DC-link', value: '270 µF (Ara rapor Tablo 9)', source: 'report' },
      { label: 'FAULT davranışı', value: 'Kilitli açık (yeniden başlatma gerekir)', source: 'report' },
    ],
    codeFiles: [
      { path: 'core/bms_protect.c', label: 'bms_protect.c (durum makinesi)' },
      { path: 'core/bms_hal.h', label: 'bms_hal.h' },
    ],
    lessons: [{ id: '03-koruma-gecikme', label: 'Ders 03 · Koruma durum makinesi' }],
    roleTasks: [
      {
        id: 'cont-emb-1',
        blockId: 'contactor',
        owner: 'embedded',
        kind: 'control',
        text: 'INIT → READY → FAULT durum makinesi ve 100 ms altında güvenli kontaktör açma davranışını SIL\'de doğrula.',
        codeFile: 'core/bms_protect.c',
        lessonId: '03-koruma-gecikme',
      },
      {
        id: 'cont-hw-1',
        blockId: 'contactor',
        owner: 'hardware',
        kind: 'hardware',
        text: 'Kontaktör bobin sürücü katı, ön şarj direnci (270 µF için) ve donanımsal acil durdurma (E-Stop) devresi.',
      },
    ],
  },
  {
    id: 'load_charger',
    shortName: 'Yük / Şarj',
    title: 'Motor Sürücü (Yük) ve Şarj Cihazı',
    subtitle: '270 µF DC-link · ≥ 8 kHz anahtarlama dalgalanması',
    zone: 'hv',
    owner: 'hardware',
    provenance: 'report',
    whatIsIt: 'Bataryadan enerji çeken elektrik motoru sürücüsü (deşarj, +A) veya bataryayı dolduran şarj cihazı (şarj, −A).',
    whatItDoes: 'Motor sürücü 8 kHz ve üzeri PWM anahtarlamasıyla yüksek frekanslı akım dalgalanması (ripple) üretir; 270 µF kondansatörü barındırır.',
    whatIDesign: 'Motor PWM dalgalanmasının akım/SOC ölçümünü bozmaması için 272,7 kSPS örnekleme + 10 ms blok ortalaması ve CAN üzerinden anlık akım limiti paylaşımını tasarlarsın.',
    whatIMeasure: 'Yükün çektiği ortalama akımı, tepe-tepe dalgalanma RMS\'ini (bms_adc.c) ve şarj cihazının bastığı akımı ölçersin.',
    whatIControl: 'CAN üzerinden izin verilen maks. şarj/deşarj akım sınırını bildirir; sınır aşılırsa kontaktörü açarsın.',
    onFailure: 'Şarj cihazı 72 A\'in üstüne çıkarsa veya 4,22 V\'ta durmazsa BMS kontaktörü açarak bataryayı kurtarmalıdır.',
    keyValues: [
      { label: 'DC-link kondansatörü', value: '270 µF (Ara rapor Tablo 9)', source: 'report' },
      { label: 'Motor dalgalanması', value: '≥ 8 kHz (272,7 kSPS ile süzülür)', source: 'report' },
      { label: 'Maks. şarj akımı', value: '72 A (8P × 9 A)', source: 'report' },
    ],
    codeFiles: [{ path: 'core/bms_adc.c', label: 'bms_adc.c (RMS dalgalanma)' }],
    lessons: [{ id: '01-adc-timer-dma', label: 'Ders 01 · 10 ms blok ve dalgalanma' }],
    roleTasks: [
      {
        id: 'load-emb-1',
        blockId: 'load_charger',
        owner: 'embedded',
        kind: 'measure',
        text: '8 kHz+ motor dalgalanması altında 2727 örneklik blok ortalaması ve dalgalanma RMS hesabını SIL\'de doğrula.',
        codeFile: 'core/bms_adc.c',
        lessonId: '01-adc-timer-dma',
      },
    ],
  },
  {
    id: 'slave_afe',
    shortName: '5× Slave (AFE)',
    title: '5 Slave Kartı (AFE — Henüz Seçilmedi)',
    subtitle: 'Her modülde 1 slave · 35 grup gerilimi + NTC',
    zone: 'hv',
    owner: 'shared',
    provenance: 'uncertain',
    whatIsIt: 'Her modülün üstünde oturan ve o modüldeki 8 (son modülde 3) seri hücre grubunun gerilimini hassasça ölçen yardımcı kart.',
    whatItDoes: '147 V ortak mod gerilimi altında bile tek bir hücre grubunu ±5 mV hassasiyetle ölçer, NTC\'leri okur ve gelecekte pasif dengeleme MOSFET\'lerini sürer.',
    whatIDesign: 'AFE entegresi seçildiğinde (Faz 2d) SPI/isoSPI sürücüsünü, CRC doğrulamasını ve bms_hal_read_cells() katmanını yazacaksın.',
    whatIMeasure: '35 adet tekil seri grup gerilimi (v_min, v_max) ve 10+ NTC sıcaklığı.',
    whatIControl: 'Ölçüm başlatma komutları, arıza/açık tel teşhisi ve (ileride) dengeleme anahtarları.',
    onFailure: 'Bir slave ile haberleşme koparsa veya CRC bozulursa BMS o modüldeki hücrelere kör kalır — zaman aşımında kontaktörü açmalıdır.',
    keyValues: [
      { label: 'Slave sayısı', value: '5 kart (4×8S + 1×3S)', source: 'report' },
      { label: 'Hücre doğruluk hedefi', value: '≤ ±5 mV (Tablo 2)', source: 'report' },
      { label: 'AFE entegresi', value: 'Belirsiz — henüz seçilmedi (Faz 2d)', source: 'uncertain' },
    ],
    codeFiles: [{ path: 'core/bms_hal.h', label: 'bms_hal.h (bms_hal_read_cells)' }],
    lessons: [{ id: '05-sil-nasil-calisir', label: 'Ders 05 · HAL sınırı ve SIL' }],
    roleTasks: [
      {
        id: 'afe-sh-1',
        blockId: 'slave_afe',
        owner: 'shared',
        kind: 'design',
        text: '5 slave kartı için AFE entegresi seçimi (Faz 2d) ve bms_hal_read_cells / bms_hal_read_temps haberleşme taslağı.',
        codeFile: 'core/bms_hal.h',
      },
    ],
  },
  {
    id: 'comm_iso',
    shortName: 'İzolasyon',
    title: 'HV / LV Galvanik İzolasyon Bariyeri',
    subtitle: 'Yüksek gerilim ile STM32 arasındaki güvenlik duvarı',
    zone: 'iso',
    owner: 'hardware',
    provenance: 'uncertain',
    whatIsIt: '147 V batarya tarafı (HV) ile 3,3 V mikrodenetleyici/araç şasisi tarafı (LV) arasında doğrudan bakır bağlantısı olmayan yalıtım sınırı.',
    whatItDoes: 'Sinyalleri manyetik (trafo/isoSPI) veya kapasitif (AMC3302/3311, dijital izolatör) yolla aktarır; tehlikeli gerilimin LV tarafına sızmasını engeller.',
    whatIDesign: 'Haberleşme hattında CRC, paket sıra numarası ve zaman aşımı (timeout) denetimi yazarak izolasyon ötesindeki kopmaları yakalarsın.',
    whatIMeasure: 'İzole hattan gelen paket hata oranını ve zaman aşımını izlersin.',
    whatIControl: 'Haberleşme belirli sürede yenilenmezse veriyi geçersiz işaretleyip güvenli duruma geçersin.',
    onFailure: 'İzolasyon bozulursa şasi elektriklenir (can güvenliği tehlikesi) ve master kart yanar.',
    keyValues: [
      { label: 'Analog izolasyon', value: 'AMC3302 + AMC3311', source: 'report' },
      { label: 'Slave dijital izolatör', value: 'AFE seçimine bağlı (belirsiz)', source: 'uncertain' },
    ],
    codeFiles: [{ path: 'core/bms_hal.h', label: 'bms_hal.h' }],
    lessons: [],
    roleTasks: [
      {
        id: 'ciso-hw-1',
        blockId: 'comm_iso',
        owner: 'hardware',
        kind: 'hardware',
        text: 'Slave-master izole haberleşme (isoSPI / dijital izolatör) ve izole güç kaynağı tasarımı.',
      },
    ],
  },
  {
    id: 'adc_dma',
    shortName: 'ADC + DMA',
    title: 'Timer Tetiklemeli 12-bit ADC + DMA',
    subtitle: '272,7 kSPS · 2727 örneklik 10 ms blok',
    zone: 'lv',
    owner: 'embedded',
    provenance: 'report',
    whatIsIt: 'STM32 içindeki donanım zamanlayıcısı (Timer), 12-bit ADC ve DMA çevrebirimlerinin birlikte çalışan veri toplama boru hattı.',
    whatItDoes: 'Timer her 3,67 µs\'de ADC\'yi tetikler; DMA 2727 örneği CPU\'ya hiç sormadan RAM\'e dizer ve 10 ms sonunda tek kesme (ISR) üretir.',
    whatIDesign: 'Timer frekansını, çift tamponlu (double-buffer / half-full) DMA yapısını, ISR içinde yük biriktirmeyi ve blok istatistiğini (ortalama, min, maks, RMS) sen tasarlarsın.',
    whatIMeasure: 'Akım, paket gerilimi ve dahili VREFINT kanallarının ham 12-bit ADC kodlarını (0–4095) ölçersin.',
    whatIControl: 'Örnekleme zamanlamasını, blok yayın bayrağını ve blok kaçırma teşhisini kontrol edersin.',
    onFailure: 'Blok 9,999 ms, görev 10,000 ms olduğu için ~100 saniyede bir blok üstüne yazılır. Yük kesmede biriktirilmezse SOC zamanla kayar!',
    keyValues: [
      { label: 'Örnekleme hızı', value: '272,7 kSPS (Timer tetiklemeli)', source: 'report' },
      { label: 'DMA bloğu', value: '2727 örnek ≈ 9,999 ms', source: 'report' },
      { label: 'Çözünürlük', value: '12-bit (0–4095), 0,806 mV/LSB', source: 'report' },
    ],
    codeFiles: [
      { path: 'core/bms_adc.c', label: 'bms_adc.c (blok istatistiği)' },
      { path: 'target/bms_target.c', label: 'target/bms_target.c (STM32 DMA)' },
    ],
    lessons: [{ id: '01-adc-timer-dma', label: 'Ders 01 · ADC, Timer ve DMA' }],
    roleTasks: [
      {
        id: 'adc-emb-1',
        blockId: 'adc_dma',
        owner: 'embedded',
        kind: 'design',
        text: '272,7 kSPS Timer→ADC→DMA blok toplama ve kesmede Coulomb yük biriktirme mekanizmasını kur.',
        codeFile: 'core/bms_adc.c',
        lessonId: '01-adc-timer-dma',
      },
      {
        id: 'adc-emb-2',
        blockId: 'adc_dma',
        owner: 'embedded',
        kind: 'measure',
        text: 'NUCLEO-F401RE üzerinde ADC örnekleme hızı ve VREFINT kalibrasyonunu donanımda doğrula (PIL/MEAS).',
        codeFile: 'target/bms_target.c',
        lessonId: '02-denklem1-kalibrasyon',
      },
    ],
  },
  {
    id: 'mcu_master',
    shortName: 'STM32 Master',
    title: 'Master MCU (STM32F446RE / NUCLEO-F401RE)',
    subtitle: 'Cortex-M4 tek hassasiyet FPU (float — double yok)',
    zone: 'lv',
    owner: 'embedded',
    provenance: 'report',
    whatIsIt: 'Tüm BMS kararlarını veren ana mikrodenetleyici. Hedef kart STM32F446RE, masada geliştirme için NUCLEO-F401RE var.',
    whatItDoes: 'ADC/DMA verisini işler, 5 slave karttan hücre/NTC verisini toplar, koruma durum makinesini çalıştırır, SOC kestirir ve araçla CAN üzerinden konuşur.',
    whatIDesign: 'Portatif C çekirdeğini (firmware/core), HAL donanım sınırını (bms_hal.h), tek hassasiyetli float matematiğini ve watchdog stratejisini sen tasarlarsın.',
    whatIMeasure: 'DWT->CYCCNT çevrim sayacıyla her görevin gerçek WCET süresini ve işlemci kullanımını (≤ %70 hedef) ölçersin.',
    whatIControl: 'Kontaktör çıkışı, hata durumu kilidi, CAN mesajları ve arıza kayıtları senin kontrolündedir.',
    onFailure: 'double kullanılırsa FPU yerine yavaş yazılım emülasyonu devreye girer (CI -Wdouble-promotion ile engeller). MCU kilitlenirse harici watchdog kontaktörü açmalıdır.',
    keyValues: [
      { label: 'Hedef / elde kart', value: 'STM32F446RE / NUCLEO-F401RE', source: 'report' },
      { label: 'FPU kuralı', value: 'Yalnız float (double yasak)', source: 'report' },
      { label: 'CPU kullanım hedefi', value: '≤ %70 (Ara rapor IP12)', source: 'report' },
    ],
    codeFiles: [
      { path: 'core/bms_app.c', label: 'bms_app.c (ana uygulama)' },
      { path: 'core/bms_protect.c', label: 'bms_protect.c' },
      { path: 'target/bms_timing.h', label: 'target/bms_timing.h (DWT)' },
    ],
    lessons: [
      { id: '04-gorevler-freertos', label: 'Ders 04 · FreeRTOS mimarisi' },
      { id: '05-sil-nasil-calisir', label: 'Ders 05 · SIL vs hedef kart' },
    ],
    roleTasks: [
      {
        id: 'mcu-emb-1',
        blockId: 'mcu_master',
        owner: 'embedded',
        kind: 'control',
        text: 'Portatif C çekirdeğini (firmware/core) SIL\'de tüm hata senaryolarında (OV, UV, OC, OT, UT) doğrula.',
        codeFile: 'core/bms_app.c',
        lessonId: '05-sil-nasil-calisir',
      },
      {
        id: 'mcu-emb-2',
        blockId: 'mcu_master',
        owner: 'embedded',
        kind: 'measure',
        text: 'Kart geldiğinde DWT->CYCCNT ile gerçek WCET değerlerini ölç ve RTOS Zamanlama sekmesine gir.',
        codeFile: 'target/bms_timing.h',
        lessonId: '06-zamanlama-analizi',
      },
    ],
  },
  {
    id: 'rtos_tasks',
    shortName: 'RTOS Görevleri',
    title: 'FreeRTOS Görev Kümesi (5 Görev)',
    subtitle: 'measure 10 ms · protect 20 ms · soc 100 ms · can 100 ms · balance 1 s',
    zone: 'lv',
    owner: 'embedded',
    provenance: 'report',
    whatIsIt: 'Firmware işlerini farklı periyotlara ve önceliklere bölen gerçek zamanlı işletim sistemi (FreeRTOS) görev tablosu.',
    whatItDoes: 'Ölçüm 10 ms\'de bir taze veri üretir, koruma 20 ms\'de bir eşikleri denetler, SOC ve CAN 100 ms\'de bir güncellenir, dengeleme/kayıt 1 s\'de çalışır.',
    whatIDesign: 'Görev önceliklerini, paylaşılan veri kilidini (mutex/kritik bölge), yanıt süresi analizini (RTA) ve gecikme bütçesini sen tasarlarsın.',
    whatIMeasure: 'Her görevin WCET\'ini, kilit tutma süresini ve en kötü yanıt süresini (R ≤ termin) ölçüp analiz edersin.',
    whatIControl: 'bms_tasks[] tablosundaki periyot ve öncelikleri sen belirlersin.',
    onFailure: 'Rapordaki gibi protect en üst öncelikte olursa aynı tick\'te measure\'dan önce çalışır ve 1 adım eski ölçümü görerek korumaya +10 ms gecikme ekler!',
    keyValues: [
      { label: 'Görev periyotları', value: '10 / 20 / 100 / 100 / 1000 ms', source: 'report' },
      { label: 'Rapor öncelik bulgusu', value: 'protect > measure ⇒ +10 ms gecikme', source: 'report' },
      { label: 'Örnek WCET değerleri', value: 'Ölçülmedi (lab varsayımı)', source: 'assumption' },
    ],
    codeFiles: [
      { path: 'core/bms_tasks.c', label: 'bms_tasks.c (görev tablosu)' },
      { path: 'target/bms_freertos.c', label: 'target/bms_freertos.c' },
    ],
    lessons: [
      { id: '04-gorevler-freertos', label: 'Ders 04 · Görevler ve paylaşılan veri' },
      { id: '06-zamanlama-analizi', label: 'Ders 06 · RTA ve WCET analizi' },
    ],
    roleTasks: [
      {
        id: 'rtos-emb-1',
        blockId: 'rtos_tasks',
        owner: 'embedded',
        kind: 'design',
        text: 'protect vs measure öncelik sırasının +10 ms etkisini ve RTA zamanlanabilirliğini (CPU ≤ %70) analiz et.',
        codeFile: 'core/bms_tasks.c',
        lessonId: '06-zamanlama-analizi',
      },
      {
        id: 'rtos-emb-2',
        blockId: 'rtos_tasks',
        owner: 'embedded',
        kind: 'control',
        text: 'SOC Coulomb sayım görevini (100 ms) ve ofset kayma önlemlerini doğrula.',
        codeFile: 'core/bms_app.c',
        lessonId: '04-gorevler-freertos',
      },
    ],
  },
  {
    id: 'can_vehicle',
    shortName: 'CAN → Araç',
    title: 'CAN Veriyolu ve Araç (VCU / Gösterge)',
    subtitle: '100 ms periyot · Mesaj çerçevesi raporda henüz tanımsız',
    zone: 'lv',
    owner: 'embedded',
    provenance: 'uncertain',
    whatIsIt: 'Master BMS\'in araç kontrol ünitesi (VCU), motor sürücüsü, şarj cihazı ve sürücü göstergesiyle konuştuğu otomotiv haberleşme hattı.',
    whatItDoes: 'Her 100 ms\'de paket gerilimi, akım, SOC, en sıcak/soğuk hücre, hata bayrakları ve izin verilen akım limitlerini araca bildirir.',
    whatIDesign: 'CAN mesaj ID haritasını (DBC), bayt ölçeklendirmesini, canlılık sayacını (alive counter) ve zaman aşımı kuralını sen tasarlarsın.',
    whatIMeasure: 'CAN hattındaki iletim hatalarını, bus-off durumunu ve araçtan gelen komutları izlersin.',
    whatIControl: 'Araca "maksimum ne kadar akım çekebilirsin / basabilirsin?" (DCL / CCL) limitlerini bildirirsin.',
    onFailure: 'CAN hattı koparsa motor sürücüsü BMS limitlerini alamaz; güvenli tasarımda sürücü belirli sürede torku sıfırlamalıdır.',
    keyValues: [
      { label: 'Görev periyodu', value: '100 ms (Ara rapor IP12)', source: 'report' },
      { label: 'CAN ID / bayt protokolü', value: 'Raporda tanımsız (bms_task_can_step boş)', source: 'uncertain' },
    ],
    codeFiles: [{ path: 'core/bms_app.c', label: 'bms_app.c (bms_task_can_step)' }],
    lessons: [{ id: '04-gorevler-freertos', label: 'Ders 04 · Görev tablosu' }],
    roleTasks: [
      {
        id: 'can-emb-1',
        blockId: 'can_vehicle',
        owner: 'embedded',
        kind: 'design',
        text: 'CAN mesaj ID haritasını (DBC) tanımla ve bms_task_can_step() fonksiyonunu STM32 bxCAN sürücüsüyle uygula.',
        codeFile: 'core/bms_app.c',
      },
    ],
  },
]

export function getBlockById(id: string): SystemBlockInfo | undefined {
  return SYSTEM_BLOCKS.find((b) => b.id === id)
}

export const ALL_ROLE_TASKS: readonly RoleChecklistItem[] = SYSTEM_BLOCKS.flatMap((b) => b.roleTasks)
