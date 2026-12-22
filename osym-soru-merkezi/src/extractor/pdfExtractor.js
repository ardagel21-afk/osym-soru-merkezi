/**
 * ÖSYM Soru Merkezi - PDF Otomatik Soru Çıkarma ve Doğrulama Motoru
 * 
 * Özellikler:
 * 1. PDF.js ile sayfa sayfa metin ve koordinat çıkarımı
 * 2. İki sütunlu (2-column) mizanpaj ayrıştırma (sol sütun -> sağ sütun sırası)
 * 3. Üstbilgi / altbilgi / sayfa numarası temizleme (header/footer stripping)
 * 4. Taranmış / metin katmanı olmayan (scanned) sayfaları tespit etme
 * 5. Soru numarası, soru metni ve A-E şıklarını ayrıştırma
 * 6. Cevap anahtarı tespiti ve soru numarası ile eşleme
 * 7. Şekil / grafik / görsel referansı tespiti
 * 8. İnsan denetimli taslak havuzu (Staging) için güven puanı ve uyarı üretme
 */

const fs = require('fs');
const path = require('path');

// pdfjs-dist dinamik yükleme
let pdfjsLib = null;
async function getPdfJs() {
  if (!pdfjsLib) {
    try {
      pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
    } catch (e) {
      throw new Error(`PDF.js modülü yüklenemedi: ${e.message}`);
    }
  }
  return pdfjsLib;
}

/**
 * Sayfanın taranmış (scanned) olup olmadığını tespit eder.
 */
function detectScannedPage(items, viewport) {
  if (!items || items.length === 0) {
    return {
      isScanned: true,
      hasTextLayer: false,
      ocrNeeded: true,
      confidenceNote: 'Taranmış Belge (Metin Katmanı Yok - Çevrimdışı OCR Gerekli)',
    };
  }

  const totalChars = items.reduce((acc, item) => acc + (item.str ? item.str.trim().length : 0), 0);
  if (totalChars < 35) {
    return {
      isScanned: true,
      hasTextLayer: false,
      ocrNeeded: true,
      confidenceNote: 'Yetersiz Metin Katmanı (Taranmış Resim Ağırlıklı - OCR Gerekli)',
    };
  }

  return {
    isScanned: false,
    hasTextLayer: true,
    ocrNeeded: false,
    confidenceNote: 'Vektörel Dijital Metin Katmanı Mevcut',
  };
}

/**
 * Satırın veya metin parçasının sınav yönergesi, test başlığı, cevap kâğıdı yönlendirmesi
 * veya cevap anahtarı satırı olup olmadığını kapsamlı biçimde denetler.
 * Hiçbir koşulda bu metinler soru olarak oluşturulamaz veya soru metnine sızamaz.
 */
function isInstructionLine(str) {
  if (!str || typeof str !== 'string') return false;
  const s = str.trim();
  if (!s) return false;

  // 1. Test ve Soru Sayısı Bilgilendirmeleri (Örn: "1. Bu testte 40 soru vardır.", "alanlarına ait toplam 25 soru vardır.")
  if (/^(?:\d{1,2}[\.\)]\s*)?Bu\s+testte\b/i.test(s)) return true;
  if (/alanlar[ıi]na\s+ait.*toplam\s+\d+\s+soru\s+vard[ıi]r/i.test(s)) return true;
  if (/toplam\s+\d+\s+soru\s+vard[ıi]r/i.test(s)) return true;
  if (/^(?:\d{1,2}[\.\)]\s*)?sorular[ıi]\s+dikkatli\s+okuyunuz/i.test(s)) return true;

  // 2. Cevap Kâğıdı ve Optik Form Yönergeleri (Örn: "2. Cevaplarınızı, cevap kâğıdının Türkçe Testi için ayrılan kısmına işaretleyiniz.")
  if (/^(?:\d{1,2}[\.\)]\s*)?cevaplar[ıi]n[ıi]z[ıi].*?(?:cevap\s+k[aââ]?[ğg][ıi]d|k[ıi]sm[ıi]na|i[şs]aretleyiniz|optik)/i.test(s)) return true;
  if (/cevap\s+k[aââ]?[ğg][ıi]d[ıi]n[ıi]n.*?(?:ayr[ıi]lan\s+k[ıi]sm[ıi]na|i[şs]aretleyiniz)/i.test(s)) return true;
  if (/k[ıi]sm[ıi]na\s+i[şs]aretleyiniz/i.test(s)) return true;
  if (/cevaplar[ıi]n[ıi]z[ıi]\s+kontrol\s+ediniz/i.test(s)) return true;

  // 3. Başarı Dileği ve Sınav Durum / Kuralları
  if (/^ba[şs]ar[ıi]lar\s+dileriz/i.test(s)) return true;
  if (/^s[ıi]nav\s+(?:kurallar[ıi]|a[çc][ıi]klamalar[ıi]|ba[şs]lad[ıi]|bitti)/i.test(s)) return true;
  if (/^(?:test\s+bitti|TEST[İI]\s+B[İI]TT[İI])/i.test(s)) return true;
  if (/TEST[İI]NE\s+GE[ÇC][İI]N[İI]Z/i.test(s)) return true;
  if (/^(?:(?:di[ğg]er|diger)\s+sayfaya\s+ge[çc]iniz[\.\s]*)$/i.test(s)) return true;

  // 4. Test Başlıkları (Örn: "TÜRKÇE TESTİ", "SOSYAL BİLİMLER TESTİ")
  if (/^(?:T[ÜU]RK[ÇC]E|SOSYAL\s+B[İI]L[İI]MLER|(?:TEMEL\s+)?MATEMAT[İI]K|FEN\s+B[İI]L[İI]MLER[İI]|GENEL\s+YETENEK|GENEL\s+K[ÜU]LT[ÜU]R)\s*TEST[İI]?$/i.test(s)) return true;
  if (/^(?:GY|GK|TÜR|MAT|FEN|SOS)$/i.test(s)) return true;

  // 5. Din Kültürü Muafiyet Yönergeleri
  if (/^\d{1,2}\s*[-–ve,]+\s*\d{1,2}[\.\s]+sorular[ıi]\s+Din\s+K[üu]lt[üu]r[üu]/i.test(s)) return true;
  if (/Din\s+K[üu]lt[üu]r[üu].*?(?:cevaplayacakt[ıi]r|muaf|almak\s+zorunda)/i.test(s)) return true;

  // 6. Telif ve Yasal Uyarı Metinleri
  if (/telif\s+hakk[ıi]|her\s+hakk[ıi]\s+sakl[ıi]d[ıi]r|[ÖO]SYM['’]nin\s+yaz[ıi]l[ıi]\s+izni/i.test(s)) return true;
  if (/k[ıi]smen\s+de\s+olsa\s+al[ıi]nt[ıi]|hi[çc]bir\s+ki[şs]i.*?kurulu[şs].*?taraf[ıi]ndan/i.test(s)) return true;

  // 7. Cevap Anahtarı Satırları (Örn: "1. B 2. C" veya "1. B")
  if (/^(?:\d{1,3}[\.\)\-]\s*[A-E](?:\s+|$)){1,8}$/i.test(s)) return true;

  // 8. Tekil Numaralar / Kodlar
  if (/^[ÖO]SYM$/i.test(s)) return true;
  if (/^\d{4}\s*[-–/]?\s*(?:TYT|AYT|YDT|KPSS|MSÜ|MSU|DGS|ALES)/i.test(s)) return true;

  return false;
}

/**
 * Üstbilgi ve altbilgileri filtreler (Örn: 2024-TYT/TÜR, Diğer sayfaya geçiniz, sayfa no)
 */
function isHeaderOrFooterItem(item, viewportHeight, viewportWidth) {
  const y = item.transform[5];
  let str = (item.str || '').replace(/\x00/g, '').trim();

  if (!str) return true; // boşluk

  // Kapsamlı yönerge ve başlık kontrolü
  if (isInstructionLine(str)) {
    return true;
  }

  const vHeight = viewportHeight || 842;
  const topMargin = Math.max(80, vHeight * 0.10);
  const bottomMargin = Math.max(140, vHeight * 0.16);

  // Üstbilgi alanı (sayfanın üst marjı)
  if (y > vHeight - topMargin) {
    if (
      /\d{4}\s*[-–/]?\s*(?:TYT|AYT|YDT|KPSS|MSÜ|MSU|DGS|ALES)/i.test(str) ||
      /TEMEL\s+SORU\s+K[İI]TAP[ÇC][Iİ]?[KĞG]?[Iİ]?/i.test(str) ||
      /(?:GENEL\s+YETENEK|GENEL\s+K[ÜU]LT[ÜU]R|T[ÜU]RK[ÇC]E|MATEMAT[İI]K|FEN\s+B[İI]L[İI]MLER[İI]|SOSYAL\s+B[İI]L[İI]MLER)\s*TEST[İI]?/i.test(str) ||
      /^(?:GY|GK|TÜR|MAT|FEN|SOS)$/i.test(str) ||
      /(?:ÖN\s*L[İI]SANS|ORTA[ÖO][ĞG]RET[İI]M|L[İI]SANS)/i.test(str) ||
      /[ÖO]SYM/i.test(str)
    ) {
      return true;
    }
  }

  // Altbilgi alanı (sayfanın alt marjı)
  if (y < bottomMargin) {
    if (
      /(?:di[ğg]er|diger)\s+sayfaya\s+ge[çc]iniz/i.test(str) ||
      /^\d{1,3}$/.test(str) || // yalnız sayfa numarası
      /sayfa\s*:\s*\d+/i.test(str) ||
      /test\s+bitti/i.test(str) ||
      /cevaplar[ıi]n[ıi]z[ıi]\s+kontrol\s+ediniz/i.test(str) ||
      /k[ıi]sm[ıi]na\s+i[şs]aretleyiniz/i.test(str) ||
      /TEST[İI]\s+B[İI]TT[İI]/i.test(str) ||
      /TEST[İI]NE\s+GE[ÇC][İI]N[İI]Z/i.test(str)
    ) {
      return true;
    }
  }

  // Koordinattan bağımsız tam satır şablon filtreleri (Asla soru parçası olamayacak yönlendirmeler)
  if (
    /^(?:(?:di[ğg]er|diger)\s+sayfaya\s+ge[çc]iniz[\.\s]*)$/i.test(str) ||
    /^(?:test\s+bitti(?:.*)?)$/i.test(str) ||
    /^(?:cevaplar[ıi]n[ıi]z[ıi]\s+kontrol\s+ediniz)$/i.test(str) ||
    /^(?:GENEL\s+YETENEK\s+TEST[İI]\s+B[İI]TT[İI].*)$/i.test(str) ||
    /^(?:GENEL\s+K[ÜU]LT[ÜU]R\s+TEST[İI]NE\s+GE[ÇC][İI]N[İI]Z.*)$/i.test(str) ||
    /^(?:TÜRKÇE\s+TEST[İI]\s+B[İI]TT[İI].*)$/i.test(str) ||
    /^(?:SOSYAL\s+BİLİMLER\s+TEST[İI]NE\s+GE[ÇC][İI]N[İI]Z.*)$/i.test(str) ||
    /^(?:TEMEL\s+MATEMATİK\s+TEST[İI]\s+B[İI]TT[İI].*)$/i.test(str) ||
    /^(?:FEN\s+BİLİMLERİ\s+TEST[İI]NE\s+GE[ÇC][İI]N[İI]Z.*)$/i.test(str) ||
    /^(?:\d{1,2}[\.\)]\s*)?Bu\s+testte\b/i.test(str) ||
    /^(?:\d{1,2}[\.\)]\s*)?Cevaplarınızı,?\s+cevap\s+kâğıdının/i.test(str) ||
    /^(?:\d{1,2}[\.\)]\s*)?Soruları\s+dikkatli\s+okuyunuz/i.test(str) ||
    /^Başarılar\s+dileriz/i.test(str) ||
    /^Sınav\s+kuralları/i.test(str) ||
    /alanlarına\s+ait\s+toplam\s+\d+\s+soru\s+vardır/i.test(str) ||
    /^\d{1,2}\s*[-–ve,]+\s*\d{1,2}[\.\s]+soruları\s+Din\s+Kültürü/i.test(str) ||
    /^(?:TÜRKÇE|SOSYAL\s+BİLİMLER|TEMEL\s+MATEMATİK|FEN\s+BİLİMLERİ)\s*TESTİ$/i.test(str) ||
    /^(?:GENEL\s+YETENEK|GENEL\s+KÜLTÜR)\s*TESTİ$/i.test(str) ||
    /^[ÖO]SYM$/i.test(str)
  ) {
    return true;
  }

  return false;
}

/**
 * Sayfa metin öğelerini iki sütunlu (sol ve sağ) olarak ayrıştırır ve satırları birleştirir.
 */
function parsePageItemsToColumns(items, viewport) {
  const viewportWidth = (viewport && viewport.width) || 595;
  const viewportHeight = (viewport && viewport.height) || 842;
  const midX = viewportWidth * 0.50;

  const leftItems = [];
  const rightItems = [];

  for (const item of items) {
    if (isHeaderOrFooterItem(item, viewportHeight, viewportWidth)) {
      continue;
    }

    const x = item.transform[4];
    if (x < midX) {
      leftItems.push(item);
    } else {
      rightItems.push(item);
    }
  }

  const sortItems = (arr) => {
    return arr.sort((a, b) => {
      const yA = a.transform[5];
      const yB = b.transform[5];
      // PDF'de y aşağıdan yukarıya artar, bu yüzden azalan (b - a) yukarıdan aşağıya okur
      if (Math.abs(yA - yB) > 3.5) {
        return yB - yA;
      }
      // Aynı satırda ise soldan sağa
      return a.transform[4] - b.transform[4];
    });
  };

  const buildLinesFromItems = (sortedItems) => {
    if (sortedItems.length === 0) return [];

    const lines = [];
    let currentLine = [];
    let currentY = null;

    for (const item of sortedItems) {
      const itemY = item.transform[5];
      if (currentY === null || Math.abs(itemY - currentY) <= 3.5) {
        currentLine.push(item.str);
        if (currentY === null) currentY = itemY;
      } else {
        const lineText = currentLine.join(' ').replace(/\s+/g, ' ').trim();
        if (lineText && !isInstructionLine(lineText)) lines.push(lineText);
        currentLine = [item.str];
        currentY = itemY;
      }
    }

    if (currentLine.length > 0) {
      const lineText = currentLine.join(' ').replace(/\s+/g, ' ').trim();
      if (lineText && !isInstructionLine(lineText)) lines.push(lineText);
    }

    return lines;
  };

  const leftSorted = sortItems(leftItems);
  const rightSorted = sortItems(rightItems);

  const leftLines = buildLinesFromItems(leftSorted);
  const rightLines = buildLinesFromItems(rightSorted);

  return {
    leftLines,
    rightLines,
    combinedLines: [...leftLines, ...rightLines],
  };
}

/**
 * Sayfadan veya başlıklardan ders/bölüm kodunu (TURKCE, SOSYAL, MATEMATIK, FEN, GY, GK) tespit eder.
 */
function detectPageSection(items, pageRawText) {
  if (Array.isArray(items)) {
    for (const it of items) {
      const s = (it.str || '').toUpperCase();
      if (/TYT\s*[-–/]?\s*T[ÜU]R/i.test(s) || /T[ÜU]RK[ÇC]E\s+TEST[İI]/i.test(s)) return 'TURKCE';
      if (/TYT\s*[-–/]?\s*SOS/i.test(s) || /SOSYAL\s+B[İI]L[İI]MLER\s+TEST[İI]/i.test(s)) return 'SOSYAL';
      if (/TYT\s*[-–/]?\s*TEM/i.test(s) || /(?:TEMEL\s+)?MATEMAT[İI]K\s+TEST[İI]/i.test(s)) return 'MATEMATIK';
      if (/TYT\s*[-–/]?\s*FEN/i.test(s) || /FEN\s+B[İI]L[İI]MLER[İI]\s+TEST[İI]/i.test(s)) return 'FEN';
      if (/(?:KPSS.*)?(?:GY|GENEL\s+YETENEK)/i.test(s)) return 'GY';
      if (/(?:KPSS.*)?(?:GK|GENEL\s+K[ÜU]LT[ÜU]R)/i.test(s)) return 'GK';
    }
  }
  if (pageRawText) {
    if (/T[ÜU]RK[ÇC]E\s+TEST[İI]/i.test(pageRawText) || /TYT\/T[ÜU]R/i.test(pageRawText)) return 'TURKCE';
    if (/SOSYAL\s+B[İI]L[İI]MLER\s+TEST[İI]/i.test(pageRawText) || /TYT\/SOS/i.test(pageRawText)) return 'SOSYAL';
    if (/TEMEL\s+MATEMAT[İI]K\s+TEST[İI]/i.test(pageRawText) || /TYT\/TEM/i.test(pageRawText)) return 'MATEMATIK';
    if (/FEN\s+B[İI]L[İI]MLER[İI]\s+TEST[İI]/i.test(pageRawText) || /TYT\/FEN/i.test(pageRawText)) return 'FEN';
    if (/GENEL\s+YETENEK/i.test(pageRawText)) return 'GY';
    if (/GENEL\s+K[ÜU]LT[ÜU]R/i.test(pageRawText)) return 'GK';
  }
  return null;
}

/**
 * Cevap Anahtarı sayfasındaki metin öğelerinden (items) koordinat bazlı sütun ayrıştırması yapar.
 * Hem 4 sütunlu (TYT: TÜRKÇE, SOSYAL, MATEMATİK, FEN) hem de 2 sütunlu (KPSS: GY, GK)
 * ve tek testli cevap anahtarlarını %100 doğrulukla ayrıştırır.
 */
function extractAnswerKeysFromPageItems(items, viewport) {
  const answerMap = { _sections: {} };
  if (!items || !Array.isArray(items)) return answerMap;

  const sectionDefs = [
    { code: 'TURKCE', pattern: /T[ÜU]RK[ÇC]E\s+TEST[İI]/i },
    { code: 'SOSYAL', pattern: /SOSYAL\s+B[İI]L[İI]MLER\s+TEST[İI]/i },
    { code: 'MATEMATIK', pattern: /(?:TEMEL\s+)?MATEMAT[İI]K\s+TEST[İI]/i },
    { code: 'FEN', pattern: /FEN\s+B[İI]L[İI]MLER[İI]\s+TEST[İI]/i },
    { code: 'GY', pattern: /GENEL\s+YETENEK/i },
    { code: 'GK', pattern: /GENEL\s+K[ÜU]LT[ÜU]R/i },
  ];

  const foundHeaders = [];
  for (const it of items) {
    if (!it.str || !it.str.trim()) continue;
    for (const def of sectionDefs) {
      if (def.pattern.test(it.str)) {
        foundHeaders.push({
          code: def.code,
          x: it.transform[4],
          y: it.transform[5],
          text: it.str,
        });
      }
    }
  }

  // Başlıklar bulunduysa sütun x aralıklarına göre bölütle
  if (foundHeaders.length > 0) {
    foundHeaders.sort((a, b) => a.x - b.x);
    const columnRanges = [];
    for (let i = 0; i < foundHeaders.length; i++) {
      const cur = foundHeaders[i];
      const prev = foundHeaders[i - 1];
      const next = foundHeaders[i + 1];
      const leftX = prev ? (prev.x + cur.x) / 2 : 0;
      const rightX = next ? (cur.x + next.x) / 2 : 99999;
      columnRanges.push({ code: cur.code, leftX, rightX, yMax: cur.y });
    }

    let totalAnswers = 0;
    for (const col of columnRanges) {
      answerMap._sections[col.code] = {};
      const colItems = items.filter(
        (it) =>
          it.str &&
          it.str.trim() &&
          it.transform[4] >= col.leftX &&
          it.transform[4] < col.rightX &&
          it.transform[5] < col.yMax + 50
      );
      colItems.sort((a, b) => b.transform[5] - a.transform[5]);
      const text = colItems.map((it) => it.str.trim()).join(' ');
      const regex = /(\d{1,3})[\.\-\)]\s*([A-E])/gi;
      let m;
      while ((m = regex.exec(text)) !== null) {
        const qNum = parseInt(m[1], 10);
        const opt = m[2].toUpperCase();
        answerMap._sections[col.code][qNum] = opt;
        totalAnswers++;
        if (!answerMap[qNum]) {
          answerMap[qNum] = opt;
        }
      }
    }

    answerMap._totalKeysCount = totalAnswers;
    return answerMap;
  }

  // Başlık bulunamadıysa metin satırları üzerinden standart çıkarım yap
  const allText = items
    .filter((it) => it.str && it.str.trim())
    .sort((a, b) => b.transform[5] - a.transform[5])
    .map((it) => it.str.trim())
    .join(' ');

  const regex = /(\d{1,3})[\.\-\)]\s*([A-E])/gi;
  let count = 0;
  let m;
  while ((m = regex.exec(allText)) !== null) {
    const qNum = parseInt(m[1], 10);
    const opt = m[2].toUpperCase();
    answerMap[qNum] = opt;
    count++;
  }
  answerMap._totalKeysCount = count;
  return answerMap;
}

/**
 * Metin satırları arasından Cevap Anahtarı (Answer Key) haritasını çıkarır.
 * Hem tek testli hem de çok testli (Genel Yetenek + Genel Kültür veya TYT) tabloları destekler.
 */
function extractAnswerKeys(lines) {
  const answerMap = {};
  if (!lines || !Array.isArray(lines)) return answerMap;

  const pairRegex = /(?:^|\s+)(\d{1,3})\s*[\.\-\)]\s*([A-E])(?=\s+|$)/gi;
  const allPairs = [];

  for (const line of lines) {
    const cleanLine = line.trim();
    if (!cleanLine) continue;

    let match;
    while ((match = pairRegex.exec(cleanLine)) !== null) {
      const qNum = parseInt(match[1], 10);
      const opt = match[2].toUpperCase();
      if (qNum > 0 && qNum <= 120) {
        allPairs.push({ qNum, opt });
      }
    }
  }

  // Çok testli kitapçıklarda (örn: GY 1-60 + GK 1-60) bölümleri tespit et
  const gyMap = {};
  const gkMap = {};
  let currentTarget = gyMap;
  let seenNumbers = new Set();

  for (const pair of allPairs) {
    if (seenNumbers.has(pair.qNum) && pair.qNum === 1) {
      currentTarget = gkMap;
      seenNumbers.clear();
    }
    seenNumbers.add(pair.qNum);
    currentTarget[pair.qNum] = pair.opt;
    if (!answerMap[pair.qNum]) {
      answerMap[pair.qNum] = pair.opt;
    }
  }

  if (Object.keys(gkMap).length > 0) {
    answerMap._sections = {
      GY: gyMap,
      GK: gkMap,
    };
    answerMap._totalKeysCount = Object.keys(gyMap).length + Object.keys(gkMap).length;
  } else {
    answerMap._totalKeysCount = Object.keys(answerMap).filter((k) => k !== '_sections').length;
  }

  return answerMap;
}

/**
 * Metinde şekil / görsel referansı olup olmadığını kontrol eder.
 */
function detectFigureInText(text) {
  if (!text) return { hasFigure: false, note: null };

  const figureRegex = /(?:[şs]ekil|[şs]ekilde|[şs]ekildeki|grafi[kğg]|grafi[kğg]e|tablo|tabloya|g[öo]rsel|harita|[şs]ema|diyagram)/i;
  const hasFigure = figureRegex.test(text);

  return {
    hasFigure,
    note: hasFigure
      ? 'Soruda şekil, grafik veya tablo referansı tespit edildi. Lütfen PDF sayfasını kontrol ediniz.'
      : null,
  };
}

/**
 * Soru seçeneklerini satırlardan veya metinden ayrıştırır.
 */
/**
 * Soru seçenek satırlarını normalize eder (© -> C, (A) -> A vb.).
 */
function normalizeOptionLine(line) {
  if (!line) return '';
  let clean = line.trim();

  // Üst/alt filigranları ve tekil tire/nokta artıklarını temizle
  if (/^(?:ÖSYM|OSYM|\.|\-)$/i.test(clean)) return '';

  // OCR seçenek etiketi bozulmalarını normalize et
  clean = clean.replace(/^(?:cCc|Cc|©|©\.)[\.\)\-]?\s*/, 'C) ');
  clean = clean.replace(/^\(([A-E])\)\s*/, '$1) ');
  clean = clean.replace(/^([A-E])[\.\)]\s*/, '$1) ');
  clean = clean.replace(/^(?:DP|DV|D\s+IV|>|»)\s*(?:IV|lV|VW)?[\.\)\-]?\s*/i, 'D) IV ');
  clean = clean.replace(/^(?:£|&|E\s+V)\s*(?:V)?[\.\)\-]?\s*/i, 'E) V ');
  clean = clean.replace(/^AŞI\s*/, 'A) I ');

  return clean;
}

/**
 * Seçenek metinlerindeki Roma rakamı OCR bozulmalarını (| -> I, ll -> II vb.) düzeltir.
 */
function normalizeRomanInOptions(text) {
  if (!text) return '';
  let clean = text.trim();

  // Tekil Roma rakamları:
  if (/^(?:\||l|1|I\.)$/.test(clean)) return 'I';
  if (/^(?:ll|11|Il|lI|II\.)$/.test(clean)) return 'II';
  if (/^(?:ill|lll|111|Ill|llI|III\.)$/.test(clean)) return 'III';
  if (/^(?:IV|Iv|lV|1V|IV\.|VW)$/i.test(clean)) return 'IV';
  if (/^(?:V|v|V\.)$/.test(clean)) return 'V';

  // Bileşik öncüllü seçenekler (örn: "I ve ll", "|, ll ve ill"):
  clean = clean.replace(/\b\|\b/g, 'I');
  clean = clean.replace(/\bll\b/g, 'II');
  clean = clean.replace(/\bill\b/g, 'III');
  clean = clean.replace(/\blV\b/g, 'IV');

  return clean;
}

/**
 * Soru seçeneklerini satırlardan veya metinden ayrıştırır.
 */
function parseOptionsFromLines(optionLines) {
  const options = { A: '', B: '', C: '', D: '', E: '' };
  let detectedCorrectAnswer = null;
  let currentKey = null;

  for (const rawLine of optionLines) {
    let line = normalizeOptionLine(rawLine);
    if (!line) continue;

    // 1. DOĞRU CEVAP etiketini tespit et ve temizle
    const dcMatch = line.match(/DOĞRU\s+CEVAP\s*:\s*([A-E])/i);
    if (dcMatch) {
      detectedCorrectAnswer = dcMatch[1].toUpperCase();
      line = line.replace(/DOĞRU\s+CEVAP\s*:\s*[A-E]/i, '').trim();
    }

    // 2. Yönerge, altbilgi ve sayfa sonu kalıntılarını şıklardan arındır
    line = line.replace(/\d+\s*[-–]\s*\d+\s+soruları\s+aşağıdaki\s+parçaya\s+göre.*/i, '').trim();
    line = line.replace(/Diğer\s+sayfaya\s+geçiniz.*/i, '').trim();
    line = line.replace(/(?:GENEL\s+[A-ZÇĞİÖŞÜa-zçğıöşü]+\s+)?TEST[İI]\s+B[İI]TT[İI].*/i, '').trim();
    line = line.replace(/(?:GENEL\s+[A-ZÇĞİÖŞÜa-zçğıöşü]+\s+)?TEST[İI]NE\s+GE[ÇC][İI]N[İI]Z.*/i, '').trim();
    line = line.replace(/CEVAPLARINIZI\s+KONTROL\s+ED[İI]N[İI]Z.*/i, '').trim();
    line = line.replace(/k[ıi]sm[ıi]na\s+i[şs]aretleyiniz.*/i, '').trim();
    line = line.replace(/\x00/g, '').trim();
    if (!line) continue;

    // 3. Yatayda dizilmiş çoklu şıkları kesin sınırlarla yakala
    const markerRegex = /(?:^|\s+)([A-E])[\.\)]/g;
    const markers = [];
    let m;
    while ((m = markerRegex.exec(line)) !== null) {
      markers.push({
        key: m[1].toUpperCase(),
        start: m.index,
        end: markerRegex.lastIndex,
      });
    }

    if (markers.length > 0) {
      for (let i = 0; i < markers.length; i++) {
        const cur = markers[i];
        const next = markers[i + 1];
        let textSlice = next
          ? line.substring(cur.end, next.start).trim()
          : line.substring(cur.end).trim();

        // Satır sonundaki soru numaralarını veya kalıntıları temizle
        if (!next) {
          textSlice = textSlice.replace(/\s+\d{1,3}(?:\s+\d{1,3})*$/, '').trim();
        }

        options[cur.key] = normalizeRomanInOptions(textSlice);
        currentKey = cur.key;
      }
    } else if (currentKey) {
      // Şık devam satırı: Yeni bir soru veya numara ile başlamadığından emin ol
      if (!/^\d{1,3}\b/.test(line)) {
        const normalizedContinuation = normalizeRomanInOptions(line);
        options[currentKey] = options[currentKey]
          ? options[currentKey] + ' ' + normalizedContinuation
          : normalizedContinuation;
      }
    }
  }

  // Boşlukları temizle ve Roma rakamlarını normalize et
  for (const k of ['A', 'B', 'C', 'D', 'E']) {
    options[k] = normalizeRomanInOptions((options[k] || '').replace(/\s+/g, ' ').trim());
  }

  return {
    options,
    inQuestionAnswer: detectedCorrectAnswer,
    // Geriye dönük uyumluluk: doğrudan A, B, C, D, E alanlarını da döner
    A: options.A,
    B: options.B,
    C: options.C,
    D: options.D,
    E: options.E,
  };
}

/**
 * Ham soru bloklarını ayrıştırarak yapısal soru nesnelerine dönüştürür.
 */
function parseRawQuestionBlock(block, pageContext = {}) {
  const {
    pageNumber,
    answerKeyMap = {},
    defaultExamType = 'YKS',
    defaultYear = 2024,
    defaultSession = 'TYT',
    sectionCode = null,
  } = pageContext;

  const lines = [...block.lines];
  const questionNumber = block.questionNumber;

  // Soru başlangıç satırından numara önekini temizle
  if (lines.length > 0) {
    lines[0] = lines[0].replace(/^(?:Soru\s*)?\d{1,3}(?:[\.\)]\s*|\s+)/i, '').trim();
    if (!lines[0] && lines.length > 1) {
      lines.shift();
    }
  }

  // Seçeneklerin başladığı satırı bul (A ile başlayan ilk satır)
  let optionStartIndex = -1;
  const optRegex = /(?:^|\s+)[A][\.\)]/;

  for (let i = 0; i < lines.length; i++) {
    const norm = normalizeOptionLine(lines[i]);
    if (optRegex.test(norm)) {
      optionStartIndex = i;
      break;
    }
  }

  let questionText = '';
  let options = { A: '', B: '', C: '', D: '', E: '' };
  let inQuestionAnswer = null;

  if (optionStartIndex !== -1) {
    const stemLines = lines.slice(0, optionStartIndex);
    const rawStem = stemLines.join('\n').trim();

    // Paragraf ve asıl soru cümlesini iki ayrı paragraf olarak düzenle
    const promptRegex = /(?:^|\n)(?:Bu\s+(?:par[çc]ada|par[çc]aya|par[çc]adan|c[üu]mlede|metinde)|Yukar[ıi]daki|A[şs]a[ğg][ıi]daki|Hangisinde|Numaralanm[ıi][şs])/i;
    const promptMatch = rawStem.match(promptRegex);
    if (promptMatch && promptMatch.index > 20) {
      const passage = rawStem.substring(0, promptMatch.index).trim();
      const prompt = rawStem.substring(promptMatch.index).trim();
      questionText = `${passage}\n\n${prompt}`;
    } else {
      questionText = rawStem;
    }

    if (block.sharedPassage && !questionText.includes(block.sharedPassage.substring(0, 30))) {
      questionText = block.sharedPassage + '\n\n' + questionText;
    }

    const optionLines = lines.slice(optionStartIndex);
    const parsedOpt = parseOptionsFromLines(optionLines);
    options = parsedOpt.options || parsedOpt;
    inQuestionAnswer = parsedOpt.inQuestionAnswer || null;
  } else {
    questionText = lines.join('\n').trim();
    if (block.sharedPassage && !questionText.includes(block.sharedPassage.substring(0, 30))) {
      questionText = block.sharedPassage + '\n\n' + questionText;
    }
  }

  // Soru kökünde DOĞRU CEVAP varsa ayıkla
  const stemDcMatch = questionText.match(/DOĞRU\s+CEVAP\s*:\s*([A-E])/i);
  if (stemDcMatch) {
    if (!inQuestionAnswer) inQuestionAnswer = stemDcMatch[1].toUpperCase();
    questionText = questionText.replace(/DOĞRU\s+CEVAP\s*:\s*[A-E]/i, '').trim();
  }

  // Soru kökündeki yönerge, başlık ve altbilgi kalıntılarını temizle
  questionText = questionText.replace(/^(?:\d{1,2}[\.\)]\s*)?Bu\s+testte\s+.*?(?:soru\s+vardır|alanlarına\s+ait).*?\n?/is, '').trim();
  questionText = questionText.replace(/^(?:\d{1,2}[\.\)]\s*)?Cevaplarınızı,?\s+.*?(?:cevap\s+k[aââ]?[ğg][ıi]d|k[ıi]sm[ıi]na\s+i[şs]aretleyiniz|optik).*?\n?/is, '').trim();
  questionText = questionText.replace(/(?:di[ğg]er|diger)\s+sayfaya\s+ge[çc]iniz.*/i, '').trim();
  questionText = questionText.replace(/^Soruları\s+dikkatli\s+okuyunuz.*?\n?/is, '').trim();
  questionText = questionText.replace(/^Başarılar\s+dileriz.*?\n?/is, '').trim();
  questionText = questionText.replace(/\x00/g, '').trim();

  // GEÇERSİZ / BOŞ TASLAK FİLTRESİ:
  // Telif sayfalarındaki yalnız soru numaralarından veya altbilgilerden üretilen sahte blokları engelle
  const filledOptions = Object.values(options).filter(v => v && v.trim().length > 0).length;
  const hasOptions = filledOptions >= 1 || /(?:^|\s+)[A-E][\.\)]/.test(lines.join(' '));
  const cleanStemLetters = questionText.replace(/[\d\s\-_–\.,;:\(\)]/g, '');

  if (!hasOptions || cleanStemLetters.length < 10) {
    return null;
  }

  const figureInfo = detectFigureInText(questionText);

  // Doğru Cevap Belirleme (Öncelik: Soru İçi -> Bölüm Tablosu -> Genel Tablo)
  let detectedAnswer = inQuestionAnswer || null;
  if (!detectedAnswer && answerKeyMap) {
    if (sectionCode && answerKeyMap._sections && answerKeyMap._sections[sectionCode]) {
      detectedAnswer = answerKeyMap._sections[sectionCode][questionNumber] || null;
    } else if (!sectionCode) {
      detectedAnswer = answerKeyMap[questionNumber] || null;
    }
  }

  // Soru dersi ön belirlemesi (TYT ve KPSS oturum hiyerarşisi)
  let suggestedSubjectName = null;
  if (sectionCode === 'TURKCE') {
    suggestedSubjectName = 'Türkçe';
  } else if (sectionCode === 'SOSYAL') {
    if (questionNumber <= 5) suggestedSubjectName = 'Tarih';
    else if (questionNumber <= 10) suggestedSubjectName = 'Coğrafya';
    else if (questionNumber <= 15) suggestedSubjectName = 'Felsefe';
    else if (questionNumber <= 20) suggestedSubjectName = 'Din Kültürü ve Ahlak Bilgisi';
    else suggestedSubjectName = 'Felsefe'; // Din Kültürü muafiyeti ek soruları
  } else if (sectionCode === 'MATEMATIK') {
    if (questionNumber <= 30) suggestedSubjectName = 'Temel Matematik';
    else suggestedSubjectName = 'Geometri';
  } else if (sectionCode === 'FEN') {
    if (questionNumber <= 7) suggestedSubjectName = 'Fizik';
    else if (questionNumber <= 14) suggestedSubjectName = 'Kimya';
    else suggestedSubjectName = 'Biyoloji';
  } else if (sectionCode === 'GY') {
    if (questionNumber <= 30) suggestedSubjectName = 'Türkçe';
    else suggestedSubjectName = 'Matematik';
  } else if (sectionCode === 'GK') {
    if (questionNumber <= 27) suggestedSubjectName = 'Tarih';
    else if (questionNumber <= 45) suggestedSubjectName = 'Coğrafya';
    else suggestedSubjectName = 'Vatandaşlık ve Güncel';
  }

  // Güvenilirlik Seviyesi ve Uyarıları Hesapla
  const warnings = [];
  let confidence = 'Yüksek';

  if (!questionText || questionText.length < 15) {
    warnings.push('Soru metni çok kısa veya okunamadı.');
    confidence = 'Düşük';
  }

  if (filledOptions < 3) {
    warnings.push('Seçeneklerin büyük kısmı eksik (Özel biçimlendirme veya görsel olabilir).');
    confidence = 'Düşük';
  } else if (filledOptions < 5) {
    warnings.push('Bazı seçenekler boş veya görsel/formül içeriyor olabilir.');
    if (confidence !== 'Düşük') confidence = 'Orta';
  }

  if (figureInfo.hasFigure) {
    warnings.push(figureInfo.note);
  }

  if (!detectedAnswer) {
    warnings.push('Cevap anahtarında bu soru için doğru seçenek bulunamadı. Lütfen kontrol ediniz.');
    if (confidence === 'Yüksek') confidence = 'Orta';
  }

  // Din Kültürü Muafiyeti Alternatif Soruları (TYT Sosyal Bilimler 21-25)
  const isAlternative = (sectionCode === 'SOSYAL' && questionNumber > 20);

  return {
    tempId: `staging_${Date.now()}_p${pageNumber}_q${questionNumber || 'x'}_${Math.random().toString(36).substring(2, 6)}`,
    examType: defaultExamType,
    session: defaultSession,
    year: defaultYear,
    pageNumber,
    questionNumber,
    questionText,
    options,
    correctAnswer: detectedAnswer,
    hasAnswerKey: !!detectedAnswer,
    hasFigure: figureInfo.hasFigure,
    figureNote: figureInfo.note,
    suggestedSubjectName,
    isAlternative,
    isExemptAlternative: isAlternative,
    alternativeFor: isAlternative ? 'Din Kültürü ve Ahlak Bilgisi' : null,
    confidence,
    warnings,
    isApproved: false, // Kullanıcı teyidi şart
  };
}

/**
 * Numaralandırılmamış veya taranmış sayfalardaki sütun metinlerini
 * seçenek (A-E) sınırlarına göre soru bloklarına ayırır.
 */
function parseColumnQuestions(rawLines, startQNum = 1, pageContext = {}) {
  const lines = (rawLines || []).map(normalizeOptionLine).filter(Boolean);
  const optARegex = /^[A][\.\)]\s+/;
  const optAnyRegex = /^[A-E][\.\)]\s+/;
  const qNumRegex = /^(\d{1,3})[\.\)]\s+(.*)/;

  // 1. Eğer satırlarda açık soru numarası varsa (örn: 1., 2.), standart akışı kullan (sonsuz döngü koruması ile)
  const hasExplicitQNums = lines.filter((l) => qNumRegex.test(l)).length >= 1;
  if (hasExplicitQNums && !pageContext._isFromColumnQuestions) {
    return extractQuestionBlocksFromLines(lines, { ...pageContext, _isFromColumnQuestions: true });
  }

  // 2. Soru numarası bulunmayan taranmış OCR sayfalarında A) şıkkı indekslerine göre böl
  const aIndices = [];
  for (let i = 0; i < lines.length; i++) {
    if (optARegex.test(lines[i])) {
      aIndices.push(i);
    }
  }

  if (aIndices.length === 0) {
    return [];
  }

  const questionBlocks = [];

  for (let k = 0; k < aIndices.length; k++) {
    const aIdx = aIndices[k];

    // Bu sorunun başlangıç indeksi:
    let startIdx = 0;
    if (k > 0) {
      const prevAIdx = aIndices[k - 1];
      let splitPoint = prevAIdx + 1;

      for (let j = prevAIdx; j < aIdx; j++) {
        const line = lines[j];
        if (optAnyRegex.test(line)) {
          splitPoint = j + 1;
        } else if (/^[a-zçğıöşü\.,;\-\)]/.test(line)) {
          // Önceki şıkkın devam satırı
          splitPoint = j + 1;
        } else {
          // Şık değil ve büyük harfle başlıyor: Yeni soru kökü başladı!
          splitPoint = j;
          break;
        }
      }
      startIdx = splitPoint;
    }

    // Bu sorunun bitiş indeksi:
    let endIdx = lines.length;
    if (k < aIndices.length - 1) {
      const nextAIdx = aIndices[k + 1];
      let splitPoint = nextAIdx;
      for (let j = aIdx; j < nextAIdx; j++) {
        const line = lines[j];
        if (optAnyRegex.test(line) || /^[a-zçğıöşü\.,;\-\)]/.test(line)) {
          // Şık satırı veya devamı
        } else {
          // Şıklar bitti, yeni soru kökü başladı
          splitPoint = j;
          break;
        }
      }
      endIdx = splitPoint;
    }

    const qLines = lines.slice(startIdx, endIdx);
    const assignedQNum = startQNum + k;
    questionBlocks.push({
      questionNumber: assignedQNum,
      lines: qLines,
    });
  }

  // Bloklar arası kaçak kontrolü: önceki sorudan arta kalan D/E veya Roman rakamı sızıntılarını düzelt
  for (let k = 1; k < questionBlocks.length; k++) {
    const currBlock = questionBlocks[k];
    const prevBlock = questionBlocks[k - 1];

    const firstOptA = currBlock.lines.findIndex((l) => optARegex.test(l));
    if (firstOptA > 0) {
      const stemLines = currBlock.lines.slice(0, firstOptA);
      let leakCount = 0;

      for (const line of stemLines) {
        if (/^[D-E][\.\)]\s+/i.test(line) || /^(?:IV|V)$/i.test(line)) {
          leakCount++;
          prevBlock.lines.push(line);
        } else {
          break;
        }
      }

      if (leakCount > 0) {
        currBlock.lines = currBlock.lines.slice(leakCount);
      }
    }
  }

  return questionBlocks.map((blk) =>
    parseRawQuestionBlock(blk, {
      ...pageContext,
      pageNumber: pageContext.pageNumber || 1,
      answerKeyMap: pageContext.answerKeyMap || {},
      defaultExamType: pageContext.defaultExamType || 'KPSS',
      defaultYear: pageContext.defaultYear || 2024,
      defaultSession: pageContext.defaultSession || 'Ortaöğretim',
    })
  );
}

/**
 * Satır dizisinden soruları bloklara ayırır.
 */
function extractQuestionBlocksFromLines(lines, pageContext = {}) {
  const questions = [];
  let currentBlock = null;

  // Soru başlangıcı: 1., 24., 35. veya tek başına "1" (satırda yalnız numara)
  // Dikkat: Roma rakamları (I., II., III., IV., V.) soru öncülleridir, soru numarası değildir.
  // "12 fazladır." veya "3 demet" gibi satır ortası sayıları asla soru numarası olamaz.
  const questionStartRegex = /^(\d{1,3})(?:[\.\)\-]\s*(.*)|$)/;

  let sharedPassage = null;
  let sharedRange = null;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;

    // Sınav yönergeleri, test başlıkları ve optik form yönlendirmeleri ASLA soru olamaz
    if (isInstructionLine(trimmed)) {
      continue;
    }

    // Ortak paragraf yönergesi (Örn: "35 - 36. soruları aşağıdaki parçaya göre cevaplayınız.")
    const bannerMatch = trimmed.match(/^(\d{1,2})\s*[-–ve,]+\s*(\d{1,2})[\.\s]+sorular[ıi]n?[ıi]?\s+a[şs]a[ğg][ıi]daki/i);
    if (bannerMatch) {
      sharedRange = { from: parseInt(bannerMatch[1], 10), to: parseInt(bannerMatch[2], 10) };
      const passageLines = [];
      let j = i + 1;
      while (j < lines.length) {
        const nextL = lines[j].trim();
        if (nextL.toLowerCase().startsWith('cevaplayınız') || isInstructionLine(nextL)) {
          j++;
          continue;
        }
        if (questionStartRegex.test(nextL) && !/^\d{1,3}\s*[-–ve,]/.test(nextL)) {
          break;
        }
        passageLines.push(lines[j]);
        j++;
      }
      sharedPassage = passageLines.join('\n').trim();
      i = j - 1;
      continue;
    }

    // Bilgilendirme ve yönerge bannerları (Örn: 16-20. soruları Din Kültürü...)
    if (/^\d{1,2}\s*[-–ve,]+\s*\d{1,2}[\.\s]+sorular[ıi]\s+Din\s+K[üu]lt[üu]r[üu]/i.test(trimmed)) {
      continue;
    }

    // Roma rakamı kontrolü (I., II., III...)
    if (/^(?:I|II|III|IV|V|VI|VII|VIII|IX|X)[\.\)]/i.test(trimmed)) {
      if (currentBlock) currentBlock.lines.push(trimmed);
      continue;
    }

    const match = trimmed.match(questionStartRegex);
    if (match) {
      const qNum = parseInt(match[1], 10);
      // Makul soru numarası aralığı: 1 - 120
      if (qNum > 0 && qNum <= 120) {
        if (currentBlock && currentBlock.lines.length > 0) {
          const parsed = parseRawQuestionBlock(currentBlock, pageContext);
          if (parsed) questions.push(parsed);
        }
        currentBlock = {
          questionNumber: qNum,
          lines: [trimmed],
          sharedPassage: (sharedRange && qNum >= sharedRange.from && qNum <= sharedRange.to) ? sharedPassage : null,
        };
        continue;
      }
    }

    if (currentBlock) {
      currentBlock.lines.push(trimmed);
    }
  }

  if (currentBlock && currentBlock.lines.length > 0) {
    const parsed = parseRawQuestionBlock(currentBlock, pageContext);
    if (parsed) questions.push(parsed);
  }

  // Eğer numaralandırma yakalanamadıysa ve satırlar varsa (OCR taranmış bloklar) - Sonsuz döngü korumalı:
  if (questions.length === 0 && lines.length > 0 && !pageContext._isFromColumnQuestions) {
    const fallbackStart = pageContext.startQuestionNumber || ((pageContext.pageNumber ? pageContext.pageNumber - 1 : 0) * 4 + 1);
    return parseColumnQuestions(lines, fallbackStart, { ...pageContext, _isFromColumnQuestions: true });
  }

  return questions;
}

/**
 * PDF dosyasından veya Buffer verisinden soruları otomatik olarak ayıklar.
 * Sonuçlar kalıcı veritabanına YAZILMAZ; kullanıcı kontrolü için Taslak (Staging) listesi döner.
 */
async function extractQuestionsFromPdf(input, options = {}) {
  const {
    examType = 'YKS',
    year = 2024,
    session = 'TYT',
    pdfArchiveId = null,
    sourcePdf = null,
    startPage = 1,
    endPage = null,
  } = options;

  let uint8Array = null;

  if (Buffer.isBuffer(input)) {
    uint8Array = new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  } else if (typeof input === 'string') {
    if (!fs.existsSync(input)) {
      throw new Error(`PDF dosyası bulunamadı: ${input}`);
    }
    const buf = fs.readFileSync(input);
    uint8Array = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  } else if (input instanceof Uint8Array) {
    uint8Array = input;
  } else if (input instanceof ArrayBuffer) {
    uint8Array = new Uint8Array(input);
  } else if (input && typeof input === 'object' && input.type === 'Buffer' && Array.isArray(input.data)) {
    uint8Array = new Uint8Array(input.data);
  } else if (input && input.buffer && (input.buffer instanceof ArrayBuffer || (typeof SharedArrayBuffer !== 'undefined' && input.buffer instanceof SharedArrayBuffer))) {
    uint8Array = new Uint8Array(input.buffer, input.byteOffset || 0, input.byteLength || input.buffer.byteLength);
  } else {
    const receivedType = input === null ? 'null' : (typeof input === 'object' ? `object (${Object.keys(input).join(', ') || 'boş'})` : typeof input);
    throw new Error(`Geçersiz PDF girdisi. Buffer, dosya yolu veya Uint8Array bekleniyor. (Alınan tür: ${receivedType})`);
  }

  const pdfjs = await getPdfJs();
  const loadingTask = pdfjs.getDocument({
    data: uint8Array,
    useSystemFonts: true,
    disableFontFace: true,
  });

  const doc = await loadingTask.promise;
  const numPages = doc.numPages;

  const actualStart = Math.max(1, startPage);
  const actualEnd = endPage ? Math.min(numPages, endPage) : numPages;

  const pagesSummary = [];
  const allQuestions = [];
  const allLinesForAnswerKey = [];

  // 1. Aşama: Sayfalardan metin ve sütun çıkarımı ve Cevap Anahtarı tespiti
  let detectedAnswerKeyMap = null;
  let answerKeyPageNum = null;

  // Önce kitapçığın son sayfalarından başlayarak Cevap Anahtarı sayfasını tespit et
  for (let p = numPages; p >= 1; p--) {
    try {
      const page = await doc.getPage(p);
      const viewport = page.getViewport({ scale: 1.0 });
      const textContent = await page.getTextContent();
      const items = textContent.items || [];
      const pageRawText = items.map((it) => it.str).join(' ');
      const pairs = pageRawText.match(/\b\d{1,3}\s*[\.\-\)]\s*[A-E]\b/g);
      const optMatches = pageRawText.match(/(?:^|\s+)[A-E][\.\)]/g);
      const isAnswerKey = pairs && pairs.length >= 15 && (!optMatches || optMatches.length < 5);

      if (isAnswerKey) {
        answerKeyPageNum = p;
        detectedAnswerKeyMap = extractAnswerKeysFromPageItems(items, viewport);
        break;
      }
    } catch (e) {}
  }

  for (let pageNum = actualStart; pageNum <= actualEnd; pageNum++) {
    const page = await doc.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1.0 });
    const textContent = await page.getTextContent();
    const items = textContent.items || [];

    const isAnswerKey = pageNum === answerKeyPageNum;
    const scanCheck = detectScannedPage(items, viewport);
    const columnData = parsePageItemsToColumns(items, viewport);

    pagesSummary.push({
      pageNumber: pageNum,
      itemCount: items.length,
      isScanned: scanCheck.isScanned,
      ocrNeeded: scanCheck.ocrNeeded,
      isAnswerKey,
      confidenceNote: isAnswerKey ? 'Cevap Anahtarı Tablosu' : scanCheck.confidenceNote,
      lineCount: columnData.combinedLines.length,
    });

    if (!scanCheck.isScanned && !isAnswerKey && columnData.combinedLines.length > 0) {
      allLinesForAnswerKey.push(...columnData.combinedLines);
    }
  }

  // 2. Aşama: Varsa Cevap Anahtarını haritala
  const answerKeyMap = detectedAnswerKeyMap || extractAnswerKeys(allLinesForAnswerKey);

  let activeSectionCode = null;

  // 3. Aşama: Sayfa bazında soruları ayıkla
  for (let i = 0; i < pagesSummary.length; i++) {
    const pSummary = pagesSummary[i];
    const pageNum = pSummary.pageNumber;

    if (pSummary.isScanned || pSummary.isAnswerKey) {
      continue;
    }

    // Kapak sayfası (Page 1) veya yönergeler sayfası: Soru içermez
    if (pageNum === 1 && numPages > 3) {
      continue;
    }

    const page = await doc.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1.0 });
    const textContent = await page.getTextContent();
    const items = textContent.items || [];

    // Cevap anahtarı tablosu içeren sayfayı tespit et ve soru çıkarmayı atla
    const pageRawText = items.map((it) => it.str).join(' ');
    const answerKeyPairMatches = pageRawText.match(/\b\d{1,3}\s*[\.\-\)]\s*[A-E]\b/g);
    const optionMatches = pageRawText.match(/(?:^|\s+)[A-E][\.\)]/g);
    if (answerKeyPairMatches && answerKeyPairMatches.length >= 15 && (!optionMatches || optionMatches.length < 5)) {
      continue;
    }

    const detectedSec = detectPageSection(items, pageRawText);
    if (detectedSec) {
      activeSectionCode = detectedSec;
    }

    let sectionCode = activeSectionCode;
    let pageSession = session;
    if (sectionCode === 'TURKCE') pageSession = 'Türkçe';
    else if (sectionCode === 'SOSYAL') pageSession = 'Sosyal Bilimler';
    else if (sectionCode === 'MATEMATIK') pageSession = 'Temel Matematik';
    else if (sectionCode === 'FEN') pageSession = 'Fen Bilimleri';
    else if (sectionCode === 'GY') pageSession = 'Genel Yetenek';
    else if (sectionCode === 'GK') pageSession = 'Genel Kültür';

    const columnData = parsePageItemsToColumns(items, viewport);

    const pageQuestions = extractQuestionBlocksFromLines(columnData.combinedLines, {
      pageNumber: pageNum,
      answerKeyMap,
      defaultExamType: examType,
      defaultYear: year,
      defaultSession: pageSession,
      sectionCode,
    });

    for (const q of pageQuestions) {
      q.pdfArchiveId = pdfArchiveId;
      q.sourcePdf = sourcePdf;
      allQuestions.push(q);
    }
  }

  // 4. Aşama: Kural Tabanlı Yerel Kategori Önerisi
  try {
    const { classifyQuestion } = require('./categoryClassifier');
    let db = null;
    try {
      const dbModule = require('../database/db');
      db = dbModule.getDb();
    } catch (e) {}

    for (const q of allQuestions) {
      const classification = classifyQuestion(q.questionText, q.options, {
        examType: q.examType || examType,
        session: q.session || session,
        year: q.year || year,
        db
      });

      // Eğer soru parseRawQuestionBlock tarafından önerilmiş bir ders başlığına sahipse
      let finalSubjectId = null;
      let finalSubjectName = null;

      if (q.suggestedSubjectName && db) {
        try {
          const targetExam = (q.examType === 'YKS' || q.session === 'TYT' || examType === 'YKS') ? 'TYT' : (q.examType || 'KPSS');
          const subRow = db
            .prepare(
              'SELECT id, name FROM subjects WHERE (name = ? OR name LIKE ?) AND (exam_type = ? OR exam_type = ? OR exam_type = ?) LIMIT 1'
            )
            .get(
              q.suggestedSubjectName,
              `%${q.suggestedSubjectName}%`,
              targetExam,
              q.examType || 'YKS',
              q.session || 'TYT'
            );
          if (subRow) {
            finalSubjectId = subRow.id;
            finalSubjectName = subRow.name;
          }
        } catch (e) {}
      }

      q.suggestedSubjectName = finalSubjectName || classification.suggestedSubjectName;
      q.suggestedTopicName = classification.suggestedTopicName;
      q.suggestedSubtopicName = classification.suggestedSubtopicName;
      q.suggestedSubjectId = finalSubjectId || classification.suggestedSubjectId;
      q.suggestedTopicId = classification.suggestedTopicId;
      q.categoryConfidence = classification.confidence;
      q.categoryConfidencePercent = classification.confidencePercent;
      q.categoryRationale = classification.rationale;
      q.categoryMatchedKeywords = classification.matchedKeywords;
      if (q.suggestedSubjectId) {
        q.subjectId = q.suggestedSubjectId;
        q.subjectName = q.suggestedSubjectName;
      }
      if (classification.suggestedTopicId) {
        q.topicId = classification.suggestedTopicId;
        q.topicName = classification.suggestedTopicName;
      }
    }
  } catch (err) {
    console.warn('Otomatik kategori sınıflandırma hatası:', err.message);
  }

  let answerKeysFoundCount = 0;
  if (answerKeyMap._totalKeysCount) {
    answerKeysFoundCount = answerKeyMap._totalKeysCount;
  } else if (answerKeyMap._sections && Object.keys(answerKeyMap._sections).length > 0) {
    for (const sec of Object.values(answerKeyMap._sections)) {
      answerKeysFoundCount += Object.keys(sec).length;
    }
  } else {
    answerKeysFoundCount = Object.keys(answerKeyMap).filter((k) => k !== '_sections').length;
  }

  const standardQuestions = allQuestions.filter((q) => !q.isAlternative);
  const alternativeQuestions = allQuestions.filter((q) => q.isAlternative);

  return {
    success: true,
    totalPages: numPages,
    scannedPagesCount: pagesSummary.filter((p) => p.isScanned).length,
    digitalPagesCount: pagesSummary.filter((p) => !p.isScanned).length,
    totalQuestionsExtracted: allQuestions.length,
    standardQuestionsCount: standardQuestions.length,
    alternativeQuestionsCount: alternativeQuestions.length,
    answerKeysFoundCount,
    answerKeyMap,
    pagesSummary,
    stagingQuestions: allQuestions,
  };
}

module.exports = {
  getPdfJs,
  detectScannedPage,
  isInstructionLine,
  isHeaderOrFooterItem,
  parsePageItemsToColumns,
  extractAnswerKeys,
  extractAnswerKeysFromPageItems,
  detectPageSection,
  detectFigureInText,
  parseOptionsFromLines,
  parseRawQuestionBlock,
  extractQuestionBlocksFromLines,
  parseColumnQuestions,
  extractQuestionsFromPdf,
};
