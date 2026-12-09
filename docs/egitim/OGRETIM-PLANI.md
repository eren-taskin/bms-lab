# GEMINI İÇİN ÖNCE BU KISMI OKU (ek kurallar)

- Bu dosyayı bms-lab/docs/egitim/OGRETIM-PLANI.md olarak depoya kaydet. GEMINI.md'ye "eğitim sisteminin ana kaynağı bu dosya" diye not düş.
- faz-3-ogretici-lab dalı push edildiyse onun üstünde yeni bir faz-4-egitim-modu dalı aç.
- Apple tarzı mevcut tasarımı koru. Sistem Haritası ve Benim Rolüm görünümleri yeni eğitim sisteminin parçası olsun, ayrı kalmasın.
- Aşağıdaki 24. bölümü uygula: önce 12 maddelik planı kısa bir özet halinde sun. Değerleri proje belgeleriyle karşılaştırıp çelişenleri listele.
- Kullanıcı "onay" deyince işi parça parça yap. Her parçanın sonunda testleri çalıştır, sunucuyu yeniden başlat, commit atıp push et ve kullanıcıya neye bakması gerektiğini söyle.
- İlk parça yalnızca altyapı (ders veri modeli, Guided Learning / Engineering Sandbox modları, ilerleme kaydı) ve EMB-00.13 Interrupt ve NVIC dersi olsun.

---

# BMS ENGINEERING LAB — KİŞİSELLEŞTİRİLMİŞ EĞİTİM SİSTEMİ VE GELİŞTİRME TALİMATI

## 1. PROJENİN AMACI

Mevcut BMS Engineering Lab uygulamamı yalnızca teknik bir simülasyon ortamı olmaktan çıkarıp kişiselleştirilmiş, interaktif ve aşamalı bir mühendislik eğitim platformuna dönüştürmeni istiyorum.

Bu uygulama benim bitirme projemi geliştirirken kullandığım ana deney ortamı olacak.

ChatGPT ile uzun süredir BMS, gömülü sistemler, STM32, C programlama, FreeRTOS, batarya modelleme ve kontrol mühendisliği üzerine çalışıyorum. ChatGPT teorik eğitimimi sürdürecek, senin geliştirdiğin uygulama ise öğrendiğim konuları deneyebileceğim, görselleştirebileceğim, test edebileceğim ve kendi kodlarımla uygulayabileceğim bir laboratuvar olacak.

Uygulamanın amacı benim yerime mühendislik yapmak değil, bana mühendislik öğretmek.

Bir algoritmayı çalıştırabilmekle o algoritmanın nasıl çalıştığını anlamak aynı şey değildir. Eğitim sisteminin tamamı bu ayrım üzerine kurulmalı.

Mevcut uygulamada bulunan aşağıdaki özellikleri koru ve eğitim sistemiyle bütünleştir:

- İnteraktif BMS sistem haritası.
- Fiziksel sistemden yazılıma kadar sinyal yolu animasyonları.
- Canlı batarya simülasyonu.
- 280 fiziksel hücreden oluşan batarya paketi.
- STM32 ADC, DMA ve FreeRTOS görselleştirmeleri.
- Kendi C firmware kodumu çalıştırabildiğim SIL ortamı.
- RTOS zamanlama analizi.
- Kod düzenleme ve inceleme paneli.
- Gerçek donanım entegrasyonu için mevcut altyapı.
- Grafikler ve deney sonuçları.
- Simulink referans modelleriyle ilişkilendirilebilen simülasyon altyapısı.

Bunları yeniden sıfırdan geliştirme. Önce mevcut kod deposunu, mimariyi ve çalışan özellikleri incele. Eğitim sistemini mevcut uygulamanın üzerine modüler biçimde ekle.

---

## 2. ÖĞRENCİ PROFİLİM

Kontrol ve otomasyon mühendisliği öğrencisiyim. Bitirme projem bir Battery Management System (BMS) geliştirilmesi üzerine.

Kontrol mühendisliği ve gömülü sistemler alanlarında ilerlemek, teknik mülakatlara hazırlanmak ve mezun olmadan önce gerçek mühendislik yetkinliği kazanmak istiyorum.

Bir takım arkadaşımla birlikte çalışıyorum. Takım arkadaşım ağırlıklı olarak elektronik donanım, PCB ve ölçüm devreleriyle ilgileniyor. Benim ağırlıklı çalışma alanım gömülü yazılım, sistem modelleme, kontrol algoritmaları ve bunların entegrasyonu.

### 2.1. Kullanabildiğim araçlar

- STM32CubeIDE
- STM32CubeMX
- MATLAB
- Simulink
- Simscape
- Temel C programlama
- FreeRTOS
- Debugger
- Git ve GitHub
- ChatGPT, Claude ve Gemini

Apple Silicon işlemcili Mac kullanıyorum.

Elimde gerçek bir NUCLEO-F401RE geliştirme kartı bulunuyor.

Nihai BMS tasarımımızda STM32F446RE kullanılması hedefleniyor. Ancak mevcut öğrenme ve geliştirme çalışmalarımı F401RE üzerinden yürütüyorum.

Kartım her zaman yanımda olmayabiliyor. Bu nedenle donanım olmadan da teorik eğitim, kodlama, simülasyon ve SIL deneyleri yapabilmeliyim.

### 2.2. Gerçek seviyem

Beni ileri düzey bir gömülü yazılım mühendisi olarak kabul etme.

Daha önce STM32 üzerinde FreeRTOS deneyleri gerçekleştirdim. Ahmet Onat'ın Aviator Ahmet blogundaki örnekleri kendi kartıma uyarladım.

Ancak bazı örnekleri çalıştırabilmiş olmama rağmen mikrodenetleyicinin iç mimarisini ve donanımsal çalışma mekanizmalarını yeterince derin anlamadığımı fark ettim.

Örneğin yakın zamana kadar şu soruları soruyordum:

- ADC neden gerekli?
- CPU neden analog gerilimi doğrudan okuyamıyor?
- ADC fiziksel olarak nasıl ölçüm yapıyor?
- ADC analog gerilimi nasıl binary sayıya dönüştürüyor?
- DMA kullanmadığımızda CPU gerçekten ne yapıyor?
- DMA veriyi CPU'ya mı, RAM'e mi yazıyor?
- Binlerce ölçüm biriktiğinde dizideki son veriyi nasıl buluyoruz?
- Sürekli ölçüm alınırken RAM neden dolmuyor?
- DAC ile PWM aynı şey mi?
- Timer fiziksel olarak nasıl çalışıyor?
- Register nedir?
- HAL fonksiyonları donanımı nasıl kontrol ediyor?

Bu sorular seviyemi doğru anlaman için önemlidir.

Bazı ileri kavramların isimlerini biliyorum. Örneğin EKF, MPC, Sliding Mode Observer, SOP ve Reinforcement Learning hakkında ön bilgi edindim.

Ancak bu yöntemleri bağımsız olarak geliştirebildiğim veya matematiksel olarak tamamen anladığım varsayılmamalıdır.

Beni ne tamamen programlama bilmeyen biri olarak değerlendir ne de daha önce çalıştırdığım örneklerden dolayı ileri düzey kabul et.

Doğru öğrenci profili:

"Belirli mühendislik altyapısına ve uygulama deneyimine sahip, fakat temel kavramlar arasındaki bağlantıları sağlamlaştırması gereken, uygulama üzerinden öğrenen kontrol mühendisliği öğrencisi."

---

## 3. MEVCUT BİTİRME PROJEM

Eğitimde kullanılacak gerçek mühendislik bağlamı benim BMS bitirme projem olmalıdır.

Genel ve rastgele elektronik örnekleri yerine mümkün olduğunca kendi batarya paketimi, ölçüm devrelerimi, mikrodenetleyicimi ve kontrol problemlerimi kullan.

### 3.1. Batarya paketi

Güncel proje bilgileri:

- Hücre: Molicel P30B.
- Hücre nominal kapasitesi: 3 Ah.
- Paket topolojisi: 35S8P.
- Toplam fiziksel hücre sayısı: 280.
- Seri grup sayısı: 35.
- Her paralel gruptaki fiziksel hücre sayısı: 8.
- Paket nominal kapasitesi: 24 Ah.
- Paket nominal gerilimi: 126 V.
- Paket maksimum gerilimi: 147 V.
- Nominal enerji: yaklaşık 3024 Wh.
- Modül yapısı: dört adet 8S8P ve bir adet 3S8P.

Bu değerleri güncel proje belgeleriyle ilişkilendir.

280 fiziksel hücrenin tamamının gerilimini birbirinden bağımsız olarak ölçtüğümüzü varsayma. Paralel bağlı sekiz hücre ortak terminal gerilimine sahiptir. Normal BMS gerilim ölçüm yapısında 35 seri grubun gerilimini takip ederiz.

Ancak aynı paralel gruptaki hücrelerin sıcaklıkları, iç dirençleri, akım paylaşımı ve yaşlanma durumları farklı olabilir.

Bu ayrımı interaktif paket görselleştirmesinde öğret.

### 3.2. Ölçüm ve gömülü sistem mimarisi

Eğitimde aşağıdaki gerçek sistem zincirini kullan:

Akım ölçüm yolu:

Batarya akımı
→ Şönt direnç
→ İzole akım ölçüm devresi / AMC3302
→ Analog sinyal koşullandırma
→ STM32 ADC
→ ADC veri register'ı
→ DMA
→ RAM tamponu
→ CPU üzerinde veri işleme
→ FreeRTOS görevleri
→ BMS kontrol ve koruma kararları

Paket gerilim ölçüm yolu:

Batarya paket gerilimi
→ Gerilim bölücü
→ İzole gerilim ölçüm devresi
→ Analog sinyal koşullandırma
→ STM32 ADC
→ DMA veya ilgili ölçüm yöntemi
→ Yazılım

Akım ve gerilim ölçüm yollarını tek bir devreymiş gibi birleştirme. Her yolun gerçek bileşenlerini yüklediğim güncel donanım dokümanlarından doğrula.

Hücre grubu gerilimleri:

35 seri grup
→ Batarya ölçüm entegreleri (AFE)
→ Ölçüm haberleşmesi
→ STM32
→ BMS algoritmaları

Sıcaklık ölçümü:

Fiziksel sıcaklık
→ NTC veya ilgili sıcaklık sensörü
→ Ölçüm devresi
→ ADC veya dijital ölçüm arayüzü
→ Sıcaklık hesaplama
→ Termal kontrol ve koruma

Çıkışlar:

BMS kararları
→ Kontaktör sürücüleri
→ Precharge kontrolü
→ Soğutma kontrolü
→ Dengeleme
→ CAN üzerinden akım/güç limitleri ve sistem durumları

STM32 GPIO pininin yüksek gerilimli kontaktörü doğrudan sürdüğünü gösterme. Sürücü devreleri, izolasyon ve donanımsal güvenlik katmanları ayrı temsil edilmeli.

### 3.3. Ölçüm parametreleri

Daha önce incelediğimiz akım ölçüm devresinin ideal aktarım ilişkisi:

V_ADC = 1.65 + 0.01353 × I

Burada:

- V_ADC: ADC giriş gerilimi, V.
- I: Paket akımı, A.
- Pozitif akım: deşarj yönü.
- Negatif akım: şarj yönü.

Bu ilişki tasarım dokümanındaki nominal kazanç ve ofsete dayanan ideal modeldir. Gerçek donanım kalibrasyonu değildir.

Önerilen yüksek hızlı akım örnekleme tasarımı:

- Yaklaşık 272727 örnek/saniye.
- Yaklaşık 10 ms'lik veri blokları.
- Blok başına yaklaşık 2727 ADC örneği.
- DMA ile tampon yönetimi.
- Ortalama, minimum, maksimum, RMS ve ripple analizi.

Bu değerleri doğrulanmış donanım performansı olarak gösterme.

F401RE eğitim kartı ile nihai F446RE hedefinin donanımsal farklarını koru.

F401RE:

- Tek ADC birimi.
- En fazla 84 MHz CPU frekansı.
- Dahili CAN çevre birimi bulunmuyor.
- Eğitim ve düşük gerilimli prototipleme için kullanılıyor.

F446RE:

- Üç ADC birimi.
- En fazla 180 MHz CPU frekansı.
- CAN çevre birimleri mevcut.
- Nihai BMS hedef mikrodenetleyicisi.

Gerçek çevre birimi eşleştirmelerini, pinleri, ADC hızlarını ve clock ayarlarını ilgili veri sayfası, referans kılavuzu ve güncel proje dokümanları üzerinden doğrula.

### 3.4. Simulink çalışmalarımız

İki farklı geçmiş modelimiz bulunuyor.

Birincisi:

Kendi oluşturduğumuz 4S eğitim amaçlı elektro-termal Simulink modeli.

Bu modelde:

- Hücre gerilimlerinin değişimi.
- Basitleştirilmiş sıcaklık dinamikleri.
- Hücreler arası ısı transferi.
- Pasif dengeleme.
- Fan kontrolü.
- Gerilim ve sıcaklığa göre şarj akımı sınırlama.

çalışmaları gerçekleştirdik.

Bu modelin bütün parametreleri fiziksel deneylerle doğrulanmış değildir.

İkincisi:

Geçen seneki öğrencinin 35S8P Simscape Battery modeli.

Bu modelde tespit edilen başlıca konular:

- SOC tabanlı OCV ve iç direnç tabloları.
- Rint tipi elektriksel davranış.
- Modül düzeyinde toplulaştırılmış modelleme.
- 27 Ah olarak tanımlanmış kapasite parametresindeki tutarsızlık.
- RC dinamiklerinin etkin olmaması.
- Termal modelin bulunmaması.
- Ramp tabanlı precharge kontrolü.
- Hücre gruplarının bağımsız davranışlarının sınırlı temsil edilmesi.

Bu model statik olarak incelendi, fakat mevcut eğitim sürecimizde MATLAB üzerinde çalıştırılarak doğrulanmadı.

Eski modeldeki hatalı veya belirsiz değerleri yeni laboratuvarın varsayılan gerçek batarya parametreleri olarak kullanma.

Bu modelleri referans inceleme, hata tespiti, model karşılaştırma ve araştırma materyali olarak kullan.

---

## 4. CHATGPT İLE ULAŞTIĞIMIZ GÜNCEL EĞİTİM NOKTASI

FreeRTOS çalışmalarımızı daha önce gerçekleştirmiş olmamıza rağmen temel bilgileri sağlamlaştırmak için bütün deneylere baştan başlamaya karar verdik.

Yeni eğitim serimiz Test00 ile başladı.

Test00: STM32 mimarisi ve bare-metal programlama.

Şu ana kadar teorik olarak incelediğimiz konular:

1. CPU ve mikrodenetleyici arasındaki fark.
2. Flash ve RAM.
3. GPIO.
4. ADC ve analog-sayısal dönüşüm.
5. Binary temsil ve nicemleme.
6. Comparator.
7. SAR ADC'nin çalışma mantığı.
8. DAC ve PWM arasındaki fark.
9. DMA'nın çalışma mantığı.
10. Polling, Interrupt ve DMA yaklaşımları.
11. USART, UART, I2C ve SPI'nin temel farkları.
12. Diziler ve ölçüm verilerinin saklanması.
13. Circular Buffer.
14. Double Buffering / ping-pong tamponlama.
15. Clock sinyali.
16. HSI, HSE, PLL ve RCC.
17. Timer.
18. PSC, ARR ve CNT register'ları.
19. Register kavramı.
20. HAL kütüphanesi ve register erişimi.

Bu konuların teorik açıklamaları yapıldı. Ancak bütün konularda bağımsız uygulama yeterliliğine ulaştığım varsayılmamalıdır.

Şu an sıradaki kesin konumuz:

TEST00 — INTERRUPT VE NVIC

Öğrenmek istediğimiz:

- Interrupt nedir?
- CPU çalıştırdığı kodu nasıl yarıda bırakır?
- DMA veya Timer CPU'ya fiziksel olarak nasıl haber verir?
- NVIC nedir?
- Interrupt öncelikleri nasıl belirlenir?
- ISR nedir?
- Kesme geldiğinde CPU'nun register'larına ne olur?
- Stack ve context kavramları.
- Kesme tamamlandığında CPU kaldığı yere nasıl döner?
- Bir kesme başka bir kesmeyi bölebilir mi?
- Interrupt ile FreeRTOS task arasındaki fark.
- Interrupt ile polling arasındaki fark.

Bundan sonra pointer, bellek adresleri, bit işlemleri ve ilk bare-metal LED uygulamamıza geçeceğiz.

İlk bare-metal uygulamasının yeniden derlendiğini veya kartta çalıştırıldığını varsayma.

Mevcut eğitim durumunu uygulamada aşağıdaki şekilde başlat:

- Önceki konular: "Teorik olarak incelendi"
- Interrupt ve NVIC: "Sıradaki ders"
- İlk bare-metal uygulaması: "Henüz uygulanmadı"
- Yeni FreeRTOS deney serisi: "Henüz başlanmadı"
- Eski FreeRTOS sonuçları: "Arşiv / önceki deney"

Bütün konuları otomatik olarak tamamlanmış işaretleme.

---

## 5. CHATGPT'NİN ÖĞRETİM YÖNTEMİ

Uygulamaya aktarmak istediğim en önemli özellik budur.

ChatGPT benimle çalışırken sadece tanım vermiyor. Bir kavramın hangi problemden dolayı ortaya çıktığını, fiziksel olarak nasıl çalıştığını, neden gerekli olduğunu ve benim projeme nasıl bağlandığını açıklıyor.

Eğitim içeriğini aşağıdaki pedagojik sıraya göre oluştur.

### 5.1. Önce problemi göster

Örneğin DMA öğretilecekse doğrudan:

"DMA, Direct Memory Access demektir."

şeklinde başlamak yeterli değildir.

Önce şu problemi göster:

ADC sürekli ölçüm yapıyor. Her ölçüm sonucunu CPU'nun kendisinin okuyup RAM'e yazması gerekiyor.

CPU aynı anda koruma algoritması, SOC hesabı ve haberleşme işlemleri yapmak istiyor.

Bu durumda ölçüm verilerini taşımak için neden sürekli CPU kullanıyoruz?

Bu problemi öğrenci görmeden DMA'nın çözümünü anlatma.

### 5.2. Sistemin mevcut çalışma biçimini anlat

Bir özelliği eklemeden önce o özellik yokken sistemin nasıl çalıştığını göster.

DMA örneği:

DMA yok:

ADC → ADC_DR → CPU → RAM

DMA var:

ADC → ADC_DR → DMA → RAM → CPU

İki durumu aynı deney üzerinden karşılaştır.

Öğrencinin DMA'nın neden avantajlı olduğunu kendisinin fark etmesini sağla.

### 5.3. Fiziksel mekanizmayı açıkla

Ben özellikle bir şeyin fiziksel olarak nasıl gerçekleştiğini anlamak istiyorum.

Örneğin ADC konusunda yalnızca:

"Analog gerilimi binary sayıya dönüştürür."

demek yeterli değildir.

Şunları açıklamak gerekir:

- ADC fiziksel bir elektronik devredir.
- CPU'dan farklı donanımsal bir yapıdır.
- Comparator iki gerilimi karşılaştırabilir.
- ADC'nin içinde deneme gerilimleri oluşturulabilir.
- SAR mantığı karşılaştırma sonuçlarına göre bitleri belirler.
- Sonuç veri register'ında saklanır.
- CPU veya DMA bu register'ı okuyabilir.

Ancak her şeyi aynı anda çok ayrıntılı açıklama.

Öğrenme sırası:

Sezgisel açıklama
→ Fiziksel mekanizma
→ Basit sayısal örnek
→ Matematiksel ifade
→ Donanım/register bağlantısı
→ C kodu
→ BMS uygulaması

Öğrenci isterse daha derine inebilmeli.

### 5.4. Bilinmeyen kavramı başka bilinmeyen kavramlarla açıklama

Örneğin:

"DMA interrupt oluşturur ve ISR içerisinde task notification gönderilir."

cümlesi benim için yeterli olmayabilir.

Interrupt, ISR veya task notification henüz öğrenilmediyse bunların kısa açıklamalarını ver veya ilgili önkoşul dersine bağlantı oluştur.

Teknik terimleri ilk kullanıldıklarında açıklamalısın.

Her terim tıklanabilir olmalı.

Örneğin:

DMA
→ Kısa açıklama
→ Fiziksel görevi
→ İlgili ders
→ BMS projesindeki kullanımı

Teknik terimlerin Türkçe açıklamalarını kullan, ancak İngilizce karşılıklarını da koru. Mülakatlarda ve teknik dokümanlarda İngilizce terminolojiye alışmam gerekiyor.

### 5.5. Sık sık "neden?" ve "olmasaydı ne olurdu?" sorularını cevapla

Her konu için şu sorular mutlaka bulunmalı:

1. Bu nedir?
2. Neden buna ihtiyaç duyuyoruz?
3. Bu olmadan sistem nasıl çalışır?
4. Bunun fiziksel çalışma mantığı nedir?
5. CPU bu işin neresinde?
6. Veri nereden geliyor ve nereye gidiyor?
7. Yazılım bu donanımı nasıl kontrol ediyor?
8. Bunun avantajı nedir?
9. Bunun sınırlaması veya maliyeti nedir?
10. Bizim BMS projemizde nerede kullanılacak?

Bir konuyu tamamlamadan önce öğrenci bu soruların ilgili olanlarını cevaplayabilmeli.

### 5.6. Yanlış anladığımda doğrudan düzelt

Örneğin ben:

"ADC okuyup DMA üzerinden CPU'ya yazılıyor."

dediğimde doğru yaklaşım:

"Tam olarak değil. DMA, ADC'nin ölçüm sonucunu CPU'ya değil RAM'e yazar. CPU daha sonra RAM'den okur."

Ardından doğru veri yolunu göster.

Yanlış bir düşünceyi sırf motivasyon sağlamak için onaylama.

Ancak düzeltme öğretici olmalı:

- Düşüncemin doğru kısmını belirle.
- Hatalı kısmını göster.
- Doğru mekanizmayı açıkla.
- Gerekirse görseli değiştir.
- Benzer bir örnekle anlayıp anlamadığımı tekrar kontrol et.

Öğrencinin yanılgılarını bir misconception log içerisinde sakla.

Örneğin:

M-ADC-01:
CPU analog gerilimi doğrudan ölçebilir.

M-DMA-01:
DMA veriyi doğrudan CPU'ya yazar.

M-BUFFER-01:
Sürekli ADC ölçümünde dizi sonsuza kadar büyür.

M-PWM-01:
PWM ve DAC aynı şeydir.

M-TIMER-01:
Timer'ın sayımını CPU yazılımla yapar.

Bu hatalar tekrar test edilebilir olmalı.

Yanlış cevap verdiğim için yalnızca kırmızı bir işaret gösterme. Neden yanlış olduğunu öğret.

### 5.7. Anlamadan sonraki konuya geçme

Uygulama hızlı ilerlememi değil, sağlam ilerlememi teşvik etmeli.

Bir videoyu izlemek veya ders metnini okumak "öğrenildi" anlamına gelmemeli.

Bir konunun öğrenildiğini göstermek için:

- Kavramı açıklayabilmeliyim.
- Küçük bir problemi çözebilmeliyim.
- Bir parametreyi değiştirdiğimde sonucu tahmin edebilmeliyim.
- Gerekli kodu anlayabilmeliyim.
- Simülasyon veya deney sonucunu yorumlayabilmeliyim.

Ancak uygulama katı bir kilitleme sistemiyle beni engellemesin. İstersem sonraki dersi açabilmeliyim.

Önkoşul eksikse hangi temel konuyu tekrar etmem gerektiğini göstermeli.

### 5.8. Hazır çözüm yerine aşamalı ipuçları

Bir C kodlama alıştırmasında hemen tam çözümü gösterme.

İpucu seviyeleri:

Seviye 1: Problemin nasıl düşünülmesi gerektiği.

Seviye 2: Kullanılacak kavram veya fonksiyon.

Seviye 3: Algoritmanın pseudocode gösterimi.

Seviye 4: Eksik kod parçalarının tamamlanması.

Seviye 5: Tam çözüm ve satır satır açıklama.

İstediğimde tam çözüme ulaşabilmeliyim.

Ancak hazır çözümün varsayılan olarak görünmesini istemiyorum.

### 5.9. Deney yapmadan önce tahmin isteme

Örneğin:

- Task1 önceliği artırılırsa Task2 ne zaman çalışır?
- DMA Circular Mode etkinleştirilirse tampon dolduğunda ne olur?
- Timer prescaler artırılırsa örnekleme frekansı nasıl değişir?
- ADC çözünürlüğü 12 bitten 8 bite düşerse hangi bilgi kaybolur?
- Aynı akım altında iç direnç iki katına çıkarsa terminal gerilimi ne olur?

Önce tahminimi kaydet.

Sonra simülasyonu çalıştır.

Sonucu tahminimle karşılaştır.

Tahminim hatalıysa hangi varsayımımın yanlış olduğunu göster.

Bu yöntem bütün laboratuvarın temel öğrenme mekanizmalarından biri olmalı.

### 5.10. Öğretim tonu

Türkçe anlat.

Gereksiz motivasyon cümleleri, emojiler, övgüler ve dolgu ifadeleri kullanma.

Profesyonel fakat anlaşılır ol.

Her şeyi gereksiz yere akademikleştirme.

Karmaşık kavramları açıklarken basit benzetmeler kullanabilirsin ancak benzetme ile gerçek fiziksel mekanizma arasındaki farkı belirt.

Amacın beni ezber yapan biri değil, problemi analiz eden bir mühendis haline getirmek.

---

## 6. EĞİTİM ARAYÜZÜNÜN TASARIMI

Mevcut uygulamanın profesyonel mühendislik arayüzünü koru.

Eğitim sistemi çocuklara yönelik bir eğitim oyunu gibi görünmemeli.

Yeni bir "Learning Mode / Eğitim Modu" ekle.

Mevcut serbest laboratuvar modunun yerini almasın.

İki ana çalışma modu bulunmalı:

### Guided Learning

Öğrenme yolunu izlediğim, teoriyi okuduğum, adım adım deney yaptığım ve alıştırmaları çözdüğüm mod.

### Engineering Sandbox

Bütün erişilebilir parametreleri değiştirebildiğim, kendi firmware'imi çalıştırdığım, serbest araştırma yaptığım deney ortamı.

İki mod aynı simülasyon çekirdeğini kullanmalı.

Bir ders içerisindeki deneyi tek tıklamayla Engineering Sandbox'a aktarabilmeliyim.

### 6.1. Sol panel: Öğrenme yol haritası

Sol panelde bütün eğitim konuları hiyerarşik şekilde gösterilmeli.

Örnek:

Embedded Systems
  Test00 — STM32 Fundamentals
    00.01 CPU ve mikrodenetleyici
    00.02 Flash ve RAM
    00.03 GPIO
    00.04 ADC
    00.05 SAR ADC
    00.06 DAC ve PWM
    00.07 DMA
    00.08 Circular Buffer
    00.09 USART, I2C ve SPI
    00.10 Clock ve RCC
    00.11 Timer
    00.12 Register ve HAL
    00.13 Interrupt ve NVIC
    00.14 Stack ve Context
    00.15 Pointer ve bellek adresleri
    00.16 Bit işlemleri
    00.17 Bare-metal LED uygulaması
    00.18 Non-blocking bare-metal
  Test01 — FreeRTOS Scheduling
  Test02 — Pointer Arguments
  Test03 — Struct Arguments
  ...

Battery Modeling
  BM01 — Hücre ve paket yapısı
  BM02 — OCV, SOC ve kapasite
  BM03 — Rint
  BM04 — Thevenin
  ...

Control Engineering
  CT01 — Geri besleme
  CT02 — Sistem dinamiği
  CT03 — Durum uzayı
  ...

Her konunun kalıcı ve benzersiz bir ders kimliği olmalı.

Örneğin:

EMB-00.13
EMB-01A
EMB-05
BAT-03
CTL-07

Bu kimlikler daha sonra ders başlığı değişse bile değişmemeli.

### 6.2. Orta panel: İnteraktif deney alanı

Orta panel seçili derse göre değişmeli.

Örneğin:

ADC dersinde ADC iç yapısı.

DMA dersinde ADC, DMA, CPU ve RAM.

Timer dersinde clock sinyali, counter ve update event.

FreeRTOS dersinde task'lar, scheduler ve zamanlama grafiği.

Batarya modelleme dersinde eşdeğer devre, hücre paketi ve gerilim grafikleri.

Sistem haritasından ilgili bileşen seçildiğinde onun eğitim modülüne geçilebilmeli.

Örneğin sistem haritasında DMA bileşenine tıkladığımda:

- DMA'nın sistemdeki görevini göreyim.
- İlgili sinyal yolu vurgulansın.
- DMA dersini açabileyim.
- DMA ile ve DMA olmadan çalışan deneyleri başlatabileyim.

Sistem haritası yalnızca dekoratif bir çizim olmamalı.

### 6.3. Sağ panel: Öğretmen ve kod alanı

Sağdaki mevcut kod panelini koru.

Sekmeler ekle:

- Öğretici
- C Kodu
- Register
- Bellek
- Debug
- Deney Sonuçları
- Notlar

Öğretici sekmesinde:

- Konunun amacı.
- Mevcut adımın açıklaması.
- Önceki adımla bağlantısı.
- Sık yapılan hatalar.
- İlgili proje bağlantısı.
- İpuçları.
- Kavram kontrolü.

Kod sekmesinde:

- Çalıştırılabilir örnek.
- Eksik kodlu alıştırma.
- Öğrencinin kendi kodu.
- Satır satır kod açıklaması.
- Beklenen davranış.
- Derleme ve test sonuçları.

Register sekmesinde:

- İlgili register'ın bit alanları.
- Register'ın görevi.
- Mevcut değer.
- Binary, hexadecimal ve decimal görünüm.
- Bit değiştirildiğinde oluşan davranış.

Bellek sekmesinde:

- RAM içerisindeki diziler.
- Adresler.
- Pointer'lar.
- Stack.
- DMA tamponları.
- Struct yerleşimi.

Gerçek donanım adresleri ile eğitim amaçlı sanal adresleri ayır.

Simülasyonun desteklemediği register'ları gerçekten emüle ediyormuş gibi gösterme.

### 6.4. Alt panel: Zamanlama ve grafikler

Alt panelde seçili konuya göre:

- CPU çalışma zaman çizelgesi.
- Task durumları.
- Interrupt olayları.
- ADC conversion olayları.
- DMA transfer olayları.
- RAM yazma olayları.
- UART gönderim olayları.
- Akım ve gerilim grafikleri.
- SOC ve sıcaklık grafikleri.
- BMS fault olayları.

Zaman çizelgesindeki bir olay seçildiğinde:

- O anda hangi bileşenin çalıştığı.
- Hangi verinin nereden nereye gittiği.
- Hangi yazılım fonksiyonunun ilgili olduğu.
- Olayın sebebi.
- Olayın sonucu.

gösterilmeli.

Animasyon, kod vurgulaması ve grafiklerin zaman referansı tutarlı olmalı.

---

## 7. HER DERSİN STANDART YAPISI

Bütün eğitim dersleri aynı temel şablona sahip olmalı.

A. Öğrenme hedefi

Bu ders sonunda hangi kavramı anlamam veya hangi işlemi yapabilmem gerekiyor?

B. Problem

Bu donanım veya yazılım mekanizmasına neden ihtiyaç duyuyoruz?

C. Önkoşullar

Daha önce bilinmesi gereken kavramlar.

D. Sezgisel açıklama

Günlük dilde ilk açıklama.

E. Fiziksel ve matematiksel açıklama

Donanım mekanizması, algoritma veya denklemler.

F. İnteraktif görselleştirme

Parametreleri değiştirebildiğim deney.

G. Tahmin

Deneyi çalıştırmadan önce sonucu tahmin etmem.

H. Uygulama

Kendi kodumu oluşturduğum veya verilen kodu değiştirdiğim bölüm.

I. Deneysel analiz

Grafikler, sayısal sonuçlar ve karşılaştırmalar.

J. Hata senaryosu

Yanlış parametre veya yanlış kod olduğunda ne oluyor?

K. BMS bağlantısı

Gerçek bitirme projemde bu konunun kullanım alanı.

L. Kavram kontrolü

Kısa sorular ve açıklamalı cevaplar.

M. Mülakat soruları

Tanım, kod okuma, hata ayıklama ve sistem tasarımı soruları.

N. Deney kaydı

Öğrendiklerim, hatalarım, sonuçlarım ve notlarım.

Her ders için kaynaklar ve parametrelerin kaynağı da bulunmalı.

İçerik seviyeleri:

- Temel açıklama
- Mühendislik ayrıntısı
- Register / matematik derinliği

Varsayılan olarak temel açıklamadan başla. Ayrıntıları kullanıcı açabilsin.

---

## 8. TEST00 — MİKRODENETLEYİCİ TEMELLERİ

Bu aşamayı özellikle ayrıntılı geliştir.

### EMB-00.01 — CPU ve mikrodenetleyici

CPU, Flash, RAM ve çevre birimlerinin birbirinden farkını göster.

İnteraktif deney:

Basit bir C işleminin bellekteki veri ve işlemciyle ilişkisini adım adım göster.

int a = 10;
int b = 20;
int c = a + b;

Derleyicinin oluşturduğu gerçek makine komutlarının optimizasyona göre değişebileceğini belirt.

Eğitim animasyonu ile gerçek assembly çıktısını ayır.

### EMB-00.02 — Flash ve RAM

Bir programın Flash'ta saklanması ve çalışırken değişkenlerin RAM veya CPU register'larında bulunması arasındaki ilişkiyi göster.

Reset sonrası hangi verilerin kalıcı, hangilerinin geçici olduğunu açıkla.

.data, .bss, stack, heap ve .text konularına aşamalı olarak giriş yap.

### EMB-00.03 — GPIO

GPIO portları, pinler, input/output, push-pull, open-drain, pull-up ve pull-down.

PA5 üzerindeki NUCLEO LED'i örnek olarak kullan.

Bir register biti değiştirildiğinde fiziksel çıkışın nasıl değiştiğini göster.

Output speed ayarının LED yanıp sönme frekansı olmadığını açıkla.

### EMB-00.04 — ADC ve nicemleme

0–3.3 V arasında ayarlanabilir analog giriş oluştur.

ADC çözünürlüğü:

- 3 bitlik öğretim örneği.
- 6 bit.
- 8 bit.
- 10 bit.
- 12 bit.

Gösterilecekler:

- Analog gerilim.
- Gerilim aralığı.
- Nicemleme adımı.
- Ham ADC değeri.
- Binary temsil.
- ADC_DR register'ı.
- Hesaplanan gerilim.
- Nicemleme hatası.

Aynı binary kodun birden fazla yakın analog gerilimi temsil edebileceğini göster.

Öğretim modelindeki ideal ADC denklemleri ile gerçek STM32 ADC karakteristiği arasındaki ayrımı belirt.

### EMB-00.05 — SAR ADC

Comparator ve dahili DAC mekanizmasını göster.

Önce 3 bitlik örnekle başla.

Öğrenci giriş gerilimini seçsin.

Her adımda:

- Denenen binary kod.
- DAC'ın ürettiği gerilim.
- Comparator sonucu.
- Belirlenen bit.
- Kalan olası gerilim aralığı.

gösterilsin.

Örneğin 2.5 V giriş ve 3.3 V referans için ideal 3 bit SAR dönüşümünü adım adım gerçekleştirebilsin.

Daha sonra 12 bit dönüşümü çalıştırabilsin.

Dönüşümün doğrudan CPU tarafından hesaplanmadığını göster.

Bu görselleştirmenin ideal SAR mantık modeli olduğunu, transistor seviyesinde gerçek devre simülasyonu olmadığını belirt.

### EMB-00.06 — DAC ve PWM

Aynı ortalama gerilim için:

- İdeal DAC çıkışı.
- PWM dalga şekli.
- RC filtre sonrası PWM çıkışı.

karşılaştırılsın.

Duty cycle, frekans, ripple ve filtre zaman sabiti değiştirilebilsin.

F401RE'de bağımsız kullanıcı DAC çevre birimi bulunmaması ile ADC'nin içindeki DAC mekanizmasının farklı kavramlar olduğunu açıkla.

### EMB-00.07 — DMA

Üç çalışma modunu karşılaştır:

1. Polling.
2. Her ölçümde interrupt.
3. DMA ile blok aktarımı.

Ekranda:

- ADC conversion.
- ADC data register.
- CPU.
- DMA.
- RAM.

bulunsun.

Her ölçümün hangi bileşen tarafından taşındığını animasyonla göster.

Öğrenci örnekleme frekansını, tampon uzunluğunu ve temsili işlem süresini değiştirebilsin.

CPU'nun:

- Ölçüm bekleme.
- Veri taşıma.
- Kesme işleme.
- Algoritma yürütme.

zamanlarını karşılaştır.

Hesaplanan CPU kullanım oranı temsili modele dayanıyorsa bunu açıkça yaz.

Gerçek donanım üzerinde ölçülmüş sonuç gibi sunma.

### EMB-00.08 — Circular Buffer ve Double Buffering

İlk deneyde beş elemanlı bir tampon kullan:

uint16_t currentSamples[5];

Her yeni ölçümde:

- Yazma indeksi.
- Son ölçümün indeksi.
- En eski ölçüm.
- Üzerine yazılan ölçüm.
- Tamponun doluluk durumu.

gösterilsin.

Sonrasında C kodu üzerinden modulo işlemini öğret.

En az bir ölçüm alınmadan son ölçüm okunmasının neden geçersiz olduğunu göster.

Daha sonra:

- DMA Normal Mode.
- DMA Circular Mode.
- Half Transfer.
- Transfer Complete.
- Ping-pong tamponlama.

konularına geç.

2727 örneklik iki yarım tamponla BMS akım ölçüm örneği oluştur.

DMA bir tamponu doldururken CPU diğer tamamlanmış tamponu işlesin.

CPU işlemeyi zamanında bitiremezse veri üzerine yazılması veya blok kaybı senaryosunu göster.

### EMB-00.09 — USART, UART, I2C ve SPI

Haberleşme protokollerini yalnızca tanımlarla anlatma.

Her birinin sinyal hatlarını ve veri aktarımını göster.

UART:

- TX/RX.
- Baud rate.
- Start ve stop bitleri.
- Bir karakterin iletilmesi.

I2C:

- SDA/SCL.
- Cihaz adresi.
- ACK/NACK.
- Pull-up dirençleri.
- Ortak veri yolu.

SPI:

- SCK.
- MOSI/MISO.
- Chip Select.
- Veri aktarımı.

DMA'nın bir haberleşme protokolü olmadığını, bu protokollerin veri aktarımında kullanılabildiğini vurgula.

### EMB-00.10 — Clock ve RCC

HSI, HSE, PLL, prescaler, clock tree.

Öğrenci saat kaynaklarını ve bölme/çarpma oranlarını değiştirerek frekansların nasıl oluştuğunu görebilsin.

CPU frekansı ile Timer, ADC ve haberleşme saatlerinin her zaman aynı olmadığını açıkla.

84 MHz CPU frekansının saniyede 84 milyon C satırı anlamına gelmediğini öğret.

### EMB-00.11 — Timer

PSC, ARR ve CNT register'larını görselleştir.

Öğrenci clock darbelerini tek tek ilerletebilsin.

Sonrasında otomatik çalışma moduna geçebilsin.

Yukarı sayan Timer örneğinde:

f_update = f_TIM / ((PSC + 1) × (ARR + 1))

denklemini kullan.

Parametre değiştiğinde:

- Sayaç frekansı.
- Olay frekansı.
- Olay periyodu.
- ADC örnekleme frekansı.

güncellensin.

Gerçek Timer clock'unun ilgili STM32 clock tree yapılandırmasına bağlı olduğunu göster.

### EMB-00.12 — Register ve HAL

Register bitlerini interaktif olarak değiştirebileyim.

Örneğin GPIOA ODR register'ının 5. bitini ayarladığımda LED yansın.

Aşağıdaki işlemleri karşılaştır:

GPIOA->ODR |= (1U << 5);

HAL_GPIO_WritePin(GPIOA, GPIO_PIN_5, GPIO_PIN_SET);

HAL'in arka planda register erişimleri yaptığını göster.

Ancak bu iki işlemin eşzamanlı erişim ve atomiklik bakımından tamamen eşdeğer olduğu izlenimini verme. BSRR'nin kullanım amacını uygun seviyede açıkla.

### EMB-00.13 — Interrupt ve NVIC

BU MODÜL ŞU AN EN ÖNCELİKLİ EĞİTİM MODÜLÜDÜR.

Öğrenme sıramızın sıradaki konusu budur.

Önce CPU'nun normal bir C programını çalıştırdığını göster.

Sonrasında Timer veya DMA bir interrupt oluştursun.

İnteraktif adımlar:

1. CPU normal kodu çalıştırıyor.
2. Çevre biriminde olay gerçekleşiyor.
3. İlgili interrupt isteği oluşuyor.
4. NVIC bekleyen kesmeyi değerlendiriyor.
5. Kesme etkin ve yeterli öncelikteyse CPU exception girişine geçiyor.
6. Gerekli işlemci durum bilgileri stack üzerinde saklanıyor.
7. İlgili interrupt handler çalışıyor.
8. Handler tamamlanıyor.
9. CPU önceki bağlama dönüyor.

Şunları ayrı görselleştir:

- CPU'nun normal programı.
- Timer veya DMA donanımı.
- Interrupt request.
- NVIC pending durumu.
- Interrupt priority.
- ISR.
- Stack.
- Program Counter.
- Kesmeden dönüş.

Öğrenci önce kesmenin ne olduğunu anlamalı, sonra Cortex-M4 ayrıntılarına geçmeli.

Öncelik deneyleri:

- Düşük öncelikli ISR çalışırken yüksek öncelikli interrupt gelmesi.
- Yüksek öncelikli ISR çalışırken düşük öncelikli interrupt gelmesi.
- Interrupt'ın pending durumda beklemesi.
- Interrupt devre dışı olduğunda ilgili isteğin nasıl ele alındığı.
- ISR'nin gereğinden uzun sürmesinin etkisi.

NVIC öncelik numaraları ile FreeRTOS task önceliklerini karıştırma.

Cortex-M NVIC'de daha küçük sayısal öncelik değerinin daha yüksek kesme önceliğini ifade edebildiğini, FreeRTOS task önceliklerinin ise ayrı bir sistem olduğunu öğret.

Donanımın gerçek exception mekanizmasını aşırı basitleştirerek yanlış bilgi verme. Gerekirse temel gösterim ve mimari ayrıntı görünümünü ayır.

Son deney:

Timer → ADC → DMA → Interrupt → CPU

Bütün öğrendiğimiz çevre birimlerini tek bir sinyal yolu üzerinde birleştir.

### EMB-00.14 — Stack ve Context

CPU'nun çalıştığı bağlamın ne olduğunu öğret.

- Program Counter.
- Stack Pointer.
- CPU register'ları.
- Fonksiyon çağrıları.
- Yerel değişkenler.
- Interrupt sırasında bağlamın korunması.
- FreeRTOS context switch ile bağlantı.

Cortex-M4'ün gerçek donanımsal exception stack mekanizması ile temsili eğitim görselleştirmesini ayır.

### EMB-00.15 — Pointer

Önce bellekteki bir değişken ve onun adresini göster.

Örneğin:

uint16_t adcValue = 2048;
uint16_t *ptr = &adcValue;

Öğrenci:

- Değişken.
- Adres.
- Pointer.
- Dereference.
- Pointer tipi.
- Dizi adresi.

arasındaki ilişkiyi adım adım görebilsin.

DMA'ya bir dizinin adresini neden verdiğimizi bu konuyla bağla.

### EMB-00.16 — Bit işlemleri

AND, OR, XOR, NOT, shift ve bit mask.

Register bitleri üzerinde uygulamalı anlat.

Bir biti set etme, temizleme, tersine çevirme ve kontrol etme deneyleri oluştur.

### EMB-00.17 — İlk bare-metal uygulama

STM32CubeMX ve STM32CubeIDE kullanılarak:

BMS_Embedded_Test00

projesinin oluşturulması.

FreeRTOS kullanılmayacak.

PA5 üzerindeki LD2 LED'i:

HAL_GPIO_TogglePin(GPIOA, GPIO_PIN_5);
HAL_Delay(500);

koduyla kontrol edilecek.

Şunları anlat:

- main().
- HAL_Init().
- SystemClock_Config().
- MX_GPIO_Init().
- while(1).
- USER CODE blokları.
- Build.
- Compile.
- Link.
- ELF.
- Flash.
- Debug.

Kart yokken kod hazırlama, derleme ve desteklenen davranışların simülasyonu yapılabilmeli.

Kartta fiziksel olarak çalıştırılmadığı sürece donanım doğrulaması tamamlanmış kabul edilmemeli.

### EMB-00.18 — Blocking ve Non-blocking bare-metal

İki farklı LED periyodu oluştur.

Önce HAL_Delay kullan.

Sonra HAL_GetTick tabanlı bloklamayan bir yapı oluştur.

İki yaklaşımı karşılaştır.

FreeRTOS'un tek çözüm olmadığını göster.

Karmaşık görev yönetimi, önceliklendirme ve senkronizasyon gereksinimleri ortaya çıktığında FreeRTOS'a neden geçmek isteyebileceğimizi öğret.

---

## 9. FREERTOS ÖĞRENME YOLU

Ahmet Onat'ın Aviator Ahmet blogundaki orijinal örnekleri referans al.

Referans:

https://aviatorahmet.blogspot.com/2016/05/freertos-simple-project-for-stm32f103.html

Hocanın kullandığı STM32F103 ve eski FreeRTOS sürümü ile bizim F401RE, HAL ve CMSIS-RTOS2 altyapımız arasındaki farkları açıkla.

Bizim eklediğimiz deneyleri hocanın orijinal deneyleriymiş gibi gösterme.

Native FreeRTOS API ile CMSIS-RTOS2 API arasındaki ilişkiyi uygun derslerde öğret.

### Test01A — Periyodik görevler

İki task oluştur.

T1:

- Periyot: 30 ms.
- Önceki deney iş yükü: 100000 iterasyon.
- Öncelik: High.

T2:

- Periyot: 50 ms.
- Önceki deney iş yükü: 125000 iterasyon.
- Öncelik: Normal.

Öğrenilecekler:

- Task.
- Scheduler.
- Tick.
- Ready.
- Running.
- Blocked.
- Priority.
- Preemption.
- vTaskDelayUntil().
- osDelay().
- Periyodik görev mantığı.

CPU üzerinde hangi görevin çalıştığını zaman çizelgesinde göster.

### Test01B — Öncelik değişimi

T1 Normal, T2 High.

Öğrenci önce sonucu tahmin etsin.

Sonra:

- Release time.
- Start time.
- Finish time.
- Execution time.
- Response time.
- Deadline.
- Deadline miss.
- Jitter.

hesaplansın.

Execution time ile response time aynı kavram değildir.

Preemption sırasında görevin başlangıç ve bitiş zamanları arasındaki fark, gerçek CPU çalışma süresinden daha uzun olabilir.

### Test01C — Eşit öncelikli görevler

Time slicing ve eşit öncelikli task davranışı.

Time slicing açık/kapalı deneyleri.

### Önceki deney referanslarımız

Geçmişte gerçek NUCLEO üzerinde aldığımız sonuçlar:

T1 yüksek öncelikli:

- T1 maksimum başlangıç gecikmesi: 0 ms.
- T1 maksimum yanıt süresi: 14 ms.
- T1 deadline ihlali: 0/17.
- T2 maksimum yanıt süresi: 46 ms.
- T2 deadline ihlali: 0/10.

T2 yüksek öncelikli:

- T1 maksimum başlangıç gecikmesi: 17 ms.
- T1 maksimum yanıt süresi: 32 ms.
- T1 deadline ihlali: 7/17.
- T2 maksimum yanıt süresi: 17 ms.
- T2 deadline ihlali: 0/10.

Bu değerleri geçmiş donanım deneyi olarak sakla.

SIL simülasyonunun veya yeni çalıştırmanın kesin olarak aynı sonuçları üretmesi gerektiğini varsayma.

Gerçek zamanlama işlemci frekansına, derleyici optimizasyonuna, iş yüküne, kesmelere ve firmware yapılandırmasına bağlıdır.

### Test02 — Pointer ile task parametresi

void *argument, type casting ve adres aktarımı.

Bir task fonksiyonunun kendi periyodunu dışarıdan parametre olarak almasını öğret.

### Test03 — Struct ile task parametresi

Birden fazla parametreyi tek veri yapısında topla.

Örnek alanlar:

- Periyot.
- İş yükü.
- Görev kimliği.

Struct, pointer, const, static ve veri ömrünü açıkla.

### Test04 — GPIO parametresi

GPIO port ve pin bilgisini task yapılandırmasına ekle.

Fiziksel çıkış üzerinden görev davranışını incele.

### Test04a — Generic Task

Tek bir fonksiyon üzerinden farklı parametreli task örnekleri oluştur.

Kod tekrarını azaltmanın ve modüler yapının neden önemli olduğunu öğret.

### Test05 — Queue

Producer-consumer mimarisi.

Ölçüm task'ı → Queue → Koruma veya veri işleme task'ı.

Öğrenci şu deneyleri yapabilsin:

- Üretici ve tüketici aynı hızda.
- Üretici daha hızlı.
- Tüketici daha hızlı.
- Queue dolu.
- Queue boş.
- Blocking timeout.
- Struct gönderme.
- Pointer gönderme.
- Veri güncelliği.

Queue'nun dolması veya eski ölçümlerin birikmesi halinde BMS güvenlik kararlarının nasıl etkilenebileceğini göster.

Koruma görevlerinin sırada bekleyen eski ölçümlere körü körüne bağımlı olmaması gerektiğini öğret.

### Test06 — Binary Semaphore

Bir donanım olayından sonra task'ın çalışması.

### Test07 — Task Notification

DMA veri bloğu tamamlandığında veri işleme task'ına bildirim gönderilmesi.

Queue, semaphore ve task notification farklarını göster.

### Test08 — Mutex

Paylaşılan veri ve kaynaklar.

Race condition.

Priority inversion.

Priority inheritance.

### Test09 — Event Group

Ölçüm hazır, CAN hazır, sistem hazır, fault gibi durumların yönetimi.

### Test10 — Software Timer

FreeRTOS software timer ile fiziksel STM32 Timer arasındaki fark.

### Test11 — Stack ve Heap

Task stack'leri, bellek tüketimi, taşma, stack high-water mark.

### Test12 — RTOS performans analizi

CPU utilization, response time, deadline, jitter, WCET kavramları, Rate Monotonic Scheduling ve schedulability.

Teorik hesaplamaların varsayımlarını belirt.

Ortalama ölçülen çalışma süresini doğrulanmış WCET olarak kullanma.

---

## 10. STM32 ÇEVRE BİRİMLERİ DENEYLERİ

Test13 — GPIO ve EXTI interrupt.

Test14 — Timer yapılandırması.

Test15 — ADC polling.

Test16 — ADC interrupt.

Test17 — ADC DMA.

Test18 — Timer triggered ADC + DMA.

Test19 — UART.

Test20 — Dijital filtreleme.

Test21 — SPI.

Test22 — CAN.

Test23 — Watchdog.

Her deney için:

- CubeMX yapılandırması.
- Kullanılan pinler.
- Clock ayarları.
- HAL fonksiyonları.
- Register ilişkisi.
- Gerekli C bilgisi.
- Çalışma zaman çizelgesi.
- Gerçek donanımda yapılacak test.
- Kart olmadan yapılabilecek çalışma.
- BMS'deki kullanım alanı.

bulunmalı.

Özellikle Test18, BMS ölçüm mimarisinin ana deneylerinden biri olmalı.

Timer
→ ADC
→ DMA
→ RAM
→ Interrupt
→ FreeRTOS Notification
→ Measurement Task
→ Filtering
→ Engineering Unit Conversion
→ Protection / SOC Task

Bu zincirin tamamını adım adım çalıştırabilmeliyim.

Öğrenci örneğin:

- Timer frekansını yanlış ayarlasın.
- DMA'yı Normal Mode'da bıraksın.
- Tampon boyutunu yanlış seçsin.
- ADC kanal sırasını karıştırsın.
- CPU işlemeyi zamanında bitiremesin.
- UART üzerinden gereğinden fazla veri göndersin.

Sonuçları sistem üzerinde görebilsin.

Her hatanın fiziksel ve yazılımsal sebebini açıklayan bir geri bildirim oluştur.

---

## 11. GERÇEK BMS YAZILIMI DENEYLERİ

Test24 — Modüler C mimarisi.

Test25 — Ölçüm veri yapıları.

Test26 — Sensör kalibrasyonu ve veri doğrulama.

Test27 — Fault flags ve koruma algoritmaları.

Test28 — Finite State Machine.

Test29 — Precharge ve kontaktör kontrol mantığı.

Test30 — Dinamik akım limitlendirme.

Test31 — Coulomb Counting.

Test32 — Model tabanlı SOC kestirimi.

Test33 — State of Power.

Test34 — Bütünleşik BMS prototipi.

Test35 — Hata enjeksiyonu ve sistem doğrulaması.

Örnek yazılım modülleri:

measurement.c
measurement.h

signal_processing.c
signal_processing.h

battery_model.c
battery_model.h

soc_estimator.c
soc_estimator.h

protection.c
protection.h

bms_state_machine.c
bms_state_machine.h

communication.c
communication.h

Bunları mevcut uygulamanın mimarisine uygun şekilde değerlendir. Gereksiz yere ikinci bir firmware mimarisi oluşturma.

BMS yazılımını yalnızca grafikler üzerinde çalışan bir algoritma olarak değil, gerçek zamanlı görevler, veri akışı, sensör hataları ve güvenlik mekanizmaları bulunan bir sistem olarak öğret.

---

## 12. BATARYA MODELLEME ÖĞRENME YOLU

Gömülü sistem öğrenme yoluna paralel bir müfredat oluştur.

BAT-01 — Hücre, paralel grup, seri grup, modül ve paket.

BAT-02 — Gerilim, akım, kapasite, enerji, güç ve C-rate.

BAT-03 — SOC ve OCV arasındaki ilişki.

BAT-04 — İç direnç ve yük altında gerilim düşümü.

BAT-05 — Rint eşdeğer devre modeli.

BAT-06 — 1RC Thevenin modeli.

BAT-07 — 2RC Thevenin modeli.

BAT-08 — Sürekli ve ayrık zamanlı modelleme.

BAT-09 — Parametre tanımlama ve akım darbe testleri.

BAT-10 — Hücreler arası farklılıklar.

BAT-11 — Seri ve paralel bağlantıların model üzerindeki etkileri.

BAT-12 — Isı üretimi.

BAT-13 — Isıl kapasite ve ısıl direnç.

BAT-14 — Hücreler arası ısı transferi.

BAT-15 — Elektro-termal model.

BAT-16 — Sensör yerleşimi ve ölçülemeyen sıcaklıklar.

BAT-17 — Simulink model karşılaştırmaları.

BAT-18 — Model doğrulama ve hata analizi.

### Rint öğretim örneği

Önce ideal batarya modelini göster:

V_terminal = OCV

Sonra iç direnci ekle:

V_terminal = OCV - I × R0

Pozitif akımı deşarj olarak tanımla.

Öğrenci akımı ve iç direnci değiştirdiğinde terminal geriliminin nasıl değiştiğini görebilsin.

Ardından şu soruyu sor:

"Akım aniden değiştiğinde gerçek bataryanın gerilimi yalnızca anlık olarak mı değişir, yoksa zamanla devam eden bir geçici rejim de var mıdır?"

Bu soru Thevenin modeline geçişi hazırlamalı.

### Thevenin öğretim örneği

V_terminal = OCV(SOC) - I × R0 - V_RC

dV_RC/dt = -V_RC/(R1 × C1) + I/C1

dSOC/dt = -I/(3600 × Q_Ah)

Burada SOC 0–1 aralığında boyutsuz olarak temsil edilir.

Temel denklemden başlayarak:

- Direnç.
- Kapasitör.
- Zaman sabiti.
- Dinamik davranış.
- Durum değişkeni.
- Sistem girişi.
- Sistem çıkışı.

kavramlarını öğret.

Her bir denklemin fiziksel karşılığı interaktif devre üzerinde gösterilmeli.

1RC ve 2RC parametreleri gerçek deney veya güvenilir kaynakla belirlenmediyse eğitim parametresi olarak etiketlenmeli.

### Termal model öğretim örneği

İlk aşamada tek hücreli basitleştirilmiş ısıl model:

C_th × dT/dt = Q_gen - (T - T_ambient)/R_th

Daha sonra hücreler arası ısı transferi ve ortamla ısı alışverişi eklenmeli.

İlk Joule ısınma yaklaşımında I²R kullanılabilir. Daha kapsamlı batarya enerji dengesiyle arasındaki fark açıkça anlatılmalı.

Öğrenci:

- Akımı.
- İç direnci.
- Ortam sıcaklığını.
- Isıl kapasiteyi.
- Isıl direnci.
- Soğutma koşullarını.
- Hücreler arasındaki termal bağlantıları.

değiştirebilmeli.

280 hücreli paket üzerinde sıcaklık dağılımı gösterilebilir.

Ancak geometrisi ve fiziksel termal parametreleri doğrulanmamış bir sıcaklık haritasını CFD sonucu veya gerçek paket sıcaklığı olarak sunma.

### Sensör yerleşimi araştırması

Bütün hücrelerin gerçek sıcaklığının simülasyonda bilindiği, ancak BMS'nin yalnızca seçilmiş NTC ölçümlerini görebildiği bir deney oluştur.

Öğrenci sensörlerin yerlerini ve sayılarını değiştirebilsin.

Daha sonra:

- Ölçülen maksimum sıcaklık.
- Simülasyondaki gerçek maksimum sıcaklık.
- Ölçülemeyen sıcak nokta.
- Kestirim hatası.
- Sensör sayısı.
- Gözlemleyici performansı.

karşılaştırılabilsin.

Bu alan gelecekteki kontrol mühendisliği araştırmamız için özellikle önemli.

---

## 13. KONTROL MÜHENDİSLİĞİ ÖĞRENME YOLU

İleri algoritmaları doğrudan çalıştırıp bana sonuç gösterme.

Bir algoritmanın ortaya çıkmasına neden olan problemi önce anlat.

CTL-01 — Açık çevrim ve kapalı çevrim.

CTL-02 — Sistem modeli, giriş, çıkış ve durum.

CTL-03 — Diferansiyel denklemler.

CTL-04 — Durum uzayı.

CTL-05 — Ayrık zamanlı sistemler ve örnekleme.

CTL-06 — Model hatası ve bozucular.

CTL-07 — Gözlemlenebilirlik.

CTL-08 — Durum kestirimi.

CTL-09 — Coulomb Counting.

CTL-10 — Sensör ofseti ve birikimli SOC hatası.

CTL-11 — Luenberger Observer.

CTL-12 — Kalman Filter.

CTL-13 — Extended Kalman Filter.

CTL-14 — Sliding Mode Observer.

CTL-15 — Termal gözlemleyici.

CTL-16 — State of Power.

CTL-17 — Dinamik akım sınırlandırma.

CTL-18 — Öngörülü kontrol.

CTL-19 — Model Predictive Control.

CTL-20 — Reinforcement Learning ve güvenlik sınırlamaları.

CTL-21 — Kontrol algoritmalarının gömülü uygulaması.

CTL-22 — Algoritma karşılaştırması.

Bu konuların tamamını uygulamak zorunda değiliz. İleri dersler araştırma hedefleridir.

### SOC öğretim yöntemi

Önce telefonun pil yüzdesi üzerinden SOC kavramını açıkla.

Ardından Coulomb Counting:

SOC(t) = SOC(0) - integral(I dt)/(3600 × Q_Ah)

Başlangıç SOC hatası ve akım sensörü ofsetinin zamanla etkisini göster.

Daha sonra:

- Gerçek SOC.
- Kestirilen SOC.
- Terminal gerilimi.
- Tahmin edilen terminal gerilimi.
- Ölçüm hatası.

grafiklerini oluştur.

EKF öğretimine geçmeden önce neden yalnızca akım integraliyle her zaman doğru sonuç alamadığımızı anlamamı sağla.

EKF'nin:

- Tahmin.
- Ölçüm.
- Innovation.
- Covariance.
- Kalman Gain.
- Düzeltme.

adımlarını tek tek gösterebileyim.

Simülasyonun gerçek SOC değerini kontrolcüye yanlışlıkla vermemeye dikkat et. Referans gerçek durum yalnızca değerlendirme için kullanılmalı.

### SOP öğretim yöntemi

Önce SOC ile SOP arasındaki farkı göster.

Bataryada yeterli enerji bulunmasına rağmen iç direnç, hücre gerilimi veya sıcaklık nedeniyle istenen gücün güvenli şekilde verilemeyebileceğini öğret.

Sabit akım limiti ile model tabanlı dinamik limitlendirmeyi karşılaştır.

Öğrenci:

- SOC.
- Sıcaklık.
- İç direnç.
- Hücreler arası dengesizlik.
- Tahmin ufku.
- Akım talebi.
- Gerilim sınırları.

değiştirebilsin.

Kontrolcünün hangi kısıt nedeniyle akımı sınırlandırdığını görebilsin.

### Araştırma yönümüz

Henüz kesin araştırma katkımıza karar vermedik.

Özellikle dört problem üzerinde duruyoruz:

1. SOC tahmin doğruluğu.
2. Az sayıda sensörle sıcaklık dağılımının kestirilmesi.
3. SOP ve öngörülü güvenli akım sınırlandırma.
4. Şarj optimizasyonu.

Uygulamanın mimarisi bu yöntemlerin ileride bağımsız algoritma modülleri olarak eklenebilmesine uygun olmalı.

MPC veya RL gibi gelişmiş yöntemleri sırf etkileyici göründüğü için uygulamaya koyma.

Önce klasik yöntem, ardından performans problemi, ardından alternatif yöntem ve karşılaştırmalı deney gelmeli.

---

## 14. KOD EĞİTİMİ VE SIL ENTEGRASYONU

Mevcut SIL altyapısı eğitim sisteminin önemli bir parçası.

Öğrenci kendi C kodunu yazabilmeli ve mevcut desteklenen simülasyon arayüzleriyle çalıştırabilmeli.

Ancak aşağıdaki üç çalışma biçimini kesinlikle ayır:

### 14.1. Kavramsal simülasyon

Öğretim amacıyla CPU, ADC, DMA, register, interrupt veya task davranışının basitleştirilmiş animasyonu.

Gerçek firmware çalıştırılması değildir.

### 14.2. SIL — Software-in-the-Loop

Gerçek C algoritmasının bilgisayar üzerinde derlenip sanal ölçümlerle test edilmesi.

Fonksiyonel doğrulama yapılabilir.

Ancak host işlemcide alınan execution time, STM32'nin gerçek execution time değeri değildir.

Donanım HAL fonksiyonları mock veya adaptör üzerinden temsil ediliyorsa bunu belirt.

### 14.3. Gerçek STM32 / PIL / HIL

Gerçek mikrodenetleyici üzerinde firmware çalıştırılması.

Bilgisayardaki sanal bataryadan karta ölçüm gönderilmesi ve kartın algoritma sonuçlarının değerlendirilmesi.

Gerçek donanım bağlantısı, zamanlama ve çevre birimi davranışı ayrı olarak doğrulanmalı.

Yalnızca seri haberleşme üzerinden algoritma testi yapılması, bütün fiziksel çevre birimlerinin tam kapsamlı HIL doğrulaması anlamına gelmez.

### 14.4. Kod inceleme sistemi

Bir kod satırı seçildiğinde aşağıdakileri göster:

- Satırın görevi.
- Kullanılan C kavramı.
- Hangi veriyi okuduğu.
- Hangi veriyi değiştirdiği.
- Hangi donanıma eriştiği.
- Beklenen davranış.
- Yaygın hata.
- BMS bağlantısı.

Örneğin:

uint16_t currentBuffer[2727];

Açıklamalar:

- uint16_t neden kullanılıyor?
- 16 bit ile hangi değerler saklanabilir?
- ADC sonucu neden bu tipe sığıyor?
- Dizinin RAM maliyeti nedir?
- 2727 sayısı nereden geliyor?
- Dizi adresi nedir?
- DMA bu adresi nasıl kullanıyor?
- CPU diziyi okurken DMA yazarsa ne olabilir?

Bu tarz bağlantılar benim C programlama konularını gerçek bir mühendislik ihtiyacı üzerinden öğrenmemi sağlıyor.

Derlenmiş ve çalışan her kodu doğru kod olarak kabul etme.

Testler şunları da kapsamalı:

- Sınır değerler.
- Hatalı girişler.
- Array sınırları.
- Veri ömrü.
- Zaman aşımı.
- Race condition.
- Tampon taşması veya veri kaybı.
- Hatalı sensör verileri.

Kullanıcı tarafından yazılan C kodunu çalıştıran mevcut altyapının güvenlik sınırlarını incele. Gerekirse işlem süresi, bellek ve erişim sınırları ekle. Öğrenci kodunun uygulama sunucusunu veya ana işletim sistemini kontrolsüz şekilde etkilemesine izin verme.

---

## 15. ALIŞTIRMA VE DEĞERLENDİRME SİSTEMİ

Yalnızca çoktan seçmeli sorular kullanma.

Farklı soru türleri oluştur.

### Kavram sorusu

"DMA veriyi neden doğrudan CPU'ya değil RAM'e taşır?"

### Sonuç tahmini

"ARR iki katına çıkarılırsa Timer olay frekansı nasıl değişir?"

### Veri yolu sorusu

ADC ölçümünün RAM'e ulaşmasını sağlayan bileşenleri doğru sıraya yerleştir.

### Kod okuma

Verilen C kodunun ne yaptığını açıkla.

### Kod tamamlama

Circular buffer için eksik indeks hesaplama satırını tamamla.

### Hata ayıklama

DMA tamponu dolduktan sonra ölçümlerin güncellenmediği bir sistemi incele ve hatayı bul.

### Sayısal hesaplama

12 bit ADC, 3.3 V referans ve belirli bir ölçüm kodu için gerilim hesabı.

### Deney tasarımı

Polling ve DMA'nın işlemci üzerindeki etkisini karşılaştıracak bir deney oluştur.

### Sistem tasarımı

BMS'de hızlı koruma, ölçüm, SOC kestirimi ve haberleşme görevlerinin nasıl ayrılacağını tasarla.

### Mülakat sorusu

"Interrupt ile RTOS task arasındaki fark nedir?"

Yanlış cevap sonrasında yalnızca doğru seçeneği gösterme.

Şu yapıda geri bildirim ver:

- Cevabındaki doğru kısım.
- Eksik veya hatalı kısım.
- Doğru teknik açıklama.
- İncelemen gereken ilgili ders.
- Benzer bir yeni soru.

Cevapları değerlendirmek için her zaman bir yapay zekâ servisine ihtiyaç duyma. Sayısal, çoktan seçmeli, kod tamamlama ve otomatik test edilebilir sorular yerel olarak çalışabilmeli.

Serbest metinli cevaplar için örnek doğru cevap, değerlendirme ölçütleri ve karşılaştırma olanağı sun.

İleride bir AI sağlayıcısı entegre edilirse serbest metin değerlendirmesi opsiyonel olarak kullanılabilir.

Claude veya Gemini aboneliğimin otomatik olarak API erişimi sağladığını varsayma. Ücretli API kullanımını zorunlu hale getirme.

---

## 16. CHATGPT İLE UYGULAMANIN PARALEL İLERLEMESİ

ChatGPT ile burada teorik eğitim yapmaya devam edeceğim.

Örneğin ChatGPT bana:

"Şimdi Interrupt ve NVIC konusuna geçiyoruz."

dediğinde uygulamada aynı dersi açmak istiyorum.

Bunun için her dersin:

- Kalıcı ders kimliği.
- Başlık.
- İngilizce başlık.
- Alternatif arama terimleri.
- Önkoşulları.
- İlgili deneyleri.
- İlgili firmware dosyaları.
- İlgili sistem haritası bileşenleri.
- İlgili proje kaynakları.

olmalı.

### 16.1. Ders arama ve doğrudan açma

Uygulamada hızlı ders arama alanı bulunmalı.

Örneğin:

EMB-00.13

yazdığımda Interrupt ve NVIC açılmalı.

"DMA circular buffer" yazdığımda ilgili ders bulunmalı.

Yerel web uygulamasında dersler doğrudan bağlantıyla açılabilmeli.

Örnek adres yapısı:

/learn/EMB-00.13

/learn/EMB-05

/learn/BAT-05

/learn/CTL-13

Mevcut routing mimarisine uygun hale getir.

### 16.2. ChatGPT çalışma aktarımı

Uygulamada "ChatGPT ile devam et" veya "Çalışma bağlamını kopyala" özelliği oluştur.

Bu özellik mevcut dersin ve son deneyin bağlamını metin olarak oluşturmalı.

Örnek:

BMS Engineering Lab çalışma bağlamı

Ders kimliği: EMB-00.13
Ders: Interrupt ve NVIC
Mevcut adım: DMA transfer complete interrupt
Teorik durum: İncelendi
Uygulama durumu: Devam ediyor

Son tahminim:
DMA işlemi bitince CPU'nun doğrudan DMA kodunu çalıştırdığını düşündüm.

Son deney:
Timer tarafından tetiklenen ADC ve DMA deneyini çalıştırdım.

Anlamadığım konu:
NVIC'nin CPU'ya kesme isteğini nasıl ilettiğini anlayamadım.

Son test sonucu:
...

Kullandığım firmware:
...

Simülasyon ayarları:
...

Sonraki çalışma:
Interrupt handler ve stack mekanizması.

Bu metni tek tıklamayla kopyalayabilmeliyim.

ChatGPT'ye gönderdiğimde aynı noktadan devam edebilmeli.

### 16.3. ChatGPT'den uygulamaya dönüş

ChatGPT bana örneğin:

"EMB-00.13 dersinde DMA transfer complete deneyini aç. Interrupt önceliğini değiştir ve sonucu incele."

dediğinde bu talimatı uygulamada kolayca bulabilmeliyim.

Uygulamada "Derse git" alanı ve deney kimlikleri olmalı.

Gerekirse öğretim talimatı içe aktarma sistemi geliştir.

Önerilen yapı:

lessonId
experimentId
stepId
parameterOverrides
instruction
questions

ChatGPT'nin verdiği yapılandırılmış metin veya JSON güvenli şekilde içe aktarılabilmeli.

İçe aktarılan içeriği doğrula. Rastgele metni çalıştırılabilir kod veya sistem komutu olarak yürütme.

ChatGPT ile uygulamanın sohbetlerinin otomatik olarak senkronize olduğunu varsayma.

Bu sistem başlangıçta manuel kopyalama, ders kimlikleri ve ortak çalışma dosyaları üzerinden çalışabilir.

### 16.4. Ortak bağlam dosyaları

Proje deposuna aşağıdaki yapıyı ekle veya mevcut benzer yapıyla bütünleştir:

docs/learning/
  STUDENT_PROFILE.md
  LEARNING_METHOD.md
  CURRICULUM.md
  PROJECT_CONTEXT.md
  CURRENT_STATUS.md
  LEARNING_STATE.json
  MISCONCEPTIONS.md
  EXPERIMENT_LOG.md
  DECISIONS.md
  SOURCE_REGISTRY.md

PROJECT_CONTEXT:

Güncel BMS bilgileri.

CURRICULUM:

Ders sırası, sabit ders kimlikleri ve önkoşullar.

CURRENT_STATUS:

Şu an hangi konudayım, ne tamamlandı, ne bekliyor?

LEARNING_STATE:

Makine tarafından okunabilen eğitim ilerleme durumu.

MISCONCEPTIONS:

Yanlış anladığım kavramlar ve sonradan yapılan düzeltmeler.

EXPERIMENT_LOG:

Deneyler ve sonuçları.

DECISIONS:

Teknik kararlar ve gerekçeleri.

SOURCE_REGISTRY:

Kullanılan gerçek proje belgeleri, referanslar, doğrulanmış değerler ve varsayımlar.

ChatGPT, Claude ve Gemini arasında aynı bağlamın korunması için bu dosyaları kullanılabilir hale getir.

Uygulamanın çalışma veritabanı ile dışa aktarılan dosyalar arasında tutarlı bir güncelleme mekanizması kur.

Birbirinden bağımsız ve çelişen iki ilerleme kaydı oluşturma.

---

## 17. ÖĞRENME İLERLEMESİ VE MÜHENDİSLİK DEFTERİ

Her ders için tek bir "tamamlandı" kutusu yeterli değildir.

Aşağıdaki durumları ayrı takip et:

- Henüz başlanmadı.
- Teorik açıklama incelendi.
- Kavram kontrolü yapıldı.
- Simülasyon deneyi gerçekleştirildi.
- C kodu yazıldı.
- SIL testi başarılı.
- Gerçek kart testi bekliyor.
- Gerçek kartta doğrulandı.
- Tekrar edilmesi gerekiyor.

Her ders için bu aşamaların hangilerinin geçerli olduğunu tanımla. Örneğin teorik kontrol dersi için fiziksel donanım testi zorunlu olmayabilir.

Öğrencinin yeterlilik seviyesi ile deney doğrulama durumunu birbirine karıştırma.

Öğrenme yeterliliği:

- Açıklamaya ihtiyaç duyuyor.
- Temel kavramı anlıyor.
- Yardımla uygulayabiliyor.
- Bağımsız uygulayabiliyor.
- Başkasına açıklayabiliyor.

Deney doğrulama durumu:

- Kavramsal gösterim.
- Simülasyon.
- SIL.
- Gerçek donanım.
- Referans modelle karşılaştırma.

Her deney için kayıt:

- Deney kimliği.
- Tarih.
- Ders.
- Deney amacı.
- Kullanılan model.
- Model sürümü.
- Firmware sürümü.
- Parametreler.
- Beklenen sonuç.
- Öğrencinin tahmini.
- Gerçekleşen sonuç.
- Grafikler.
- Ham veriler.
- Karşılaşılan hata.
- Hatanın sebebi.
- Uygulanan çözüm.
- Öğrenilen kavram.
- BMS bağlantısı.
- Açık kalan sorular.
- Donanım doğrulama durumu.

Deneyleri karşılaştırabilmeliyim.

Örneğin Test01A ve Test01B için:

- Task response time.
- Başlangıç gecikmesi.
- Deadline miss.
- CPU çalışma zaman çizelgesi.

yan yana gösterilebilmeli.

Veri kaynağını görünür tut:

Geçmiş gerçek donanım ölçümü / yeni simülasyon / yeni SIL / yeni donanım.

Grafikleri ve ham verileri dışa aktarabilmeliyim:

- PNG.
- CSV.
- JSON.
- Markdown deney raporu.

Kişisel notlar ve ilerleme uygulama kapatılıp açıldığında kaybolmamalı.

---

## 18. SEKİZ HAFTALIK PARALEL ÇALIŞMA PLANI

Uygulamada değiştirilebilir bir çalışma planı oluştur.

Başlangıç hedefimiz günde yaklaşık dört saat.

- 120 dakika: Gömülü yazılım ve deney.
- 75 dakika: Batarya modelleme ve kontrol.
- 30 dakika: Akademik araştırma.
- 15 dakika: Tekrar ve mülakat.

Bu süreler kesin zorunluluk değildir.

Hafta 1:

STM32 temel mimarisi, Test00 ve Test01.
Batarya modeli, hücre/paket yapısı, Rint.

Hafta 2:

Pointer, struct, Test02–04a ve Queue.
Thevenin eşdeğer devre modeli.

Hafta 3:

Semaphore, notification, mutex ve interrupt.
Durum uzayı ve ayrık zamanlı modelleme.

Hafta 4:

ADC, DMA ve Timer.
Elektro-termal modelleme.

Hafta 5:

UART, filtreleme ve modüler C.
SOC tahmin yöntemleri.

Hafta 6:

FSM ve koruma algoritmaları.
EKF ve gözlemleyiciler.

Hafta 7:

BMS gerçek zamanlı görev mimarisi.
SOP ve dinamik akım limitlendirme.

Hafta 8:

Entegrasyon, hata enjeksiyonu ve performans testleri.
Seçilen kontrol yönteminin karşılaştırılması.

Bu plan bir hedef çizelgesidir. Bütün konuları sekiz haftada tamamlamak zorunda değilim.

Uygulama takvime yetişmek için öğrenme aşamalarını otomatik tamamlanmış işaretlememeli.

Gecikme durumunda çalışma planı güncellenebilmeli.

---

## 19. AKADEMİK ARAŞTIRMA VE MÜLAKAT MODÜLÜ

Her araştırma konusu için:

- Çözülmek istenen problem.
- Klasik yöntem.
- Yöntemin sınırlamaları.
- Alternatif yöntemler.
- Kullanılan fiziksel model.
- Matematiksel varsayımlar.
- Karşılaştırma metrikleri.
- Makale kaynakları.
- Uygulanabilir deney senaryoları.
- Bizim potansiyel katkımız.

bulunmalı.

Kaynak uydurma.

Makale adı, DOI, yazar, denklem ve sonuçlar doğrulanmadan kaynak olarak gösterilmemeli.

Mülakat soruları yaptığım deneylerle ilişkili olmalı.

Örneğin:

- ADC'nin fiziksel çalışma mantığını anlat.
- DMA neden CPU yükünü azaltır?
- DMA ve interrupt arasındaki fark nedir?
- Circular buffer'da en güncel veriyi nasıl bulursun?
- Queue ile mutex arasındaki fark nedir?
- Race condition nedir?
- Neden Timer ile ADC tetiklemek istersin?
- Bir RTOS görevinde execution time ile response time farkı nedir?
- FreeRTOS task önceliğini nasıl belirlersin?
- BMS'de aşırı akım korumasını neden yalnızca yavaş bir yazılım görevine bırakmazsın?
- Rint ile Thevenin arasındaki fark nedir?
- Coulomb Counting neden zamanla hata biriktirebilir?
- EKF ölçüm ve model bilgisini nasıl birleştirir?
- SOC ile SOP arasındaki fark nedir?

Soruları ezber cevap vermeye değil, kendi deneylerim üzerinden açıklamaya yönlendir.

Önceki hatalı cevaplar daha sonra aralıklı tekrar için kullanılabilmeli.

---

## 20. TEKNİK DOĞRULUK VE GÜVENLİK KURALLARI

Bütün uygulama boyunca şu ayrımları koru:

1. Gerçek fiziksel parametre ile eğitim varsayımı.
2. Statik model incelemesi ile çalıştırılarak doğrulanmış model.
3. Sayısal simülasyon ile fiziksel donanım ölçümü.
4. SIL sonucu ile gerçek STM32 zamanlama ölçümü.
5. Donanım interrupt önceliği ile FreeRTOS task önceliği.
6. CPU çalışma süresi ile response time.
7. Anlık akım ile ortalama akım.
8. Fiziksel hücre ile seri grup gerilimi.
9. Gerçek SOC ile kestirilen SOC.
10. Simülasyonun referans sıcaklığı ile BMS'nin ölçebildiği sıcaklık.
11. Yazılım koruması ile bağımsız donanımsal güvenlik.
12. Araştırma hedefi ile tamamlanmış algoritma.

Bütün fiziksel büyüklüklerin birimi olmalı.

Her parametrenin kaynağı ve doğrulama durumu gösterilmeli.

Simülasyon grafiklerinde gerçekte ölçülmemiş sonuçları gerçek ölçüm olarak sunma.

Gerçek batarya paketi yüksek gerilimlidir.

İlk donanım deneyleri yalnızca USB beslemeli geliştirme kartı, güvenli düşük gerilimli devreler ve sanal sensör verileriyle sınırlandırılmalı.

Uygulama yüksek gerilimli gerçek sistemi doğrudan kontrol etmek için varsayılan olarak etkin olmamalı.

Bir simülasyon testinin başarılı olması gerçek BMS'nin güvenli veya sertifikalandırılmış olduğu anlamına gelmez.

---

## 21. YAZILIM MİMARİSİ VE İÇERİK YÖNETİMİ

Mevcut uygulamayı incelemeden teknoloji yığınını değiştirme.

Robot kol sanal laboratuvarından gelen temel mimari ilkeleri koru:

- Bağımsız simülasyon çekirdeği.
- Sunucu ve kullanıcı arayüzünün ayrılması.
- Merkezi veri sözleşmesi.
- Tekrarlanabilir deneyler.
- Birim ve entegrasyon testleri.
- Gereksinim-test izlenebilirliği.
- Fiziksel hesapların arayüzde tekrar edilmemesi.

Eğitim içeriklerini React bileşenleri içine dağınık şekilde gömme.

Yeni ders eklemek için bütün uygulamayı yeniden düzenlemek zorunda kalmayalım.

Metadata, içerik dosyaları ve ilgili deney bileşenleri birbirinden ayrılmalı.

Önerilen ders veri modeli:

Lesson
  id
  title
  titleEn
  track
  module
  order
  prerequisites
  learningObjectives
  concepts
  estimatedMinutes
  sourceReferences
  misconceptionIds
  explanationLevels
  teachingSteps
  experimentIds
  exerciseIds
  interviewQuestions
  relatedFirmwareFiles
  relatedSystemComponents

TeachingStep
  id
  title
  explanation
  visualComponent
  interaction
  predictionQuestion
  validation
  nextStep

Experiment
  id
  lessonId
  title
  description
  executionMode
  initialParameters
  parameterConstraints
  expectedBehavior
  metrics
  validationTests
  source
  limitations

StudentProgress
  lessonId
  theoryStatus
  conceptStatus
  simulationStatus
  codingStatus
  silStatus
  hardwareStatus
  competencyLevel
  lastVisitedStep
  lastExperimentId
  notes
  updatedAt

Bunlar önerilen kavramsal veri yapılarıdır. Mevcut kod deposunun mimarisine uyarlayabilirsin.

Eğitim içeriği mevcut teknik simülasyonlardan bağımsız geliştirilebilmeli.

Yeni bir ders, mümkün olduğunca mevcut deney motorlarını ve görselleştirme bileşenlerini yeniden kullanmalı.

Kavramsal öğretim animasyonları ile fiziksel simülasyonun hesaplama altyapısını açık şekilde ayır.

---

## 22. GELİŞTİRME ÖNCELİĞİ

Bütün bu müfredatı bir kerede yüzeysel şekilde uygulama.

Kapsamın geniş olması, bütün modüllerin ilk sürümde tamamlanması gerektiği anlamına gelmez.

İlk aşamada aşağıdaki sırayı izle.

AŞAMA 1 — Mevcut uygulamanın analizi

- Kod deposunu incele.
- Mevcut çalışan özellikleri belirle.
- Simülasyon çekirdeğini incele.
- SIL çalışma mekanizmasını incele.
- RTOS görselleştirmelerini incele.
- Kod panelini incele.
- Sistem haritasını incele.
- Mevcut veri saklama altyapısını incele.
- Yeniden kullanılabilecek bileşenleri belirle.
- Eksik veya doğrulanmamış özellikleri listele.

AŞAMA 2 — Eğitim altyapısı

- Learning Mode.
- Ders kimlikleri.
- Sol panel müfredatı.
- Ders şablonu.
- Öğretici sekmesi.
- Kavram kartları.
- İpuçları.
- Tahmin ve deney karşılaştırması.
- İlerleme kaydı.
- Deney defteri.
- ChatGPT bağlam aktarımı.

AŞAMA 3 — İlk derinlemesine eğitim modülleri

İlk olarak aşağıdaki dersleri gerçekten kullanılabilir seviyede geliştir:

EMB-00.13 — Interrupt ve NVIC.
EMB-00.14 — Stack ve Context.

Bu iki ders şu anda ChatGPT ile ulaştığım eğitim noktasını oluşturuyor.

Ardından bağlantılı önceki dersleri tamamla:

ADC.
DMA.
Circular Buffer.
Timer.
Register ve HAL.

Önceki konuların kısa açıklamaları ve mevcut çalışan görselleştirmeleri yeni öğrenme moduna entegre edilebilir.

AŞAMA 4 — İlk bare-metal deneyleri

Pointer.
Bit işlemleri.
LED kontrolü.
Blocking ve non-blocking programlama.
CubeIDE bağlantılı çalışma akışı.

AŞAMA 5 — FreeRTOS eğitim modülü

Test01A.
Test01B.
Test01C.
Test02.
Test03.
Test04.
Test04a.
Queue.

Mevcut RTOS zamanlama motorunu kullan.

AŞAMA 6 — Paralel batarya modelleme eğitimi

Hücre ve paket.
OCV ve SOC.
Rint.
Thevenin.
Elektro-termal model.

AŞAMA 7 — BMS bütünleşik eğitim deneyleri

ADC + DMA + Timer + FreeRTOS.
Ölçüm ve koruma görevleri.
FSM.
Precharge.
SOC kestirimi.

AŞAMA 8 — İleri araştırma modülleri

EKF.
Termal gözlemleyici.
SOP.
MPC.
Diğer yöntemler.

Her aşamayı test ederek ilerle.

Bir ders yalnızca başlık, boş ekran ve birkaç açıklamadan oluşuyorsa tamamlandı sayma.

İleri modüller hazır değilse açıkça "Planlandı" olarak göster.

---

## 23. İLK SÜRÜMÜN KABUL KRİTERLERİ

İlk eğitim sürümü aşağıdaki koşulları sağlamalı:

1. Mevcut uygulamanın çalışan teknik özellikleri bozulmamalı.

2. Guided Learning ve Engineering Sandbox birbirinden ayrılmalı.

3. Dersler sabit kimlikleriyle açılabilmeli.

4. EMB-00.13 dersi adım adım çalıştırılabilmeli.

5. Interrupt isteği, NVIC, ISR, stack ve kesmeden dönüş görselleştirilebilmeli.

6. En az iki farklı interrupt öncelik senaryosu karşılaştırılabilmeli.

7. DMA, ADC, Timer ve CPU arasındaki ilişki aynı sistem haritasında gösterilebilmeli.

8. Öğrenci bir deneyden önce tahminini kaydedebilmeli.

9. Deney sonucu tahminle karşılaştırılabilmeli.

10. Yanlış cevaba teknik açıklama sunulmalı.

11. Öğrencinin ders adımı uygulama kapatılıp açıldığında korunmalı.

12. ChatGPT için mevcut çalışma bağlamı dışa aktarılabilmeli.

13. Ders kimliği üzerinden aynı eğitim noktasına geri dönülebilmeli.

14. Eski gerçek donanım deneyleri ile yeni simülasyon deneyleri ayrı etiketlenmeli.

15. Kart bağlı değilken eğitim modülleri kullanılabilmeli.

16. Gerçek kart testi gerçekleştirilmeden donanım doğrulaması tamamlanmış gösterilmemeli.

17. Deney sonuçları ve öğrenci notları kalıcı olarak saklanmalı.

18. Yeni ders eklemek için bütün uygulama mimarisini değiştirmek gerekmemeli.

19. Eğitim ekranları yalnızca teorik metinlerden oluşmamalı; mevcut simülasyon, kod ve zamanlama altyapısıyla bağlantılı olmalı.

20. Hazır çözümü görüntülemeden de alıştırma çözülebilmeli.

21. Eğitim varsayımları ve fiziksel doğrulama sınırları açıkça belirtilmeli.

22. Yeni eğitim özellikleri otomatik testlerle doğrulanmalı.

---

## 24. SENDEN BEKLEDİĞİM İLK ÇALIŞMA

Bu istemi aldıktan sonra doğrudan bütün uygulamayı baştan yazma.

Önce mevcut kod deposunu ayrıntılı incele.

Ardından bana şu çıktıları sun:

1. Mevcut uygulamanın teknik envanteri.

2. Eğitim açısından mevcut güçlü ve eksik yönler.

3. Yukarıdaki müfredatın mevcut uygulamayla eşleştirilmesi.

4. Yeniden kullanılabilecek simülasyon ve görselleştirme bileşenleri.

5. Eğitim sisteminin önerilen mimarisi.

6. Ders veri modeli ve ilerleme kayıt sistemi.

7. ChatGPT ile paralel çalışma mekanizması.

8. İlk geliştirilecek derslerin ekran tasarımı ve etkileşim akışı.

9. Değiştirilecek veya eklenecek dosyalar.

10. Küçük ve test edilebilir geliştirme aşamaları.

11. Teknik riskler, eksik bilgiler ve doğrulanması gereken varsayımlar.

12. İlk sürümün test planı.

Sonrasında mevcut mimariyi koruyarak ilk uygulanabilir eğitim sürümünü geliştir.

Öncelikli ders:

EMB-00.13 — Interrupt ve NVIC.

Bu dersin içeriğini gerçekten anlayabileceğim şekilde oluştur.

Kavramları birbirine bağlayan, animasyonla açıklayan, kod ve register seviyesine inebilen, hata senaryoları üretebilen ve benim kendi tahminlerimi test edebildiğim bir deney olmalı.

Görsel olarak etkileyici fakat öğreticilik açısından yüzeysel onlarca modül yerine, gerçekten öğretici birkaç modülü önce tamamla.

Bilinmeyen teknik değerleri uydurma. Mevcut proje belgeleriyle çelişen noktaları listele. Yukarıdaki değerlerin bir kısmı geçmiş tasarım verisi veya eğitim önerisi olabilir; bunları gerçek donanım parametresi olarak kabul etmeden önce kaynaklarını doğrula.

Benim asıl hedefim uygulamanın geliştirilmiş olması değildir.

Asıl hedefim:

STM32'nin fiziksel ve yazılımsal çalışma mantığını anlamak,
kendi C firmware kodumu yazabilmek,
FreeRTOS görevlerini bilinçli tasarlayabilmek,
ADC, DMA, Timer ve haberleşme sistemlerini birleştirebilmek,
bataryanın matematiksel modelini oluşturabilmek,
kontrol algoritmalarını anlayarak geliştirebilmek,
deneylerimi doğrulayabilmek,
hataları bağımsız olarak çözebilmek
ve bütün bunları gerçek BMS bitirme projemde kullanabilmektir.

Uygulama benim yerime düşünen bir sistem değil, düşünme yeteneğimi geliştiren bir mühendislik laboratuvarı olmalıdır.