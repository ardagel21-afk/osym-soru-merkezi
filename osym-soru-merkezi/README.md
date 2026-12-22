> **Açık Kaynak Arşiv Notu:** Bu proje artık aktif olarak geliştirilmemektedir ve eğitim/referans amacıyla arşiv olarak paylaşılmaktadır. Telif hakları nedeniyle örnek ÖSYM PDF kitapçıkları ve kişisel veritabanı dosyaları bu depoda yer almamaktadır. İndirip kendi ihtiyaçlarınıza göre düzenleyebilir veya geliştirebilirsiniz.

# ÖSYM Soru Merkezi

Tamamen ücretsiz ve çevrimdışı (offline) çalışabilen ÖSYM soru çözme masaüstü uygulaması.

---

## 🛠️ Teknoloji Yığını

- **Çatı (Framework):** Electron
- **Arayüz (Renderer):** HTML5, CSS3, Modern JavaScript
- **Veri Katmanı:** SQLite (`better-sqlite3` - Electron ile tam uyumlu yerel çözüm)
- **Belge Depolama:** SHA-256 kriptografik özetli yerel PDF Arşivi
- **Güvenlik Mimarisi:**
  - `contextIsolation: true`
  - `nodeIntegration: false`
  - `sandbox: true`
  - Güvenli `preload.js` köprüsü (`electronAPI.db` & `electronAPI.pdf`)
  - Renderer sürecine genel SQL çalıştırma veya doğrudan dosya sistemi erişimi verilmez.
  - PDF açma işlemleri yalnızca doğrulanmış arşiv dizini üzerinden ve sistem korumalı sandbox içinde yürütülür.

---

## 📁 Proje Dizin Yapısı

```text
./osym-soru-merkezi/
├── main.js             # Electron ana süreç (Main Process), veritabanı yaşam döngüsü
├── preload.js          # Güvenli contextBridge köprüsü (electronAPI, db & pdf)
├── package.json        # Bağımlılıklar ve npm scriptleri
├── .gitignore          # Git yoksayma kuralları
├── README.md           # Proje dokümantasyonu
├── docs\
│   └── QUESTION_EXTRACTION_PLAN.md # PDF'den soru aktarımı ve insan onaylı inceleme planı
├── _backup_phase1\     # 1. Aşama dosyalarının güvenlik yedeği
├── _backup_phase2\     # 2. Aşama dosyalarının güvenlik yedeği
├── _backup_phase3\     # 3. Aşama dosyalarının güvenlik yedeği
├── _backup_phase4\     # 4. Aşama dosyalarının güvenlik yedeği
├── _backup_phase5\     # 5. Aşama dosyalarının güvenlik yedeği
├── src\
│   ├── database\       # SQLite veritabanı katmanı
│   │   ├── schema.js   # Şema tanımları (Sürüm 3), pdf_archives, tetikleyiciler & indeksler
│   │   └── db.js       # Soru aktarım, mükerrer kontrol, PDF buffer, yanlışlar ve istatistik servisleri
│   └── ipc\
│       └── dbIpc.js    # Doğrulanmış ve güvenli IPC dinleyicileri (db, pdf, question kanalları)
├── tests\
│   └── db.test.js      # 19 adet birim ve entegrasyon testi
└── renderer\           # Arayüz dosyaları
    ├── index.html      # Tüm modüllerin HTML iskeleti, Soru Aktar ve modal pencereler
    ├── styles.css      # Koyu temalı responsive CSS stilleri (PDF görüntüleyici & form)
    ├── app.js          # İstemci mantığı, PDF.js canvas çizimi ve doğrulama akışı
    └── vendor\
        └── pdfjs\      # PDF.js ES modül varlıkları (pdf.min.mjs, pdf.worker.min.mjs)
```

---

## 🧭 Uygulama Modülleri ve Çalışma Kuralları

### 1. Soru Aktar ve Doğrula (İnsan Onaylı Aktarım)
- **PDF Önizleme ve Sayfa Kontrolleri:** Arşivdeki kitapçıklar seçilir; PDF sayfaları HTML5 Canvas üzerinde vektörel netlikte çizilir. Önceki/sonraki sayfa ve yakınlaştırma (`-`, `+`, `%100`) kontrolleri mevcuttur.
- **Kategori ve Form Bağlantısı:** Sınav türü seçildiğinde dersler, ders seçildiğinde konular birbirine bağlı olarak güncellenir. İhtiyaç halinde modal üzerinden anında yeni ders ve konu eklenebilir.
- **Mükerrerlik Denetimi:** Aynı PDF kitapçığı, sayfa ve soru numarasıyla daha önce eklenmiş bir soru varsa anında uyarı bildirimi görüntülenir.
- **İnceleme ve Onaylama (Review Modal):** Soru metni, A-E seçenekleri ve doğru cevap girildikten sonra kullanıcıya özet kartı sunulur. Kullanıcı onayladığında soru SQLite veritabanına kaydedilir ve otomatik olarak sonraki soru numarasına odaklanılır.
- **Güvenlik:** PDF içeriği asla çalıştırılabilir kod olarak değerlendirilmez. Dosya okuma işlemleri yalnızca doğrulanmış arşiv dizininden ikili (buffer) akışıyla yürütülür; renderer sürecine dosya yolu verilmez.

### 2. Soru Arşivi (PDF Yönetimi)
- **Güvenli Dosya Seçimi:** Kullanıcının bilgisayarından resmi ÖSYM kitapçığı PDF'ini seçmesi Electron'un güvenli `dialog.showOpenDialog` mekanizmasıyla sağlanır.
- **Kriptografik Mükerrerlik Tespiti:** Eklenen her PDF'in tam içeriğinden SHA-256 özeti üretilir. Aynı dosya tekrar eklenmeye çalışıldığında mükerrer kayıt engellenir.
- **Yalıtılmış Saklama:** PDF'ler kaynak kod içine konulmaz; işletim sisteminin kullanıcı veri klasöründe (`%APPDATA%\osym-soru-merkezi\pdf-archive`) güvenle kopyalanarak saklanır.
- **Güvenli Açma:** Arşivlenen PDF, yol doğrulama ve dizin dışına çıkma (path traversal) kontrollerinden sonra sistemin varsayılan PDF görüntüleyicisinde açılır.

### 3. Soru Çöz
- Birbirine bağlı dinamik filtreler (Sınav Türü -> Oturum -> Yıl -> Ders -> Konu -> Alt Konu).
- Şık seçimi, cevaplama, doğruluk kontrolü ve çözüm açıklaması.
- Her çözüm denemesi bağımsız bir kayıt olarak `attempts` tablosuna işlenir.

### 4. Yanlışlarım (Hata Defteri)
- Yalnızca **en son denemesi yanlış olan** soruları listeler.
- Tekrar çözülüp doğru yanıtlandığında otomatik olarak listeden çıkar.
- "Listeden Kaldır" seçeneği soruyu gizler ancak geçmiş çözüm denemelerini silmez.

### 5. Favorilerim
- Çözüm ekranında yıldızlanan sorular burada listelenir.
- Favoriden çıkarma ve soru detayını açıp yeniden çözme desteği sunar.

### 6. İstatistikler
- Hiçbir sahte veri üretilmez; değerler doğrudan `attempts` tablosundan hesaplanır.

---

## 🗄️ Veritabanı ve Depolama Mimarisi (Şema Sürümü: 4)

Kullanıcı verilerinin bütünlüğü ve yüksek depolama kapasitesi için veritabanı, arşivlenen PDF belgeleri, soru görselleri, yedekler ve geçici dosyalar ana proje klasörünün altındaki `data` klasöründe düzenli bir yapıda saklanır:
- **Ana Veri Deposu:** `OSYM_PROJE\data\`
  - `database\osym_soru_merkezi.db`: SQLite veritabanı dosyası (Şema v4, WAL modu, synchronous=NORMAL)
  - `pdf-archive\`: Kriptografik SHA-256 özetli PDF kitapçık deposu
  - `images\`: Soru ve formül görselleri deposu
  - `backups\`: Geçmiş veritabanı ve şema yedekleri
  - `temp\`: Geçici işlem ve analiz önbellekleri
- **Ayarlar Ekranı Depolama Yönetimi & Akıllı Tahmin:**
  - Sürücü toplam kapasitesi, boş alanı ve uygulamanın veri kategorileri (veritabanı, PDF'ler, görseller, yedekler, geçici dosyalar) gerçek dosya sistemi ölçümleriyle görüntülenir.
  - **Yeni İçerik Depolama Tahmini:** Seçilen PDF kitapçıklarının boyutu, tahmini soru sayısı (80–125 soru/kitapçık), SQLite büyümesi, soru görselleri ve işlem sonrası boş disk alanını belirsizlik aralıklarıyla simüle eder.
  - Mükerrer PDF dosyalarını kriptografik hash ile tespit ederek ek alan hesabına yansıtmaz.
  - Yapılan işlem sonrasında gerçek kullanım ile önceki tahmini karşılaştırır.

### Tablolar:
1. `exams`: Sınav türü, sınav adı, oturum, yıl.
2. `subjects`: Dersler (sınav türüyle yalıtılmış).
3. `topics`: Hiyerarşik konular ve alt konular.
4. `pdf_archives`: Arşivlenen PDF kitapçıkları (dosya yolu, boyut, SHA-256 hash, sınav bağlantısı, notlar).
5. `questions`: Sorular (metin, şıklar, doğru cevap, `pdf_archive_id`, sayfa numarası, soru numarası).
6. `attempts`: Çözüm denemeleri.
7. `favorites`: Favori sorular.
8. `dismissed_mistakes`: Listeden manuel gizlenen yanlışlar.
9. `schema_version`: Şema sürümleme (Sürüm: 4).

---

## 🚀 Projeyi Çalıştırma ve Test

Terminal veya PowerShell üzerinden `./osym-soru-merkezi` klasöründe:

### 1. Uygulamayı Başlatma
```bash
npm start
```
*(veya `npm.cmd start`)*

### 2. Tüm Testleri Çalıştırma (Veritabanı + PDF Arşivi + Arayüz)
```bash
npm test
```
*(veya `npm.cmd test`)*

### 3. Yalnızca Veritabanı ve PDF Arşiv Testlerini Çalıştırma
```bash
npm run test:db
```

### 4. Yalnızca Arayüz / Electron Başlatma Testini Çalıştırma
```bash
npm run test:ui
```
