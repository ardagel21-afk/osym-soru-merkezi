/**
 * ÖSYM Standart Müfredat Tohumlama Verisi (Curriculum Seed Data)
 * KPSS, TYT, AYT, MSU, DGS, ALES için standart ders, konu ve alt konular.
 */

const DEFAULT_CURRICULUM = [
  // ==========================================================================
  // KPSS (Kamu Personel Seçme Sınavı)
  // ==========================================================================
  {
    examType: 'KPSS',
    subject: 'Türkçe',
    code: 'KPSS-TUR',
    orderNum: 1,
    topics: [
      {
        name: 'Sözcükte Anlam',
        orderNum: 1,
        subtopics: ['Gerçek, Mecaz ve Terim Anlam', 'Sözcükler Arası Anlam İlişkileri', 'Deyimler ve Atasözleri', 'Söz Öbekleri ve İkilemeler']
      },
      {
        name: 'Cümlede Anlam',
        orderNum: 2,
        subtopics: ['Cümlede Anlam İlişkileri (Neden, Amaç, Koşul)', 'Cümle Yorumlama ve Vurgu', 'Anlatım Biçimleri ve Düşünceyi Geliştirme Yolları']
      },
      {
        name: 'Paragrafta Anlam',
        orderNum: 3,
        subtopics: ['Paragrafta Ana Düşünce ve Konu', 'Yardımcı Düşünceler', 'Paragrafın Yapısı ve Akışı Bozan Cümle', 'Paragraf Tamamlama ve İkiye Bölme']
      },
      {
        name: 'Ses Bilgisi',
        orderNum: 4,
        subtopics: ['Ünlü Düşmesi ve Daralması', 'Ünsüz Yumuşaması ve Benzeşmesi (Sertleşme)', 'Ünsüz ve Ünlü Türemesi', 'Kaynaştırma ve Ulama']
      },
      {
        name: 'Yazım Kuralları',
        orderNum: 5,
        subtopics: ['Büyük Harflerin Yazımı', 'de/da ve ki\'nin Yazımı', 'Birleşik Sözcüklerin Yazımı', 'Sayıların ve Kısaltmaların Yazımı']
      },
      {
        name: 'Noktalama İşaretleri',
        orderNum: 6,
        subtopics: ['Nokta, Virgül ve Noktalı Virgül', 'İki Nokta ve Üç Nokta', 'Kesme İşareti ve Tırnak İşareti', 'Soru ve Ünlem İşaretleri']
      },
      {
        name: 'Sözcükte Yapı ve Ekler',
        orderNum: 7,
        subtopics: ['Kökler ve Gövdeler', 'Yapım Ekleri', 'Çekim Ekleri (İsim ve Fiil Çekim Ekleri)']
      },
      {
        name: 'Sözcük Türleri',
        orderNum: 8,
        subtopics: ['İsimler (Adlar)', 'Sıfatlar (Ön Adlar)', 'Zamirler (Adıllar)', 'Zarflar (Belirteçler)', 'Edat, Bağlaç ve Ünlem']
      },
      {
        name: 'Fiiller ve Eylemsiler (Fiilimsiler)',
        orderNum: 9,
        subtopics: ['İsim-Fiil (Mastar)', 'Sıfat-Fiil (Ortaç)', 'Zarf-Fiil (Ulaç)', 'Ek Fiil ve Fiilde Anlam Kayması', 'Fiilde Çatı']
      },
      {
        name: 'Cümlenin Ögeleri',
        orderNum: 10,
        subtopics: ['Temel Ögeler (Yüklem ve Özne)', 'Yardımcı Ögeler (Nesne, Dolaylı Tümleç/Yer Tamlayıcısı, Zarf Tümleci)', 'Cümle Dışı Unsurlar ve Ara Söz']
      },
      {
        name: 'Cümle Türleri',
        orderNum: 11,
        subtopics: ['Yapısına Göre Cümleler (Basit, Birleşik, Sıralı, Bağlı)', 'Anlamına ve Yüklemin Türüne Göre Cümleler']
      },
      {
        name: 'Anlatım Bozuklukları',
        orderNum: 12,
        subtopics: ['Anlamsal Bozukluklar', 'Yapısal ve Dil Bilgisi Bozuklukları']
      },
      {
        name: 'Sözel Mantık',
        orderNum: 13,
        subtopics: ['Sıralama ve Konumlandırma', 'Tablo ve Eşleştirme', 'Kümeleme ve Gruplandırma']
      }
    ]
  },
  {
    examType: 'KPSS',
    subject: 'Matematik',
    code: 'KPSS-MAT',
    orderNum: 2,
    topics: [
      {
        name: 'Temel Kavramlar ve Sayılar',
        orderNum: 1,
        subtopics: ['Sayı Kümeleri', 'Tek ve Çift Sayılar', 'Pozitif ve Negatif Sayılar', 'Ardışık Sayılar ve Asal Sayılar']
      },
      {
        name: 'Basamak Kavramı ve Çözümleme',
        orderNum: 2,
        subtopics: ['Basamak Değeri', 'Taban Aritmetiği Temelleri']
      },
      {
        name: 'Bölme ve Bölünebilme Kuralları',
        orderNum: 3,
        subtopics: ['Bölme İşlemi Özellikleri', '2, 3, 4, 5, 8, 9, 10, 11 ile Bölünebilme']
      },
      {
        name: 'Asal Çarpanlar, EBOB ve EKOK',
        orderNum: 4,
        subtopics: ['Asal Çarpanlara Ayırma', 'EBOB ve EKOK Problemleri', 'Periyodik Olarak Tekrar Eden Durumlar']
      },
      {
        name: 'Rasyonel ve Ondalık Sayılar',
        orderNum: 5,
        subtopics: ['Rasyonel Sayılarda Dört İşlem', 'Ondalık Kesirler ve Devirli Sayılar', 'Sıralama']
      },
      {
        name: 'Basit Eşitsizlikler ve Sıralama',
        orderNum: 6,
        subtopics: ['Eşitsizlik Özellikleri', 'Aralık Kavramı']
      },
      {
        name: 'Mutlak Değer',
        orderNum: 7,
        subtopics: ['Mutlak Değer Özellikleri', 'Mutlak Değerli Denklem ve Eşitsizlikler']
      },
      {
        name: 'Üslü Sayılar',
        orderNum: 8,
        subtopics: ['Üslü İfadelerde Dört İşlem', 'Üslü Denklemler']
      },
      {
        name: 'Köklü Sayılar',
        orderNum: 9,
        subtopics: ['Köklü İfadelerde Dört İşlem', 'Paydayı Rasyonel Yapma', 'İç İçe Kökler']
      },
      {
        name: 'Çarpanlara Ayırma ve Özdeşlikler',
        orderNum: 10,
        subtopics: ['Ortak Çarpan Parantezi', 'İki Kare Farkı ve Tam Kare İfadeler']
      },
      {
        name: 'Oran ve Orantı',
        orderNum: 11,
        subtopics: ['Doğru ve Ters Orantı', 'Bileşik Orantı', 'Aritmetik ve Geometrik Ortalama']
      },
      {
        name: 'Denklem Çözme',
        orderNum: 12,
        subtopics: ['Birinci Dereceden Bir Bilinmeyenli Denklemler', 'Denklem Sistemleri']
      },
      {
        name: 'Problemler',
        orderNum: 13,
        subtopics: [
          'Sayı ve Kesir Problemleri',
          'Yaş Problemleri',
          'Yüzde, Kâr ve Zarar Problemleri',
          'Karışım Problemleri',
          'Hız ve Hareket Problemleri',
          'İşçi ve Havuz Problemleri',
          'Grafik ve Tablo Okuma Problemleri'
        ]
      },
      {
        name: 'Kümeler ve Fonksiyonlar',
        orderNum: 14,
        subtopics: ['Küme İşlemleri', 'Kartezyen Çarpım', 'Fonksiyon Tanımı ve Değer Bulma']
      },
      {
        name: 'Sayma, Permütasyon, Kombinasyon ve Olasılık',
        orderNum: 15,
        subtopics: ['Saymanın Temel İlkesi', 'Permütasyon', 'Kombinasyon', 'Basit Olayların Olasılığı']
      },
      {
        name: 'Sayısal Mantık ve Akıl Yürütme',
        orderNum: 16,
        subtopics: ['Grafik Yorumlama', 'Şekil ve Sayı Örüntüleri', 'Mantıksal Muhakeme']
      },
      {
        name: 'Geometri',
        orderNum: 17,
        subtopics: [
          'Doğruda ve Üçgende Açılar',
          'Özel Üçgenler (Dik, İkizkenar, Eşkenar)',
          'Üçgende Alan ve Benzerlik',
          'Çokgenler ve Dörtgenler',
          'Çember ve Daire',
          'Analitik Geometri ve Katı Cisimler'
        ]
      }
    ]
  },
  {
    examType: 'KPSS',
    subject: 'Tarih',
    code: 'KPSS-TAR',
    orderNum: 3,
    topics: [
      { name: 'İslamiyet Öncesi Türk Tarihi', orderNum: 1 },
      { name: 'İlk Türk-İslam Devletleri ve Türkiye Tarihi', orderNum: 2 },
      { name: 'Osmanlı Devleti Kuruluş ve Yükselme Dönemleri', orderNum: 3 },
      { name: 'Osmanlı Devleti Kültür ve Medeniyeti', orderNum: 4 },
      { name: 'Osmanlı Devleti Duraklama, Gerileme ve Dağılma Dönemleri', orderNum: 5 },
      { name: 'XX. Yüzyıl Başlarında Osmanlı Devleti ve I. Dünya Savaşı', orderNum: 6 },
      { name: 'Kurtuluş Savaşı Hazırlık Dönemi', orderNum: 7 },
      { name: 'Kurtuluş Savaşı Muharebeler ve Antlaşmalar', orderNum: 8 },
      { name: 'Atatürk İlke ve İnkılapları', orderNum: 9 },
      { name: 'Atatürk Dönemi Türk Dış Politikası', orderNum: 10 },
      { name: 'Çağdaş Türk ve Dünya Tarihi', orderNum: 11 }
    ]
  },
  {
    examType: 'KPSS',
    subject: 'Coğrafya',
    code: 'KPSS-COG',
    orderNum: 4,
    topics: [
      { name: 'Türkiye\'nin Coğrafi Konumu ve Jeopolitiği', orderNum: 1 },
      { name: 'Türkiye\'nin Fiziki Özellikleri ve Yer Şekilleri', orderNum: 2 },
      { name: 'Türkiye\'nin İklimi ve Bitki Örtüsü', orderNum: 3 },
      { name: 'Türkiye\'de Doğal Afetler ve Çevre', orderNum: 4 },
      { name: 'Türkiye\'nin Beşerî Coğrafyası (Nüfus ve Yerleşme)', orderNum: 5 },
      { name: 'Türkiye\'nin Ekonomik Coğrafyası (Tarım ve Hayvancılık)', orderNum: 6 },
      { name: 'Türkiye\'de Madenler ve Enerji Kaynakları', orderNum: 7 },
      { name: 'Türkiye\'de Sanayi, Ticaret, Ulaşım ve Turizm', orderNum: 8 },
      { name: 'Türkiye\'nin Coğrafi Bölgeleri', orderNum: 9 }
    ]
  },
  {
    examType: 'KPSS',
    subject: 'Vatandaşlık',
    code: 'KPSS-VAT',
    orderNum: 5,
    topics: [
      { name: 'Temel Hukuk Kavramları', orderNum: 1 },
      { name: 'Devlet Biçimleri ve Hükümet Sistemleri', orderNum: 2 },
      { name: 'Anayasa Hukuku ve Türk Anayasa Tarihi', orderNum: 3 },
      { name: '1982 Anayasası: Temel Esaslar ve Temel Haklar', orderNum: 4 },
      { name: 'Yasama Organı (TBMM)', orderNum: 5 },
      { name: 'Yürütme Organı (Cumhurbaşkanı ve İdare)', orderNum: 6 },
      { name: 'Yargı Organı ve Yüksek Mahkemeler', orderNum: 7 },
      { name: 'İdare Hukuku ve Türkiye\'nin İdari Yapısı', orderNum: 8 },
      { name: 'Uluslararası Kuruluşlar ve Güncel Olaylar', orderNum: 9 }
    ]
  },

  // ==========================================================================
  // TYT (Temel Yeterlilik Testi - YKS 1. Oturum)
  // ==========================================================================
  {
    examType: 'TYT',
    subject: 'Türkçe',
    code: 'TYT-TUR',
    orderNum: 1,
    topics: [
      { name: 'Sözcükte Anlam', orderNum: 1 },
      { name: 'Cümlede Anlam', orderNum: 2 },
      { name: 'Paragrafta Anlam', orderNum: 3 },
      { name: 'Ses Bilgisi', orderNum: 4 },
      { name: 'Yazım Kuralları', orderNum: 5 },
      { name: 'Noktalama İşaretleri', orderNum: 6 },
      { name: 'Sözcük Türleri', orderNum: 7 },
      { name: 'Fiiller ve Eylemsiler (Fiilimsiler)', orderNum: 8 },
      { name: 'Cümlenin Ögeleri', orderNum: 9 },
      { name: 'Cümle Türleri', orderNum: 10 },
      { name: 'Anlatım Bozuklukları', orderNum: 11 }
    ]
  },
  {
    examType: 'TYT',
    subject: 'Temel Matematik',
    code: 'TYT-MAT',
    orderNum: 2,
    topics: [
      { name: 'Temel Kavramlar ve Sayılar', orderNum: 1 },
      { name: 'Basamak Kavramı', orderNum: 2 },
      { name: 'Bölme ve Bölünebilme', orderNum: 3 },
      { name: 'EBOB-EKOK', orderNum: 4 },
      { name: 'Rasyonel Sayılar', orderNum: 5 },
      { name: 'Basit Eşitsizlikler', orderNum: 6 },
      { name: 'Mutlak Değer', orderNum: 7 },
      { name: 'Üslü ve Köklü İfadeler', orderNum: 8 },
      { name: 'Çarpanlara Ayırma', orderNum: 9 },
      { name: 'Oran ve Orantı', orderNum: 10 },
      { name: 'Denklem Çözme', orderNum: 11 },
      { name: 'Problemler', orderNum: 12 },
      { name: 'Kümeler ve Kartezyen Çarpım', orderNum: 13 },
      { name: 'Fonksiyonlar', orderNum: 14 },
      { name: 'Permütasyon, Kombinasyon ve Olasılık', orderNum: 15 },
      { name: 'İstatistik ve Mantık', orderNum: 16 }
    ]
  },
  {
    examType: 'TYT',
    subject: 'Geometri',
    code: 'TYT-GEO',
    orderNum: 3,
    topics: [
      { name: 'Doğruda ve Üçgende Açılar', orderNum: 1 },
      { name: 'Özel Üçgenler', orderNum: 2 },
      { name: 'Çokgenler ve Dörtgenler', orderNum: 3 },
      { name: 'Çember ve Daire', orderNum: 4 },
      { name: 'Katı Cisimler', orderNum: 5 },
      { name: 'Analitik Geometri', orderNum: 6 }
    ]
  },
  {
    examType: 'TYT',
    subject: 'Tarih',
    code: 'TYT-TAR',
    orderNum: 4,
    topics: [
      { name: 'Tarih Bilimine Giriş', orderNum: 1 },
      { name: 'İlk Çağ Uygarlıkları', orderNum: 2 },
      { name: 'İslamiyet Öncesi Türk Tarihi', orderNum: 3 },
      { name: 'İlk Türk-İslam Devletleri', orderNum: 4 },
      { name: 'Osmanlı Tarihi', orderNum: 5 },
      { name: 'Kurtuluş Savaşı ve Milli Mücadele', orderNum: 6 },
      { name: 'Atatürk İlkeleri ve İnkılapları', orderNum: 7 }
    ]
  },
  {
    examType: 'TYT',
    subject: 'Coğrafya',
    code: 'TYT-COG',
    orderNum: 5,
    topics: [
      { name: 'Doğa ve İnsan', orderNum: 1 },
      { name: 'Harita Bilgisi ve Coğrafi Konum', orderNum: 2 },
      { name: 'Dünyanın Şekli ve Hareketleri', orderNum: 3 },
      { name: 'İklim Bilgisi', orderNum: 4 },
      { name: 'Türkiye\'nin Yer Şekilleri ve Su Kaynakları', orderNum: 5 },
      { name: 'Nüfus ve Yerleşme', orderNum: 6 },
      { name: 'Afetler ve Çevre', orderNum: 7 }
    ]
  },
  {
    examType: 'TYT',
    subject: 'Felsefe',
    code: 'TYT-FEL',
    orderNum: 6,
    topics: [
      { name: 'Felsefeye Giriş', orderNum: 1 },
      { name: 'Bilgi Felsefesi', orderNum: 2 },
      { name: 'Varlık Felsefesi', orderNum: 3 },
      { name: 'Ahlak Felsefesi', orderNum: 4 },
      { name: 'Sanat ve Din Felsefesi', orderNum: 5 },
      { name: 'Siyaset Felsefesi', orderNum: 6 }
    ]
  },
  {
    examType: 'TYT',
    subject: 'Din Kültürü ve Ahlak Bilgisi',
    code: 'TYT-DIN',
    orderNum: 7,
    topics: [
      { name: 'Bilgi ve İnanç', orderNum: 1 },
      { name: 'Din ve İslam', orderNum: 2 },
      { name: 'Ahlak ve Değerler', orderNum: 3 },
      { name: 'Kur\'an\'da Bazı Temel Kavramlar', orderNum: 4 }
    ]
  },
  {
    examType: 'TYT',
    subject: 'Fizik',
    code: 'TYT-FIZ',
    orderNum: 8,
    topics: [
      { name: 'Fizik Bilimine Giriş', orderNum: 1 },
      { name: 'Madde ve Özellikleri', orderNum: 2 },
      { name: 'Kaldırma Kuvveti ve Basınç', orderNum: 3 },
      { name: 'Isı ve Sıcaklık', orderNum: 4 },
      { name: 'Hareket ve Kuvvet', orderNum: 5 },
      { name: 'İş, Güç ve Enerji', orderNum: 6 },
      { name: 'Elektrostatik ve Elektrik Akımı', orderNum: 7 },
      { name: 'Optik ve Dalgalar', orderNum: 8 }
    ]
  },
  {
    examType: 'TYT',
    subject: 'Kimya',
    code: 'TYT-KIM',
    orderNum: 9,
    topics: [
      { name: 'Kimya Bilimi', orderNum: 1 },
      { name: 'Atom ve Periyodik Sistem', orderNum: 2 },
      { name: 'Kimyasal Türler Arası Etkileşimler', orderNum: 3 },
      { name: 'Maddenin Halleri', orderNum: 4 },
      { name: 'Kimyanın Temel Kanunları ve Hesaplamalar', orderNum: 5 },
      { name: 'Karışımlar ve Asit-Baz-Tuz', orderNum: 6 },
      { name: 'Kimya Her Yerde', orderNum: 7 }
    ]
  },
  {
    examType: 'TYT',
    subject: 'Biyoloji',
    code: 'TYT-BIY',
    orderNum: 10,
    topics: [
      { name: 'Yaşam Bilimi Biyoloji', orderNum: 1 },
      { name: 'Canlıların Temel Bileşenleri', orderNum: 2 },
      { name: 'Hücre ve Organeller', orderNum: 3 },
      { name: 'Hücre Bölünmeleri', orderNum: 4 },
      { name: 'Kalıtım İlkeleri', orderNum: 5 },
      { name: 'Canlılar Dünyası ve Sınıflandırma', orderNum: 6 },
      { name: 'Ekosistem Ekolojisi', orderNum: 7 }
    ]
  },

  // ==========================================================================
  // AYT (Alan Yeterlilik Testi - YKS 2. Oturum)
  // ==========================================================================
  {
    examType: 'AYT',
    subject: 'Matematik',
    code: 'AYT-MAT',
    orderNum: 1,
    topics: [
      { name: 'Polinomlar', orderNum: 1 },
      { name: 'İkinci Dereceden Denklemler ve Eşitsizlikler', orderNum: 2 },
      { name: 'Parabol', orderNum: 3 },
      { name: 'Trigonometri', orderNum: 4 },
      { name: 'Logaritma', orderNum: 5 },
      { name: 'Diziler', orderNum: 6 },
      { name: 'Limit ve Süreklilik', orderNum: 7 },
      { name: 'Türev ve Uygulamaları', orderNum: 8 },
      { name: 'İntegral ve Uygulamaları', orderNum: 9 }
    ]
  },
  {
    examType: 'AYT',
    subject: 'Türk Dili ve Edebiyatı',
    code: 'AYT-EDB',
    orderNum: 2,
    topics: [
      { name: 'Şiir Bilgisi ve Edebi Sanatlar', orderNum: 1 },
      { name: 'İslamiyet Öncesi ve İslami Dönem İlk Eserler', orderNum: 2 },
      { name: 'Halk Edebiyatı', orderNum: 3 },
      { name: 'Divan Edebiyatı', orderNum: 4 },
      { name: 'Tanzimat Edebiyatı', orderNum: 5 },
      { name: 'Servet-i Fünun ve Fecr-i Ati', orderNum: 6 },
      { name: 'Milli Edebiyat', orderNum: 7 },
      { name: 'Cumhuriyet Dönemi Edebiyatı', orderNum: 8 },
      { name: 'Edebi Akımlar', orderNum: 9 }
    ]
  },
  {
    examType: 'AYT',
    subject: 'Fizik',
    code: 'AYT-FIZ',
    orderNum: 3,
    topics: [
      { name: 'Vektörler ve Bağıl Hareket', orderNum: 1 },
      { name: 'Newton\'un Hareket Yasaları ve Dinamik', orderNum: 2 },
      { name: 'Bir ve İki Boyutta Sabit İvmeli Hareket', orderNum: 3 },
      { name: 'İtme ve Çizgisel Momentum', orderNum: 4 },
      { name: 'Tork, Denge ve Basit Makineler', orderNum: 5 },
      { name: 'Elektriksel Kuvvet, Potansiyel ve Manyetizma', orderNum: 6 },
      { name: 'Düzgün Çembersel Hareket ve Basit Harmonik Hareket', orderNum: 7 },
      { name: 'Dalga Mekaniği ve Modern Fizik', orderNum: 8 }
    ]
  },
  {
    examType: 'AYT',
    subject: 'Kimya',
    code: 'AYT-KIM',
    orderNum: 4,
    topics: [
      { name: 'Modern Atom Teorisi', orderNum: 1 },
      { name: 'Gazlar', orderNum: 2 },
      { name: 'Sıvı Çözeltiler ve Çözünürlük', orderNum: 3 },
      { name: 'Kimyasal Tepkimelerde Enerji ve Hız', orderNum: 4 },
      { name: 'Kimyasal Denge ve Asit-Baz Dengesi', orderNum: 5 },
      { name: 'Kimya ve Elektrik (Elektrokimya)', orderNum: 6 },
      { name: 'Karbon Kimyasına Giriş ve Organik Bileşikler', orderNum: 7 }
    ]
  },
  {
    examType: 'AYT',
    subject: 'Biyoloji',
    code: 'AYT-BIY',
    orderNum: 5,
    topics: [
      { name: 'İnsan Fizyolojisi ve Sistemler', orderNum: 1 },
      { name: 'Komünite ve Popülasyon Ekolojisi', orderNum: 2 },
      { name: 'Genden Proteine (Nükleik Asitler ve Protein Sentezi)', orderNum: 3 },
      { name: 'Canlılarda Enerji Dönüşümleri (Fotosentez, Kemosentez, Solunum)', orderNum: 4 },
      { name: 'Bitki Biyolojisi', orderNum: 5 },
      { name: 'Canlılar ve Çevre', orderNum: 6 }
    ]
  },
  {
    examType: 'AYT',
    subject: 'Tarih-1',
    code: 'AYT-TAR1',
    orderNum: 6,
    topics: [
      { name: 'Tarih ve Zaman', orderNum: 1 },
      { name: 'İslamiyet Öncesi Türk Dünyası', orderNum: 2 },
      { name: 'İslam Tarihi ve Uygarlığı', orderNum: 3 },
      { name: 'Türk-İslam Devletleri', orderNum: 4 },
      { name: 'Osmanlı Devleti Siyasi Tarihi ve Kültürü', orderNum: 5 },
      { name: 'Kurtuluş Savaşı ve Atatürkçülük', orderNum: 6 }
    ]
  },
  {
    examType: 'AYT',
    subject: 'Coğrafya-1',
    code: 'AYT-COG1',
    orderNum: 7,
    topics: [
      { name: 'Ekosistem ve Madde Döngüsü', orderNum: 1 },
      { name: 'Nüfus Politikaları ve Şehirler', orderNum: 2 },
      { name: 'Türkiye Ekonomisi ve Sektörel Dağılım', orderNum: 3 },
      { name: 'Küresel Ticaret ve Bölgeler', orderNum: 4 },
      { name: 'Çevre ve Toplum', orderNum: 5 }
    ]
  },

  // ==========================================================================
  // DGS & ALES & MSU (Ortak Standart Dersler)
  // ==========================================================================
  {
    examType: 'DGS',
    subject: 'Türkçe',
    code: 'DGS-TUR',
    orderNum: 1,
    topics: [
      { name: 'Sözcük ve Cümlede Anlam', orderNum: 1 },
      { name: 'Paragrafta Anlam', orderNum: 2 },
      { name: 'Sözel Mantık ve Akıl Yürütme', orderNum: 3 }
    ]
  },
  {
    examType: 'DGS',
    subject: 'Matematik',
    code: 'DGS-MAT',
    orderNum: 2,
    topics: [
      { name: 'Temel Kavramlar ve Sayılar', orderNum: 1 },
      { name: 'Rasyonel Sayılar ve Eşitsizlikler', orderNum: 2 },
      { name: 'Problemler', orderNum: 3 },
      { name: 'Sayısal Mantık', orderNum: 4 },
      { name: 'Geometri', orderNum: 5 }
    ]
  },
  {
    examType: 'ALES',
    subject: 'Türkçe (Sözel)',
    code: 'ALES-SOZ',
    orderNum: 1,
    topics: [
      { name: 'Anlam Bilgisi (Sözcük, Cümle, Paragraf)', orderNum: 1 },
      { name: 'Sözel Mantık ve Muhakeme', orderNum: 2 }
    ]
  },
  {
    examType: 'ALES',
    subject: 'Matematik (Sayısal)',
    code: 'ALES-SAY',
    orderNum: 2,
    topics: [
      { name: 'Temel Matematik', orderNum: 1 },
      { name: 'Problemler', orderNum: 2 },
      { name: 'Sayısal Mantık ve Akıl Yürütme', orderNum: 3 },
      { name: 'Geometri', orderNum: 4 }
    ]
  },
  {
    examType: 'MSU',
    subject: 'Türkçe',
    code: 'MSU-TUR',
    orderNum: 1,
    topics: [
      { name: 'Anlam Bilgisi', orderNum: 1 },
      { name: 'Dil Bilgisi', orderNum: 2 },
      { name: 'Paragraf', orderNum: 3 }
    ]
  },
  {
    examType: 'MSU',
    subject: 'Temel Matematik',
    code: 'MSU-MAT',
    orderNum: 2,
    topics: [
      { name: 'Temel Kavramlar', orderNum: 1 },
      { name: 'Problemler', orderNum: 2 },
      { name: 'Geometri', orderNum: 3 }
    ]
  }
];

/**
 * Veritabanına standart ders ve konu müfredatını güvenle tohumlar.
 * Mevcut kullanıcı verilerini ezmez, UNIQUE kısıtlamalarına uyar.
 * @param {Database.Database} db
 * @returns {{ insertedSubjects: number, insertedTopics: number }}
 */
function seedCurriculum(db) {
  if (!db) return { insertedSubjects: 0, insertedTopics: 0 };

  const insertSubjectStmt = db.prepare(`
    INSERT OR IGNORE INTO subjects (exam_type, name, code, order_num)
    VALUES (?, ?, ?, ?)
  `);

  const findSubjectStmt = db.prepare(`
    SELECT id FROM subjects WHERE exam_type = ? AND LOWER(name) = LOWER(?)
  `);

  const insertTopicStmt = db.prepare(`
    INSERT OR IGNORE INTO topics (subject_id, parent_id, name, order_num)
    VALUES (?, ?, ?, ?)
  `);

  const findNullParentTopicStmt = db.prepare(`
    SELECT id FROM topics WHERE subject_id = ? AND parent_id IS NULL AND LOWER(name) = LOWER(?)
  `);

  const findWithParentTopicStmt = db.prepare(`
    SELECT id FROM topics WHERE subject_id = ? AND parent_id = ? AND LOWER(name) = LOWER(?)
  `);

  let insertedSubjects = 0;
  let insertedTopics = 0;

  const runSeeding = db.transaction(() => {
    for (const item of DEFAULT_CURRICULUM) {
      let subRow = findSubjectStmt.get(item.examType, item.subject);
      if (!subRow) {
        const subRes = insertSubjectStmt.run(item.examType, item.subject, item.code || null, item.orderNum || 0);
        if (subRes.changes > 0) insertedSubjects += subRes.changes;
        subRow = findSubjectStmt.get(item.examType, item.subject);
      }
      if (!subRow) continue;
      const subjectId = subRow.id;

      if (Array.isArray(item.topics)) {
        for (const topicItem of item.topics) {
          let topRow = findNullParentTopicStmt.get(subjectId, topicItem.name);
          if (!topRow) {
            const topRes = insertTopicStmt.run(subjectId, null, topicItem.name, topicItem.orderNum || 0);
            if (topRes.changes > 0) insertedTopics += topRes.changes;
            topRow = findNullParentTopicStmt.get(subjectId, topicItem.name);
          }
          if (!topRow) continue;
          const parentTopicId = topRow.id;

          if (Array.isArray(topicItem.subtopics)) {
            topicItem.subtopics.forEach((subName, subIdx) => {
              const subRow = findWithParentTopicStmt.get(subjectId, parentTopicId, subName);
              if (!subRow) {
                const stRes = insertTopicStmt.run(subjectId, parentTopicId, subName, subIdx + 1);
                if (stRes.changes > 0) insertedTopics += stRes.changes;
              }
            });
          }
        }
      }
    }
  });

  runSeeding();
  return { insertedSubjects, insertedTopics };
}

module.exports = {
  DEFAULT_CURRICULUM,
  seedCurriculum,
};
