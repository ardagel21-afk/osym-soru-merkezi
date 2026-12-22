# ÖSYM Soru Merkezi: PDF'den Soru Aktarım ve Doğrulama Teknik Planı

Bu belge, arşivlenen ÖSYM soru kitapçığı PDF'lerinden soruların ayıklanması, incelenmesi, konu sınıflandırması ve soru havuzuna aktarılması için tasarlanan teknik yol haritasını açıklamaktadır.

---

## 1. Veritabanı ve Veri Modeli Hazırlığı

Mevcut veritabanı şemasında her soru kaydı, kaynak kitapçığa ve orijinal bağlama tam olarak referanslanabilmektedir:
- `questions.pdf_archive_id` ➔ `pdf_archives(id)` (Kaynak PDF arşivi ile yabancı anahtar bağı)
- `questions.source_pdf` ➔ Orijinal PDF dosya adı
- `questions.page_number` ➔ Kitapçıktaki sayfa numarası (1, 2, 3...)
- `questions.question_number` ➔ Orijinal testteki soru numarası (örn. Türkçe 12. soru)
- `questions.options_json` ➔ JSON formatında A, B, C, D, E şıkları
- `questions.correct_answer` ➔ Doğrulanmış doğru seçenek ('A' - 'E')

---

## 2. PDF Türleri: Dijital Metin Çıkarma vs. Taranmış Belge (OCR)

ÖSYM kitapçıkları iki farklı formata sahiptir:

### A. Vektörel / Dijital PDF'ler (Yeni Dönem Kitapçıklar)
- **Özellik:** Metinler ve font katmanı doğrudan PDF akışında (stream) yer alır; metin fareyle seçilebilir.
- **Yöntem:** Yerel bir PDF parser (örn. `pdf-parse` veya `pdfjs-dist`) kullanılarak sayfa bazında metin akışı çıkarılır.
- **Performans:** Hızlı, sıfır karakter kaybı, harici motor gerektirmez.

### B. Taranmış Resim PDF'leri (Eski Dönem Kitapçıklar)
- **Özellik:** Sayfalar taranmış bitmap resimlerden (JPEG/PNG/TIFF) oluşur; seçilebilir metin katmanı yoktur.
- **Yöntem:**
  1. Sayfalar yüksek çözünürlüklü (300 DPI) raster resimlere dönüştürülür.
  2. Sayfa eğiklik düzeltme (deskew) ve ikilileştirme (binarization) ön işlemleri uygulanır.
  3. Çevrimdışı Türkçe dil modeliyle eğitilmiş OCR motoru (`tesseract.js` veya yerel C++ Tesseract) devreye sokulur.
- **Gereksinim:** OCR çıktısı mutlaka operatör onayından (Human-in-the-Loop) geçmelidir.

---

## 3. İki Sütunlu Sayfa Düzeni ve Bölümleme Mantığı

ÖSYM sınav kitapçıkları standart olarak **iki sütunlu** (sol sütun, sağ sütun) mizanpaja sahiptir:
1. **Sütun Ayrıştırma:** Sayfa ortasındaki dikey ayrım çizgisi baz alınarak metin blokları önce sol sütun (yukarıdan aşağıya), ardından sağ sütun (yukarıdan aşağıya) sırasıyla okunmalıdır. Aksi halde satırlar yatayda birbirine karışır.
2. **Soru Başlangıç Tespiti:** Sayı + nokta kalıbı (örn. `1.`, `24.`, `35.`) regex ile tespit edilerek soru metinleri bloklara ayrılır.
3. **Şık Tespiti:** `A)`, `B)`, `C)`, `D)`, `E)` veya daire içi harfler regex ile ayrıştırılarak `options_json` yapısına dönüştürülür.

---

## 4. Kullanıcı Doğrulamalı İnceleme Akışı (Human-in-the-Loop)

**Kritik İlke:** Soruların otomatik olarak doğru derse veya konuya yerleştiği **asla varsayılmamalıdır**. Sistem bir taslak (draft) üretmeli; son onayı kullanıcı vermelidir.

### 4 Aşamalı Doğrulama Akışı:
```text
[PDF Kitapçığı] ➔ [Taslak Çıkarıcı (Parser/OCR)] ➔ [Taslak Soru Havuzu]
                                                           │
                                                           ▼
                                            [Yan Yana İnceleme Arayüzü]
                                            (Sol: PDF Sayfası | Sağ: Editör)
                                                           │
                                                           ▼
                                            [Kullanıcı Konu/Cevap Doğrulaması]
                                                           │
                                                           ▼
                                            [Aktif Soru Havuzuna Kaydet]
```

1. **Aşama 1 (Taslak Çıkarma):** Sayfadaki sorular ayrıştırılır ve geçici bir `draft_questions` tablosuna aktarılır.
2. **Aşama 2 (Yan Yana Karşılaştırma Ekranı):**
   - Sol tarafta PDF'nin ilgili sayfası görüntülenir (sayfa görseli).
   - Sağ tarafta çıkarılan soru metni, şıklar, tespit edilen soru numarası yer alır.
3. **Aşama 3 (Kullanıcı Teyidi ve Sınıflandırma):**
   - Kullanıcı tespit edilen doğru cevabı işaretler veya cevap anahtarını eşler.
   - Açılır menülerden **Ders**, **Konu** ve **Alt Konu** seçimini bizzat yapar veya doğrular.
   - Varsa formül/karakter hatalarını editörde düzeltir.
4. **Aşama 4 (Onay ve Havuza Aktarım):**
   - "Onayla ve Soru Havuzuna Ekle" düğmesine basıldığında soru `questions` tablosuna kaydedilir ve kullanıcının `Soru Çöz` modülünde hemen çözülebilir hâle gelir.
