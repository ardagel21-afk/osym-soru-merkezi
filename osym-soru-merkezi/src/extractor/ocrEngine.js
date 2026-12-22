/**
 * ÖSYM Soru Merkezi - Çevrimdışı Türkçe OCR Motoru (Tesseract.js)
 * 
 * Özellikler:
 * 1. %100 Yerel / Çevrimdışı çalışma (resources/tessdata/tur.traineddata)
 * 2. Türkçe karakter desteği (ç, ğ, ı, İ, ö, ş, ü)
 * 3. İki sütunlu sayfa mimarisi (Sol sütun ve Sağ sütun bağımsız OCR)
 * 4. Satır bazında soru numarası, soru metni ve A-E şıklarını ayrıştırma
 * 5. Cevap anahtarı ile otomatik eşleştirme
 * 6. Şekil / grafik / görsel referansı tespiti
 * 7. Gerçekçi güvenilirlik seviyesi ve operatör denetim uyarıları
 */

const path = require('path');
const fs = require('fs');
const { createWorker } = require('tesseract.js');
const {
  isHeaderOrFooterItem,
  isInstructionLine,
  detectFigureInText,
  parseRawQuestionBlock,
  extractQuestionBlocksFromLines,
  parseColumnQuestions,
} = require('./pdfExtractor');

let globalWorker = null;
let isInitializing = false;
let isCancelled = false;

/**
 * Tessdata klasörünün disk üzerindeki mutlak yolunu belirler.
 * Geliştirme ortamı ve paketlenmiş Electron (.exe) dağıtımıyla tam uyumludur.
 */
function resolveTessdataPath() {
  // 1. Electron paketlenmiş ortam (resources/tessdata)
  if (process.resourcesPath) {
    const pkgPath = path.join(process.resourcesPath, 'tessdata');
    if (fs.existsSync(pkgPath)) return pkgPath;
  }

  // 2. Proje kökü resources/tessdata
  const projectRootPath = path.join(__dirname, '..', '..', 'resources', 'tessdata');
  if (fs.existsSync(projectRootPath)) return projectRootPath;

  // 3. Çalışma dizini altındaki resources/tessdata
  const cwdPath = path.join(process.cwd(), 'resources', 'tessdata');
  if (fs.existsSync(cwdPath)) return cwdPath;

  return projectRootPath;
}

/**
 * OCR dil modelinin diskte mevcut olup olmadığını doğrular.
 */
function checkOcrLanguageAvailable(lang = 'tur') {
  const tessdataPath = resolveTessdataPath();
  const gzFile = path.join(tessdataPath, `${lang}.traineddata.gz`);
  const rawFile = path.join(tessdataPath, `${lang}.traineddata`);
  const exists = fs.existsSync(gzFile) || fs.existsSync(rawFile);
  return {
    isAvailable: exists,
    tessdataPath,
    filePath: fs.existsSync(rawFile) ? rawFile : (fs.existsSync(gzFile) ? gzFile : null),
  };
}

/**
 * Tekil, yeniden kullanılabilir Tesseract OCR Worker başlatır.
 */
async function getOcrWorker(lang = 'tur') {
  if (globalWorker) return globalWorker;
  if (isInitializing) {
    while (isInitializing) {
      await new Promise((r) => setTimeout(r, 100));
    }
    if (globalWorker) return globalWorker;
  }

  isInitializing = true;
  try {
    const langCheck = checkOcrLanguageAvailable(lang);
    if (!langCheck.isAvailable) {
      throw new Error(`Çevrimdışı OCR dil verisi (${lang}.traineddata) bulunamadı. Konum: ${langCheck.tessdataPath}`);
    }

    const workerOptions = {
      langPath: langCheck.tessdataPath,
      cachePath: langCheck.tessdataPath,
      errorHandler: (err) => {
        console.warn('Tesseract worker hatası yakalandı:', err && err.message ? err.message : err);
      },
    };

    const worker = await createWorker(lang, 1, workerOptions);

    if (worker && worker.worker && typeof worker.worker.on === 'function') {
      worker.worker.on('error', (err) => {
        console.error('Tesseract alt işlem (thread) hatası:', err && err.message ? err.message : err);
        terminateOcrWorker().catch(() => {});
      });
    }

    // Sayfa bölütleme modu: Tek tip metin bloğu (PSM 6: Assume a single uniform block of text)
    await worker.setParameters({
      tessedit_pageseg_mode: '6',
      preserve_interword_spaces: '1',
    });

    globalWorker = worker;
    return globalWorker;
  } finally {
    isInitializing = false;
  }
}

/**
 * OCR Worker'ı güvenle sonlandırır.
 */
async function terminateOcrWorker() {
  if (globalWorker) {
    try {
      await globalWorker.terminate();
    } catch (e) {
      // Hata yok sayılır
    }
    globalWorker = null;
  }
}

/**
 * OCR işlemini iptal bayrağını ayarlar.
 */
function setOcrCancelled(cancelled = true) {
  isCancelled = !!cancelled;
}

function getOcrCancelled() {
  return isCancelled;
}

/**
 * Ham OCR metin çıktısını satırlara böler ve üstbilgi/altbilgileri temizler.
 */
function cleanOcrTextToLines(rawText) {
  if (!rawText || typeof rawText !== 'string') return [];

  const rawLines = rawText.split(/\r?\n/);
  const cleanedLines = [];

  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    // Kapsamlı sınav yönergesi, başlık ve altbilgi kontrolü
    if (isInstructionLine && isInstructionLine(trimmed)) {
      continue;
    }

    // Üstbilgi ve altbilgi kalıplarını ele
    if (
      /\d{4}\s*[-–/]?\s*(?:TYT|AYT|YDT|KPSS|MSÜ|MSU|DGS|ALES)/i.test(trimmed) ||
      /TEMEL\s+SORU\s+K[İI]TAP[ÇC][Iİ]?[KĞG]?[Iİ]?/i.test(trimmed) ||
      /(?:GENEL\s+YETENEK|GENEL\s+K[ÜU]LT[ÜU]R|T[ÜU]RK[ÇC]E|MATEMAT[İI]K|FEN\s+B[İI]L[İI]MLER[İI]|SOSYAL\s+B[İI]L[İI]MLER)\s*TEST[İI]?/i.test(trimmed) ||
      /(?:di[ğg]er|diger)\s+sayfaya\s+ge[çc]iniz/i.test(trimmed) ||
      /^\d{1,3}$/.test(trimmed) || // yalnız sayfa numarası
      /test\s+bitti/i.test(trimmed) ||
      /cevaplar[ıi]n[ıi]z[ıi]\s+kontrol\s+ediniz/i.test(trimmed) ||
      /TEST[İI]\s+B[İI]TT[İI]/i.test(trimmed) ||
      /TEST[İI]NE\s+GE[ÇC][İI]N[İI]Z/i.test(trimmed) ||
      /k[ıi]sm[ıi]na\s+i[şs]aretleyiniz/i.test(trimmed) ||
      /^(?:\d{1,2}[\.\)]\s*)?Bu\s+testte\b/i.test(trimmed) ||
      /^(?:\d{1,2}[\.\)]\s*)?Cevaplar/i.test(trimmed) ||
      /^(?:\d{1,2}[\.\)]\s*)?Soruları\s+dikkatli\s+okuyunuz/i.test(trimmed) ||
      /^Başarılar\s+dileriz/i.test(trimmed) ||
      /^Sınav\s+kuralları/i.test(trimmed) ||
      /alanlarına\s+ait\s+toplam\s+\d+\s+soru\s+vardır/i.test(trimmed) ||
      /^\d{1,2}\s*[-–ve,]+\s*\d{1,2}[\.\s]+soruları\s+Din\s+Kültürü/i.test(trimmed) ||
      /^ÖSYM$/i.test(trimmed) ||
      /^OSYM$/i.test(trimmed)
    ) {
      continue;
    }

    cleanedLines.push(trimmed);
  }

  return cleanedLines;
}

/**
 * Bir sütun görseli üzerinde OCR çalıştırır ve temizlenmiş metin satırları döner.
 */
async function recognizeColumnBuffer(imageBuffer, lang = 'tur') {
  if (!imageBuffer) return { rawText: '', lines: [], confidence: 0 };

  try {
    const worker = await getOcrWorker(lang);
    const result = await worker.recognize(imageBuffer);

    const rawText = (result && result.data && result.data.text) || '';
    const confidence = (result && result.data && result.data.confidence) || 0;
    const lines = cleanOcrTextToLines(rawText);

    return {
      rawText,
      lines,
      confidence,
    };
  } catch (err) {
    console.error('recognizeColumnBuffer hatası:', err.message);
    // Hata durumunda worker'ı sıfırla
    await terminateOcrWorker();
    return {
      rawText: '',
      lines: [],
      confidence: 0,
      error: err.message,
    };
  }
}

/**
 * İki sütunlu taranmış bir sayfanın sol ve sağ görsel verilerini işler,
 * soruları ayrıştırır ve yapısal soru nesneleri döner.
 */
async function processScannedPageColumns(payload = {}) {
  try {
    const {
      leftImageBuffer,
      rightImageBuffer,
      pageNumber = 1,
      startQuestionNumber = 1,
      answerKeyMap = {},
      examType = 'KPSS',
      year = 2024,
      session = 'Lisans/Önlisans/Ortaöğretim',
      pdfArchiveId = null,
      sourcePdf = null,
    } = payload;

    if (isCancelled) {
      return { cancelled: true, questions: [] };
    }

    let currentQNum = Number(startQuestionNumber) || 1;

    // Cevap anahtarı tablosu kontrolü: Cevap anahtarı satırları asla soru taslağı olamaz
    const isAnswerKeyTable = (rawText, lines) => {
      if (!rawText) return false;
      const pairs = rawText.match(/\b\d{1,3}\s*[\.\-\)]\s*[A-E]\b/gi) || [];
      const optLines = (lines || []).filter((l) => /^[A-E][\.\)]\s+/i.test(l));
      if (pairs.length >= 8 && optLines.length < 2) return true;
      if (/CEVAP\s+ANAHTARI/i.test(rawText) && pairs.length >= 4) return true;
      return false;
    };

    // 1. Sol Sütunu Tanı ve Ayrıştır
    let leftLines = [];
    let leftConf = 0;
    let leftQuestions = [];
    let leftRawCharCount = 0;
    if (leftImageBuffer) {
      const leftRes = await recognizeColumnBuffer(leftImageBuffer, 'tur');
      leftLines = leftRes.lines;
      leftConf = leftRes.confidence;
      leftRawCharCount = (leftRes.rawText || '').length;

      if (!isAnswerKeyTable(leftRes.rawText, leftLines)) {
        leftQuestions = parseColumnQuestions(leftLines, currentQNum, {
          pageNumber,
          answerKeyMap,
          defaultExamType: examType,
          defaultYear: year,
          defaultSession: session,
        });
        currentQNum += leftQuestions.length;
      }
    }

    if (isCancelled) {
      return { cancelled: true, questions: [] };
    }

    // 2. Sağ Sütunu Tanı ve Ayrıştır
    let rightLines = [];
    let rightConf = 0;
    let rightQuestions = [];
    let rightRawCharCount = 0;
    if (rightImageBuffer) {
      const rightRes = await recognizeColumnBuffer(rightImageBuffer, 'tur');
      rightLines = rightRes.lines;
      rightConf = rightRes.confidence;
      rightRawCharCount = (rightRes.rawText || '').length;

      if (!isAnswerKeyTable(rightRes.rawText, rightLines)) {
        rightQuestions = parseColumnQuestions(rightLines, currentQNum, {
          pageNumber,
          answerKeyMap,
          defaultExamType: examType,
          defaultYear: year,
          defaultSession: session,
        });
        currentQNum += rightQuestions.length;
      }
    }

    // 3. İki sütundan çıkarılan soruları sıralı birleştir
    const rawQuestions = [...leftQuestions, ...rightQuestions];

    // 4. OCR Niteliklerini ve Operatör Uyarılarını Ekle
    const avgConf = Math.round((leftConf + rightConf) / (leftImageBuffer && rightImageBuffer ? 2 : 1));

    let db = null;
    let classifyFn = null;
    try {
      const { classifyQuestion } = require('./categoryClassifier');
      classifyFn = classifyQuestion;
      const dbModule = require('../database/db');
      db = dbModule.getDb();
    } catch (e) {}

    const questions = rawQuestions.map((q) => {
      q.isOcrDerived = true;
      q.ocrConfidenceScore = avgConf;
      q.pdfArchiveId = pdfArchiveId;
      q.sourcePdf = sourcePdf;

      // Soru yapısının yapısal tutarlılığını da değerlendir:
      const filledOptions = Object.values(q.options || {}).filter((v) => v && v.trim().length > 0).length;
      const cleanStemLetters = (q.questionText || '').replace(/[\d\s\-_–\.,;:\(\)]/g, '');

      q.warnings = q.warnings || [];

      // Taranmış OCR sorularında güven seviyesi hem Tesseract skoruna hem de yapısal eksiksizliğe bağlıdır
      if (avgConf < 65 || q.confidence === 'Düşük' || filledOptions < 3 || cleanStemLetters.length < 15) {
        q.confidence = 'Düşük';
        if (filledOptions < 3) q.warnings.push('Seçeneklerin büyük kısmı eksik (OCR okunamadı veya özel şık).');
        if (cleanStemLetters.length < 15) q.warnings.push('Soru kökü çok kısa veya okunamadı.');
      } else if (filledOptions < 5 || avgConf < 80 || !q.hasAnswerKey) {
        q.confidence = 'Orta (OCR)';
        if (filledOptions < 5) q.warnings.push('Bazı seçenekler boş kalmış olabilir.');
        if (!q.hasAnswerKey) q.warnings.push('Cevap anahtarı eşleşmedi.');
      } else {
        q.confidence = 'Yüksek (OCR)';
      }

      q.warnings.unshift('Bu soru taranmış sayfadan çevrimdışı OCR ile çıkarılmıştır. Lütfen soru kökünü ve şıkları kontrol ediniz.');

      if (classifyFn) {
        try {
          const classification = classifyFn(q.questionText, q.options, {
            examType: q.examType || examType,
            session: q.session || session,
            year: q.year || year,
            db,
          });
          q.suggestedSubjectName = classification.suggestedSubjectName;
          q.suggestedTopicName = classification.suggestedTopicName;
          q.suggestedSubtopicName = classification.suggestedSubtopicName;
          q.suggestedSubjectId = classification.suggestedSubjectId;
          q.suggestedTopicId = classification.suggestedTopicId;
          q.categoryConfidence = classification.confidence;
          q.categoryConfidencePercent = classification.confidencePercent;
          q.categoryRationale = classification.rationale;
          q.categoryMatchedKeywords = classification.matchedKeywords;
          if (classification.suggestedSubjectId) {
            q.subjectId = classification.suggestedSubjectId;
            q.subjectName = classification.suggestedSubjectName;
          }
          if (classification.suggestedTopicId) {
            q.topicId = classification.suggestedTopicId;
            q.topicName = classification.suggestedTopicName;
          }
        } catch (err) {
          console.warn('OCR soru kategori öneri hatası:', err.message);
        }
      }

      return q;
    });

    return {
      cancelled: false,
      pageNumber,
      leftLineCount: leftLines.length,
      rightLineCount: rightLines.length,
      leftRawCharCount,
      rightRawCharCount,
      leftQuestionsCount: leftQuestions.length,
      rightQuestionsCount: rightQuestions.length,
      totalQuestions: questions.length,
      averageConfidence: avgConf,
      nextQuestionNumber: currentQNum,
      questions,
    };
  } catch (err) {
    console.error('processScannedPageColumns hatası:', err.message);
    return {
      cancelled: false,
      error: err.message,
      pageNumber: payload.pageNumber || 1,
      leftLineCount: 0,
      rightLineCount: 0,
      leftRawCharCount: 0,
      rightRawCharCount: 0,
      leftQuestionsCount: 0,
      rightQuestionsCount: 0,
      totalQuestions: 0,
      averageConfidence: 0,
      nextQuestionNumber: Number(payload.startQuestionNumber) || 1,
      questions: [],
    };
  }
}

module.exports = {
  resolveTessdataPath,
  checkOcrLanguageAvailable,
  getOcrWorker,
  terminateOcrWorker,
  setOcrCancelled,
  getOcrCancelled,
  cleanOcrTextToLines,
  recognizeColumnBuffer,
  processScannedPageColumns,
};
