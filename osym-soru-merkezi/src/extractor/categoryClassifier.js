/**
 * Kural Tabanlı Yerel Kategori Öneri Motoru (Category Classifier)
 * %100 Çevrimdışı, deterministik, bulut yapay zekasına bağımsız kural motoru.
 * Soru metnini ve seçeneklerini analiz ederek en uygun Ders, Konu ve Alt Konuyu önerir.
 */

const CATEGORY_RULES = [
  // ==========================================================================
  // TÜRKÇE KURALLARI
  // ==========================================================================
  {
    subject: 'Türkçe',
    topic: 'Ses Bilgisi',
    subtopicMatches: [
      { subtopic: 'Ünlü Düşmesi ve Daralması', patterns: ['ünlü düşmesi', 'ünlü daralması', 'ses düşmesi'] },
      { subtopic: 'Ünsüz Yumuşaması ve Benzeşmesi (Sertleşme)', patterns: ['ünsüz yumuşaması', 'ünsüz sertleşmesi', 'ünsüz benzeşmesi'] },
      { subtopic: 'Kaynaştırma ve Ulama', patterns: ['kaynaştırma', 'ulama'] }
    ],
    patterns: [
      'ses olayı',
      'ses olayları',
      'ünlü düşmesi',
      'ünlü daralması',
      'ünlü türemesi',
      'ünlü değişimi',
      'ünsüz yumuşaması',
      'ünsüz benzeşmesi',
      'ünsüz sertleşmesi',
      'ünsüz türemesi',
      'kaynaştırma harfi',
      'kaynaştırma',
      'ulama',
      'büyük ünlü uyumu',
      'küçük ünlü uyumu',
      'ses olaylarından hangisi',
      'ses olayı yoktur'
    ],
    confidence: 'Yüksek',
    baseScore: 105,
    priority: 10
  },
  {
    subject: 'Türkçe',
    topic: 'Cümlenin Ögeleri',
    subtopicMatches: [
      { subtopic: 'Temel Ögeler (Yüklem ve Özne)', patterns: ['özne', 'yüklem'] },
      { subtopic: 'Yardımcı Ögeler (Nesne, Dolaylı Tümleç/Yer Tamlayıcısı, Zarf Tümleci)', patterns: ['zarf tümleci', 'yer tamlayıcısı', 'dolaylı tümleç', 'belirtili nesne', 'belirtisiz nesne'] }
    ],
    patterns: [
      'öge dizilişi',
      'cümlenin ögeleri',
      'cümlenin ögesi',
      'ögelere doğru ayrılmıştır',
      'ögesi yanlış',
      'sırasıyla verilmiştir',
      'yüklem',
      'özne',
      'zarf tümleci',
      'zarf tümlecine',
      'yer tamlayıcısı',
      'dolaylı tümleç',
      'belirtili nesne',
      'belirtisiz nesne',
      'ara söz',
      'hangi öge'
    ],
    optionPatterns: [
      /özne\s*-\s*yüklem/i,
      /nesne\s*-\s*yüklem/i,
      /tümleç\s*-\s*yüklem/i,
      /zarf tümleci/i,
      /yer tamlayıcısı/i
    ],
    confidence: 'Yüksek',
    baseScore: 105,
    priority: 10
  },
  {
    subject: 'Türkçe',
    topic: 'Fiiller ve Eylemsiler (Fiilimsiler)',
    subtopicMatches: [
      { subtopic: 'İsim-Fiil (Mastar)', patterns: ['isim-fiil', 'isim fiil', 'mastar'] },
      { subtopic: 'Sıfat-Fiil (Ortaç)', patterns: ['sıfat-fiil', 'sıfat fiil', 'ortaç'] },
      { subtopic: 'Zarf-Fiil (Ulaç)', patterns: ['zarf-fiil', 'zarf fiil', 'ulaç', 'bağ-fiil'] },
      { subtopic: 'Fiilde Çatı', patterns: ['etken', 'edilgen', 'dönüşlü', 'işteş', 'geçişli', 'geçişsiz', 'çatı'] }
    ],
    patterns: [
      'fiilimsi',
      'eylemsi',
      'sıfat-fiil',
      'sıfat fiil',
      'zarf-fiil',
      'zarf fiil',
      'isim-fiil',
      'isim fiil',
      'bağ-fiil',
      'ad-eylem',
      'ortaç',
      'ulaç',
      'fiilde çatı',
      'çatısı bakımından',
      'ek eylem',
      'ek fiil',
      'çekimli fiil',
      'eylemsi türü'
    ],
    confidence: 'Yüksek',
    baseScore: 105,
    priority: 10
  },
  {
    subject: 'Türkçe',
    topic: 'Yazım Kuralları',
    patterns: [
      'yazımı yanlıştır',
      'yazım yanlışı',
      'yazımı doğrudur',
      'yazım kuralı',
      'yazım kurallarına',
      'büyük harflerin yazımı',
      'ayrı yazılması',
      'bitişik yazılması',
      'birleşik sözcüklerin yazımı',
      'kesme işaretiyle ayrılır',
      'de\'nin yazımı',
      'ki\'nin yazımı',
      'mi\'nin yazımı',
      'altı çizili sözcüklerden hangisinin yazımı'
    ],
    confidence: 'Yüksek',
    baseScore: 105,
    priority: 10
  },
  {
    subject: 'Türkçe',
    topic: 'Noktalama İşaretleri',
    patterns: [
      'noktalama işareti',
      'noktalama işaretlerinden',
      'noktalama bakımından',
      'noktalama yanlışı',
      'yay ayraçla',
      'virgül',
      'noktalı virgül',
      'iki nokta',
      'üç nokta',
      'kesme işareti',
      'tırnak işareti',
      'parantez',
      'noktalama işaretleri sırasıyla'
    ],
    confidence: 'Yüksek',
    baseScore: 105,
    priority: 10
  },
  {
    subject: 'Türkçe',
    topic: 'Sözcük Türleri',
    subtopicMatches: [
      { subtopic: 'Zamirler (Adıllar)', patterns: ['zamir', 'adıl'] },
      { subtopic: 'Sıfatlar (Ön Adlar)', patterns: ['sıfat', 'ön ad'] },
      { subtopic: 'Zarflar (Belirteçler)', patterns: ['zarf', 'belirteç'] },
      { subtopic: 'Edat, Bağlaç ve Ünlem', patterns: ['edat', 'ilgeç', 'bağlaç', 'ünlem'] }
    ],
    patterns: [
      'sözcüklerin türü',
      'sözcüğün türü',
      'türce ötekilerden farklıdır',
      'türü bakımından',
      'tür yönüyle',
      'zamir',
      'adıl',
      'sıfat',
      'ön ad',
      'zarf',
      'belirteç',
      'edat',
      'ilgeç',
      'bağlaç',
      'ünlem',
      'türce farklı'
    ],
    confidence: 'Yüksek',
    baseScore: 100,
    priority: 9
  },
  {
    subject: 'Türkçe',
    topic: 'Sözcükte Yapı ve Ekler',
    patterns: [
      'yapım eki',
      'çekim eki',
      'kökünün türü',
      'sözcüğün kökü',
      'türemiş',
      'birleşik sözcük',
      'basit sözcük',
      'iyelik eki',
      'hal eki',
      'durum eki',
      'farklı bir kökten',
      'ek alırken',
      'yapısı bakımından'
    ],
    confidence: 'Yüksek',
    baseScore: 100,
    priority: 9
  },
  {
    subject: 'Türkçe',
    topic: 'Cümle Türleri',
    patterns: [
      'cümle türü',
      'cümle türleri',
      'yapısına göre cümle',
      'basit cümle',
      'birleşik cümle',
      'sıralı cümle',
      'bağlı cümle',
      'fiil cümlesi',
      'isim cümlesi',
      'kurallı cümle',
      'devrik cümle',
      'eksiltili cümle'
    ],
    confidence: 'Yüksek',
    baseScore: 100,
    priority: 9
  },
  {
    subject: 'Türkçe',
    topic: 'Anlatım Bozuklukları',
    patterns: [
      'anlatım bozukluğu',
      'anlatım bozukluğu vardır',
      'anlatım bozukluğu yoktur',
      'anlatım bozukluğu giderilebilir'
    ],
    confidence: 'Yüksek',
    baseScore: 105,
    priority: 10
  },
  {
    subject: 'Türkçe',
    topic: 'Sözel Mantık',
    patterns: [
      'kesinlikle doğrudur',
      'kesinlikle yanlıştır',
      'şunlar bilinmektedir',
      'sırasıyla dizildiğinde',
      'aynı grupta',
      'aynı sırada',
      'öncesindedir',
      'sonrasındadır',
      'katta oturmaktadır',
      'tabloya göre',
      'hangi ikisi'
    ],
    confidence: 'Yüksek',
    baseScore: 88
  },
  {
    subject: 'Türkçe',
    topic: 'Sözcükte Anlam',
    patterns: [
      'altı çizili söz',
      'altı çizili sözcük',
      'anlamca karşılar',
      'anlamında kullanılmıştır',
      'mecaz anlam',
      'gerçek anlam',
      'terim anlam',
      'deyim',
      'atasözü',
      'ikileme',
      'söz öbeği',
      'en yakın anlam'
    ],
    confidence: 'Yüksek',
    baseScore: 86
  },
  {
    subject: 'Türkçe',
    topic: 'Cümlede Anlam',
    patterns: [
      'cümleden çıkarılamaz',
      'cümleyle anlamca çelişir',
      'aynı doğrultudadır',
      'sebep-sonuç',
      'amaç-sonuç',
      'koşula bağlılık',
      'öznel yargı',
      'nesnel yargı',
      'aşamalı bir durum',
      'yakın anlamlıdır',
      'tanım yapılmıştır',
      'tanımlama yapılmıştır',
      'öneri niteliğindedir',
      'eleştiri'
    ],
    confidence: 'Orta',
    baseScore: 84
  },
  {
    subject: 'Türkçe',
    topic: 'Paragrafta Anlam',
    patterns: [
      'bu parçada',
      'bu parçaya göre',
      'bu parçadan çıkarılabilecek',
      'çıkarılamaz',
      'değinilmemiştir',
      'söylenemez',
      'ulaşılamaz',
      'anlatılmak istenen',
      'asıl vurgulanmak istenen',
      'ana düşünce',
      'akışını bozmaktadır',
      'paragraf ikiye bölünmek istense',
      'hangi soruya karşılık',
      'düşüncenin akışına göre',
      'hangisi getirilemez',
      'bu metne göre',
      'parçanın bütününde',
      'yakınmaktadır'
    ],
    confidence: 'Yüksek',
    baseScore: 88
  },

  // ==========================================================================
  // MATEMATİK KURALLARI
  // ==========================================================================
  {
    subject: 'Matematik',
    topic: 'Geometri',
    patterns: [
      'üçgen',
      'dik üçgen',
      'ikizkenar',
      'eşkenar',
      'dörtgen',
      'paralelkenar',
      'dikdörtgen',
      'kare',
      'çember',
      'daire',
      'alanı kaç',
      'çevresi kaç',
      'açısı kaç derecedir',
      'hipotenüs',
      'kenar uzunluğu',
      'yarıçap',
      'çapı',
      'prizma',
      'koni',
      'silindir',
      'geometrik'
    ],
    confidence: 'Yüksek',
    baseScore: 92
  },
  {
    subject: 'Matematik',
    topic: 'Problemler',
    patterns: [
      'yaş problemi',
      'yaşındadır',
      'yaşları toplamı',
      'hız problemi',
      'saatteki hızı',
      'karşılaşırlar',
      'yüzde kaç kâr',
      'zarar etmiştir',
      'karışım',
      'işçi',
      'birlikte çalıştıklarında',
      'kaç günde bitirir',
      'kesir problemi',
      'sayı problemi',
      'bilye',
      'fiyatı',
      'taksit'
    ],
    confidence: 'Yüksek',
    baseScore: 90
  },
  {
    subject: 'Matematik',
    topic: 'Üslü Sayılar',
    patterns: ['üslü ifade', 'üslü sayı', 'kuvveti', 'taban ve üs'],
    confidence: 'Yüksek',
    baseScore: 88
  },
  {
    subject: 'Matematik',
    topic: 'Köklü Sayılar',
    patterns: ['karekök', 'küpkök', 'köklü ifade', 'kök dışına', 'irrasyonel'],
    confidence: 'Yüksek',
    baseScore: 88
  },
  {
    subject: 'Matematik',
    topic: 'Rasyonel ve Ondalık Sayılar',
    patterns: ['rasyonel sayı', 'ondalık gösterim', 'devirli ondalık', 'kesirli işlem', 'pay ve payda'],
    confidence: 'Yüksek',
    baseScore: 88
  },
  {
    subject: 'Matematik',
    topic: 'Sayma, Permütasyon, Kombinasyon ve Olasılık',
    patterns: ['olasılığı kaçtır', 'olasılık', 'rastgele seçilen', 'kaç farklı şekilde', 'permütasyon', 'kombinasyon', 'torbadan çekilen'],
    confidence: 'Yüksek',
    baseScore: 90
  },
  {
    subject: 'Matematik',
    topic: 'Temel Kavramlar ve Sayılar',
    patterns: ['asal sayı', 'ardışık sayılar', 'tek sayı', 'çift sayı', 'rakamları toplamı', 'pozitif tam sayı', 'bölünebilme kuralı', 'ebob', 'ekok'],
    confidence: 'Yüksek',
    baseScore: 86
  },

  // ==========================================================================
  // TARİH KURALLARI
  // ==========================================================================
  {
    subject: 'Tarih',
    topic: 'Kurtuluş Savaşı Hazırlık Dönemi',
    patterns: ['amasya genelgesi', 'erzurum kongresi', 'sivas kongresi', 'havza genelgesi', 'misakımilli', 'temsil heyeti', 'kuvayımılliye'],
    confidence: 'Yüksek',
    baseScore: 92
  },
  {
    subject: 'Tarih',
    topic: 'Kurtuluş Savaşı Muharebeler ve Antlaşmalar',
    patterns: ['lozan barış antlaşması', 'mudanya ateşkes', 'sakarya meydan muharebesi', 'büyük taarruz', 'inönü savaşı', 'gümrü', 'moskova antlaşması', 'kars antlaşması'],
    confidence: 'Yüksek',
    baseScore: 92
  },
  {
    subject: 'Tarih',
    topic: 'Atatürk İlke ve İnkılapları',
    patterns: ['atatürk ilkeleri', 'cumhuriyetçilik', 'milliyetçilik', 'halkçılık', 'devletçilik', 'laiklik', 'inkılapçılık', 'tevhiditedrisat', 'harf inkılabı', 'saltanatın kaldırılması', 'halifeliğin kaldırılması'],
    confidence: 'Yüksek',
    baseScore: 92
  },
  {
    subject: 'Tarih',
    topic: 'Osmanlı Devleti Kültür ve Medeniyeti',
    patterns: ['divanıhümayun', 'tımar sistemi', 'kapıkulu ocakları', 'yeniçeri', 'sadrazam', 'şeyhülislam', 'kadı', 'defterdar', 'medrese', 'lonca teşkilatı', 'ahilik'],
    confidence: 'Yüksek',
    baseScore: 90
  },
  {
    subject: 'Tarih',
    topic: 'İslamiyet Öncesi Türk Tarihi',
    patterns: ['göktürk', 'uygur', 'asya hun', 'mete han', 'kut anlayışı', 'kurultay', 'töre', 'orhun yazıtları', 'balbal', 'onlu sistem'],
    confidence: 'Yüksek',
    baseScore: 90
  },
  {
    subject: 'Tarih',
    topic: 'İlk Türk-İslam Devletleri ve Türkiye Tarihi',
    patterns: ['karahanlılar', 'gazneliler', 'büyük selçuklu', 'anadolu selçuklu', 'malazgirt savaşı', 'dandanakan savaşı', 'miryokefalon', 'nizamülmülk', 'ikta sistemi'],
    confidence: 'Yüksek',
    baseScore: 90
  },

  // ==========================================================================
  // COĞRAFYA KURALLARI
  // ==========================================================================
  {
    subject: 'Coğrafya',
    topic: 'Türkiye\'nin Fiziki Özellikleri ve Yer Şekilleri',
    patterns: ['yer şekilleri', 'plato', 'ova', 'akarsu', 'karstik', 'fay hattı', 'kıvrım dağları', 'volkanizma', 'kıyı tipleri', 'erozyon', 'heyelan', 'delta ovası'],
    confidence: 'Yüksek',
    baseScore: 90
  },
  {
    subject: 'Coğrafya',
    topic: 'Türkiye\'nin İklimi ve Bitki Örtüsü',
    patterns: ['akdeniz iklimi', 'karasal iklim', 'karadeniz iklimi', 'yağış rejimi', 'maki', 'bozkır', 'step', 'orman örtüsü', 'rüzgar', 'sıcaklık farkı'],
    confidence: 'Yüksek',
    baseScore: 90
  },
  {
    subject: 'Coğrafya',
    topic: 'Türkiye\'nin Beşerî Coğrafyası (Nüfus ve Yerleşme)',
    patterns: ['nüfus yoğunluğu', 'iç göç', 'dış göç', 'nüfus artış hızı', 'kentleşme', 'demografik', 'nüfus piramidi'],
    confidence: 'Yüksek',
    baseScore: 90
  },
  {
    subject: 'Coğrafya',
    topic: 'Türkiye\'de Madenler ve Enerji Kaynakları',
    patterns: ['bor minerali', 'linyit', 'taş kömürü', 'petrol', 'doğal gaz', 'hidroelektrik', 'jeotermal', 'rüzgar enerjisi', 'güneş enerjisi', 'demir yatağı', 'bakır'],
    confidence: 'Yüksek',
    baseScore: 90
  },
  {
    subject: 'Coğrafya',
    topic: 'Türkiye\'nin Ekonomik Coğrafyası (Tarım ve Hayvancılık)',
    patterns: ['tarım ürünü', 'buğday', 'pamuk', 'çay üretimi', 'zeytin', 'küçükbaş hayvancılık', 'büyükbaş hayvancılık', 'mera hayvancılığı', 'kümes hayvancılığı', 'ipek böcekçiliği', 'arıcılık'],
    confidence: 'Yüksek',
    baseScore: 90
  },

  // ==========================================================================
  // VATANDAŞLIK KURALLARI
  // ==========================================================================
  {
    subject: 'Vatandaşlık',
    topic: '1982 Anayasası: Temel Esaslar ve Temel Haklar',
    patterns: ['1982 anayasası', 'anayasaya göre', 'temel hak ve ödevler', 'kişi hakları', 'siyasi haklar', 'sosyal ve ekonomik haklar', 'cumhuriyetin nitelikleri', 'değiştirilemez maddeler'],
    confidence: 'Yüksek',
    baseScore: 92
  },
  {
    subject: 'Vatandaşlık',
    topic: 'Yasama Organı (TBMM)',
    patterns: ['türkiye büyük millet meclisi', 'tbmm', 'milletvekili', 'yasama dokunulmazlığı', 'yasama sorumsuzluğu', 'kanun teklifi', 'erken seçim', 'bütçe kanunu'],
    confidence: 'Yüksek',
    baseScore: 92
  },
  {
    subject: 'Vatandaşlık',
    topic: 'Yürütme Organı (Cumhurbaşkanı ve İdare)',
    patterns: ['cumhurbaşkanı', 'cumhurbaşkanlığı kararnamesi', 'olağanüstü hal', 'bakanlıklar', 'yürütme yetkisi', 'milli güvenlik kurulu', 'mgk'],
    confidence: 'Yüksek',
    baseScore: 92
  },
  {
    subject: 'Vatandaşlık',
    topic: 'Yargı Organı ve Yüksek Mahkemeler',
    patterns: ['anayasa mahkemesi', 'yargıtay', 'danıştay', 'uyuşmazlık mahkemesi', 'sayıştay', 'hâkimler ve savcılar kurulu', 'hsk', 'yüksek seçim kurulu', 'ysk', 'yargı yetkisi'],
    confidence: 'Yüksek',
    baseScore: 92
  },
  {
    subject: 'Vatandaşlık',
    topic: 'İdare Hukuku ve Türkiye\'nin İdari Yapısı',
    patterns: ['idare hukuku', 'merkezden yönetim', 'yerinden yönetim', 'vali', 'kaymakam', 'il genel meclisi', 'belediye başkanı', 'büyükşehir belediyesi', 'köy muhtarı', 'kamu tüzel kişiliği', 'yetki genişliği'],
    confidence: 'Yüksek',
    baseScore: 92
  },
  {
    subject: 'Vatandaşlık',
    topic: 'Temel Hukuk Kavramları',
    patterns: ['hak ehliyeti', 'fiil ehliyeti', 'hukukun kaynakları', 'yazılı kaynaklar', 'örf ve adet hukuku', 'pozitif hukuk', 'tabii hukuk', 'kusur', 'tazminat', 'hukuk kuralları'],
    confidence: 'Yüksek',
    baseScore: 90
  }
];

/**
 * Metni Türkçe kurallarına göre küçük harfe dönüştürür ve temizler.
 */
function normalizeTurkish(text = '') {
  if (!text) return '';
  return String(text)
    .toLocaleLowerCase('tr-TR')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ü/g, 'u')
    .replace(/[–—]/g, '-')
    .replace(/[""]/g, '"')
    .replace(/['']/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Verilen soru metnini, seçenekleri ve sınav bağlamını inceleyerek kural tabanlı kategori önerisi üretir.
 * 
 * @param {string} questionText - Soru metni
 * @param {object} options - { A, B, C, D, E } şıkları
 * @param {object} context - { examType, session, year, db }
 * @returns {object} {
 *   suggestedSubjectName: string|null,
 *   suggestedTopicName: string|null,
 *   suggestedSubtopicName: string|null,
 *   suggestedSubjectId: number|null,
 *   suggestedTopicId: number|null,
 *   confidence: 'Yüksek' | 'Orta' | 'Düşük' | 'Belirsiz',
 *   confidencePercent: number,
 *   matchedKeywords: string[],
 *   rationale: string
 * }
 */
function classifyQuestion(questionText = '', options = {}, context = {}) {
  const normText = normalizeTurkish(questionText);
  let normOptionsText = '';
  if (options && typeof options === 'object') {
    normOptionsText = normalizeTurkish(Object.values(options).join(' '));
  }
  const fullContent = `${normText} ${normOptionsText}`;

  if (!normText || normText.length < 5) {
    return {
      suggestedSubjectName: null,
      suggestedTopicName: null,
      suggestedSubtopicName: null,
      suggestedSubjectId: null,
      suggestedTopicId: null,
      confidence: 'Belirsiz',
      confidencePercent: 0,
      matchedKeywords: [],
      rationale: 'Soru metni analiz için yetersiz.',
    };
  }

  let bestRule = null;
  let bestScore = 0;
  let bestMatchedKeywords = [];
  let bestSubtopic = null;

  for (const rule of CATEGORY_RULES) {
    let currentScore = 0;
    const matched = [];

    // Anahtar kelime / kalıp kontrolü
    for (const pat of rule.patterns) {
      const normPat = normalizeTurkish(pat);
      if (fullContent.includes(normPat)) {
        matched.push(pat);
        // Soru kökündeki eşleşmeler daha yüksek ağırlıklı
        if (normText.includes(normPat)) {
          currentScore += 18;
        } else {
          currentScore += 10;
        }
      }
    }

    // Seçeneklerdeki özel desenler (örneğin Cümlenin Ögeleri "özne - yüklem")
    if (rule.optionPatterns && Array.isArray(rule.optionPatterns)) {
      for (const rx of rule.optionPatterns) {
        if (rx.test(normOptionsText)) {
          matched.push('Şık Düzeni Deseni');
          currentScore += 25;
        }
      }
    }

    if (matched.length > 0) {
      const finalScore = (rule.baseScore || 80) + ((rule.priority || 0) * 10) + currentScore;
      if (finalScore > bestScore) {
        bestScore = finalScore;
        bestRule = rule;
        bestMatchedKeywords = matched;

        // Alt konu tespiti
        bestSubtopic = null;
        if (rule.subtopicMatches && Array.isArray(rule.subtopicMatches)) {
          for (const stm of rule.subtopicMatches) {
            for (const p of stm.patterns) {
              if (fullContent.includes(normalizeTurkish(p))) {
                bestSubtopic = stm.subtopic;
                break;
              }
            }
            if (bestSubtopic) break;
          }
        }
      }
    }
  }

  if (!bestRule || bestMatchedKeywords.length === 0) {
    return {
      suggestedSubjectName: null,
      suggestedTopicName: null,
      suggestedSubtopicName: null,
      suggestedSubjectId: null,
      suggestedTopicId: null,
      confidence: 'Belirsiz',
      confidencePercent: 0,
      matchedKeywords: [],
      rationale: 'Kategori belirlemek için yeterli anahtar kelime eşleşmedi.',
    };
  }

  // Güven skoru ve yüzdesi
  let confidence = bestRule.confidence;
  let confidencePercent = Math.min(98, Math.max(60, bestScore));
  if (bestMatchedKeywords.length >= 3) {
    confidencePercent = Math.min(99, confidencePercent + 5);
  } else if (bestMatchedKeywords.length === 1 && confidencePercent > 85) {
    confidencePercent = 82;
    confidence = 'Orta';
  }

  const rationale = `Metinde "${bestMatchedKeywords.slice(0, 3).join('", "')}" anahtar kalıpları tespit edildi.`;

  // Veritabanı ID eşleştirmesi (Veritabanında var olan ders/konu ile bağlama)
  let suggestedSubjectId = null;
  let suggestedTopicId = null;
  const db = context.db;

  if (db) {
    try {
      const examType = context.examType || 'KPSS';
      // 1. Dersi bul
      let subRow = null;
      if (examType === 'YKS') {
        subRow = db.prepare(`
          SELECT id, name FROM subjects 
          WHERE exam_type IN ('TYT', 'AYT', 'YKS') AND LOWER(name) LIKE LOWER(?)
          LIMIT 1
        `).get(`%${bestRule.subject}%`);
      } else {
        subRow = db.prepare(`
          SELECT id, name FROM subjects 
          WHERE exam_type = ? AND LOWER(name) LIKE LOWER(?)
          LIMIT 1
        `).get(examType, `%${bestRule.subject}%`);
      }

      if (subRow) {
        suggestedSubjectId = subRow.id;

        // 2. Konuyu bul (Yalnızca gerçek kayıtlarla eşleştir, hayali kayıt üretme)
        const topRow = db.prepare(`
          SELECT id, name FROM topics 
          WHERE subject_id = ? AND parent_id IS NULL AND LOWER(name) LIKE LOWER(?)
          LIMIT 1
        `).get(subRow.id, `%${bestRule.topic}%`);

        if (topRow) {
          suggestedTopicId = topRow.id;
        }
      }
    } catch (e) {
      console.warn('Kategori DB ID eşleştirme uyarısı:', e.message);
    }
  }

  return {
    suggestedSubjectName: bestRule.subject,
    suggestedTopicName: bestRule.topic,
    suggestedSubtopicName: bestSubtopic,
    suggestedSubjectId,
    suggestedTopicId,
    confidence,
    confidencePercent,
    matchedKeywords: bestMatchedKeywords,
    rationale,
  };
}

module.exports = {
  CATEGORY_RULES,
  normalizeTurkish,
  classifyQuestion,
};
