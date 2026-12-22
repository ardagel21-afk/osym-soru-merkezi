const fs = require('fs');
const path = require('path');
const assert = require('assert');
const {
  initDatabase,
  getDb,
  closeDatabase,
  getHealthCheck,
  getStats,
  getFilterOptions,
  getQuestions,
  getQuestionById,
  getMistakes,
  dismissMistake,
  getFavorites,
  toggleFavorite,
  getDetailedStats,
  recordAttempt,
  addPdfToArchive,
  getPdfArchives,
  getPdfArchiveById,
  deletePdfArchive,
  openPdfSafely,
  getPdfBuffer,
  checkDuplicateQuestion,
  createSubject,
  updateSubject,
  deleteSubject,
  createTopic,
  updateTopic,
  deleteTopic,
  getSubjects,
  getTopics,
  getSubtopics,
  saveExtractedQuestion,
  saveBatchExtractedQuestions,
  updateQuestion,
  deleteQuestion,
  ALLOWED_EXAM_TYPES,
  resolveStorageRoot,
  resolveDatabasePath,
  resolvePdfStorageDir,
  resolveImagesStorageDir,
  resolveBackupsStorageDir,
  resolveTempStorageDir,
  getStorageStats,
  estimateContentStorage,
  compareContentEstimation,
  invalidateFilterCache,
  invalidateStorageStatsCache,
  createBackup,
  listBackups,
  restoreBackup,
  saveCroppedImage,
  getImageDataUrl,
  attachImageToQuestion,
  removeImageFromQuestion,
  sanitizeImagePath,
} = require('../src/database/db');
const {
  detectScannedPage,
  isHeaderOrFooterItem,
  parsePageItemsToColumns,
  extractAnswerKeys,
  detectFigureInText,
  parseOptionsFromLines,
  parseRawQuestionBlock,
  extractQuestionBlocksFromLines,
  extractQuestionsFromPdf,
} = require('../src/extractor/pdfExtractor');
const {
  checkOcrLanguageAvailable,
  cleanOcrTextToLines,
  processScannedPageColumns,
  resolveTessdataPath,
} = require('../src/extractor/ocrEngine');

async function runTests() {
  console.log('--- BAŞLANGIÇ: Phase 6 (Soru Aktarım, Doğrulama ve Sistem Testleri) ---');
  const tempDbPath = path.join(__dirname, 'test_osym_phase6.db');
  const tempPdfStorageDir = path.join(__dirname, 'temp_pdf_storage_phase6');
  const tempBackupsDir = path.join(__dirname, 'temp_backups_phase14');
  const tempImagesDir = path.join(__dirname, 'temp_images_phase15');
  const samplePdfPath1 = path.join(__dirname, 'sample1.pdf');
  const samplePdfPath2 = path.join(__dirname, 'sample2.pdf');

  // Varsa önceki test kalıntılarını temizle
  if (fs.existsSync(tempDbPath)) {
    try { fs.unlinkSync(tempDbPath); } catch (e) {}
  }
  if (fs.existsSync(tempPdfStorageDir)) {
    try { fs.rmSync(tempPdfStorageDir, { recursive: true, force: true }); } catch (e) {}
  }
  if (fs.existsSync(tempBackupsDir)) {
    try { fs.rmSync(tempBackupsDir, { recursive: true, force: true }); } catch (e) {}
  }
  if (fs.existsSync(tempImagesDir)) {
    try { fs.rmSync(tempImagesDir, { recursive: true, force: true }); } catch (e) {}
  }
  fs.mkdirSync(tempPdfStorageDir, { recursive: true });
  fs.mkdirSync(tempBackupsDir, { recursive: true });
  fs.mkdirSync(tempImagesDir, { recursive: true });

  // Test için iki ayrı geçerli minimal PDF dosyası oluştur
  const validMinimalPdf1 = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/MediaBox[0 0 612 792]/Parent 2 0 R/Resources<<>>/Contents 4 0 R>>endobj\n4 0 obj<</Length 0>>stream\nendstream\nendobj\nxref\n0 5\n0000000000 65535 f \n0000000009 00000 n \n0000000052 00000 n \n0000000109 00000 n \n0000000201 00000 n \ntrailer<</Size 5/Root 1 0 R>>\nstartxref\n248\n%%EOF';
  const validMinimalPdf2 = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/MediaBox[0 0 612 792]/Parent 2 0 R/Resources<<>>/Contents 4 0 R>>endobj\n4 0 obj<</Length 0>>stream\nendstream\nendobj\nxref\n0 5\n0000000000 65535 f \n0000000009 00000 n \n0000000052 00000 n \n0000000109 00000 n \n0000000201 00000 n \ntrailer<</Size 5/Root 1 0 R>>\nstartxref\n248\n%SAMPLE2_UNIQUE_HASH\n%%EOF';
  fs.writeFileSync(samplePdfPath1, validMinimalPdf1);
  fs.writeFileSync(samplePdfPath2, validMinimalPdf2);

  let passed = 0;
  let total = 0;

  function it(name, fn) {
    total++;
    try {
      fn();
      console.log(`[PASS] Test ${total}: ${name}`);
      passed++;
    } catch (err) {
      console.error(`[FAIL] Test ${total}: ${name}`);
      console.error(`       Hata: ${err.message}`);
      throw err;
    }
  }

  async function itAsync(name, fn) {
    total++;
    try {
      await fn();
      console.log(`[PASS] Test ${total}: ${name}`);
      passed++;
    } catch (err) {
      console.error(`[FAIL] Test ${total}: ${name}`);
      console.error(`       Hata: ${err.message}`);
      throw err;
    }
  }

  try {
    // 1. Şema sürümü (v5) ve tablo/indeks varlıkları
    it('Veritabani basariyla olusturulmali ve sema v5 uygulanmali', () => {
      const db = initDatabase(tempDbPath);
      assert.ok(db, 'DB instance olusmadi');
      const health = getHealthCheck();
      assert.strictEqual(health.ok, true);
      assert.strictEqual(health.schemaVersion, 5, 'Şema sürümü v5 olmalı');

      const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(t => t.name);
      assert.ok(tables.includes('pdf_archives'), 'pdf_archives tablosu eksik');

      const qCols = db.prepare("PRAGMA table_info('questions')").all().map(c => c.name);
      assert.ok(qCols.includes('pdf_archive_id'), 'questions tablosunda pdf_archive_id sütunu eksik');
      assert.ok(qCols.includes('image_path'), 'questions tablosunda image_path sütunu eksik');

      const indexes = db.prepare("SELECT name FROM sqlite_master WHERE type='index'").all().map(i => i.name);
      assert.ok(indexes.includes('idx_subjects_exam_order'), 'idx_subjects_exam_order indeksi eksik');
      assert.ok(indexes.includes('idx_exams_type_session'), 'idx_exams_type_session indeksi eksik');
      assert.ok(indexes.includes('idx_questions_filter'), 'idx_questions_filter indeksi eksik');
      assert.ok(indexes.includes('idx_questions_image_path'), 'idx_questions_image_path indeksi eksik');
    });

    // 2. Boş arşiv durumu
    it('Bos veritabaninda PDF arsivi bos liste donmeli', () => {
      const archives = getPdfArchives();
      assert.deepStrictEqual(archives, []);
    });

    // 3. PDF Arşiv Kaydının Oluşturulması ve SHA-256 Hesabı
    let archive1Id, archive1Hash;
    it('Gecerli bir PDF dosyasi arşive eklenebilmeli ve SHA-256 ozeti cikarilmali', () => {
      const res = addPdfToArchive(
        {
          sourceFilePath: samplePdfPath1,
          examType: 'YKS',
          title: '2024 YKS TYT Soru Kitapçığı',
          session: 'TYT',
          year: 2024,
          sourceNotes: 'ÖSYM resmi web sitesi yayını',
        },
        tempPdfStorageDir
      );

      assert.strictEqual(res.success, true);
      assert.ok(res.archiveId > 0);
      assert.ok(res.fileHash && res.fileHash.length === 64, 'Geçerli SHA-256 özeti oluşturulmalı');
      assert.ok(fs.existsSync(res.storedFilePath), 'Fiziksel PDF hedef klasöre kopyalanmış olmalı');

      archive1Id = res.archiveId;
      archive1Hash = res.fileHash;

      // Arşiv listesinden doğrula
      const archives = getPdfArchives();
      assert.strictEqual(archives.length, 1);
      assert.strictEqual(archives[0].id, archive1Id);
      assert.strictEqual(archives[0].file_hash, archive1Hash);
      assert.strictEqual(archives[0].exam_type, 'YKS');
      assert.strictEqual(archives[0].year, 2024);
    });

    // 4. Mükerrer (Duplicate) PDF Tespiti
    it('Ayni PDF dosyasi tekrar eklenmeye calisildiginda guvenle engellenmeli', () => {
      assert.throws(() => {
        addPdfToArchive(
          {
            sourceFilePath: samplePdfPath1, // Aynı dosya
            examType: 'YKS',
            title: 'Farklı başlık verilse dahi aynı içerik',
            year: 2024,
          },
          tempPdfStorageDir
        );
      }, /zaten ar[sş]ivde kay[iı]tl[iı]d[iı]r/i);

      // Veritabanında mükerrer kayıt oluşmadığı doğrulanmalı
      const archives = getPdfArchives();
      assert.strictEqual(archives.length, 1);
    });

    // 5. Eksik veya Geçersiz Dosya Seçimi Koruması
    it('Gecersiz veya eksik dosya secimleri guvenle reddedilmeli', () => {
      // Olmayan dosya
      assert.throws(() => {
        addPdfToArchive({ sourceFilePath: 'C:\\olmayan_dosya.pdf', examType: 'YKS', year: 2024 }, tempPdfStorageDir);
      }, /bulunamad[iı]/i);

      // PDF olmayan uzantı
      const dummyTxt = path.join(__dirname, 'test.txt');
      fs.writeFileSync(dummyTxt, 'Metin dosyası');
      try {
        assert.throws(() => {
          addPdfToArchive({ sourceFilePath: dummyTxt, examType: 'YKS', year: 2024 }, tempPdfStorageDir);
        }, /yaln[iı]zca \.pdf/i);
      } finally {
        if (fs.existsSync(dummyTxt)) fs.unlinkSync(dummyTxt);
      }

      // Geçersiz sınav türü
      assert.throws(() => {
        addPdfToArchive({ sourceFilePath: samplePdfPath2, examType: 'GECERSIZ', year: 2024 }, tempPdfStorageDir);
      }, /ge[cç]ersiz.*s[iı]nav/i);

      // Geçersiz yıl
      assert.throws(() => {
        addPdfToArchive({ sourceFilePath: samplePdfPath2, examType: 'YKS', year: 1985 }, tempPdfStorageDir);
      }, /s[iı]nav y[iı]l[iı]/i);
    });

    // 6. İkinci PDF'in Başarıyla Eklenmesi
    let archive2Id;
    it('Farkli bir PDF dosyasi sorunsuz arşive eklenebilmeli', () => {
      const res = addPdfToArchive(
        {
          sourceFilePath: samplePdfPath2,
          examType: 'KPSS',
          title: '2023 KPSS Lisans Genel Yetenek Kitapçığı',
          session: 'Genel Yetenek',
          year: 2023,
          sourceNotes: 'KPSS arşiv belgesi',
        },
        tempPdfStorageDir
      );

      assert.strictEqual(res.success, true);
      archive2Id = res.archiveId;

      const archives = getPdfArchives();
      assert.strictEqual(archives.length, 2);
    });

    // 7. Dosya Bilgileri ile Veritabanı Kayıtlarının Bütünlüğü
    it('Veritabanindaki dosya boyutu ve yolu fiziksel dosya ile tam eslesmeli', () => {
      const record = getPdfArchiveById(archive1Id);
      assert.ok(record);
      assert.ok(fs.existsSync(record.stored_file_path));

      const fileStats = fs.statSync(record.stored_file_path);
      assert.strictEqual(record.file_size, fileStats.size);
    });

    // 8. PDF Güvenli Açma Yolu Doğrulaması
    it('Arsivdeki PDF yolu guvenli acma kontrolunden gecmeli', async () => {
      const openRes = await openPdfSafely(archive1Id);
      assert.strictEqual(openRes.success, true);
    });

    // 9. Arşiv Kaydı Silme (Fiziksel Dosya Temizliği Dahil)
    it('Arsivden kayit silindiginde hem veritabani hem fiziksel kopya temizlenmeli', () => {
      const record = getPdfArchiveById(archive2Id);
      const filePath = record.stored_file_path;
      assert.ok(fs.existsSync(filePath));

      const delRes = deletePdfArchive(archive2Id, tempPdfStorageDir);
      assert.strictEqual(delRes.success, true);

      assert.strictEqual(getPdfArchiveById(archive2Id), undefined);
      assert.strictEqual(fs.existsSync(filePath), false, 'Fiziksel dosya silinmemiş!');

      const archives = getPdfArchives();
      assert.strictEqual(archives.length, 1);
    });

    // 10. Yanlışlarım, Favorilerim ve İstatistiklerin Korunması (Bütünlük Testi)
    it('Onceki asamalarin tum modulleri (yanlislar, favoriler, istatistikler) sorunsuz calismali', () => {
      const db = initDatabase(tempDbPath);

      // Sınav, ders, konu, soru ve deneme ekle
      const sub = db.prepare("INSERT INTO subjects (exam_type, name) VALUES ('TYT', 'Turkce')").run().lastInsertRowid;
      const top = db.prepare("INSERT INTO topics (subject_id, name) VALUES (?, 'Paragraf')").run(sub).lastInsertRowid;
      const q = db.prepare(`
        INSERT INTO questions (
          exam_type, subject_id, topic_id, pdf_archive_id,
          question_text, options_json, correct_answer
        ) VALUES (
          'TYT', ?, ?, ?,
          'Test sorusu', '{"A":"A","B":"B"}', 'A'
        )
      `).run(sub, top, archive1Id).lastInsertRowid;

      // Yanlış cevapla
      recordAttempt({ questionId: q, selectedOption: 'B', timeSpentSeconds: 15 });
      assert.strictEqual(getMistakes().length, 1);

      // Doğru cevapla -> yanlışlardan çıkmalı
      recordAttempt({ questionId: q, selectedOption: 'A', timeSpentSeconds: 20 });
      assert.strictEqual(getMistakes().length, 0);

      // Favorile
      toggleFavorite(q, 'Not');
      assert.strictEqual(getFavorites().length, 1);

      // İstatistik
      const stats = getDetailedStats();
      assert.strictEqual(stats.summary.totalAttempts, 2);
      assert.strictEqual(stats.summary.correctAttempts, 1);
      assert.strictEqual(stats.summary.incorrectAttempts, 1);
    });

    // 11. getPdfBuffer: Geçersiz veya olmayan arşiv kaydı koruması
    it('getPdfBuffer: Gecersiz ID durumunda guvenle hata firlatmali', () => {
      assert.throws(() => {
        getPdfBuffer(-1);
      }, /ge[cç]ersiz.*kimli/i);

      assert.throws(() => {
        getPdfBuffer(99999);
      }, /bulunamad[iı]/i);
    });

    // 12. getPdfBuffer: Başarılı ikili (buffer) yükleme ve meta eşleşmesi
    it('getPdfBuffer: Gecerli arsiv kaydinin ikili buffer verisini ve meta bilgilerini eksiksiz donmeli', () => {
      const bufRes = getPdfBuffer(archive1Id);
      assert.strictEqual(bufRes.success, true);
      assert.strictEqual(bufRes.archiveId, archive1Id);
      assert.ok(Buffer.isBuffer(bufRes.buffer));
      assert.strictEqual(bufRes.buffer.length, fs.statSync(samplePdfPath1).size);
      assert.strictEqual(bufRes.examType, 'YKS');
      assert.strictEqual(bufRes.year, 2024);
    });

    // 13. checkDuplicateQuestion: Kayıtlı olmayan soru kontrolü
    it('checkDuplicateQuestion: Kayitli olmayan soru icin duplicate false donmeli', () => {
      const checkRes = checkDuplicateQuestion({
        pdfArchiveId: archive1Id,
        pageNumber: 1,
        questionNumber: 99,
      });
      assert.strictEqual(checkRes.isDuplicate, false);
      assert.strictEqual(checkRes.existingQuestion, null);
    });

    // 14. Dinamik Ders ve Konu Oluşturma
    let mathSubjectId, algebraTopicId;
    it('Dinamik Ders ve Konu olusturulabilmeli, tekrar eklemede var olan kaydi getirmeli', () => {
      const s1 = createSubject({ examType: 'YKS', name: 'Matematik' });
      assert.strictEqual(s1.success, true);
      assert.ok(s1.subjectId > 0);
      mathSubjectId = s1.subjectId;

      // Aynı dersi tekrar ekle -> isExisting: true dönmeli
      const s2 = createSubject({ examType: 'YKS', name: 'Matematik' });
      assert.strictEqual(s2.subjectId, mathSubjectId);
      assert.strictEqual(s2.isExisting, true);

      // Konu ekle
      const t1 = createTopic({ subjectId: mathSubjectId, name: 'Temel Kavramlar' });
      assert.strictEqual(t1.success, true);
      assert.ok(t1.topicId > 0);
      algebraTopicId = t1.topicId;

      // Aynı konuyu tekrar ekle
      const t2 = createTopic({ subjectId: mathSubjectId, name: 'Temel Kavramlar' });
      assert.strictEqual(t2.topicId, algebraTopicId);
      assert.strictEqual(t2.isExisting, true);
    });

    // 15. saveExtractedQuestion: Zorunlu alan doğrulamaları
    it('saveExtractedQuestion: Zorunlu alanlar eksik veya hataliysa reddetmeli', () => {
      // Eksik soru metni
      assert.throws(() => {
        saveExtractedQuestion({
          examType: 'YKS',
          subjectId: mathSubjectId,
          questionText: '   ',
          options: { A: '1', B: '2', C: '3', D: '4', E: '5' },
          correctAnswer: 'A',
        });
      }, /soru metni/i);

      // Eksik şıklar (D eksik)
      assert.throws(() => {
        saveExtractedQuestion({
          examType: 'YKS',
          subjectId: mathSubjectId,
          questionText: 'Örnek soru metni?',
          options: { A: '1', B: '2', C: '3', D: '', E: '5' },
          correctAnswer: 'A',
        });
      }, /se[cç]enekleri zorunludur/i);

      // Geçersiz doğru cevap
      assert.throws(() => {
        saveExtractedQuestion({
          examType: 'YKS',
          subjectId: mathSubjectId,
          questionText: 'Örnek soru metni?',
          options: { A: '1', B: '2', C: '3', D: '4', E: '5' },
          correctAnswer: 'Z',
        });
      }, /do[gğ]ru cevap/i);

      // Doğru cevap boş olan bir şıkka işaretlenmiş
      assert.throws(() => {
        saveExtractedQuestion({
          examType: 'YKS',
          subjectId: mathSubjectId,
          questionText: 'Örnek soru metni?',
          options: { A: '1', B: '2', C: '3', D: '4', E: '' },
          correctAnswer: 'E',
        });
      }, /bo[sş] olamaz/i);
    });

    // 16. Soru Aktarımı ve Başarılı Veritabanı Kaydı
    let savedQuestionId;
    it('saveExtractedQuestion: Gecerli soru basariyla kaydedilmeli', () => {
      const qRes = saveExtractedQuestion({
        examType: 'YKS',
        subjectId: mathSubjectId,
        topicId: algebraTopicId,
        pdfArchiveId: archive1Id,
        pageNumber: 2,
        questionNumber: 5,
        questionText: 'İki basamaklı en küçük asal sayı kaçtır?',
        options: {
          A: '10',
          B: '11',
          C: '13',
          D: '17',
          E: '19',
        },
        correctAnswer: 'B',
        solutionText: "İki basamaklı en küçük asal sayı 11'dir.",
      });

      assert.strictEqual(qRes.success, true);
      assert.ok(qRes.questionId > 0);
      savedQuestionId = qRes.questionId;

      // getQuestionById ile doğrula
      const savedQ = getQuestionById(savedQuestionId);
      assert.ok(savedQ);
      assert.strictEqual(savedQ.question_number, 5);
      assert.strictEqual(savedQ.page_number, 2);
      assert.strictEqual(savedQ.pdf_archive_id, archive1Id);
      assert.strictEqual(savedQ.correct_answer, 'B');
      assert.strictEqual(savedQ.options.B, '11');
      assert.strictEqual(savedQ.solution_text, "İki basamaklı en küçük asal sayı 11'dir.");
    });

    // 17. Mükerrer Soru Kontrolü (Duplicate Detection)
    it('checkDuplicateQuestion: Onceden eklenen soru icin mukerrer uyarisi vermeli', () => {
      const dupCheck = checkDuplicateQuestion({
        pdfArchiveId: archive1Id,
        pageNumber: 2,
        questionNumber: 5,
      });

      assert.strictEqual(dupCheck.isDuplicate, true);
      assert.ok(dupCheck.existingQuestion);
      assert.strictEqual(dupCheck.existingQuestion.id, savedQuestionId);
      assert.strictEqual(dupCheck.existingQuestion.questionNumber, 5);
    });

    // 18. Kategori Uyuşmazlığı Koruması (Trigger & Doğrulama)
    it('Kategori uyumsuzlugunda (ornek: KPSS sinavi TYT dersi ile) kayit engellenmeli', () => {
      assert.throws(() => {
        saveExtractedQuestion({
          examType: 'KPSS',
          subjectId: mathSubjectId, // YKS Matematik
          questionText: 'Bu kategori uyumsuz bir sorudur.',
          options: { A: '1', B: '2', C: '3', D: '4', E: '5' },
          correctAnswer: 'A',
        });
      }, /uyuşmuyor|uyusmuyor/i);
    });

    // 19. Yeni Aktarılan Sorunun Çözülebilmesi ve İstatistik Bütünlüğü
    it('Aktarilan yeni soru cozulebilmeli ve attempts kaydi olusturmali', () => {
      // Yanlış cevapla
      const att1 = recordAttempt({
        questionId: savedQuestionId,
        selectedOption: 'A',
        timeSpentSeconds: 12,
      });
      assert.strictEqual(att1.isCorrect, false);

      // Yanlışlarımda görünmeli
      const mistakes = getMistakes();
      const hasMistake = mistakes.some((m) => m.id === savedQuestionId);
      assert.strictEqual(hasMistake, true);

      // Doğru cevapla -> Yanlışlarımdan çıkmalı
      const att2 = recordAttempt({
        questionId: savedQuestionId,
        selectedOption: 'B',
        timeSpentSeconds: 15,
      });
      assert.strictEqual(att2.isCorrect, true);

      const mistakesAfter = getMistakes();
      const stillHasMistake = mistakesAfter.some((m) => m.id === savedQuestionId);
      assert.strictEqual(stillHasMistake, false);
    });

    it('Depolama mimarisi: resolveStorageRoot ve klasor yollari dogrulanmali', () => {
      const root = resolveStorageRoot();
      assert.ok(root, 'resolveStorageRoot bir deger dondurmelidir');
      assert.ok(typeof root === 'string', 'root bir string olmalidir');

      const dbPath = resolveDatabasePath();
      assert.ok(dbPath.includes('database'), 'Veritabani yolu database klasorunu icermelidir');
      assert.ok(dbPath.endsWith('.db'), 'Veritabani uzantisi .db olmalidir');

      const pdfDir = resolvePdfStorageDir();
      assert.ok(pdfDir.includes('pdf-archive'), 'PDF klasoru pdf-archive adini icermelidir');
      assert.ok(fs.existsSync(pdfDir), 'PDF klasoru diskte var olmalidir');

      const imagesDir = resolveImagesStorageDir();
      assert.ok(imagesDir.includes('images'), 'Gorsel klasoru images adini icermelidir');
      assert.ok(fs.existsSync(imagesDir), 'Gorsel klasoru diskte var olmalidir');
    });

    it('Depolama mimarisi: getStorageStats gercek metrikleri dondurmeli', () => {
      const stats = getStorageStats({ forceRefresh: true });
      assert.ok(stats.storageRoot, 'storageRoot tanimli olmalidir');
      assert.ok(stats.database && typeof stats.database.sizeBytes === 'number', 'Veritabani boyutu sayi olmalidir');
      assert.ok(stats.pdfArchive && typeof stats.pdfArchive.sizeBytes === 'number', 'PDF arsiv boyutu sayi olmalidir');
      assert.ok(stats.images && typeof stats.images.sizeBytes === 'number', 'Gorsel arsiv boyutu sayi olmalidir');
      assert.ok(stats.backups && typeof stats.backups.sizeBytes === 'number', 'Yedek boyutu sayi olmalidir');
      assert.ok(stats.temp && typeof stats.temp.sizeBytes === 'number', 'Gecici dosya boyutu sayi olmalidir');
      assert.ok(typeof stats.totalDataBytes === 'number', 'Toplam veri boyutu sayi olmalidir');
      assert.ok(stats.drive, 'drive nesnesi dondurulmelidir');
      if (stats.drive.available) {
        assert.ok(stats.drive.totalBytes > 0, 'Surucu toplam boyutu 0 dan buyuk olmalidir');
        assert.ok(stats.drive.freeBytes >= 0, 'Surucu bos boyutu pozitif olmalidir');
      }
    });

    it('Depolama mimarisi: backups ve temp klasorleri olusturulabilmeli', () => {
      const backupsDir = resolveBackupsStorageDir();
      assert.ok(backupsDir.includes('backups'), 'backups klasoru yolu dogru olmali');
      assert.ok(fs.existsSync(backupsDir), 'backups klasoru fiziksel olarak var olmali');

      const tempDir = resolveTempStorageDir();
      assert.ok(tempDir.includes('temp'), 'temp klasoru yolu dogru olmali');
      assert.ok(fs.existsSync(tempDir), 'temp klasoru fiziksel olarak var olmali');
    });

    it('Akilli Depolama Tahmini: estimateContentStorage gercek boyut ve aralik hesaplamali', () => {
      const est = estimateContentStorage({ filePaths: [samplePdfPath1, samplePdfPath2] });
      assert.ok(est, 'Tahmin nesnesi dondurulmelidir');
      assert.strictEqual(est.totalSelectedFiles, 2, '2 dosya secilmis olmali');
      assert.ok(est.plannedPdfBytes > 0, 'Planlanan PDF boyutu 0 dan buyuk olmali');
      assert.ok(est.estimatedQuestions.min > 0, 'Tahmini soru alt siniri pozitif olmali');
      assert.ok(est.estimatedQuestions.max >= est.estimatedQuestions.min, 'Ust sinir alt sinirdan buyuk veya esit olmali');
      assert.ok(est.totalExtraBytes.min > 0, 'Toplam tahmini ek alan hesaplanmali');
      assert.ok(est.confidenceLevel, 'Guvenilirlik seviyesi belirtilmeli');
      assert.ok(est.uncertaintyMargin, 'Belirsizlik payi belirtilmeli');
      assert.ok(est.methodology, 'Hesaplama metodolojisi aciklanmali');
    });

    it('Akilli Depolama Tahmini: Mukerrer PDF eklendiginde ek alan 0 olmali', () => {
      // samplePdfPath1 arşive eklenmişti (Test 3'te ve hala kayitli)
      // Simdi samplePdfPath1 icin tahmin istendiginde duplicateCount 1 olmali
      const estDup = estimateContentStorage({ filePaths: [samplePdfPath1] });
      assert.strictEqual(estDup.duplicateCount, 1, 'Mukerrer dosya tespit edilmeli');
      assert.strictEqual(estDup.newPdfCount, 0, 'Yeni PDF sayisi 0 olmali');
      assert.strictEqual(estDup.plannedPdfBytes, 0, 'Mukerrer dosya icin eklenecek PDF boyutu 0 olmali');
      assert.strictEqual(estDup.totalExtraBytes.min, 0, 'Mukerrer dosya icin ek alan 0 olmali');
    });

    it('Akilli Depolama Tahmini: compareContentEstimation karsilastirma sonucu dondurmeli', () => {
      const cmp = compareContentEstimation();
      assert.ok(cmp, 'Karsilastirma nesnesi dondurulmeli');
      assert.strictEqual(cmp.hasEstimation, true, 'Onceki tahmin ile bag kurulmali');
      assert.ok(typeof cmp.actualExtraBytes === 'number', 'Gerceklesen ekstra bayt sayi olmali');
    });

    it('Filtre Performans Optimizasyonu: getFilterOptions onbellekten hizli calismali', () => {
      invalidateFilterCache();
      const t0 = performance.now();
      const r1 = getFilterOptions({ examType: 'YKS' });
      const t1 = performance.now();

      const t2 = performance.now();
      const r2 = getFilterOptions({ examType: 'YKS' });
      const t3 = performance.now();

      assert.deepStrictEqual(r1, r2, 'Onbellekten donen filtre sonuclari ayni olmali');
      assert.ok((t3 - t2) <= Math.max((t1 - t0) + 10, 50), 'Onbellek erisimi ilk sorgudan hizli veya esit olmali');
    });

    // -------------------------------------------------------------
    // PHASE 7: OTOMATİK SORU ÇIKARMA VE TASLAK HAVUZU TESTLERİ
    // -------------------------------------------------------------

    it('Test 27: Iki sutunlu mizanpaj: Sol sutun ve sag sutun satirlari birbirine karismadan siralanmali', () => {
      const mockViewport = { width: 600, height: 800 };
      const mockItems = [
        // Sol sütun öğeleri (x = 50)
        { str: '1. Soru sol baslik', transform: [1, 0, 0, 1, 50, 700] },
        { str: 'A) Sol secenek', transform: [1, 0, 0, 1, 50, 680] },
        // Sağ sütun öğeleri (x = 350)
        { str: '2. Soru sag baslik', transform: [1, 0, 0, 1, 350, 700] },
        { str: 'A) Sag secenek', transform: [1, 0, 0, 1, 350, 680] },
      ];

      const res = parsePageItemsToColumns(mockItems, mockViewport);
      assert.strictEqual(res.leftLines.length, 2);
      assert.strictEqual(res.rightLines.length, 2);
      assert.strictEqual(res.combinedLines[0], '1. Soru sol baslik');
      assert.strictEqual(res.combinedLines[1], 'A) Sol secenek');
      assert.strictEqual(res.combinedLines[2], '2. Soru sag baslik');
      assert.strictEqual(res.combinedLines[3], 'A) Sag secenek');
    });

    it('Test 28: Ustbilgi ve altbilgileri filtreleme: Sinav basligi ve sayfa numarasi metinden temizlenmeli', () => {
      const viewportHeight = 800;
      const headerItem = { str: '2024-TYT TEMEL SORU KITAPCIK', transform: [1, 0, 0, 1, 100, 785] };
      const footerItem = { str: 'Diger sayfaya geciniz.', transform: [1, 0, 0, 1, 400, 20] };
      const pageNumItem = { str: '14', transform: [1, 0, 0, 1, 300, 15] };
      const normalItem = { str: '1. Soru normal metin', transform: [1, 0, 0, 1, 50, 500] };

      assert.strictEqual(isHeaderOrFooterItem(headerItem, viewportHeight), true, 'Header filtrelenmeli');
      assert.strictEqual(isHeaderOrFooterItem(footerItem, viewportHeight), true, 'Footer filtrelenmeli');
      assert.strictEqual(isHeaderOrFooterItem(pageNumItem, viewportHeight), true, 'Sayfa no filtrelenmeli');
      assert.strictEqual(isHeaderOrFooterItem(normalItem, viewportHeight), false, 'Normal soru metni korunmali');
    });

    it('Test 29: Taranmis (scanned) sayfa tespiti: Metin katmani olmayan sayfalarda isScanned ve ocrNeeded donmeli', () => {
      const emptyItems = [];
      const resEmpty = detectScannedPage(emptyItems, { width: 595, height: 842 });
      assert.strictEqual(resEmpty.isScanned, true);
      assert.strictEqual(resEmpty.ocrNeeded, true);
      assert.strictEqual(resEmpty.hasTextLayer, false);

      const sparseItems = [{ str: '1', transform: [1, 0, 0, 1, 10, 10] }];
      const resSparse = detectScannedPage(sparseItems, { width: 595, height: 842 });
      assert.strictEqual(resSparse.isScanned, true);
      assert.strictEqual(resSparse.ocrNeeded, true);

      const digitalItems = [
        { str: 'Asagidaki parcada numaralanmis sozcuklerden hangisi zamir degildir?', transform: [1, 0, 0, 1, 50, 500] }
      ];
      const resDigital = detectScannedPage(digitalItems, { width: 595, height: 842 });
      assert.strictEqual(resDigital.isScanned, false);
      assert.strictEqual(resDigital.ocrNeeded, false);
      assert.strictEqual(resDigital.hasTextLayer, true);
    });

    it('Test 30: Soru ve secenek ayrirma: Soru metni ile A-E siklari dogru ayrilmali', () => {
      const lines = [
        '5. Asagidaki cumlelerin hangisinde bir anlatim bozuklugu vardir?',
        'A) Bu karari alirken hic kimseye danismadi.',
        'B) Yarinki toplantiya mutlaka katilacagini soyledi.',
        'C) Dosyalari masanin uzerine gelisi guzel birakti.',
        'D) Olayin bu noktaya gelecegini tahmin etmistik.',
        'E) Hep birlikte guzel bir tatil gecirdik.',
      ];

      const questions = extractQuestionBlocksFromLines(lines, { pageNumber: 2 });
      assert.strictEqual(questions.length, 1);
      const q = questions[0];
      assert.strictEqual(q.questionNumber, 5);
      assert.strictEqual(q.pageNumber, 2);
      assert.strictEqual(q.questionText, 'Asagidaki cumlelerin hangisinde bir anlatim bozuklugu vardir?');
      assert.strictEqual(q.options.A, 'Bu karari alirken hic kimseye danismadi.');
      assert.strictEqual(q.options.E, 'Hep birlikte guzel bir tatil gecirdik.');
    });

    it('Test 31: Roma rakamli onpulleri soru numarasiyla karistirmama dogrulamasi', () => {
      const lines = [
        '12. Bu parcadaki numaralanmis cumlelerle ilgili hangisi dogrudur?',
        'I. Birinci cumlede amac-sonuc iliskisi vardir.',
        'II. Ikinci cumlede benzetmeye yer verilmistir.',
        'III. Ucuncu cumlede oznel bir degerlendirme yapilmistir.',
        'A) Yalniz I',
        'B) Yalniz II',
        'C) I ve II',
        'D) II ve III',
        'E) I, II ve III',
      ];

      const questions = extractQuestionBlocksFromLines(lines, { pageNumber: 3 });
      assert.strictEqual(questions.length, 1, 'Roma rakamlari yeni soru olarak algilanmamali');
      const q = questions[0];
      assert.strictEqual(q.questionNumber, 12);
      assert.ok(q.questionText.includes('I. Birinci cumlede'));
      assert.ok(q.questionText.includes('III. Ucuncu cumlede'));
      assert.strictEqual(q.options.A, 'Yalniz I');
      assert.strictEqual(q.options.E, 'I, II ve III');
    });

    it('Test 32: Sekil ve grafik referanslarini otomatik tespit etme (detectFigureInText)', () => {
      const textWithFigure = 'Yukaridaki sekilde verilen ABC ucgeninde aci kac derecedir?';
      const textWithGraph = 'Asagidaki grafige gore uretim miktari kactir?';
      const textNormal = 'Bu parcada yazarin asil anlatmak istedigi dusunce nedir?';

      assert.strictEqual(detectFigureInText(textWithFigure).hasFigure, true);
      assert.strictEqual(detectFigureInText(textWithGraph).hasFigure, true);
      assert.strictEqual(detectFigureInText(textNormal).hasFigure, false);
    });

    it('Test 33: Cevap Anahtari haritasini cikarma ve sorularla eslestirme', () => {
      const answerLines = [
        'TURKCE TESTI CEVAP ANAHTARI',
        '1-A 2-C 3-B 4-D 5-E',
        '6. C  7. A  8. B',
      ];
      const answerMap = extractAnswerKeys(answerLines);
      assert.strictEqual(answerMap[1], 'A');
      assert.strictEqual(answerMap[2], 'C');
      assert.strictEqual(answerMap[3], 'B');
      assert.strictEqual(answerMap[4], 'D');
      assert.strictEqual(answerMap[5], 'E');
      assert.strictEqual(answerMap[6], 'C');
      assert.strictEqual(answerMap[7], 'A');
      assert.strictEqual(answerMap[8], 'B');

      const qLines = [
        '1. Soru metni buradadir?',
        'A) Secenek A',
        'B) Secenek B',
        'C) Secenek C',
        'D) Secenek D',
        'E) Secenek E',
      ];
      const questions = extractQuestionBlocksFromLines(qLines, { pageNumber: 1, answerKeyMap: answerMap });
      assert.strictEqual(questions.length, 1);
      assert.strictEqual(questions[0].correctAnswer, 'A', '1. soru cevap anahtarindaki A ile eslesmeli');
      assert.strictEqual(questions[0].hasAnswerKey, true);
    });

    it('Test 34: saveBatchExtractedQuestions: Dogrulanmis taslak sorular atomik olarak veritabanina kaydedilmeli', () => {
      const subjectRes = createSubject({ examType: 'YKS', name: 'Test Otomatik Turkce' });
      const targetSubjectId = subjectRes.subjectId;
      const batchPayload = [
        {
          examType: 'YKS',
          subjectId: targetSubjectId,
          questionText: 'Otomatik aktarilan 1. deneme soru metni test?',
          options: { A: 'A1', B: 'B1', C: 'C1', D: 'D1', E: 'E1' },
          correctAnswer: 'A',
          questionNumber: 101,
          pageNumber: 10,
        },
        {
          examType: 'YKS',
          subjectId: targetSubjectId,
          questionText: 'Otomatik aktarilan 2. deneme soru metni test?',
          options: { A: 'A2', B: 'B2', C: 'C2', D: 'D2', E: 'E2' },
          correctAnswer: 'B',
          questionNumber: 102,
          pageNumber: 10,
        },
      ];

      const batchRes = saveBatchExtractedQuestions(batchPayload);
      assert.strictEqual(batchRes.success, true);
      assert.strictEqual(batchRes.totalSaved, 2);
      assert.ok(batchRes.savedQuestions[0].questionId > 0);

      const dbQuestions = getQuestions({ examType: 'YKS', subjectId: targetSubjectId });
      assert.strictEqual(dbQuestions.length, 2);
      assert.strictEqual(dbQuestions[0].question_number, 101);
      assert.strictEqual(dbQuestions[1].question_number, 102);
    });

    await itAsync('Test 35: extractQuestionsFromPdf: Minimal PDF uzerinde uctan uca calismali ve taranmis/bos durumu guvenle raporlamali', async () => {
      const minimalPdf = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/MediaBox[0 0 612 792]/Parent 2 0 R/Resources<<>>/Contents 4 0 R>>endobj\n4 0 obj<</Length 0>>stream\nendstream\nendobj\nxref\n0 5\n0000000000 65535 f \n0000000009 00000 n \n0000000052 00000 n \n0000000109 00000 n \n0000000201 00000 n \ntrailer<</Size 5/Root 1 0 R>>\nstartxref\n248\n%%EOF';

      const extResult = await extractQuestionsFromPdf(Buffer.from(minimalPdf), { examType: 'YKS', year: 2024 });
      assert.strictEqual(extResult.success, true);
      assert.strictEqual(extResult.totalPages, 1);
      assert.strictEqual(extResult.scannedPagesCount, 1);
      assert.strictEqual(extResult.digitalPagesCount, 0);
      assert.strictEqual(extResult.stagingQuestions.length, 0);
    });

    await itAsync('Test 36: Otomatik cikarma: Arsiv kaydi (archiveId -> stored_file_path) uzerinden basariyla calismali', async () => {
      const archives = getPdfArchives();
      assert.ok(archives.length > 0, 'Arsivde en az 1 PDF bulunmali');
      const testArchive = archives[0];

      assert.ok(testArchive.stored_file_path, 'stored_file_path tanimli olmali');
      assert.ok(fs.existsSync(testArchive.stored_file_path), 'Fiziksel dosya mevcut olmali');

      const extRes = await extractQuestionsFromPdf(testArchive.stored_file_path, {
        examType: testArchive.exam_type,
        year: testArchive.year,
        pdfArchiveId: testArchive.id,
        sourcePdf: testArchive.original_file_name,
      });

      assert.strictEqual(extRes.success, true);
      assert.ok(typeof extRes.totalPages === 'number');
    });

    // -------------------------------------------------------------
    // PHASE 8: ÇEVRİMDIŞI TÜRKÇE OCR VE TARANMIŞ BELGE TESTLERİ
    // -------------------------------------------------------------

    it('Test 37: Cevrimdisi OCR: Yerel Turkce dil modeli (tur.traineddata) dosyasinin varligi dogrulanmali', () => {
      const check = checkOcrLanguageAvailable('tur');
      assert.strictEqual(check.isAvailable, true, 'Turkce dil verisi diskte mevcut olmali');
      assert.ok(check.tessdataPath, 'tessdataPath tanimli olmali');
      assert.ok(fs.existsSync(check.filePath), 'Dil modeli dosyasi fiziksel olarak bulunmali');
    });

    it('Test 38: Cevrimdisi OCR metin temizleme: Ustbilgi, altbilgi ve sayfa numaralari OCR ciktisindan temizlenmeli', () => {
      const rawOcrText = [
        '2024-KPSS ORTAOGRETIM',
        'TEMEL SORU KITAPCIK',
        '1. Asagidaki cumlelerin hangisinde bir yazim yanlisi vardir?',
        'A) Cocuklar bahcede neseyle oynuyordu.',
        'B) Yarinki sinava cok iyi hazirlandik.',
        'C) Masanin ustundeki kitaplari topladi.',
        'D) Bu aksam eve biraz gec gelebilirim.',
        'E) Hep birlikte sinemaya gittik.',
        'Diger sayfaya geciniz.',
        '12'
      ].join('\n');

      const lines = cleanOcrTextToLines(rawOcrText);
      assert.strictEqual(lines.length, 6, 'Ustbilgi ve altbilgiler elenmeli, yalniz soru satirlari kalmali (1 soru + 5 sik = 6 satir)');
      assert.ok(lines[0].startsWith('1.'));
      assert.ok(lines[lines.length - 1].startsWith('E)'));
    });

    it('Test 39: Turkce karakter butunlugu (c, g, i, I, o, s, u) ve soru blogu ayrismasi', () => {
      const turkishLines = [
        '1. Ağacın gölgesinde oturan çocuklar, öğleden sonra güneşin çekilmesini beklediler.',
        'A) Çağın gerisinde kalmamak için sürekli çalıştık.',
        'B) Şehrin ışıkları akşamüstü yavaşça yandı.',
        'C) Öğrenciler sınav sonuçlarını dikkatle inceledi.',
        'D) Güneşli günlerde bahçede vakit geçirmeyi severiz.',
        'E) İklim şartları bu yıl oldukça çetin geçti.',
      ];

      const questions = extractQuestionBlocksFromLines(turkishLines, { pageNumber: 1 });
      assert.strictEqual(questions.length, 1);
      const q = questions[0];
      assert.strictEqual(q.questionNumber, 1);
      assert.ok(q.questionText.includes('Ağacın gölgesinde'));
      assert.ok(q.questionText.includes('öğleden sonra'));
      assert.ok(q.questionText.includes('çekilmesini'));
      assert.strictEqual(q.options.A, 'Çağın gerisinde kalmamak için sürekli çalıştık.');
      assert.strictEqual(q.options.B, 'Şehrin ışıkları akşamüstü yavaşça yandı.');
      assert.strictEqual(q.options.C, 'Öğrenciler sınav sonuçlarını dikkatle inceledi.');
      assert.strictEqual(q.options.D, 'Güneşli günlerde bahçede vakit geçirmeyi severiz.');
      assert.strictEqual(q.options.E, 'İklim şartları bu yıl oldukça çetin geçti.');
    });

    it('Test 40: Iki sutunlu taranmis sayfa: Sol sutun ve sag sutun karismadan siralanmali', () => {
      const leftColText = [
        '1. Sol sutundaki birinci soru metni?',
        'A) Sol A',
        'B) Sol B',
        'C) Sol C',
        'D) Sol D',
        'E) Sol E',
      ].join('\n');

      const rightColText = [
        '2. Sag sutundaki ikinci soru metni?',
        'A) Sag A',
        'B) Sag B',
        'C) Sag C',
        'D) Sag D',
        'E) Sag E',
      ].join('\n');

      const leftLines = cleanOcrTextToLines(leftColText);
      const rightLines = cleanOcrTextToLines(rightColText);
      const combined = [...leftLines, ...rightLines];

      const questions = extractQuestionBlocksFromLines(combined, { pageNumber: 1 });
      assert.strictEqual(questions.length, 2, 'Iki ayri soru ayrismali');
      assert.strictEqual(questions[0].questionNumber, 1);
      assert.strictEqual(questions[0].options.A, 'Sol A');
      assert.strictEqual(questions[1].questionNumber, 2);
      assert.strictEqual(questions[1].options.A, 'Sag A');
    });

    it('Test 41: Guvenlik ve Denetim: OCR ciktisi dogrudan veritabanina YAZILMAMALI, taslak havuzunda onay beklemeli', () => {
      const db = require('../src/database/db').getDb();
      const countBefore = db.prepare('SELECT COUNT(*) as c FROM questions').get().c;

      // Soru blokları çıkarılır (taslak)
      const mockLines = [
        '1. Taslak OCR sorusu deneme metni?',
        'A) A1', 'B) B1', 'C) C1', 'D) D1', 'E) E1'
      ];
      const staging = extractQuestionBlocksFromLines(mockLines, { pageNumber: 1 });
      assert.strictEqual(staging.length, 1);
      assert.strictEqual(staging[0].isApproved, false, 'Soru henuz onaylanmamis olmali');

      // Veritabanı sayısı değişmemiş olmalı
      const countAfter = db.prepare('SELECT COUNT(*) as c FROM questions').get().c;
      assert.strictEqual(countBefore, countAfter, 'Veritabanina kullanici onaysiz hicbir kayit yazilmamali');
    });

    it('Test 42: Taranmis belgede numarasiz soru bloklarinin ve Ozel OCR karakterlerinin (© -> C) secenek sinirlariyla ayrismasi (parseColumnQuestions)', () => {
      const { parseColumnQuestions } = require('../src/extractor/pdfExtractor');
      const unnumberedLines = [
        'Hastalanmis veya hasar gormus bir organin saglam olaniyla degistirilmesi fikri cok eskilere dayanir.',
        'Bu parcada bos birakilan yerlere hangisi getirilmelidir?',
        'A) tarihleniyor - gosteriyor',
        'B) dayaniyor - kapsiyor',
        '©) uzaniyor - dusunduruyor',
        'D) baglaniyor - takip ediyor',
        'E) isaret ediyor - iceriyor',
        'Son edebiyat ansiklopedilerinin birinde roman tanimiyla ilgili bir ifade geciyor.',
        'Bu parcada anlatilmak istenen hangisidir?',
        'A) Degisken yapisi',
        'B) Taniminin nesnel olculere gore yapilmasi',
        'C) Dinamik yapisi',
        'D) Ansiklopedi yaklasimi',
        'E) Bilinen kavramin tanimi'
      ];

      const questions = parseColumnQuestions(unnumberedLines, 1, {
        pageNumber: 1,
        answerKeyMap: { 1: 'E', 2: 'B' }
      });

      assert.strictEqual(questions.length, 2, '2 soru blogu ayrismali');
      assert.strictEqual(questions[0].questionNumber, 1);
      assert.strictEqual(questions[0].options.C, 'uzaniyor - dusunduruyor', '© karakteri C sikkina normalize edilmeli');
      assert.strictEqual(questions[0].correctAnswer, 'E', 'Cevap anahtariyla 1. soru eslesmeli');
      assert.strictEqual(questions[1].questionNumber, 2);
      assert.strictEqual(questions[1].options.A, 'Degisken yapisi');
      assert.strictEqual(questions[1].correctAnswer, 'B', 'Cevap anahtariyla 2. soru eslesmeli');
    });

    it('Test 43: Arama ve ayristirma kalitesi: Paragraf ve soru kokunun iki ayri paragraf olarak duzenlenmesi, Roma rakamlari (| -> I, ll -> II, ill -> III) ve sik sizintisi engellemesi', () => {
      const { parseColumnQuestions } = require('../src/extractor/pdfExtractor');
      const linesWithPassageAndLeak = [
        'Sanat eseri insanin kalbine dokunmayip gecici goruslere kendisini kaptirdi mi kisa omurlu olur.',
        '(I) Modasini kaybetmis giyim kusam gibi bir kenara atiliverir.',
        '(II) Insanin okudugu eserde kendisini bulmak istemesinden daha dogal ne olabilir.',
        'Bu parcada numaralanmis cumlelerin hangisinde tanim yapilmistir?',
        'A) |',
        'B) ll',
        'cCc) ill',
        'D) IV',
        'E) V',
        'Yazar, tum amacinin unutulmaya yuz tutmus bir dili yeniden gun yuzune cikarmak oldugunu belirtir.',
        'Bu cumlenin oge dizilisi asagidakilerin hangisinde sirasiyla verilmistir?',
        'A) Ozne - yuklem',
        'B) Nesne - yuklem',
        'C) Tumlec - yuklem',
        'D) Zarftumleci - yuklem',
        'E) Edat - yuklem'
      ];

      const questions = parseColumnQuestions(linesWithPassageAndLeak, 1, { pageNumber: 2 });
      assert.strictEqual(questions.length, 2, '2 ayri soru blogu cikmali');

      const q1 = questions[0];
      assert.ok(q1.questionText.includes('\n\nBu parcada numaralanmis'), 'Paragraf ve asil soru cumlesi cift satir ile ayrilmali');
      assert.strictEqual(q1.options.A, 'I', '| karakteri I roma rakamina cevrilmeli');
      assert.strictEqual(q1.options.B, 'II', 'll karakteri II roma rakamina cevrilmeli');
      assert.strictEqual(q1.options.C, 'III', 'ill karakteri III roma rakamina cevrilmeli');
      assert.strictEqual(q1.options.D, 'IV');
      assert.strictEqual(q1.options.E, 'V');

      const q2 = questions[1];
      assert.ok(q2.questionText.startsWith('Yazar, tum amacinin'), 'Ikinci soru birinci sorudan sizan artik harf olmadan baslamali');
      assert.strictEqual(q2.options.A, 'Ozne - yuklem');
      assert.strictEqual(q2.options.E, 'Edat - yuklem');
    });

    // =========================================================================
    // PHASE 10: DERS-KONU YÖNETİMİ, KATEGORİ ÖNERİSİ VE ONAY AKIŞI TESTLERİ
    // =========================================================================

    it('Test 44: Standart Ders ve Konu Tohumlamasi (KPSS, TYT, AYT ve Alt Konu Hiyerarsisi)', () => {
      const kpssSubjects = getSubjects('KPSS');
      assert.ok(kpssSubjects.length >= 5, 'KPSS en az 5 temel ders icermeli');
      const turkce = kpssSubjects.find(s => s.name === 'Türkçe');
      assert.ok(turkce, 'KPSS Türkçe dersi bulunmali');

      const turkceTopics = getTopics(turkce.id, { parentOnly: true });
      assert.ok(turkceTopics.length >= 10, 'Türkçe dersinde en az 10 ana konu olmali');

      const sesBilgisi = turkceTopics.find(t => t.name === 'Ses Bilgisi');
      assert.ok(sesBilgisi, 'Ses Bilgisi konusu bulunmali');

      const sesSubtopics = getSubtopics(sesBilgisi.id);
      assert.ok(sesSubtopics.length >= 2, 'Ses Bilgisi alt konulari (ünlü düşmesi vb.) bulunmali');

      const tytSubjects = getSubjects('TYT');
      assert.ok(tytSubjects.length >= 8, 'TYT standart dersleri yuklenmis olmali');

      const aytSubjects = getSubjects('AYT');
      assert.ok(aytSubjects.length >= 6, 'AYT standart dersleri yuklenmis olmali');
    });

    it('Test 45: Ders CRUD ve Iliskili Soru Koruma Mantigi', () => {
      // 1. Yeni Ders Ekle
      const newSub = createSubject({ examType: 'KPSS', name: 'Test Ders Phase10', code: 'TST-10' });
      assert.ok(newSub.success);
      const subId = newSub.subjectId;

      // 2. Güncelle
      const updSub = updateSubject({ id: subId, name: 'Guncel Test Ders Phase10' });
      assert.ok(updSub.success);
      assert.strictEqual(updSub.name, 'Guncel Test Ders Phase10');

      // 3. Konu ekle
      const newTop = createTopic({ subjectId: subId, name: 'Test Konu Phase10' });
      assert.ok(newTop.success);

      // 4. Bu derse bir soru ekle ve silmeyi dene (Engellenmeli)
      const saveRes = saveExtractedQuestion({
        examType: 'KPSS',
        subjectId: subId,
        topicId: newTop.topicId,
        questionText: 'Test soru metni Phase10 ders koruma testi?',
        options: { A: 'A', B: 'B', C: 'C', D: 'D', E: 'E' },
        correctAnswer: 'A'
      });
      assert.ok(saveRes.success);

      assert.throws(() => {
        deleteSubject(subId);
      }, /soru bulunmaktadır/i, 'Soru iceren ders silinemez, hata firlatmali');

      // Soruyu silip ardindan dersi guvenle sil
      const db = getDb();
      db.prepare('DELETE FROM questions WHERE id = ?').run(saveRes.questionId);

      const delSub = deleteSubject(subId);
      assert.ok(delSub.success);
      assert.strictEqual(delSub.deletedSubjectId, subId);
    });

    it('Test 46: Konu ve Alt Konu CRUD ve Iliskili Soru Koruma Mantigi', () => {
      const kpssTurkce = getSubjects('KPSS').find(s => s.name === 'Türkçe');
      assert.ok(kpssTurkce);

      // 1. Yeni Konu Ekle
      const topRes = createTopic({ subjectId: kpssTurkce.id, name: 'Gecici Konu Phase10' });
      assert.ok(topRes.success);
      const topId = topRes.topicId;

      // 2. Alt Konu Ekle
      const subtopRes = createTopic({ subjectId: kpssTurkce.id, parentId: topId, name: 'Gecici Alt Konu Phase10' });
      assert.ok(subtopRes.success);
      const subtopId = subtopRes.topicId;

      // 3. Alt konulari listele
      const subList = getSubtopics(topId);
      assert.strictEqual(subList.length, 1);
      assert.strictEqual(subList[0].name, 'Gecici Alt Konu Phase10');

      // 4. Alt konuya soru bagla ve ana konuyu silmeyi dene (Engellenmeli)
      const saveRes = saveExtractedQuestion({
        examType: 'KPSS',
        subjectId: kpssTurkce.id,
        topicId: topId,
        subtopicId: subtopId,
        questionText: 'Test soru metni Phase10 konu koruma testi?',
        options: { A: 'A', B: 'B', C: 'C', D: 'D', E: 'E' },
        correctAnswer: 'C'
      });
      assert.ok(saveRes.success);

      assert.throws(() => {
        deleteTopic(topId);
      }, /soru bulunmaktadır/i, 'Soru iceren konu silinemez, hata firlatmali');

      // Soruyu temizle ve konuyu sil
      const db = getDb();
      db.prepare('DELETE FROM questions WHERE id = ?').run(saveRes.questionId);

      const delTop = deleteTopic(topId);
      assert.ok(delTop.success);
      assert.strictEqual(delTop.deletedTopicId, topId);
    });

    it('Test 47: Kural Tabanli Otomatik Kategori Onerisi (categoryClassifier)', () => {
      const { classifyQuestion } = require('../src/extractor/categoryClassifier');
      const db = getDb();

      // 1. Ses Bilgisi
      const c1 = classifyQuestion('Bu parçadaki altı çizili sözcüklerden hangisinde ünlü düşmesi olmuştur?', { A:'A', B:'B', C:'C', D:'D', E:'E' }, { examType: 'KPSS', db });
      assert.strictEqual(c1.suggestedSubjectName, 'Türkçe');
      assert.strictEqual(c1.suggestedTopicName, 'Ses Bilgisi');
      assert.strictEqual(c1.suggestedSubtopicName, 'Ünlü Düşmesi ve Daralması');
      assert.ok(c1.suggestedSubjectId > 0, 'Gercek DB subjectId ile eslesmeli');
      assert.ok(c1.suggestedTopicId > 0, 'Gercek DB topicId ile eslesmeli');
      assert.ok(c1.confidencePercent >= 80);

      // 2. Cümlenin Ögeleri
      const c2 = classifyQuestion('Bu cümlenin öge dizilişi aşağıdakilerin hangisinde sırasıyla verilmiştir?', {
        A: 'Özne - nesne - yüklem',
        B: 'Zarf tümleci - yüklem',
        C: 'Yer tamlayıcısı - yüklem',
        D: 'Nesne - yüklem',
        E: 'Özne - yüklem'
      }, { examType: 'KPSS', db });
      assert.strictEqual(c2.suggestedSubjectName, 'Türkçe');
      assert.strictEqual(c2.suggestedTopicName, 'Cümlenin Ögeleri');
      assert.ok(c2.confidencePercent >= 90);

      // 3. Fiilimsiler
      const c3 = classifyQuestion('Bu parçada numaralanmış sözcüklerden hangisi eylemsi (fiilimsi) değildir?', { A:'I', B:'II', C:'III', D:'IV', E:'V' }, { examType: 'KPSS', db });
      assert.strictEqual(c3.suggestedSubjectName, 'Türkçe');
      assert.strictEqual(c3.suggestedTopicName, 'Fiiller ve Eylemsiler (Fiilimsiler)');

      // 4. Yazım Kuralları
      const c4 = classifyQuestion('Aşağıdaki cümlelerin hangisinde büyük harflerin yazımıyla ilgili bir yazım yanlışı vardır?', { A:'A', B:'B', C:'C', D:'D', E:'E' }, { examType: 'KPSS', db });
      assert.strictEqual(c4.suggestedSubjectName, 'Türkçe');
      assert.strictEqual(c4.suggestedTopicName, 'Yazım Kuralları');

      // 5. Noktalama İşaretleri
      const c5 = classifyQuestion('Bu parçada ayraçlarla belirtilen yerlere sırasıyla aşağıdaki noktalama işaretlerinden hangisi getirilmelidir?', { A:'A', B:'B', C:'C', D:'D', E:'E' }, { examType: 'KPSS', db });
      assert.strictEqual(c5.suggestedSubjectName, 'Türkçe');
      assert.strictEqual(c5.suggestedTopicName, 'Noktalama İşaretleri');

      // 6. Paragrafta Anlam
      const c6 = classifyQuestion('Bu parçada numaralanmış cümlelerden hangisi düşüncenin akışını bozmaktadır?', { A:'I', B:'II', C:'III', D:'IV', E:'V' }, { examType: 'KPSS', db });
      assert.strictEqual(c6.suggestedSubjectName, 'Türkçe');
      assert.strictEqual(c6.suggestedTopicName, 'Paragrafta Anlam');

      // 7. Matematik Problemleri
      const c7 = classifyQuestion('Bir babanın yaşı, iki çocuğunun yaşları toplamının 3 katıdır. 5 yıl sonra yaş problemi denklemine göre baba kaç yaşındadır?', { A:'40', B:'45', C:'50', D:'55', E:'60' }, { examType: 'KPSS', db });
      assert.strictEqual(c7.suggestedSubjectName, 'Matematik');
      assert.strictEqual(c7.suggestedTopicName, 'Problemler');

      // 8. Tarih
      const c8 = classifyQuestion('Kurtuluş Savaşı hazırlık döneminde milli sınırların ilk kez belirlendiği ve Misakımilli kararlarının temellerinin atıldığı kongre Erzurum Kongresi\'dir.', { A:'A', B:'B', C:'C', D:'D', E:'E' }, { examType: 'KPSS', db });
      assert.strictEqual(c8.suggestedSubjectName, 'Tarih');
      assert.strictEqual(c8.suggestedTopicName, 'Kurtuluş Savaşı Hazırlık Dönemi');

      // 9. Coğrafya
      const c9 = classifyQuestion('Türkiye\'nin yer şekilleri ve karstik platoları incelendiğinde Akdeniz iklimi kuşağında kireç taşlarının erimesiyle oluşan ova tipi hangisidir?', { A:'A', B:'B', C:'C', D:'D', E:'E' }, { examType: 'KPSS', db });
      assert.strictEqual(c9.suggestedSubjectName, 'Coğrafya');

      // 10. Vatandaşlık
      const c10 = classifyQuestion('1982 Anayasası\'na göre Türkiye Büyük Millet Meclisi (TBMM) seçimleri kaç yılda bir yapılır?', { A:'3', B:'4', C:'5', D:'6', E:'7' }, { examType: 'KPSS', db });
      assert.strictEqual(c10.suggestedSubjectName, 'Vatandaşlık');
    });

    it('Test 48: 2024 KPSS Ortaogretim Gercek Sorulari Uzerinde Kategori Onerisi Dogrulamasi', () => {
      const { parseColumnQuestions } = require('../src/extractor/pdfExtractor');
      const lines = [
        'Hastalanmis veya hasar gormus bir organin saglam olaniyla degistirilmesi fikri cok eskilere dayanir.',
        'Bu parcada bos birakilan yerlere hangisi getirilmelidir?',
        'A) tarihleniyor - gosteriyor',
        'B) dayaniyor - kapsiyor',
        'C) uzaniyor - dusunduruyor',
        'D) baglaniyor - takip ediyor',
        'E) isaret ediyor - iceriyor',
        'Yazar, tum amacinin unutulmaya yuz tutmus bir dili yeniden gun yuzune cikarmak oldugunu belirtir.',
        'Bu cumlenin oge dizilisi asagidakilerin hangisinde sirasiyla verilmistir?',
        'A) Ozne - yuklem',
        'B) Nesne - yuklem',
        'C) Tumlec - yuklem',
        'D) Zarf tumleci - yuklem',
        'E) Edat - yuklem'
      ];

      const questions = parseColumnQuestions(lines, 1, {
        pageNumber: 1,
        defaultExamType: 'KPSS'
      });

      assert.strictEqual(questions.length, 2);
      // Sınıflandırıcıyı çalıştır
      const { classifyQuestion } = require('../src/extractor/categoryClassifier');
      const db = getDb();

      const q1Class = classifyQuestion(questions[0].questionText, questions[0].options, { examType: 'KPSS', db });
      assert.strictEqual(q1Class.suggestedSubjectName, 'Türkçe');
      assert.strictEqual(q1Class.suggestedTopicName, 'Paragrafta Anlam');

      const q2Class = classifyQuestion(questions[1].questionText, questions[1].options, { examType: 'KPSS', db });
      assert.strictEqual(q2Class.suggestedSubjectName, 'Türkçe');
      assert.strictEqual(q2Class.suggestedTopicName, 'Cümlenin Ögeleri');
    });

    it('Test 49: Insan Denetimi ve Onay Akisi (Kullanici onayi ile veritabanina eksiksiz aktarim)', () => {
      const db = getDb();
      const countBefore = db.prepare('SELECT COUNT(*) as c FROM questions').get().c;

      const kpssTurkce = getSubjects('KPSS').find(s => s.name === 'Türkçe');
      const topics = getTopics(kpssTurkce.id, { parentOnly: true });
      const ogeTopic = topics.find(t => t.name === 'Cümlenin Ögeleri');

      const approvedQuestion = {
        examType: 'KPSS',
        subjectId: kpssTurkce.id,
        topicId: ogeTopic ? ogeTopic.id : undefined,
        pdfArchiveId: 1,
        pageNumber: 2,
        questionNumber: 5,
        questionText: 'Kullanici tarafindan incelenip onaylanmis KPSS oge dizilisi sorusu?',
        options: {
          A: 'Özne - yüklem',
          B: 'Nesne - yüklem',
          C: 'Zarf tümleci - yüklem',
          D: 'Yer tamlayıcısı - yüklem',
          E: 'Edat tümleci - yüklem'
        },
        correctAnswer: 'A',
        sourcePdf: '2024-KPSS-ORTAOGRETIM.pdf',
        difficultyLevel: 2
      };

      const res = saveExtractedQuestion(approvedQuestion);
      assert.ok(res.success);
      assert.ok(res.questionId > 0);

      const countAfter = db.prepare('SELECT COUNT(*) as c FROM questions').get().c;
      assert.strictEqual(countAfter, countBefore + 1, 'Yalniz onaylanan soru veritabanina yazilmali');

      const savedRow = db.prepare('SELECT * FROM questions WHERE id = ?').get(res.questionId);
      assert.strictEqual(savedRow.exam_type, 'KPSS');
      assert.strictEqual(savedRow.subject_id, kpssTurkce.id);
      assert.strictEqual(savedRow.correct_answer, 'A');
      assert.strictEqual(savedRow.question_number, 5);
      assert.strictEqual(savedRow.page_number, 2);
    });

    it('Test 50: Onaylanan Sorunun "Soru Coz" ve Istatistik Akisi (Filtre, Cozum, attempts ve Yanlis Havuzu)', () => {
      const db = getDb();
      const latestQ = db.prepare('SELECT * FROM questions ORDER BY id DESC LIMIT 1').get();
      assert.ok(latestQ);

      // 1. Soru Çöz filtre sorgusu
      const filteredQuestions = getQuestions({
        examType: latestQ.exam_type,
        subjectId: latestQ.subject_id
      });
      assert.ok(filteredQuestions.length > 0);
      const found = filteredQuestions.find(q => q.id === latestQ.id);
      assert.ok(found, 'Kaydedilen soru filtrede aninda gorunmeli');

      // 2. Yanlış Cevaplama
      const wrongOpt = latestQ.correct_answer === 'A' ? 'B' : 'A';
      const wrongAttempt = recordAttempt({
        questionId: latestQ.id,
        selectedOption: wrongOpt,
        timeSpentSeconds: 22
      });
      assert.ok(wrongAttempt.success);
      assert.strictEqual(wrongAttempt.isCorrect, false);

      // Yanlışlar havuzunda görünmeli
      const mistakes = getMistakes();
      assert.ok(mistakes.some(m => m.id === latestQ.id), 'Yanlis cevaplanan soru yanlislar havuzunda yer almali');

      // 3. Doğru Cevaplama (Tekrar Çözüm)
      const correctAttempt = recordAttempt({
        questionId: latestQ.id,
        selectedOption: latestQ.correct_answer,
        timeSpentSeconds: 15
      });
      assert.ok(correctAttempt.success);
      assert.strictEqual(correctAttempt.isCorrect, true);

      // İstatistikler güncellenmeli
      const stats = getDetailedStats();
      assert.ok(stats.summary.totalAttempts >= 2);
      assert.ok(stats.summary.correctAttempts >= 1);
    });

    // 51. Phase 11 - Uctan Uca Soru Filtreleme, Metadata Fallback ve Mukerrer Yanlis Korumasi
    it('Phase 11: getFilterOptions, pdf_archives fallback ve mukerrer yanlis engeli calismali', () => {
      // 1. Filter options check - mevcut YKS arsiv kaydindan yillari okuma
      const yksFilterOpts = getFilterOptions({ examType: 'YKS' });
      assert.ok(yksFilterOpts && Array.isArray(yksFilterOpts.years), 'YKS yillari dizi olarak donmeli');
      assert.ok(yksFilterOpts.years.includes(2024), '2024 yili YKS pdf_archives kaydindan donmeli');

      // 2. KPSS arsiv kaydi ekleyip filtrelere aninda yansidigini dogrulama
      const kpssArc = addPdfToArchive({
        sourceFilePath: samplePdfPath2,
        examType: 'KPSS',
        title: '2024 KPSS Ortaogretim Test',
        session: 'Genel Yetenek',
        year: 2024,
      }, tempPdfStorageDir);
      assert.ok(kpssArc && kpssArc.success, 'KPSS arsivi eklenebilmeli');

      const kpssFilterOpts = getFilterOptions({ examType: 'KPSS' });
      assert.ok(kpssFilterOpts && Array.isArray(kpssFilterOpts.years), 'KPSS yillari dizi olarak donmeli');
      assert.ok(kpssFilterOpts.years.includes(2024), 'Yeni eklenen 2024 KPSS yili filtrelere aninda yansimali');

      // 3. getQuestions metadata fallback check
      const kpss2024Questions = getQuestions({ examType: 'KPSS', year: 2024 });
      assert.ok(Array.isArray(kpss2024Questions), 'Soru listesi dizi olmali');

      // 4. Mukerrer yanlis engeli: Bir soruyu 3 kez ust uste yanlis cozelim
      const allAvailable = getQuestions({});
      assert.ok(allAvailable.length > 0, 'Test icin en az 1 soru bulunmali');
      const targetQ = allAvailable[0];
      const wrongOpt1 = targetQ.correct_answer === 'A' ? 'B' : 'A';
      const wrongOpt2 = targetQ.correct_answer === 'C' ? 'D' : 'C';
      const wrongOpt3 = targetQ.correct_answer === 'E' ? 'D' : 'E';

      // 3 kez yanlis yap
      recordAttempt({ questionId: targetQ.id, selectedOption: wrongOpt1, timeSpentSeconds: 5 });
      recordAttempt({ questionId: targetQ.id, selectedOption: wrongOpt2, timeSpentSeconds: 6 });
      recordAttempt({ questionId: targetQ.id, selectedOption: wrongOpt3, timeSpentSeconds: 7 });

      const mistakes = getMistakes();
      const occurrences = mistakes.filter(m => m.id === targetQ.id);
      assert.strictEqual(occurrences.length, 1, 'Ust uste yapilan yanlislar tek bir satir olmali (mukerrer olmamali)');
      assert.strictEqual(occurrences[0].last_selected_option, wrongOpt3, 'En son yanlis yapilan secenek kaydedilmeli');

      // 4. dismissMistake testi
      const dismissRes = dismissMistake(targetQ.id);
      assert.ok(dismissRes && dismissRes.success, 'dismissMistake basarili olmali');
      const mistakesAfterDismiss = getMistakes();
      assert.ok(!mistakesAfterDismiss.some(m => m.id === targetQ.id), 'Manuel kaldirilan soru yanlislarda gorunmemeli');
    });

    // 52. Phase 11 - Favori Acma/Kapama, Mukerrer Favori Engeli ve Istatistik Bütünlügü
    it('Phase 11: Favori toggle ve detayli istatistik formulleri tutarli olmali', () => {
      const allQ = getQuestions({});
      assert.ok(allQ.length > 0, 'Soru bulunmali');
      const q = allQ[0];

      // Durumu baslat: Soru onceden favorilenmisse temizle
      const currentFavs = getFavorites();
      if (currentFavs.some(f => f.id === q.id)) {
        toggleFavorite(q.id);
      }

      // 1. Favorilere ekle
      const fav1 = toggleFavorite(q.id);
      assert.strictEqual(fav1.favorited, true, 'Ilk toggle true donmeli');
      let favList = getFavorites();
      assert.ok(favList.some(f => f.id === q.id), 'Favoriler listesinde yer almali');
      const favItem = favList.find(f => f.id === q.id);
      assert.ok(favItem.source_pdf || favItem.exam_type, 'Favori sorunun metadata alanlari dolu olmali');

      // 2. Tekrar toggle -> Favorilerden cikar
      const fav2 = toggleFavorite(q.id);
      assert.strictEqual(fav2.favorited, false, 'Ikinci toggle false donmeli');
      favList = getFavorites();
      assert.ok(!favList.some(f => f.id === q.id), 'Favorilerden kaldirilmis olmali');

      // 3. Istatistik tutarliligi
      const stats = getDetailedStats();
      assert.ok(stats.summary, 'Summary alani olmali');
      const { totalAttempts, correctAttempts, incorrectAttempts, successRate } = stats.summary;
      assert.strictEqual(totalAttempts, correctAttempts + incorrectAttempts, 'Toplam deneme = Dogru + Yanlis olmali');
      if (totalAttempts > 0) {
        const expectedRate = Math.round((correctAttempts / totalAttempts) * 100);
        assert.strictEqual(successRate, expectedRate, 'Basari yuzdesi dogru hesaplanmali');
      } else {
        assert.strictEqual(successRate, 0, 'Deneme yoksa basari orani 0 olmali');
      }
    });

    // 53. Phase 13 - Soru Listeleme, Metin Araması ve Çoklu Filtreler
    it('Phase 13: getQuestions keyword aramasi ve id alanlari dogru calismali', () => {
      const allQ = getQuestions({});
      assert.ok(allQ.length > 0, 'Test icin soru bulunmali');
      const targetQ = allQ[0];

      // 1. Soru metnindeki ilk kelimeyle arama yap
      const firstWord = targetQ.question_text.trim().split(/\s+/)[0];
      const searchResults = getQuestions({ keyword: firstWord });
      assert.ok(searchResults.length > 0, `"${firstWord}" aramasinda sonuc donmeli`);
      assert.ok(searchResults.some(q => q.id === targetQ.id), 'Aranan soru sonuclar arasinda olmali');

      // 2. Olmayan bir kelimeyle arama yap
      const emptyResults = getQuestions({ keyword: 'xyz_olmayan_anahtar_kelime_999' });
      assert.strictEqual(emptyResults.length, 0, 'Olmayan kelimede 0 sonuc donmeli');

      // 3. subject_id, topic_id alanlarinin dondugunu dogrula
      assert.ok(typeof targetQ.subject_id === 'number', 'subject_id sayisal olmali');
    });

    // 54. Phase 13 - Soru Duzenleme (updateQuestion) ve Bütünlük
    it('Phase 13: updateQuestion basariyla kaydetmeli ve gecersiz veriyi reddetmeli', () => {
      const allQ = getQuestions({});
      const targetQ = allQ[0];

      const newText = 'Guncellenmis soru metni: Bu bir test sorusudur?';
      const newOptions = {
        A: 'Yeni Secenek A',
        B: 'Yeni Secenek B',
        C: 'Yeni Secenek C',
        D: 'Yeni Secenek D',
        E: 'Yeni Secenek E',
      };
      const newAnswer = 'C';

      // 1. Gecerli guncelleme
      const updateRes = updateQuestion(targetQ.id, {
        examType: targetQ.exam_type,
        subjectId: targetQ.subject_id,
        questionText: newText,
        options: newOptions,
        correctAnswer: newAnswer,
        solutionText: 'Guncellenmis cozum aciklamasi',
      });

      assert.strictEqual(updateRes.success, true);
      assert.strictEqual(updateRes.updatedQuestionId, targetQ.id);

      // Veritabanindan teyit et
      const updatedQ = getQuestionById(targetQ.id);
      assert.strictEqual(updatedQ.question_text, newText, 'Soru metni guncellenmis olmali');
      assert.strictEqual(updatedQ.correct_answer, newAnswer, 'Dogru cevap guncellenmis olmali');
      assert.strictEqual(updatedQ.options.A, 'Yeni Secenek A', 'Secenek A guncellenmis olmali');
      assert.strictEqual(updatedQ.solution_text, 'Guncellenmis cozum aciklamasi', 'Cozum notu guncellenmis olmali');

      // 2. Gecersiz verinin reddedilmesi
      assert.throws(() => {
        updateQuestion(targetQ.id, { questionText: 'Kısa' }); // < 5 karakter
      }, /en az 5 karakter/i);

      assert.throws(() => {
        updateQuestion(targetQ.id, { correctAnswer: 'Z' }); // Gecersiz secenek
      }, /cevap/i);

      assert.throws(() => {
        updateQuestion(999999, { questionText: 'Gecerli metin ama olmayan ID' });
      }, /bulunamad/i);
    });

    // 55. Phase 13 - Guvenli Soru Silme (deleteQuestion) ve Bagli Kayit Cascade Temizligi
    it('Phase 13: deleteQuestion soruyu ve bagli kayitlari silmeli, PDF arsivini korumali', () => {
      const db = getDb();

      // 1. Test icin ozel bir soru ekle
      const sub = getSubjects({})[0];
      const createRes = saveExtractedQuestion({
        examType: sub.exam_type,
        subjectId: sub.id,
        questionText: 'Silinecek gecici test sorusu metnidir?',
        options: { A: '1', B: '2', C: '3', D: '4', E: '5' },
        correctAnswer: 'B',
      });
      const testQId = createRes.questionId;

      // 2. Bu soruya cozum denemesi ve favori ekle
      recordAttempt({ questionId: testQId, selectedOption: 'A', timeSpentSeconds: 10 });
      toggleFavorite(testQId);

      // Kayitlarin varligini dogrula
      const attemptsBefore = db.prepare('SELECT COUNT(*) as c FROM attempts WHERE question_id = ?').get(testQId).c;
      assert.strictEqual(attemptsBefore, 1, '1 adet attempt kaydi olmali');
      const favBefore = db.prepare('SELECT COUNT(*) as c FROM favorites WHERE question_id = ?').get(testQId).c;
      assert.strictEqual(favBefore, 1, '1 adet favori kaydi olmali');

      const pdfCountBefore = getPdfArchives().length;

      // 3. Soruyu sil
      const delRes = deleteQuestion(testQId);
      assert.strictEqual(delRes.success, true);
      assert.strictEqual(delRes.deletedQuestionId, testQId);
      assert.strictEqual(delRes.questionSummary.attemptsRemoved, 1);
      assert.strictEqual(delRes.questionSummary.wasFavorite, true);

      // 4. Sorunun ve bagli kayitlarin silindigini dogrula
      assert.strictEqual(getQuestionById(testQId), null, 'Silinen soru getQuestionById ile donmemeli');
      const attemptsAfter = db.prepare('SELECT COUNT(*) as c FROM attempts WHERE question_id = ?').get(testQId).c;
      assert.strictEqual(attemptsAfter, 0, 'Bagli attempt cascade ile temizlenmis olmali');
      const favAfter = db.prepare('SELECT COUNT(*) as c FROM favorites WHERE question_id = ?').get(testQId).c;
      assert.strictEqual(favAfter, 0, 'Bagli favori cascade ile temizlenmis olmali');

      // 5. PDF arsivinin korundugunu dogrula
      const pdfCountAfter = getPdfArchives().length;
      assert.strictEqual(pdfCountAfter, pdfCountBefore, 'Soru silinmesi PDF arsivini etkilememeli');
    });

    // =========================================================================
    // PHASE 14 — GÜVENLİ YEDEKLEME VE GERİ YÜKLEME SİSTEMİ TESTLERİ
    // =========================================================================
    let phase14BackupId = null;

    await itAsync('Test 56: Guvenli SQLite WAL uyumlu tam sistem yedegi olusturma ve manifest dogrulamasi', async () => {
      const backupRes = await createBackup({
        customBackupsDir: tempBackupsDir,
        customPdfDir: tempPdfStorageDir,
        note: 'Test 56 Otomatik Yedekleme',
      });

      assert.strictEqual(backupRes.success, true);
      assert.ok(typeof backupRes.backupId === 'string' && backupRes.backupId.startsWith('backup_'));
      phase14BackupId = backupRes.backupId;

      // Klasör ve dosya varlıklarını doğrula
      const manifestPath = path.join(tempBackupsDir, backupRes.backupId, 'backup_manifest.json');
      const dbPath = path.join(tempBackupsDir, backupRes.backupId, 'database', 'osym_soru_merkezi.db');
      assert.ok(fs.existsSync(manifestPath), 'backup_manifest.json dosyasi olusturulmus olmali');
      assert.ok(fs.existsSync(dbPath), 'osym_soru_merkezi.db yedek dosyasi olusturulmus olmali');

      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      assert.strictEqual(manifest.backupId, backupRes.backupId);
      assert.strictEqual(manifest.integrity.dbIntegrityCheck, 'ok');
      assert.ok(manifest.stats.totalSizeBytes > 0);
      assert.ok(manifest.stats.questionCount >= 1);

      // listBackups ile listeleme ve bütünlük testi
      const backupsList = listBackups(tempBackupsDir);
      assert.ok(backupsList.length >= 1);
      const found = backupsList.find(b => b.id === backupRes.backupId);
      assert.ok(found, 'Olusturulan yedek listBackups tarafindan bulunmali');
      assert.strictEqual(found.isValid, true);
      assert.strictEqual(found.type, 'full_archive');
    });

    await itAsync('Test 57: Bozuk veya sahte yedeklerin reddedilmesi ve path traversal guvenlik engeli', async () => {
      // 1. Bozuk veritabanı içeren sahte bir yedek klasörü oluştur
      const corruptDir = path.join(tempBackupsDir, 'backup_corrupt_test');
      fs.mkdirSync(path.join(corruptDir, 'database'), { recursive: true });
      fs.writeFileSync(path.join(corruptDir, 'database', 'osym_soru_merkezi.db'), 'NOT_A_VALID_SQLITE_FILE_CORRUPT');

      const backupsList = listBackups(tempBackupsDir);
      const corruptItem = backupsList.find(b => b.id === 'backup_corrupt_test');
      assert.ok(corruptItem, 'Bozuk klasor listede partial_directory olarak gorunmeli');
      assert.strictEqual(corruptItem.isValid, false, 'Manifesti eksik veya bozuk klasor isValid=false olmali');

      // 2. Bozuk yedeği geri yüklemeye çalış -> Bütünlük kontrolünde reddedilmeli
      await assert.rejects(
        async () => {
          await restoreBackup('backup_corrupt_test', {
            customBackupsDir: tempBackupsDir,
            customPdfDir: tempPdfStorageDir,
            customDbPath: tempDbPath,
          });
        },
        /bütünlük kontrolünü geçemedi|açılamadı|bozuk/i
      );

      // 3. Path Traversal denemesi engellenmeli
      await assert.rejects(
        async () => {
          await restoreBackup('../../etc/passwd', {
            customBackupsDir: tempBackupsDir,
            customPdfDir: tempPdfStorageDir,
            customDbPath: tempDbPath,
          });
        },
        /Yetkisiz dosya yolu veya dizin geçişi/i
      );
    });

    await itAsync('Test 58: Guvenli geri yukleme, verilerin donusu ve otomatik pre_restore snapshot olusumu', async () => {
      assert.ok(phase14BackupId, 'Test 56 yedek kimligi mevcut olmali');

      // 1. Mevcut aktif soru sayısını al
      const questionsBefore = getQuestions({}).length;

      // 2. Aktif veritabanına yeni bir geçici soru ekle (soru sayısı +1 olacak)
      const subjects = getSubjects({});
      const sub = subjects[0];
      const tempQ = saveExtractedQuestion({
        examType: sub.exam_type,
        subjectId: sub.id,
        questionText: 'Test 58 Geri yukleme oncesi eklenen yeni soru metnidir?',
        options: { A: '1', B: '2', C: '3', D: '4', E: '5' },
        correctAnswer: 'C',
      });
      assert.ok(tempQ.questionId > 0);

      const questionsAfterAdd = getQuestions({}).length;
      assert.strictEqual(questionsAfterAdd, questionsBefore + 1, 'Aktif veritabanina soru eklenmis olmali');

      // 3. Test 56'da alinan yedegi geri yukle
      const restoreRes = await restoreBackup(phase14BackupId, {
        customBackupsDir: tempBackupsDir,
        customPdfDir: tempPdfStorageDir,
        customDbPath: tempDbPath,
      });

      assert.strictEqual(restoreRes.success, true);
      assert.strictEqual(restoreRes.backupId, phase14BackupId);
      assert.ok(restoreRes.preRestoreSnapshotId && restoreRes.preRestoreSnapshotId.startsWith('pre_restore_'), 'Otomatik guvenlik snapshot kimligi donmeli');

      // 4. Veritabanının yedek anındaki durumuna döndüğünü doğrula (geçici soru artık olmamalı)
      const questionsAfterRestore = getQuestions({}).length;
      assert.strictEqual(questionsAfterRestore, questionsBefore, 'Geri yukleme sonrasi soru sayisi yedek anindaki haline donmeli');
      assert.strictEqual(getQuestionById(tempQ.questionId), null, 'Yedek aninda olmayan gecici soru temizlenmis olmali');

      // 5. pre_restore güvenlik yedeğinin fiziksel olarak oluştuğunu doğrula
      const snapshotDir = path.join(tempBackupsDir, restoreRes.preRestoreSnapshotId);
      assert.ok(fs.existsSync(snapshotDir), 'pre_restore guvenlik kopyasi dizini olusmus olmali');
      assert.ok(fs.existsSync(path.join(snapshotDir, 'backup_manifest.json')), 'pre_restore manifesti olusmus olmali');

      // 6. listBackups listesinde hem asıl yedeğin hem de pre_restore snapshot'ın geçerli olarak yer aldığını doğrula
      const updatedList = listBackups(tempBackupsDir);
      const snapItem = updatedList.find(b => b.id === restoreRes.preRestoreSnapshotId);
      assert.ok(snapItem, 'pre_restore snapshot listBackups tarafindan gorunmeli');
      assert.strictEqual(snapItem.isValid, true);
      assert.strictEqual(snapItem.isPreRestoreSnapshot, true);
    });

    // =========================================================================
    // PHASE 15 — PDF ÜZERİNDEN GÖRSEL KIRPMA VE SORULARA BAĞLAMA TESTLERİ
    // =========================================================================

    it('Test 59: Migration v5: questions tablosunda image_path kolonu, indeksi ve schema_version dogrulamasi', () => {
      const db = getDb();
      const columns = db.prepare("PRAGMA table_info('questions')").all();
      const imgCol = columns.find(c => c.name === 'image_path');
      assert.ok(imgCol, 'questions tablosunda image_path kolonu bulunmali');
      assert.strictEqual(imgCol.type.toUpperCase(), 'TEXT');

      const indexes = db.prepare("PRAGMA index_list('questions')").all();
      const imgIdx = indexes.find(i => i.name === 'idx_questions_image_path');
      assert.ok(imgIdx, 'idx_questions_image_path indeksi bulunmali');

      const versionRow = db.prepare('SELECT MAX(version) as max_v FROM schema_version').get();
      assert.ok(versionRow.max_v >= 5, 'Sema versiyonu en az 5 olmali');
    });

    it('Test 60: saveCroppedImage ile guvenli gorsel kaydetme, format/boyut denetimi, dataUrl ve path traversal engeli', () => {
      // 1. Gecerli minimal 1x1 PNG base64 verisi
      const samplePngBase64 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      
      const saveRes = saveCroppedImage({
        base64Data: samplePngBase64,
        customImagesDir: tempImagesDir,
      });

      assert.strictEqual(saveRes.success, true);
      assert.ok(saveRes.fileName.startsWith('fig_') && saveRes.fileName.endsWith('.png'));
      assert.ok(fs.existsSync(saveRes.filePath), 'Fiziksel gorsel dosyasi olusmus olmali');
      assert.strictEqual(fs.statSync(saveRes.filePath).size, saveRes.fileSize);

      // 2. getImageDataUrl ile gorselin diskten okunup dataUrl seklinde alinmasi
      const getRes = getImageDataUrl(saveRes.fileName, tempImagesDir);
      assert.strictEqual(getRes.success, true);
      assert.ok(getRes.dataUrl.startsWith('data:image/png;base64,'));

      // 3. Desteklenmeyen format reddedilmeli
      assert.throws(() => {
        saveCroppedImage({
          base64Data: 'data:text/plain;base64,SGVsbG8gV29ybGQ=',
          customImagesDir: tempImagesDir,
        });
      }, /Desteklenmeyen görsel formatı/i);

      // 4. Path traversal ve gecersiz dosya adi guvenlik engeli
      assert.throws(() => {
        sanitizeImagePath('../../malicious.exe');
      }, /Geçersiz görsel dosya adı/i);

      const traversalRes = getImageDataUrl('../outside.png', tempImagesDir);
      assert.strictEqual(traversalRes.success, false);
    });

    it('Test 61: Soruya gorsel baglama, sorgularda image_path, guncelleme ve yetim dosya temizligi', () => {
      const db = getDb();
      const sub = getSubjects({})[0];

      // 1. Yeni gorsel uret
      const pngData = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      const img1 = saveCroppedImage({ base64Data: pngData, customImagesDir: tempImagesDir });
      const img2 = saveCroppedImage({ base64Data: pngData, customImagesDir: tempImagesDir });

      // 2. Soru aktarirken imagePath ile kaydet
      const saveRes = saveExtractedQuestion({
        examType: sub.exam_type,
        subjectId: sub.id,
        questionText: 'Bu soru gorselli bir cografya sorusudur?',
        options: { A: 'A1', B: 'B1', C: 'C1', D: 'D1', E: 'E1' },
        correctAnswer: 'A',
        imagePath: img1.fileName,
      });

      const qId = saveRes.questionId;
      assert.ok(qId > 0);

      // 3. getQuestionById ve getQuestions ile gorsel yolunun geldigini dogrula
      const qFetched = getQuestionById(qId);
      assert.strictEqual(qFetched.image_path, img1.fileName);

      const allList = getQuestions({ keyword: 'gorselli' });
      assert.ok(allList.length >= 1);
      assert.strictEqual(allList[0].image_path, img1.fileName);

      // 4. Yanlis cozum yaparak getMistakes uzerinde de image_path dogrula
      recordAttempt({ questionId: qId, selectedOption: 'C', timeSpentSeconds: 15 });
      const mistakes = getMistakes();
      const mQ = mistakes.find(m => m.id === qId);
      assert.ok(mQ, 'Soru yanlislarda bulunmali');
      assert.strictEqual(mQ.image_path, img1.fileName);

      // 5. Favoriye ekleyerek getFavorites uzerinde de dogrula
      toggleFavorite(qId);
      const favs = getFavorites();
      const fQ = favs.find(f => f.id === qId);
      assert.ok(fQ, 'Soru favorilerde bulunmali');
      assert.strictEqual(fQ.image_path, img1.fileName);

      // 6. updateQuestion ile gorseli img2 ile degistir -> img1 dosyasinin yetim kalip silindigini dogrula
      const img1Path = path.join(tempImagesDir, img1.fileName);
      assert.ok(fs.existsSync(img1Path), 'Degisimden once img1 var olmali');

      updateQuestion(qId, { imagePath: img2.fileName }, tempImagesDir);
      assert.strictEqual(getQuestionById(qId).image_path, img2.fileName);
      assert.strictEqual(fs.existsSync(img1Path), false, 'img1 baska soruya bagli olmadigi icin diskten silinmeli');

      // 7. Paylasilan gorsel koruma testi: qId ve qId2 ayni img2'yi kullansin
      const img2Path = path.join(tempImagesDir, img2.fileName);
      const saveRes2 = saveExtractedQuestion({
        examType: sub.exam_type,
        subjectId: sub.id,
        questionText: 'Ayni gorseli paylasan ikinci soru metni?',
        options: { A: '1', B: '2', C: '3', D: '4', E: '5' },
        correctAnswer: 'B',
        imagePath: img2.fileName,
      });
      const qId2 = saveRes2.questionId;

      // qId sorusunu sil -> img2 hala qId2 tarafindan kullanildigi icin diskten SILINMEMELI
      deleteQuestion(qId, tempImagesDir);
      assert.ok(fs.existsSync(img2Path), 'Paylasilan gorsel diger soru var oldugu surece diskte korunmali');

      // qId2 sorusundan removeImageFromQuestion cagir -> artik hicbir soru kalmadigi icin diskten silinmeli
      removeImageFromQuestion(qId2, tempImagesDir);
      assert.strictEqual(getQuestionById(qId2).image_path, null);
      assert.strictEqual(fs.existsSync(img2Path), false, 'Hicbir soru kalmadiginda yetim dosya diskten silinmeli');

      // Temizlik: qId2'yi de kaldir
      deleteQuestion(qId2, tempImagesDir);
    });

    await itAsync('Test 62: Yedekleme ve geri yukleme akisinda data/images klasorunun tam entegrasyonu', async () => {
      // 1. tempImagesDir icine ozel bir test gorseli koyalim
      const pngData = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      const crop = saveCroppedImage({ base64Data: pngData, customImagesDir: tempImagesDir });
      assert.ok(fs.existsSync(crop.filePath));

      // Soruya bagla
      const sub = getSubjects({})[0];
      const qSave = saveExtractedQuestion({
        examType: sub.exam_type,
        subjectId: sub.id,
        questionText: 'Yedekleme test sorusu gorselli ornek soru metni?',
        options: { A: 'A', B: 'B', C: 'C', D: 'D', E: 'E' },
        correctAnswer: 'A',
        imagePath: crop.fileName,
      });

      // 2. Yedek al
      const backupRes = await createBackup({
        customBackupsDir: tempBackupsDir,
        customPdfDir: tempPdfStorageDir,
        customImagesDir: tempImagesDir,
        note: 'Test 62 Gorsel Entegrasyonlu Yedek',
      });

      assert.strictEqual(backupRes.success, true);
      const backupImgPath = path.join(tempBackupsDir, backupRes.backupId, 'images', crop.fileName);
      assert.ok(fs.existsSync(backupImgPath), 'Yedek icinde images klasorunde gorsel bulunmali');

      // Manifest icinde gorsel sayisi kontrolu
      const manifestPath = path.join(tempBackupsDir, backupRes.backupId, 'backup_manifest.json');
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      assert.ok(manifest.stats.copiedImageFiles >= 1, 'Manifest kopyalanan gorsel sayisi en az 1 olmali');

      // 3. tempImagesDir icindeki gorseli silelim ve geri yukleme yapalim
      fs.unlinkSync(crop.filePath);
      assert.strictEqual(fs.existsSync(crop.filePath), false);

      const restoreRes = await restoreBackup(backupRes.backupId, {
        customBackupsDir: tempBackupsDir,
        customPdfDir: tempPdfStorageDir,
        customImagesDir: tempImagesDir,
        customDbPath: tempDbPath,
      });

      assert.strictEqual(restoreRes.success, true);
      // Geri yukleme sonrasi dosyanin yerine geri geldigini dogrula
      assert.ok(fs.existsSync(crop.filePath), 'Geri yukleme sonrasi gorsel dosyasi geri gelmis olmali');
      const restoredQ = getQuestionById(qSave.questionId);
      assert.strictEqual(restoredQ.image_path, crop.fileName, 'Soru ve gorsel iliskisi korunmali');

      // Temizlik
      deleteQuestion(qSave.questionId, tempImagesDir);
    });

    // -------------------------------------------------------------
    // PHASE 18: PDF SORU AYRIŞTIRMA KALİTESİ VE CEVAP ANAHTARI TESTLERİ
    // -------------------------------------------------------------

    it('Test 63: Adaptif koordinat ve baslik/altbilgi filtreleme (Aşama 18)', () => {
      const { isHeaderOrFooterItem } = require('../src/extractor/pdfExtractor');
      const vHeight = 1091; // 2024 KPSS sayfa boyutu
      const vWidth = 750;

      // Gerçek üstbilgi (y = 1016 pt)
      const headerItem = { str: '2024-KPSS Ön Lisans/GY', transform: [1, 0, 0, 1, 59, 1016] };
      assert.strictEqual(isHeaderOrFooterItem(headerItem, vHeight, vWidth), true, 'Üstbilgi filtrelenmeli');

      // Gerçek sayfa numarası ve altbilgi (y = 122 pt)
      const footerItem = { str: 'Diğer sayfaya geçiniz', transform: [1, 0, 0, 1, 585, 122] };
      const pageNumItem = { str: '2', transform: [1, 0, 0, 1, 369, 123] };
      assert.strictEqual(isHeaderOrFooterItem(footerItem, vHeight, vWidth), true, 'Altbilgi yönlendirmesi filtrelenmeli');
      assert.strictEqual(isHeaderOrFooterItem(pageNumItem, vHeight, vWidth), true, 'Alt sayfa numarası filtrelenmeli');

      // Normal soru metni (y = 690 pt)
      const questionItem = { str: 'Hubble Uzay Teleskobu yaklaşık 8000 yıl önce...', transform: [1, 0, 0, 1, 425, 690] };
      assert.strictEqual(isHeaderOrFooterItem(questionItem, vHeight, vWidth), false, 'Normal soru satırı filtrelenmemeli');
    });

    it('Test 64: Soru ici DOĞRU CEVAP ayrıştırma ve şık sızıntılarını engelleme (Aşama 18)', () => {
      const { parseOptionsFromLines } = require('../src/extractor/pdfExtractor');
      const rawLines = [
        'A) Belirtisiz nesne - zarf tümleci',
        'B) Özne - belirtili nesne',
        'C) Özne - zarf tümleci',
        'D) Belirtisiz nesne - yer tamlayıcısı',
        'E) Özne - belirtisiz nesne DOĞRU CEVAP: B 9 Diğer sayfaya geçiniz',
      ];

      const res = parseOptionsFromLines(rawLines);
      assert.strictEqual(res.inQuestionAnswer, 'B', 'Soru içindeki DOĞRU CEVAP B olarak yakalanmalı');
      assert.strictEqual(res.options.E, 'Özne - belirtisiz nesne', 'E seçeneğinden DOĞRU CEVAP ve sayfa artığı temizlenmeli');
      assert.ok(!res.options.E.includes('DOĞRU CEVAP'), 'DOĞRU CEVAP metni şıkta kalmamalı');
      assert.ok(!res.options.E.includes('Diğer sayfaya geçiniz'), 'Altbilgi metni şıkta kalmamalı');
    });

    it('Test 65: Yatay dizilmiş eksik/formüllü seçeneklerin birbirine karışmasını engelleme (Aşama 18)', () => {
      const { parseOptionsFromLines } = require('../src/extractor/pdfExtractor');
      // Geometri veya mat sorusu: B ve D şıkları görsel/vektör olduğu için metin katmanında boş
      const inlineLines = [
        'A) 3 B) C) 4 D) E) 58 60 GENEL YETENEK TESTİ BİTTİ',
      ];

      const res = parseOptionsFromLines(inlineLines);
      assert.strictEqual(res.options.A, '3', 'A seçeneği 3 olmalı');
      assert.strictEqual(res.options.B, '', 'B seçeneği boş (görsel) kalmalı, C seçeneğini yutmamalı');
      assert.strictEqual(res.options.C, '4', 'C seçeneği 4 olmalı');
      assert.strictEqual(res.options.D, '', 'D seçeneği boş kalmalı, E seçeneğini yutmamalı');
      assert.ok(!res.options.E.includes('GENEL YETENEK'), 'Test bitti metni temizlenmeli');
    });

    it('Test 66: Çok bölümlü (GY ve GK) Cevap Anahtarı haritalama ve oturum izolasyonu (Aşama 18)', () => {
      const { extractAnswerKeys } = require('../src/extractor/pdfExtractor');
      // Sayfa 34 formatında 1-60 GY ve 1-60 GK tablosu
      const lines = [
        '1. E 2. A 3. C 4. D 5. C 6. B 7. E 8. B',
        '1. D 2. A 3. A 4. C 5. B 6. B 7. C 8. A',
        'Genel Yetenek Genel Kültür'
      ];

      const res = extractAnswerKeys(lines);
      assert.ok(res._sections, '_sections haritası oluşmalı');
      assert.strictEqual(res._sections.GY[8], 'B', 'Genel Yetenek 8. soru B olmalı');
      assert.strictEqual(res._sections.GK[8], 'A', 'Genel Kültür 8. soru A olmalı');
      assert.notStrictEqual(res._sections.GY[8], res._sections.GK[8], 'GY ve GK birbirinin üzerine yazılmamalı');
    });

    it('Test 67: Telif sayfalarındaki boş/sahte soru bloklarının filtrelenmesi (Aşama 18)', () => {
      const { parseRawQuestionBlock } = require('../src/extractor/pdfExtractor');
      // Telif sayfasından kalan sahte blok (Soru metni yok, şık yok)
      const dummyBlock = {
        questionNumber: 13,
        lines: ['13', 'Diğer sayfaya geçiniz']
      };

      const parsedDummy = parseRawQuestionBlock(dummyBlock, { pageNumber: 5 });
      assert.strictEqual(parsedDummy, null, 'Boş/sahte blok elenmeli (null dönmeli)');

      // Gerçek soru bloğu
      const realBlock = {
        questionNumber: 8,
        lines: [
          '8 Hubble Uzay Teleskobu devasa bir yıldıza ait kalıntıları keşfetti.',
          'Bu cümlenin öge dizilişi aşağıdakilerin hangisinde verilmiştir?',
          'A) Özne - yüklem',
          'B) Nesne - yüklem',
          'C) Zarf - yüklem',
          'D) Dolaylı - yüklem',
          'E) Özne - nesne - yüklem DOĞRU CEVAP: B'
        ]
      };

      const parsedReal = parseRawQuestionBlock(realBlock, { pageNumber: 4 });
      assert.ok(parsedReal !== null, 'Gerçek soru ayrıştırılmalı');
      assert.strictEqual(parsedReal.questionNumber, 8);
      assert.strictEqual(parsedReal.correctAnswer, 'B');
      assert.strictEqual(parsedReal.confidence, 'Yüksek');
    });

    await itAsync('Test 68: Gerçek 2024 KPSS Ön Lisans PDF uçtan uca ayrıştırma ve kalite denetimi (Aşama 18)', async () => {
      const { extractQuestionsFromPdf } = require('../src/extractor/pdfExtractor');
      const kpssPdfPath = path.resolve(__dirname, '..', 'data', 'pdf-archive', '523a626d5758_KPSS_2024__n_Lisans.pdf');
      
      if (fs.existsSync(kpssPdfPath)) {
        const extResult = await extractQuestionsFromPdf(kpssPdfPath, {
          examType: 'KPSS',
          year: 2024,
          session: 'Ön Lisans'
        });

        assert.strictEqual(extResult.success, true);
        // ÖSYM %10 kitapçığında yalnızca ~10 gerçek soru yayınlanmıştır, 114 sahte soru üretilmemelidir!
        assert.ok(extResult.stagingQuestions.length >= 8 && extResult.stagingQuestions.length <= 15, 
          `Gerçek yayınlanan soru sayısı makul aralıkta olmalı (~10), gerçek: ${extResult.stagingQuestions.length}`);

        // Başlık, altbilgi ve DOĞRU CEVAP sızıntısı olmadığını doğrula
        for (const q of extResult.stagingQuestions) {
          assert.ok(!q.questionText.includes('2024-KPSS Ön Lisans'), 'Soru kökünde sınav başlığı olmamalı');
          assert.ok(!q.questionText.includes('Diğer sayfaya geçiniz'), 'Soru kökünde altbilgi olmamalı');
          for (const optVal of Object.values(q.options)) {
            assert.ok(!optVal.includes('DOĞRU CEVAP'), 'Seçeneklerde DOĞRU CEVAP olmamalı');
            assert.ok(!optVal.includes('Diğer sayfaya geçiniz'), 'Seçeneklerde altbilgi olmamalı');
            assert.ok(!optVal.includes('TEST BİTTİ'), 'Seçeneklerde TEST BİTTİ olmamalı');
          }
        }

        // Soru 8 ve Soru 18 gibi bilinen soruların cevap anahtarlarını doğrula
        const q8 = extResult.stagingQuestions.find(q => q.questionNumber === 8);
        if (q8) {
          assert.strictEqual(q8.correctAnswer, 'B', 'Soru 8 doğru cevabı B olmalı');
          assert.strictEqual(q8.confidence, 'Yüksek', 'Soru 8 güvenilirlik skoru Yüksek olmalı');
        }

        const q18 = extResult.stagingQuestions.find(q => q.questionNumber === 18);
        if (q18) {
          assert.strictEqual(q18.correctAnswer, 'A', 'Soru 18 doğru cevabı A olmalı');
        }
      }
    });

    // -------------------------------------------------------------
    // PHASE 19: YKS TYT PDF SORU AYRIŞTIRMA VE CEVAP ANAHTARI TESTLERİ
    // -------------------------------------------------------------

    it('Test 69: Sınav yönergelerinin (Türkçe Testi, Bu testte 40 soru vardır vb.) soru olarak kaydedilmemesi (Aşama 19)', () => {
      const { isHeaderOrFooterItem, extractQuestionBlocksFromLines } = require('../src/extractor/pdfExtractor');

      // 1. isHeaderOrFooterItem denetimi
      const dir1 = { str: '1. Bu testte 40 soru vardır.', transform: [1, 0, 0, 1, 47, 772] };
      const dir2 = { str: '2. Cevaplarınızı, cevap kâğıdının Türkçe Testi için ayrılan kısmına işaretleyiniz.', transform: [1, 0, 0, 1, 47, 750] };
      const dir3 = { str: 'Başarılar dileriz.', transform: [1, 0, 0, 1, 100, 500] };
      const dir4 = { str: 'TEMEL MATEMATİK TESTİ', transform: [1, 0, 0, 1, 200, 800] };

      assert.strictEqual(isHeaderOrFooterItem(dir1, 864, 595), true, 'Testte 40 soru vardır filtrelenmeli');
      assert.strictEqual(isHeaderOrFooterItem(dir2, 864, 595), true, 'Cevap kâğıdı yönergesi filtrelenmeli');
      assert.strictEqual(isHeaderOrFooterItem(dir3, 864, 595), true, 'Başarılar dileriz filtrelenmeli');
      assert.strictEqual(isHeaderOrFooterItem(dir4, 864, 595), true, 'Test başlığı filtrelenmeli');

      // 2. extractQuestionBlocksFromLines satır akışında yönerge sızıntısı engeli
      const lines = [
        '1. Bu testte 40 soru vardır.',
        '2. Cevaplarınızı, cevap kâğıdının Türkçe Testi için ayrılan kısmına işaretleyiniz.',
        '1. Gerçek birinci soru metni burada başlıyor?',
        'A) Seçenek bir',
        'B) Seçenek iki',
        'C) Seçenek üç',
        'D) Seçenek dört',
        'E) Seçenek beş'
      ];

      const questions = extractQuestionBlocksFromLines(lines, { pageNumber: 3 });
      assert.strictEqual(questions.length, 1, 'Yalnızca 1 gerçek soru çıkmalı; yönergeler soru olmamalı');
      assert.strictEqual(questions[0].questionNumber, 1);
      assert.ok(questions[0].questionText.includes('Gerçek birinci soru'));
      assert.ok(!questions[0].questionText.includes('40 soru vardır'));
    });

    it('Test 70: Ortak paragraf yönergelerinin ilgili sorulara bağlanması ve soru başlangıcı sayılmaması (Aşama 19)', () => {
      const { extractQuestionBlocksFromLines } = require('../src/extractor/pdfExtractor');

      const lines = [
        '35 - 36. soruları aşağıdaki parçaya göre cevaplayınız.',
        'Geçmişi derinleştirmek hatta unutulmaya yüz tutmuş yönelimleri içgüdüleriyle âdeta baştan yaratmak kimi sanatçıların alın yazısında vardır.',
        '35. Bu parçaya göre Raoul Ubac ile ilgili aşağıdakilerden hangisi söylenebilir?',
        'A) Seçenek 35 A',
        'B) Seçenek 35 B',
        'C) Seçenek 35 C',
        'D) Seçenek 35 D',
        'E) Seçenek 35 E',
        '36. Bu parçada altı çizili ifade sanatçının hangi yönüne işaret etmektedir?',
        'A) Seçenek 36 A',
        'B) Seçenek 36 B',
        'C) Seçenek 36 C',
        'D) Seçenek 36 D',
        'E) Seçenek 36 E'
      ];

      const questions = extractQuestionBlocksFromLines(lines, { pageNumber: 15 });
      assert.strictEqual(questions.length, 2, 'Yalnızca 35 ve 36 numaralı sorular çıkmalı');
      assert.strictEqual(questions[0].questionNumber, 35);
      assert.strictEqual(questions[1].questionNumber, 36);

      // Ortak parçanın her iki soruya da iliştirildiğini doğrula
      assert.ok(questions[0].questionText.includes('Geçmişi derinleştirmek'), 'Soru 35 parçayı içermeli');
      assert.ok(questions[0].questionText.includes('Raoul Ubac ile ilgili'), 'Soru 35 kendi kökünü içermeli');
      assert.ok(questions[1].questionText.includes('Geçmişi derinleştirmek'), 'Soru 36 parçayı içermeli');
      assert.ok(questions[1].questionText.includes('altı çizili ifade'), 'Soru 36 kendi kökünü içermeli');
    });

    it('Test 71: Cümle içi sayılar (12 fazladır, 3 demet) ve Roma rakamlarının soru başlangıcı sayılmaması (Aşama 19)', () => {
      const { extractQuestionBlocksFromLines } = require('../src/extractor/pdfExtractor');

      const lines = [
        '3. Bir matematik kitabının aşağıda bir kısmı gösterilen sayfasındaki 1. işlemin sonucu 2. işlemin sonucundan',
        '12 fazladır.',
        'Buna göre 3. işlemin sonucu 4. işlemin sonucunun kaç katına eşittir?',
        'I. Birinci öncül',
        'II. İkinci öncül',
        'A) 9 B) 16 C) 24 D) 30 E) 36'
      ];

      const questions = extractQuestionBlocksFromLines(lines, { pageNumber: 24 });
      assert.strictEqual(questions.length, 1, '12 fazladır veya Roma rakamları yeni soru üretmemeli, tek soru çıkmalı');
      assert.strictEqual(questions[0].questionNumber, 3);
      assert.ok(questions[0].questionText.includes('12 fazladır'), '12 fazladır metni soru kökünde korunmalı');
      assert.ok(questions[0].questionText.includes('I. Birinci öncül'), 'Roma rakamı öncülleri korunmalı');
      assert.strictEqual(questions[0].options.A, '9');
      assert.strictEqual(questions[0].options.E, '36');
    });

    it('Test 72: 4 Sütunlu YKS TYT Cevap Anahtarı (Türkçe, Sosyal, Matematik, Fen) ayrıştırma (Aşama 19)', () => {
      const { extractAnswerKeysFromPageItems } = require('../src/extractor/pdfExtractor');

      // TYT Page 43 yapısında örnek mock öğeler
      const mockItems = [
        // Başlıklar
        { str: 'TÜRKÇE TESTİ', transform: [1, 0, 0, 1, 70, 742] },
        { str: 'SOSYAL BİLİMLER TESTİ', transform: [1, 0, 0, 1, 178, 742] },
        { str: 'TEMEL MATEMATİK TESTİ', transform: [1, 0, 0, 1, 305, 742] },
        { str: 'FEN BİLİMLERİ TESTİ', transform: [1, 0, 0, 1, 445, 742] },
        // Türkçe 1. B, 2. C
        { str: '1.', transform: [1, 0, 0, 1, 94, 720] },
        { str: 'B', transform: [1, 0, 0, 1, 111, 720] },
        { str: '2.', transform: [1, 0, 0, 1, 94, 706] },
        { str: 'C', transform: [1, 0, 0, 1, 111, 706] },
        // Sosyal 1. A, 2. E
        { str: '1.', transform: [1, 0, 0, 1, 223, 720] },
        { str: 'A', transform: [1, 0, 0, 1, 240, 720] },
        { str: '2.', transform: [1, 0, 0, 1, 223, 706] },
        { str: 'E', transform: [1, 0, 0, 1, 240, 706] },
        // Matematik 1. D, 2. B
        { str: '1.', transform: [1, 0, 0, 1, 353, 720] },
        { str: 'D', transform: [1, 0, 0, 1, 370, 720] },
        { str: '2.', transform: [1, 0, 0, 1, 353, 706] },
        { str: 'B', transform: [1, 0, 0, 1, 370, 706] },
        // Fen 1. B, 2. A
        { str: '1.', transform: [1, 0, 0, 1, 482, 720] },
        { str: 'B', transform: [1, 0, 0, 1, 499, 720] },
        { str: '2.', transform: [1, 0, 0, 1, 482, 706] },
        { str: 'A', transform: [1, 0, 0, 1, 499, 706] },
      ];

      const res = extractAnswerKeysFromPageItems(mockItems, { width: 595, height: 864 });
      assert.ok(res._sections, '_sections haritası oluşmalı');
      assert.strictEqual(res._sections.TURKCE[1], 'B', 'Türkçe 1 B olmalı');
      assert.strictEqual(res._sections.SOSYAL[1], 'A', 'Sosyal 1 A olmalı');
      assert.strictEqual(res._sections.MATEMATIK[1], 'D', 'Matematik 1 D olmalı');
      assert.strictEqual(res._sections.FEN[1], 'B', 'Fen 1 B olmalı');
      assert.strictEqual(res._totalKeysCount, 8, 'Toplam 8 anahtar algılanmalı');
    });

    await itAsync('Test 73: Gerçek 2025 TYT PDF kitapçığı üzerinde uçtan uca soru çıkarma ve cevap eşleşmesi (Aşama 19)', async () => {
      const { extractQuestionsFromPdf } = require('../src/extractor/pdfExtractor');
      const tytPdfPath = path.resolve(__dirname, '..', 'data', 'pdf-archive', 'a6da56f8c067_tyt-2025.pdf');

      if (fs.existsSync(tytPdfPath)) {
        const extResult = await extractQuestionsFromPdf(tytPdfPath, {
          examType: 'YKS',
          year: 2025,
          session: 'TYT',
          startPage: 3,
          endPage: 43
        });

        assert.strictEqual(extResult.success, true);
        assert.strictEqual(extResult.standardQuestionsCount, 120, 'Standart soru sayısı 120 olmalı');
        assert.strictEqual(extResult.alternativeQuestionsCount, 5, 'Din muafiyeti alternatif soru sayısı 5 olmalı');
        assert.strictEqual(extResult.totalQuestionsExtracted, 125, 'TYT 2025 toplam 125 soru olmalı (120 standart + 5 Din muafiyeti alternatifi)');
        assert.strictEqual(extResult.answerKeysFoundCount, 125, 'TYT 2025 cevap anahtarında 125 yanıt bulunmalı');

        // Ders bazlı soru sayılarını doğrula
        const bySection = {};
        for (const q of extResult.stagingQuestions) {
          bySection[q.session] = (bySection[q.session] || 0) + 1;
        }

        assert.strictEqual(bySection['Türkçe'], 40, 'Türkçe 40 soru olmalı');
        assert.strictEqual(bySection['Sosyal Bilimler'], 25, 'Sosyal Bilimler 25 soru olmalı');
        assert.strictEqual(bySection['Temel Matematik'], 40, 'Temel Matematik 40 soru olmalı');
        assert.strictEqual(bySection['Fen Bilimleri'], 20, 'Fen Bilimleri 20 soru olmalı');

        // Yönerge ve cevap anahtarı satırlarının soruya karışmadığını doğrula
        for (const q of extResult.stagingQuestions) {
          assert.ok(!q.questionText.includes('Bu testte 40 soru vardır'), 'Yönerge metni soru kökünde olmamalı');
          assert.ok(!q.questionText.includes('cevap kâğıdının'), 'Cevap kâğıdı yönergesi soru kökünde olmamalı');
          assert.ok(!q.questionText.includes('cevap kağıdının'), 'Cevap kağıdı yönergesi soru kökünde olmamalı');
          assert.ok(!q.questionText.includes('Başarılar dileriz'), 'Başarılar dileriz soru kökünde olmamalı');
          assert.ok(q.questionText.trim().length >= 10, 'Soru kökü en az 10 karakter olmalı, boş/sahte soru olmamalı');
          assert.ok(q.hasAnswerKey && q.correctAnswer, `${q.session} Soru ${q.questionNumber} cevap anahtarı ile eşleşmeli`);
        }

        // Muafiyet sorularının doğrulaması (21-25)
        const altQuestions = extResult.stagingQuestions.filter(q => q.isAlternative);
        assert.strictEqual(altQuestions.length, 5, 'Tam 5 adet muafiyet sorusu bulunmalı');
        for (const aq of altQuestions) {
          assert.strictEqual(aq.session, 'Sosyal Bilimler');
          assert.strictEqual(aq.suggestedSubjectName, 'Felsefe');
          assert.ok(aq.questionNumber >= 21 && aq.questionNumber <= 25);
          assert.strictEqual(aq.isExemptAlternative, true);
        }
      }
    });

    it('Test 74: isInstructionLine ile yönerge ve sahte satırların kesin engellenmesi (Aşama 20)', () => {
      const { isInstructionLine } = require('../src/extractor/pdfExtractor');
      assert.strictEqual(isInstructionLine('1. Bu testte 40 soru vardır.'), true);
      assert.strictEqual(isInstructionLine('2. Cevaplarınızı, cevap kâğıdının Türkçe Testi için ayrılan kısmına işaretleyiniz.'), true);
      assert.strictEqual(isInstructionLine('2. Cevaplarınızı cevap kağıdının Türkçe Testi için ayrılan kısmına işaretleyiniz.'), true);
      assert.strictEqual(isInstructionLine('Başarılar dileriz.'), true);
      assert.strictEqual(isInstructionLine('TÜRKÇE TESTİ'), true);
      assert.strictEqual(isInstructionLine('SOSYAL BİLİMLER TESTİ'), true);
      assert.strictEqual(isInstructionLine('TEMEL MATEMATİK TESTİ'), true);
      assert.strictEqual(isInstructionLine('FEN BİLİMLERİ TESTİ'), true);
      assert.strictEqual(isInstructionLine('1. B  2. C  3. A'), true);
      assert.strictEqual(isInstructionLine('16-20. soruları Din Kültürü ve Ahlak Bilgisi dersini yasal olarak almak zorunda olanlar cevaplayacaktır.'), true);
      assert.strictEqual(isInstructionLine('ÖSYM'), true);
      assert.strictEqual(isInstructionLine('Her hakkı saklıdır. ÖSYM yazılı izni olmadan basılamaz.'), true);
      // Gerçek soru başlangıcı veya öncüller instruction sayılmamalı
      assert.strictEqual(isInstructionLine('İnsanın gelişiminde edebiyatın rolü büyüktür.'), false);
      assert.strictEqual(isInstructionLine('1. Searle Çin Odası Argümanında neyi savunur?'), false);
    });

    it('Test 75: extractQuestionBlocksFromLines içinde yönergelerin soru başlangıcı sayılmaması (Aşama 20)', () => {
      const { extractQuestionBlocksFromLines } = require('../src/extractor/pdfExtractor');
      const lines = [
        'TÜRKÇE TESTİ',
        '1. Bu testte 40 soru vardır.',
        '2. Cevaplarınızı, cevap kâğıdının Türkçe Testi için ayrılan kısmına işaretleyiniz.',
        '1. İnsanın gelişiminde edebiyatın etkisinin dolaylı ve kısıtlı olduğunu düşünmeye yatkınız.',
        'A) Birinci seçenek',
        'B) İkinci seçenek',
        'C) Üçüncü seçenek',
        'D) Dördüncü seçenek',
        'E) Beşinci seçenek',
        '2. İkinci soru kökü burada yer alır.',
        'A) Seçenek A',
        'B) Seçenek B',
        'C) Seçenek C',
        'D) Seçenek D',
        'E) Seçenek E'
      ];

      const questions = extractQuestionBlocksFromLines(lines, {
        pageNumber: 3,
        defaultExamType: 'YKS',
        defaultYear: 2025,
        defaultSession: 'TYT'
      });

      assert.strictEqual(questions.length, 2, 'Yönergeler soru sayılmamalı, tam 2 soru çıkmalı');
      assert.strictEqual(questions[0].questionNumber, 1, 'İlk soru 1 olmalı');
      assert.ok(!questions[0].questionText.includes('Bu testte 40 soru vardır'), 'Yönerge 1. sorunun metnine karışmamalı');
      assert.ok(!questions[0].questionText.includes('cevap kâğıdının'), 'Yönerge 1. sorunun metnine karışmamalı');
      assert.strictEqual(questions[1].questionNumber, 2, 'İkinci soru 2 olmalı');
    });

    // Temizlik
    closeDatabase();
    if (fs.existsSync(samplePdfPath1)) try { fs.unlinkSync(samplePdfPath1); } catch (e) {}
    if (fs.existsSync(samplePdfPath2)) try { fs.unlinkSync(samplePdfPath2); } catch (e) {}
    if (fs.existsSync(tempPdfStorageDir)) try { fs.rmSync(tempPdfStorageDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }); } catch (e) {}
    if (fs.existsSync(tempBackupsDir)) try { fs.rmSync(tempBackupsDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }); } catch (e) {}
    if (fs.existsSync(tempImagesDir)) try { fs.rmSync(tempImagesDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }); } catch (e) {}
    if (fs.existsSync(tempDbPath)) try { fs.unlinkSync(tempDbPath); } catch (e) {}

    console.log(`\nSONUC: Tum Phase 15 testleri basariyla tamamlandi (${passed}/${total} PASS)`);
    process.exit(0);
  } catch (error) {
    closeDatabase();
    if (fs.existsSync(samplePdfPath1)) try { fs.unlinkSync(samplePdfPath1); } catch (e) {}
    if (fs.existsSync(samplePdfPath2)) try { fs.unlinkSync(samplePdfPath2); } catch (e) {}
    if (fs.existsSync(tempPdfStorageDir)) try { fs.rmSync(tempPdfStorageDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }); } catch (e) {}
    if (fs.existsSync(tempBackupsDir)) try { fs.rmSync(tempBackupsDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }); } catch (e) {}
    if (fs.existsSync(tempImagesDir)) try { fs.rmSync(tempImagesDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }); } catch (e) {}
    if (fs.existsSync(tempDbPath)) try { fs.unlinkSync(tempDbPath); } catch (e) {}

    console.error('\nTEST BASARISIZ OLDU:', error.message);
    process.exit(1);
  }
}

runTests();
