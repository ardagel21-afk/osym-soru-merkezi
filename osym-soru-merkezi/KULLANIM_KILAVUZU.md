# ÖSYM Soru Merkezi — Kullanım Kılavuzu

ÖSYM Soru Merkezi; resmi ÖSYM sınav sorularını PDF kitapçıklarından aktarabileceğiniz, çevrimdışı OCR ile metin ve şıkları ayrıştırabileceğiniz, şekil/harita kırpıp bağlayabileceğiniz, soruları çözüp istatistiklerinizi ve yanlışlarınızı takip edebileceğiniz, **%100 yerel ve kurulumsuz (Portable)** bir Windows masaüstü uygulamasıdır.

---

## 1. Portable EXE Nasıl Açılır?

Uygulamanın çalışması için bilgisayarınızda Node.js, Python veya herhangi bir ek geliştirici yazılımının kurulu olmasına **gerek yoktur**.

1. İndirdiğiniz veya oluşturulan taşınabilir paketi bulun:
   * **Seçenek A (Tek Dosya EXE):** `OSYM-Soru-Merkezi-Portable-1.0.0.exe`
   * **Seçenek B (Klasörlü Dağıtım):** `win-unpacked/OSYM-Soru-Merkezi.exe`
2. `.exe` dosyasına çift tıklayarak uygulamayı başlatın.
3. **Windows SmartScreen Uyarısı Çıkarsa:**
   * Uygulama açık kaynaklı ve yerel ortamınızda üretildiği için (ücretli ticari sertifika bulunmadığından) Windows ilk açılışta *"Windows kişisel bilgisayarınızı korudu"* uyarısı verebilir.
   * Bu ekranda **"Ek bilgi"** yazısına tıklayın, ardından açılan **"Yine de çalıştır"** butonuna basarak uygulamayı güvenle başlatın.

---

## 2. Uygulama Klasörü Nasıl Taşınır?

Uygulamayı bir USB belleğe, harici diske veya bilgisayarınızdaki başka bir klasöre taşımak istediğinizde:

* **Önemli Kural:** Yalnızca `.exe` dosyasını değil; **`.exe` dosyası ile birlikte yanındaki `data` klasörünü bir bütün olarak** kopyalayınız.
* Klasör yapısı şu şekilde korunmalıdır:
  ```text
  ÖSYM Soru Merkezi/
  ├── OSYM-Soru-Merkezi.exe
  └── data/
      ├── database/
      ├── pdf-archive/
      ├── images/
      ├── backups/
      └── temp/
  ```
* Bu şekilde taşıdığınızda tüm sorularınız, çözümleriniz, PDF arşiviniz ve soru görselleriniz aynen korunur ve yeni konumda otomatik olarak açılır.

---

## 3. Veri Klasörü Nerede Tutulur?

* **Varsayılan Konum:** Uygulama çalıştırıldığı klasörün yanındaki `data/` dizinini ana veri deposu olarak kullanır.
* **Salt Okunur Konum Koruması:** Eğer uygulama yazma izni olmayan bir konumda (örneğin kısıtlı bir `Program Files` dizininde veya salt-okunur medyada) açılırsa, verilerinizin kaybolmasını önlemek için otomatik olarak `C:\Users\<Kullanıcı>\AppData\Roaming\osym-soru-merkezi\data` konumuna geçer.
* **Konumu Doğrulama:** Uygulama içerisinden **Ayarlar > Depolama Yönetimi** ekranına giderek o an kullanılan aktif depolama yolunu (`storageRoot`) görebilirsiniz.
* **Özel Konum Tanımlama:** İsterseniz `OSYM_DATA_DIR` ortam değişkenini tanımlayarak verilerinizin dilediğiniz bir diskte saklanmasını sağlayabilirsiniz.

---

## 4. PDF Kitapçığı Nasıl Eklenir?

1. Sol menüden **"PDF Arşivi"** sekmesine tıklayın.
2. Sağ üstteki **"Yeni PDF Kitapçığı Ekle"** butonuna basın.
3. Açılan pencerede:
   * **Sınav Türü:** YKS, KPSS, MSÜ, DGS veya ALES seçin.
   * **Oturum:** (Örn: Genel Yetenek, TYT, AYT vb.)
   * **Yıl:** Sınavın yapıldığı yılı girin.
   * **PDF Dosyası Seç:** Bilgisayarınızdaki resmi ÖSYM PDF'ini seçin.
4. **"Arşive Kaydet"** butonuna basın.
   * Dosyanın SHA-256 kriptografik özeti çıkarılır; aynı PDF dosyasını tekrar eklerseniz sistem mükerrer olduğunu bildirerek sizi uyarır.

---

## 5. PDF'den Soru Nasıl Aktarılır?

Uygulamada soru aktarımı iki yöntemle yapılabilir:

### Yöntem A: Manuel Soru Aktarımı
1. Sol menüden **"Soru Aktar"** sekmesine gelin.
2. Üstteki açılır menüden arşivinizdeki PDF kitapçığını seçin. Sayfalar HTML5 Canvas üzerinde vektörel netlikte açılır.
3. Sağdaki formda:
   * Sınav türü, ders, konu seçin (gerekirse "Yeni Ders / Yeni Konu" butonlarıyla anında kategori ekleyin).
   * Sayfa ve soru numarasını belirleyin.
   * Soru metnini ve A, B, C, D, E seçeneklerini girin.
   * Doğru cevabı işaretleyin.
4. **"Önizle ve Kaydet"** butonuna tıklayın. Açılan kontrol kartında verileri teyit edip onaylayın.

### Yöntem B: Otomatik PDF Metin ve Soru Çıkarımı
1. Soru Aktar ekranında PDF açıkken **"⚡ Otomatik Soruları Çıkar"** butonuna basın.
2. Sistem PDF'in metin katmanını iki sütunlu (sol sütun -> sağ sütun) olarak tarar; üstbilgi/altbilgi numaralarını temizler; soru köklerini, A-E seçeneklerini ve cevap anahtarını otomatik ayrıştırır.
3. Çıkarılan sorular doğrudan veritabanına yazılmaz; güvenliğiniz için **"Otomatik Taslaklar (Staging)"** havuzuna aktarılır.

---

## 6. OCR Taslakları Nasıl Kontrol Edilir ve Onaylanır?

Taranmış (resim formatındaki) PDF'lerde çevrimdışı Türkçe OCR motoru devreye girer:

1. Otomatik çıkarma tamamlandığında **"Otomatik Taslaklar"** sekmesine geçin.
2. Her soru kartında:
   * **Güvenilirlik Puanı & Uyarılar:** Düşük güvenli, eksik şıklı veya şekil referansı içeren sorular sarı/kırmızı rozetlerle belirtilir.
   * **Ders ve Konu Önerisi:** Akıllı kural tabanlı sınıflandırıcı sorunun metnine göre uygun ders ve konuyu otomatik önerir.
   * **Düzenleme:** Gerekirse soru metnindeki küçük OCR yazım hatalarını kartın üzerindeki alanlardan anında düzeltin.
3. Soruyu onaylamak için **"Onayla ve Veritabanına Aktar"** butonuna basın.
4. Onaylanan soru kalıcı olarak soru bankanıza eklenir ve hemen Soru Çöz ekranında çözülebilir hale gelir.

---

## 7. Soru Nasıl Çözülür, Düzenlenir ve Silinir?

### Soru Çözme:
1. Sol menüden **"Soru Çöz"** sekmesine gelin.
2. Sınav türü, yıl, ders ve konu filtrelerini seçin.
3. Soru ekrana geldiğinde şıkkınızı işaretleyin ve **"Cevabı Kontrol Et"** butonuna basın.
4. Doğru/yanlış durumu anında gösterilir. Yanlış cevaplanan sorular otomatik olarak **"Yanlışlarım"** havuzuna kaydedilir.
5. Soruyu daha sonra tekrar çözmek için sağ üstteki **yıldız (⭐)** butonuna basarak favorilerinize ekleyebilirsiniz.

### Soru Düzenleme ve Silme:
1. Sol menüden **"Soru Yönetimi"** sekmesine gelin.
2. Tüm kayıtlı sorular kartlar halinde listelenir. Arama kutusundan metin veya soru numarasıyla arama yapabilirsiniz.
3. **Düzenle (✏️):** Soru metnini, şıkları, doğru cevabı, ders/konuyu ve soru şeklini düzenleyebilirsiniz.
4. **Sil (🗑️):** Soruyu güvenle silebilirsiniz. Soru silindiğinde bağlı çözüm denemeleri ve favori kayıtları temizlenir; ancak orijinal PDF arşiv kaydına ve PDF dosyanıza **asla dokunulmaz**.

---

## 8. PDF'ten Görsel Nasıl Kırpılır ve Soruya Bağlanır?

Matematik/geometri şekilleri, coğrafya haritaları, tablolar ve grafikler için:

1. Soru Aktar ekranında PDF görüntüleyicinin üstündeki **"✂️ Görsel Kırp"** butonuna tıklayın.
2. Sayfa üzerinde beliren mavi seçim imleciyle, fareye basılı tutarak şeklin veya haritanın etrafını dikdörtgen içine alın ve bırakın.
3. Açılan önizleme modalında kırpılan alanı inceleyin:
   * **"Şu Anki Taslak Soruya Bağla":** Formdaki soruya görseli ekler.
   * **"Kayıtlı Bir Soruya Bağla":** Sistemdeki mevcut kayıtlı sorulardan birini seçerek görseli doğrudan ona bağlar.
4. Kaydedilen görsel; Soru Çöz ekranında soru metninin altında, Soru Yönetimi kartlarında küçük resim (thumbnail) olarak ve Yanlışlarım modalında yüksek çözünürlüklü olarak görüntülenir.

---

## 9. Sistem Yedeği Nasıl Alınır ve Geri Yüklenir?

Veri kaybına karşı tam koruma sağlayan SQLite WAL uyumlu yedekleme sistemi:

### Yedek Alma:
1. Sol menüden **"Ayarlar"** sekmesine gidin.
2. **Yedekleme ve Geri Yükleme** bölümünde **"💾 Şimdi Yedek Al"** butonuna tıklayın.
3. İsteğe bağlı bir not yazarak onaylayın.
4. Veritabanınız, PDF kitapçıklarınız, soru görselleriniz ve bütünlük manifesti anında `data/backups/backup_<tarih>/` klasörüne kopyalanır.

### Geri Yükleme:
1. Ayarlar ekranındaki yedekler listesinden geri dönmek istediğiniz yedeği seçin.
2. **"Geri Yükle"** butonuna tıklayın.
3. Sistem mevcut verilerinizin kaybolmaması için önce otomatik bir **kurtarma noktası (pre-restore snapshot)** alır; ardından seçtiğiniz yedeği güvenle geri yükler.

---

## 10. Veriler Başka Bir Bilgisayara Nasıl Taşınır?

1. Eski bilgisayarınızdaki uygulamanın `data` klasörünü bir USB belleğe kopyalayın.
2. Yeni bilgisayara `OSYM-Soru-Merkezi-Portable-1.0.0.exe` (veya `win-unpacked` klasörünü) kopyalayın.
3. Kopyaladığınız `data` klasörünü EXE'nin hemen yanına yapıştırın.
4. Uygulamayı çalıştırdığınızda tüm sorularınız ve ayarlarınız eksiksiz hazır olacaktır.
5. Alternatif olarak: Ayarlar ekranından aldığınız bir yedek klasörünü yeni bilgisayardaki `data/backups` klasörüne atıp arayüzden **"Geri Yükle"** diyebilirsiniz.

---

## 11. Yaygın Sorunlar ve Çözümleri

| Sorun | Neden | Çözüm |
|---|---|---|
| **Windows SmartScreen Uyarısı** | Açık kaynaklı yerel derleme (EV imza sertifikası yok) | "Ek bilgi" -> "Yine de çalıştır" butonuna tıklayın. |
| **PDF Sayfası Boş Görünüyor** | Taranmış görüntü veya eski format | PDF sayfalarında metin katmanı yoksa "Otomatik Soruları Çıkar" butonuna basarak yerel Türkçe OCR'ı çalıştırın. |
| **"Veri dizini yazılabilir değil" Uyarısı** | Uygulama salt okunur bir konumda (Program Files vb.) | Uygulamayı Masaüstü, Belgeler veya `D:\` gibi yazma izni olan bir klasöre taşıyın. Uygulama verilerinizi kaybetmemek için otomatik olarak AppData klasörünü kullanacaktır. |
| **OCR Sırasında İşlem Uzun Sürüyor** | Yüksek çözünürlüklü taranmış sayfalar | Tesseract OCR işlemci üzerinde iki sütunlu detaylı analiz yapar. İşlemi dilediğiniz an "İptal Et" butonuyla durdurabilirsiniz; o ana kadar çıkarılan sorular taslak havuzunda korunur. |
| **Mükerrer Soru Uyarısı** | Aynı soru numarası daha önce kaydedilmiş | Sistem aynı sorunun ikinci kez eklenmesini önler. Gerekirse Soru Yönetimi ekranından eski soruyu inceleyip güncelleyebilirsiniz. |

---
*ÖSYM Soru Merkezi — Güvenli, Çevrimdışı ve Kurulumsuz Masaüstü Çözümü*
