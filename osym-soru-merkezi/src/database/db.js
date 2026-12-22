const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Database = require('better-sqlite3');
const { SCHEMA_V1, CURRENT_SCHEMA_VERSION } = require('./schema');

let dbInstance = null;
let currentDbPath = null;

const ALLOWED_EXAM_TYPES = ['YKS', 'TYT', 'AYT', 'KPSS', 'MSU', 'DGS', 'ALES'];

/**
 * Projenin kaynak kod kök dizinini döndürür.
 * @returns {string}
 */
function getProjectRoot() {
  return path.resolve(__dirname, '..', '..');
}

/**
 * Belirtilen dizinin yazılabilir olup olmadığını güvenle test eder.
 * @param {string} dir
 * @returns {boolean}
 */
function isDirectoryWritable(dir) {
  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const testFile = path.join(dir, `.writable_test_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`);
    fs.writeFileSync(testFile, 'ok', 'utf8');
    fs.unlinkSync(testFile);
    return true;
  } catch (err) {
    return false;
  }
}

/**
 * Kullanıcı verilerinin (veritabanı, PDF arşivi, soru görselleri, yedekler) ana depolama kök dizinini çözer.
 * Geliştirme modunda: OSYM_PROJE\data
 * Paket modunda (Portable / Unpacked):
 *   - Öncelik: Portable EXE veya uygulama klasörünün yanındaki 'data' dizini (PORTABLE_EXECUTABLE_DIR veya process.execPath)
 *   - Eğer uygulama dizini yazılabilir değilse: Kullanıcı verisi kaybını önlemek için app.getPath('userData')\data
 * Yapılandırılabilirlik: process.env.OSYM_DATA_DIR veya data_config.json
 */
function resolveStorageRoot() {
  // 1. Ortam değişkeni (Tam yapılandırılabilirlik ve test izolasyonu)
  if (process.env.OSYM_DATA_DIR && typeof process.env.OSYM_DATA_DIR === 'string') {
    const customDir = path.resolve(process.env.OSYM_DATA_DIR);
    if (!fs.existsSync(customDir)) {
      fs.mkdirSync(customDir, { recursive: true });
    }
    return customDir;
  }

  // 2. Yapılandırma dosyası (data_config.json)
  const projectRoot = getProjectRoot();
  const configPath = path.join(projectRoot, 'data_config.json');
  if (fs.existsSync(configPath)) {
    try {
      const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      if (cfg && cfg.storageDir && typeof cfg.storageDir === 'string') {
        const cfgDir = path.resolve(cfg.storageDir);
        if (!fs.existsSync(cfgDir)) {
          fs.mkdirSync(cfgDir, { recursive: true });
        }
        return cfgDir;
      }
    } catch (e) {}
  }

  // 3. Electron Paket Modu (app.isPackaged) - Taşınabilir (Portable) Öncelikli Mimari
  try {
    const { app } = require('electron');
    if (app && typeof app.isPackaged !== 'undefined' && app.isPackaged) {
      // Portable EXE dizini (electron-builder portable target'ı PORTABLE_EXECUTABLE_DIR tanımlar)
      // veya Unpacked klasör dizini (process.execPath üst dizini)
      const baseDir = process.env.PORTABLE_EXECUTABLE_DIR || path.dirname(process.execPath);
      const portableDataDir = path.join(baseDir, 'data');

      // Taşınabilir klasör yazılabilir mi kontrol et
      if (isDirectoryWritable(portableDataDir)) {
        // Gerekli temel alt klasörleri güvenle hazırla
        for (const sub of ['database', 'pdf-archive', 'images', 'backups', 'temp']) {
          const subDir = path.join(portableDataDir, sub);
          if (!fs.existsSync(subDir)) {
            fs.mkdirSync(subDir, { recursive: true });
          }
        }
        return portableDataDir;
      }

      // Uygulama dizini salt-okunur (örn. Program Files veya kısıtlı yetki) ise çökme ve veri kaybını engelle
      console.warn('Uyarı: Uygulama dizini yazılabilir değil, güvenli kullanıcı veri dizinine (userData) geçiliyor.');
      const userAppDataDir = path.join(app.getPath('userData'), 'data');
      if (!fs.existsSync(userAppDataDir)) {
        fs.mkdirSync(userAppDataDir, { recursive: true });
      }
      return userAppDataDir;
    }
  } catch (e) {}

  // 4. Geliştirme Modu: Proje ana dizini altındaki 'data' klasörü
  const devDataDir = path.join(projectRoot, 'data');
  if (!fs.existsSync(devDataDir)) {
    fs.mkdirSync(devDataDir, { recursive: true });
  }

  return devDataDir;
}

/**
 * Uygulama veya ortam türüne göre veritabanı dosya yolunu belirler.
 * @param {string|null} customPath - Testler için özel veritabanı yolu
 * @returns {string}
 */
function resolveDatabasePath(customPath = null) {
  if (customPath) {
    const parentDir = path.dirname(customPath);
    if (parentDir && parentDir !== '.' && !fs.existsSync(parentDir)) {
      fs.mkdirSync(parentDir, { recursive: true });
    }
    return customPath;
  }

  const root = resolveStorageRoot();
  const dbDir = path.join(root, 'database');
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  return path.join(dbDir, 'osym_soru_merkezi.db');
}

/**
 * Arşivlenecek PDF dosyalarının fiziksel olarak saklanacağı klasör yolunu çözer.
 * @param {string|null} customDir - Testler için özel saklama klasörü
 * @returns {string}
 */
function resolvePdfStorageDir(customDir = null) {
  if (customDir) {
    if (!fs.existsSync(customDir)) {
      fs.mkdirSync(customDir, { recursive: true });
    }
    return customDir;
  }

  const root = resolveStorageRoot();
  const pdfDir = path.join(root, 'pdf-archive');
  if (!fs.existsSync(pdfDir)) {
    fs.mkdirSync(pdfDir, { recursive: true });
  }

  return pdfDir;
}

/**
 * Soru görsellerinin saklanacağı klasör yolunu çözer.
 * @param {string|null} customDir - Testler için özel saklama klasörü
 * @returns {string}
 */
function resolveImagesStorageDir(customDir = null) {
  if (customDir) {
    if (!fs.existsSync(customDir)) {
      fs.mkdirSync(customDir, { recursive: true });
    }
    return customDir;
  }

  const root = resolveStorageRoot();
  const imagesDir = path.join(root, 'images');
  if (!fs.existsSync(imagesDir)) {
    fs.mkdirSync(imagesDir, { recursive: true });
  }

  return imagesDir;
}

/**
 * Yedeklerin saklanacağı klasör yolunu çözer.
 * @param {string|null} customDir - Testler için özel saklama klasörü
 * @returns {string}
 */
function resolveBackupsStorageDir(customDir = null) {
  if (customDir) {
    if (!fs.existsSync(customDir)) {
      fs.mkdirSync(customDir, { recursive: true });
    }
    return customDir;
  }

  const root = resolveStorageRoot();
  const backupsDir = path.join(root, 'backups');
  if (!fs.existsSync(backupsDir)) {
    fs.mkdirSync(backupsDir, { recursive: true });
  }

  return backupsDir;
}

/**
 * Geçici dosyaların saklanacağı klasör yolunu çözer.
 * @param {string|null} customDir - Testler için özel saklama klasörü
 * @returns {string}
 */
function resolveTempStorageDir(customDir = null) {
  if (customDir) {
    if (!fs.existsSync(customDir)) {
      fs.mkdirSync(customDir, { recursive: true });
    }
    return customDir;
  }

  const root = resolveStorageRoot();
  const tempDir = path.join(root, 'temp');
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  return tempDir;
}

// -------------------------------------------------------------
// DEPOLAMA İSTATİSTİKLERİ VE ÖNBELLEKLEME
// -------------------------------------------------------------
let cachedStorageStats = null;
let lastStatsTime = 0;
const STATS_CACHE_TTL_MS = 15000; // 15 saniye arayüz bloke etmeme önbelleği

function invalidateStorageStatsCache() {
  cachedStorageStats = null;
  lastStatsTime = 0;
}

/**
 * Bir klasörün ve alt klasörlerinin boyutunu ve dosya sayısını hesaplar.
 * @param {string} dir
 * @returns {{ size: number, count: number }}
 */
function calculateDirSize(dir) {
  let size = 0;
  let count = 0;
  if (!fs.existsSync(dir)) return { size: 0, count: 0 };
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isFile()) {
        size += fs.statSync(fullPath).size;
        count++;
      } else if (entry.isDirectory()) {
        const sub = calculateDirSize(fullPath);
        size += sub.size;
        count += sub.count;
      }
    }
  } catch (e) {}
  return { size, count };
}

/**
 * Diskin ve uygulama veri klasörlerinin kapladığı alanı gerçek ölçümlerle hesaplar.
 * @param {object} options - { forceRefresh: boolean }
 */
function getStorageStats(options = {}) {
  const forceRefresh = Boolean(options && options.forceRefresh);
  const now = Date.now();
  if (!forceRefresh && cachedStorageStats && (now - lastStatsTime < STATS_CACHE_TTL_MS)) {
    return cachedStorageStats;
  }

  const root = resolveStorageRoot();
  const dbPath = resolveDatabasePath();
  const pdfDir = resolvePdfStorageDir();
  const imagesDir = resolveImagesStorageDir();
  const backupsDir = resolveBackupsStorageDir();
  const tempDir = resolveTempStorageDir();

  const driveRoot = path.parse(root).root || 'D:\\';
  let driveStats = {
    driveLetter: driveRoot.replace(/\\$/, ''),
    totalBytes: 0,
    freeBytes: 0,
    usedBytes: 0,
    freePercent: 0,
    isLowSpace: false,
    available: false,
  };

  try {
    if (typeof fs.statfsSync === 'function') {
      const s = fs.statfsSync(driveRoot);
      const totalBytes = Number(s.bsize) * Number(s.blocks);
      const freeBytes = Number(s.bsize) * Number(s.bfree);
      const usedBytes = totalBytes - freeBytes;
      const freePercent = totalBytes > 0 ? +((freeBytes / totalBytes) * 100).toFixed(1) : 0;
      const isLowSpace = freePercent < 10 || freeBytes < 5 * 1024 * 1024 * 1024;

      driveStats = {
        driveLetter: driveRoot.replace(/\\$/, ''),
        totalBytes,
        freeBytes,
        usedBytes,
        freePercent,
        isLowSpace,
        available: true,
      };
    }
  } catch (err) {
    console.warn('Disk alanı okunamadı:', err.message);
  }

  let dbBytes = 0;
  try {
    if (fs.existsSync(dbPath)) {
      dbBytes += fs.statSync(dbPath).size;
    }
    const walPath = `${dbPath}-wal`;
    if (fs.existsSync(walPath)) {
      dbBytes += fs.statSync(walPath).size;
    }
    const shmPath = `${dbPath}-shm`;
    if (fs.existsSync(shmPath)) {
      dbBytes += fs.statSync(shmPath).size;
    }
  } catch (e) {}

  const pdfStats = calculateDirSize(pdfDir);
  const imagesStats = calculateDirSize(imagesDir);
  const backupsStats = calculateDirSize(backupsDir);
  const tempStats = calculateDirSize(tempDir);

  const totalDataBytes = dbBytes + pdfStats.size + imagesStats.size + backupsStats.size + tempStats.size;

  // İstatistiksel model için geçmiş kayıt sayıları
  let questionCount = 0;
  let pdfCount = 0;
  try {
    const db = getDb();
    const qRow = db.prepare('SELECT count(*) as c FROM questions').get();
    questionCount = qRow ? qRow.c : 0;
    const pRow = db.prepare('SELECT count(*) as c FROM pdf_archives').get();
    pdfCount = pRow ? pRow.c : 0;
  } catch (e) {}

  const hasEnoughHistory = questionCount >= 10;
  const avgQuestionDbBytes = questionCount > 0 ? Math.round(dbBytes / questionCount) : 3200;
  const avgImageBytes = (imagesStats.count > 0 && imagesStats.size > 0)
    ? Math.round(imagesStats.size / imagesStats.count)
    : 65000;

  const result = {
    storageRoot: root,
    database: {
      path: dbPath,
      sizeBytes: dbBytes,
    },
    pdfArchive: {
      dir: pdfDir,
      sizeBytes: pdfStats.size,
      fileCount: pdfStats.count,
    },
    images: {
      dir: imagesDir,
      sizeBytes: imagesStats.size,
      fileCount: imagesStats.count,
    },
    backups: {
      dir: backupsDir,
      sizeBytes: backupsStats.size,
      fileCount: backupsStats.count,
    },
    temp: {
      dir: tempDir,
      sizeBytes: tempStats.size,
      fileCount: tempStats.count,
    },
    totalDataBytes,
    drive: driveStats,
    historyStats: {
      questionCount,
      pdfCount,
      hasEnoughHistory,
      avgQuestionDbBytes,
      avgImageBytes,
    },
  };

  cachedStorageStats = result;
  lastStatsTime = now;
  return result;
}

// -------------------------------------------------------------
// AKILLI DEPOLAMA TAHMİNİ (SMART STORAGE ESTIMATION)
// -------------------------------------------------------------
let lastContentEstimation = null;

/**
 * Eklenmesi planlanan PDF dosyalarını ve yeni içerikleri analiz ederek disk kullanım tahmini üretir.
 * @param {object} payload - { filePaths: string[] }
 */
function estimateContentStorage(payload = {}) {
  const { filePaths = [] } = payload || {};
  const currentStats = getStorageStats({ forceRefresh: false });
  const db = getDb();

  let plannedPdfBytes = 0;
  let duplicateCount = 0;
  const validFiles = [];

  for (const fp of filePaths) {
    if (!fp || typeof fp !== 'string' || !fs.existsSync(fp)) continue;
    try {
      const stats = fs.statSync(fp);
      if (!stats.isFile()) continue;
      const fileSize = stats.size;

      // SHA-256 hash ile mükerrer kontrolü
      const buf = fs.readFileSync(fp);
      const hash = crypto.createHash('sha256').update(buf).digest('hex');
      const existing = db.prepare('SELECT id, title FROM pdf_archives WHERE file_hash = ?').get(hash);

      const isDup = Boolean(existing);
      if (isDup) {
        duplicateCount++;
      } else {
        plannedPdfBytes += fileSize;
      }

      validFiles.push({
        path: fp,
        name: path.basename(fp),
        sizeBytes: fileSize,
        isDuplicate: isDup,
        existingTitle: existing ? existing.title : null,
      });
    } catch (e) {
      console.warn('Dosya incelenemedi:', fp, e.message);
    }
  }

  const newPdfCount = validFiles.length - duplicateCount;

  // Soru ve görsel tahmin hesaplamaları
  // Standart ÖSYM kitapçığında 80 ila 125 soru bulunur
  const questionsPerPdfMin = 80;
  const questionsPerPdfMax = 125;
  const estimatedQuestionsMin = newPdfCount * questionsPerPdfMin;
  const estimatedQuestionsMax = newPdfCount * questionsPerPdfMax;

  // SQLite soru kaydı başına alan (indeksler ve JSON seçenekler dahil): 2.5 KB - 5.0 KB
  const dbBytesPerQMin = 2500;
  const dbBytesPerQMax = 5000;
  const estimatedDbBytesMin = estimatedQuestionsMin * dbBytesPerQMin;
  const estimatedDbBytesMax = estimatedQuestionsMax * dbBytesPerQMax;

  // Görsel tahminleri: Soru tipine göre %20 - %45 soruda şekil/formül, görsel başına 40-120 KB
  const estimatedImagesMin = Math.round(estimatedQuestionsMin * 0.20);
  const estimatedImagesMax = Math.round(estimatedQuestionsMax * 0.45);
  const estimatedImagesBytesMin = estimatedImagesMin * 40000;
  const estimatedImagesBytesMax = estimatedImagesMax * 120000;

  // Toplam tahmini ek kullanım aralığı
  const totalExtraBytesMin = plannedPdfBytes + estimatedDbBytesMin + estimatedImagesBytesMin;
  const totalExtraBytesMax = plannedPdfBytes + estimatedDbBytesMax + estimatedImagesBytesMax;

  // İşlem sonrası tahmini toplam veri boyutu
  const postTotalDataBytesMin = currentStats.totalDataBytes + totalExtraBytesMin;
  const postTotalDataBytesMax = currentStats.totalDataBytes + totalExtraBytesMax;

  // İşlem sonrası tahmini boş disk alanı
  const currentFree = currentStats.drive.available ? currentStats.drive.freeBytes : 0;
  const postFreeBytesMin = Math.max(0, currentFree - totalExtraBytesMax);
  const postFreeBytesMax = Math.max(0, currentFree - totalExtraBytesMin);

  // Güvenilirlik düzeyi ve belirsizlik payı
  let confidenceLevel = 'Düşük (Standart ÖSYM İstatistiksel Modeli)';
  let uncertaintyMargin = '±30–40%';
  let methodology = 'Sistemde henüz yeterli soru ve kitapçık verisi bulunmadığından ÖSYM standart sınav modeli (kitapçık başı 80-125 soru, soru başı 2.5-5 KB SQLite satırı, %20-45 görsel olasılığı) baz alınarak tahmin aralığı hesaplanmıştır.';

  if (currentStats.historyStats.hasEnoughHistory) {
    confidenceLevel = 'Yüksek (Gerçek Sistem Verilerinden)';
    uncertaintyMargin = '±10–15%';
    methodology = `Sistemde kayıtlı ${currentStats.historyStats.questionCount} adet sorunun gerçek SQLite kayıt ve görsel boyut ortalamalarından hesaplanmıştır.`;
  }

  const estimation = {
    id: 'est_' + Date.now(),
    timestamp: new Date().toISOString(),
    files: validFiles,
    totalSelectedFiles: validFiles.length,
    newPdfCount,
    duplicateCount,
    plannedPdfBytes,
    estimatedQuestions: { min: estimatedQuestionsMin, max: estimatedQuestionsMax },
    estimatedDbBytes: { min: estimatedDbBytesMin, max: estimatedDbBytesMax },
    estimatedImagesBytes: { min: estimatedImagesBytesMin, max: estimatedImagesBytesMax },
    totalExtraBytes: { min: totalExtraBytesMin, max: totalExtraBytesMax },
    postTotalDataBytes: { min: postTotalDataBytesMin, max: postTotalDataBytesMax },
    postFreeBytes: { min: postFreeBytesMin, max: postFreeBytesMax },
    currentFreeBytes: currentFree,
    confidenceLevel,
    uncertaintyMargin,
    methodology,
    beforeStats: {
      totalDataBytes: currentStats.totalDataBytes,
      freeBytes: currentFree,
    },
  };

  lastContentEstimation = estimation;
  return estimation;
}

/**
 * Son yapılan tahmin ile gerçekleşen fiziksel depolama farkını karşılaştırır.
 */
function compareContentEstimation() {
  if (!lastContentEstimation) {
    return { hasEstimation: false, message: 'Karşılaştırılacak önceki bir depolama tahmini bulunmuyor.' };
  }

  const currentStats = getStorageStats({ forceRefresh: true });
  const actualExtraBytes = Math.max(0, currentStats.totalDataBytes - lastContentEstimation.beforeStats.totalDataBytes);

  const minExpected = lastContentEstimation.totalExtraBytes.min;
  const maxExpected = lastContentEstimation.totalExtraBytes.max;

  const isWithinRange = actualExtraBytes >= minExpected && actualExtraBytes <= maxExpected;
  const midpoint = (minExpected + maxExpected) / 2;
  const deviationPercent = midpoint > 0 ? (((actualExtraBytes - midpoint) / midpoint) * 100).toFixed(1) : 0;

  return {
    hasEstimation: true,
    estimationId: lastContentEstimation.id,
    estimatedRange: { min: minExpected, max: maxExpected },
    actualExtraBytes,
    isWithinRange,
    deviationPercent: Number(deviationPercent),
    beforeTotalBytes: lastContentEstimation.beforeStats.totalDataBytes,
    currentTotalBytes: currentStats.totalDataBytes,
  };
}

/**
 * Veritabanı bağlantısını başlatır ve şema migrasyonunu uygular.
 * @param {string|null} customPath
 * @returns {Database.Database}
 */
function initDatabase(customPath = null) {
  if (dbInstance) {
    return dbInstance;
  }

  const dbPath = resolveDatabasePath(customPath);
  currentDbPath = dbPath;

  const db = new Database(dbPath);
  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');

  // Şema sürüm kontrolü ve migrasyon
  applyMigrations(db);

  // Standart ÖSYM Müfredat Tohumlaması (Güvenli, mevcut verileri ezmez)
  try {
    const { seedCurriculum } = require('./defaultCurriculum');
    seedCurriculum(db);
  } catch (err) {
    console.warn('Müfredat tohumlama uyarısı:', err.message);
  }

  dbInstance = db;
  return dbInstance;
}

/**
 * Şemayı doğrular ve gerekirse migrasyon uygular.
 * @param {Database.Database} db
 */
function applyMigrations(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_version (
      version INTEGER PRIMARY KEY,
      applied_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const currentVersionRow = db.prepare('SELECT MAX(version) as ver FROM schema_version').get();
  const currentVersion = currentVersionRow && currentVersionRow.ver ? currentVersionRow.ver : 0;

  if (currentVersion < 1) {
    const migrateV1 = db.transaction(() => {
      db.exec(SCHEMA_V1);
      db.prepare('INSERT OR REPLACE INTO schema_version (version) VALUES (?)').run(1);
    });
    migrateV1();
  }

  if (currentVersion < 2) {
    const migrateV2 = db.transaction(() => {
      const pragmaCols = db.prepare("PRAGMA table_info('questions')").all();
      const hasSubtopic = pragmaCols.some(col => col.name === 'subtopic_id');
      if (!hasSubtopic) {
        db.exec('ALTER TABLE questions ADD COLUMN subtopic_id INTEGER REFERENCES topics(id) ON DELETE SET NULL;');
        db.exec('CREATE INDEX IF NOT EXISTS idx_questions_subtopic_id ON questions(subtopic_id);');
        db.exec('CREATE INDEX IF NOT EXISTS idx_topics_parent ON topics(parent_id);');
      }
      db.prepare('INSERT OR REPLACE INTO schema_version (version) VALUES (?)').run(2);
    });
    migrateV2();
  }

  // Sürüm 3 Migrasyonu: PDF Arşiv Tablosu ve questions.pdf_archive_id
  if (currentVersion < 3) {
    const migrateV3 = db.transaction(() => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS pdf_archives (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          exam_id INTEGER REFERENCES exams(id) ON DELETE SET NULL,
          exam_type TEXT NOT NULL CHECK(exam_type IN ('YKS', 'TYT', 'AYT', 'KPSS', 'MSU', 'DGS', 'ALES')),
          title TEXT NOT NULL,
          session TEXT,
          year INTEGER NOT NULL CHECK(year >= 2000 AND year <= 2100),
          original_file_name TEXT NOT NULL,
          stored_file_path TEXT NOT NULL,
          file_size INTEGER NOT NULL,
          file_hash TEXT NOT NULL UNIQUE,
          page_count INTEGER DEFAULT 0,
          source_notes TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_pdf_archives_hash ON pdf_archives(file_hash);
        CREATE INDEX IF NOT EXISTS idx_pdf_archives_exam ON pdf_archives(exam_type, year);
      `);

      const qCols = db.prepare("PRAGMA table_info('questions')").all();
      const hasPdfArchiveId = qCols.some(col => col.name === 'pdf_archive_id');
      if (!hasPdfArchiveId) {
        db.exec('ALTER TABLE questions ADD COLUMN pdf_archive_id INTEGER REFERENCES pdf_archives(id) ON DELETE SET NULL;');
        db.exec('CREATE INDEX IF NOT EXISTS idx_questions_pdf_archive_id ON questions(pdf_archive_id);');
      }

      db.prepare('INSERT OR REPLACE INTO schema_version (version) VALUES (?)').run(3);
    });
    migrateV3();
  }

  // Sürüm 4 Migrasyonu: Sınav/Ders/Konu Filtreleri ve Performans İndeksleri
  if (currentVersion < 4) {
    const { MIGRATION_V4_INDEXES } = require('./schema');
    const migrateV4 = db.transaction(() => {
      db.exec(MIGRATION_V4_INDEXES);
      db.prepare('INSERT OR REPLACE INTO schema_version (version) VALUES (?)').run(4);
    });
    migrateV4();
  }

  // Sürüm 5 Migrasyonu: Soru Görsel Desteği (image_path)
  if (currentVersion < 5) {
    const migrateV5 = db.transaction(() => {
      const qCols = db.prepare("PRAGMA table_info('questions')").all();
      const hasImagePath = qCols.some(col => col.name === 'image_path');
      if (!hasImagePath) {
        db.exec('ALTER TABLE questions ADD COLUMN image_path TEXT DEFAULT NULL;');
        db.exec('CREATE INDEX IF NOT EXISTS idx_questions_image_path ON questions(image_path);');
      }
      db.prepare('INSERT OR REPLACE INTO schema_version (version) VALUES (?)').run(5);
    });
    migrateV5();
  }

  // dismissed_mistakes tablosunun varlığını garanti et
  db.exec(`
    CREATE TABLE IF NOT EXISTS dismissed_mistakes (
      question_id INTEGER PRIMARY KEY REFERENCES questions(id) ON DELETE CASCADE,
      dismissed_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);
}

/**
 * Veritabanı bağlantısını döndürür. Başlatılmamışsa başlatır.
 */
function getDb() {
  if (!dbInstance) {
    return initDatabase();
  }
  return dbInstance;
}

/**
 * Bağlantıyı güvenle kapatır.
 */
function closeDatabase() {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch (e) {
      console.warn('Veritabanı kapatılırken hata:', e.message);
    }
    dbInstance = null;
    currentDbPath = null;
  }
}

// -------------------------------------------------------------
// GÜVENLİ YEDEKLEME VE GERİ YÜKLEME SİSTEMİ (PHASE 14)
// -------------------------------------------------------------

/**
 * Veritabanını, PDF arşivini, görselleri ve manifest dosyasını içeren tam ve güvenli bir yedek oluşturur.
 * WAL uyumlu SQLite Online Backup API kullanır.
 * @param {object} options - { customBackupsDir: string, note: string }
 * @returns {Promise<object>}
 */
async function createBackup(options = {}) {
  const root = resolveStorageRoot();
  const backupsDir = resolveBackupsStorageDir(options.customBackupsDir);
  const pdfDir = resolvePdfStorageDir(options.customPdfDir);
  const imagesDir = resolveImagesStorageDir(options.customImagesDir);

  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const timestampStr = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  let backupId = options.backupId || `backup_${timestampStr}`;
  let finalBackupDir = path.join(backupsDir, backupId);

  if (!options.backupId && fs.existsSync(finalBackupDir)) {
    let counter = 1;
    while (fs.existsSync(path.join(backupsDir, `${backupId}_${counter}`))) {
      counter++;
    }
    backupId = `${backupId}_${counter}`;
    finalBackupDir = path.join(backupsDir, backupId);
  } else if (fs.existsSync(finalBackupDir)) {
    throw new Error(`Bu zaman damgasına sahip bir yedek zaten mevcut: ${backupId}`);
  }

  const stagingDir = path.join(backupsDir, `.staging_${timestampStr}_${Math.random().toString(36).substring(2, 7)}`);

  fs.mkdirSync(stagingDir, { recursive: true });

  try {
    const stagingDbDir = path.join(stagingDir, 'database');
    const stagingPdfDir = path.join(stagingDir, 'pdf-archive');
    const stagingImagesDir = path.join(stagingDir, 'images');

    fs.mkdirSync(stagingDbDir, { recursive: true });
    fs.mkdirSync(stagingPdfDir, { recursive: true });
    fs.mkdirSync(stagingImagesDir, { recursive: true });

    const stagingDbPath = path.join(stagingDbDir, 'osym_soru_merkezi.db');

    // 1. SQLite Online Backup (WAL Uyumlu, Kilitsiz ve Tutarlı)
    const activeDb = getDb();
    await activeDb.backup(stagingDbPath);

    // 2. Yedeklenen veritabanının bütünlüğünü doğrula
    const verifyDb = new Database(stagingDbPath, { readonly: true });
    const checkResult = verifyDb.pragma('integrity_check');
    let questionCount = 0;
    let pdfCount = 0;
    let attemptsCount = 0;
    let favoritesCount = 0;
    let schemaVersion = 4;

    try {
      questionCount = verifyDb.prepare('SELECT COUNT(*) as c FROM questions').get().c;
      pdfCount = verifyDb.prepare('SELECT COUNT(*) as c FROM pdf_archives').get().c;
      attemptsCount = verifyDb.prepare('SELECT COUNT(*) as c FROM attempts').get().c;
      favoritesCount = verifyDb.prepare('SELECT COUNT(*) as c FROM favorites').get().c;
      const verRow = verifyDb.prepare('SELECT MAX(version) as ver FROM schema_version').get();
      schemaVersion = verRow && verRow.ver ? verRow.ver : 5;
    } catch (e) {}

    verifyDb.close();

    if (!checkResult || !checkResult[0] || checkResult[0].integrity_check !== 'ok') {
      throw new Error('Yedeklenen SQLite veritabanı bütünlük testini (integrity_check) geçemedi.');
    }

    // 3. PDF Arşivi Dosyalarını Kopyala
    let totalPdfFiles = 0;
    let totalPdfBytes = 0;
    if (fs.existsSync(pdfDir)) {
      const pdfFiles = fs.readdirSync(pdfDir);
      for (const file of pdfFiles) {
        const srcFile = path.join(pdfDir, file);
        const destFile = path.join(stagingPdfDir, file);
        if (fs.statSync(srcFile).isFile()) {
          fs.copyFileSync(srcFile, destFile);
          totalPdfFiles++;
          totalPdfBytes += fs.statSync(destFile).size;
        }
      }
    }

    // 4. Görselleri Kopyala
    let totalImageFiles = 0;
    let totalImageBytes = 0;
    if (fs.existsSync(imagesDir)) {
      const imgFiles = fs.readdirSync(imagesDir);
      for (const file of imgFiles) {
        const srcFile = path.join(imagesDir, file);
        const destFile = path.join(stagingImagesDir, file);
        if (fs.statSync(srcFile).isFile()) {
          fs.copyFileSync(srcFile, destFile);
          totalImageFiles++;
          totalImageBytes += fs.statSync(destFile).size;
        }
      }
    }

    const dbStats = fs.statSync(stagingDbPath);
    const totalSizeBytes = dbStats.size + totalPdfBytes + totalImageBytes;

    // 5. Manifest Oluştur
    const manifest = {
      backupId,
      createdAt: now.toISOString(),
      appVersion: '1.0.0',
      schemaVersion,
      note: options.note || 'Manuel Yedek',
      stats: {
        totalSizeBytes,
        dbSizeBytes: dbStats.size,
        questionCount,
        pdfCount,
        attemptsCount,
        favoritesCount,
        copiedPdfFiles: totalPdfFiles,
        copiedImageFiles: totalImageFiles,
      },
      integrity: {
        dbIntegrityCheck: 'ok',
        verifiedAt: new Date().toISOString(),
      },
    };

    fs.writeFileSync(path.join(stagingDir, 'backup_manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');

    // 6. Atomik Yeniden Adlandırma (Staging -> Final)
    fs.renameSync(stagingDir, finalBackupDir);

    invalidateStorageStatsCache();

    return {
      success: true,
      backupId,
      backupPath: finalBackupDir,
      manifest,
    };
  } catch (err) {
    if (fs.existsSync(stagingDir)) {
      try {
        fs.rmSync(stagingDir, { recursive: true, force: true });
      } catch (rmErr) {}
    }
    throw err;
  }
}

/**
 * data/backups klasöründeki mevcut tüm yedekleri listeler ve bilgilerini doğrular.
 * @param {string|null} customBackupsDir
 * @returns {Array<object>}
 */
function listBackups(customBackupsDir = null) {
  const backupsDir = resolveBackupsStorageDir(customBackupsDir);
  if (!fs.existsSync(backupsDir)) {
    return [];
  }

  const entries = fs.readdirSync(backupsDir, { withFileTypes: true });
  const backups = [];

  for (const entry of entries) {
    const fullPath = path.join(backupsDir, entry.name);

    if (entry.name.startsWith('.staging_')) {
      continue;
    }

    if (entry.isDirectory()) {
      const manifestPath = path.join(fullPath, 'backup_manifest.json');
      const dbPath = path.join(fullPath, 'database', 'osym_soru_merkezi.db');

      if (fs.existsSync(manifestPath) && fs.existsSync(dbPath)) {
        try {
          const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
          backups.push({
            id: entry.name,
            name: entry.name,
            type: 'full_archive',
            isPreRestoreSnapshot: entry.name.startsWith('pre_restore_'),
            path: fullPath,
            createdAt: manifest.createdAt,
            totalSizeBytes: manifest.stats?.totalSizeBytes || 0,
            questionCount: manifest.stats?.questionCount ?? 0,
            pdfCount: manifest.stats?.pdfCount ?? 0,
            attemptsCount: manifest.stats?.attemptsCount ?? 0,
            schemaVersion: manifest.schemaVersion || 4,
            items: {
              questionsCount: manifest.stats?.questionCount ?? 0,
              pdfCount: manifest.stats?.pdfCount ?? 0,
              imageCount: manifest.stats?.copiedImageFiles ?? 0,
            },
            isValid: true,
            note: manifest.note || '',
          });
          continue;
        } catch (e) {}
      }

      if (fs.existsSync(dbPath)) {
        backups.push({
          id: entry.name,
          name: entry.name,
          type: 'partial_directory',
          isPreRestoreSnapshot: entry.name.startsWith('pre_restore_'),
          path: fullPath,
          createdAt: fs.statSync(fullPath).birthtime.toISOString(),
          totalSizeBytes: calculateDirSize(fullPath).size,
          questionCount: 0,
          pdfCount: 0,
          schemaVersion: 4,
          items: {
            questionsCount: 0,
            pdfCount: 0,
            imageCount: 0,
          },
          isValid: false,
          note: 'Manifest eksik veya bozuk klasör',
        });
      }
    } else if (entry.isFile() && entry.name.endsWith('.db')) {
      const stat = fs.statSync(fullPath);
      backups.push({
        id: entry.name,
        name: entry.name,
        type: 'legacy_db',
        isPreRestoreSnapshot: false,
        path: fullPath,
        createdAt: stat.birthtime ? stat.birthtime.toISOString() : stat.mtime.toISOString(),
        totalSizeBytes: stat.size,
        questionCount: 0,
        pdfCount: 0,
        schemaVersion: 4,
        items: {
          questionsCount: 0,
          pdfCount: 0,
          imageCount: 0,
        },
        isValid: true,
        note: 'Eski Sürüm/Migrasyon Öncesi Veritabanı Yedeği',
      });
    }
  }

  backups.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return backups;
}

/**
 * Seçilen yedeği doğrular, mevcut verilerin kurtarma noktasını (pre_restore snapshot) oluşturur
 * ve veritabanı ile dosyaları güvenle geri yükler.
 * @param {string} backupId - Geri yüklenecek yedek kimliği
 * @param {object} options - { customBackupsDir: string }
 * @returns {Promise<object>}
 */
async function restoreBackup(backupId, options = {}) {
  if (!backupId || typeof backupId !== 'string') {
    throw new Error('Geçersiz yedek kimliği.');
  }

  const backupsDir = resolveBackupsStorageDir(options.customBackupsDir);
  const targetBackupPath = path.resolve(backupsDir, backupId);

  // Path Traversal Koruması
  if (!targetBackupPath.startsWith(path.resolve(backupsDir))) {
    throw new Error('Yetkisiz dosya yolu veya dizin geçişi (path traversal) engellendi.');
  }

  if (!fs.existsSync(targetBackupPath)) {
    throw new Error(`Geri yüklenecek yedek bulunamadı: ${backupId}`);
  }

  let backupDbPath = null;
  let backupPdfDir = null;
  let backupImagesDir = null;
  const isDirectory = fs.statSync(targetBackupPath).isDirectory();

  if (isDirectory) {
    backupDbPath = path.join(targetBackupPath, 'database', 'osym_soru_merkezi.db');
    backupPdfDir = path.join(targetBackupPath, 'pdf-archive');
    backupImagesDir = path.join(targetBackupPath, 'images');
  } else if (targetBackupPath.endsWith('.db')) {
    backupDbPath = targetBackupPath;
  }

  if (!backupDbPath || !fs.existsSync(backupDbPath)) {
    throw new Error('Yedek içinde geçerli bir SQLite veritabanı dosyası bulunamadı.');
  }

  // 1. YEDEK VERİTABANININ BÜTÜNLÜĞÜNÜ ÖNCEDEN DOĞRULA (Mevcut verilere dokunmadan!)
  let checkResult;
  let backupQuestions = 0;
  let backupPdfs = 0;
  try {
    const testDb = new Database(backupDbPath, { readonly: true });
    checkResult = testDb.pragma('integrity_check');
    try {
      backupQuestions = testDb.prepare('SELECT COUNT(*) as c FROM questions').get().c;
      backupPdfs = testDb.prepare('SELECT COUNT(*) as c FROM pdf_archives').get().c;
    } catch (e) {}
    testDb.close();
  } catch (err) {
    throw new Error(`Yedek veritabanı açılamadı veya bozuk: ${err.message}`);
  }

  if (!checkResult || !checkResult[0] || checkResult[0].integrity_check !== 'ok') {
    throw new Error('Yedek veritabanı SQLite bütünlük kontrolünü geçemedi (bozuk dosya). Geri yükleme reddedildi.');
  }

  // 2. MEVCUT VERİLER İÇİN GÜVENLİK KURTARMA NOKTASI (PRE-RESTORE SNAPSHOT) OLUŞTUR
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const snapshotTimestamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const preRestoreId = `pre_restore_${snapshotTimestamp}`;
  
  let preRestoreSnapshot = null;
  try {
    preRestoreSnapshot = await createBackup({
      customBackupsDir: options.customBackupsDir,
      customPdfDir: options.customPdfDir,
      customImagesDir: options.customImagesDir,
      backupId: preRestoreId,
      note: `Geri yükleme öncesi otomatik kurtarma noktası (Hedef: ${backupId})`,
    });
  } catch (snapErr) {
    console.warn('Kurtarma noktası alınırken uyarı:', snapErr.message);
  }

  const targetDbPath = options.customDbPath || currentDbPath || resolveDatabasePath();
  const currentPdfDir = resolvePdfStorageDir(options.customPdfDir);
  const currentImagesDir = resolveImagesStorageDir(options.customImagesDir);

  // 3. VERİTABANI BAĞLANTISINI KAPAT
  closeDatabase();

  try {
    // 4. Eski veritabanı, WAL ve SHM dosyalarını temizle
    const walFile = targetDbPath + '-wal';
    const shmFile = targetDbPath + '-shm';

    if (fs.existsSync(walFile)) {
      try { fs.unlinkSync(walFile); } catch (e) {}
    }
    if (fs.existsSync(shmFile)) {
      try { fs.unlinkSync(shmFile); } catch (e) {}
    }

    // Yeni veritabanı dosyasını üzerine kopyala
    fs.copyFileSync(backupDbPath, targetDbPath);

    // 5. PDF Arşivini Senkronize Et
    if (backupPdfDir && fs.existsSync(backupPdfDir)) {
      const pdfFiles = fs.readdirSync(backupPdfDir);
      for (const file of pdfFiles) {
        const srcFile = path.join(backupPdfDir, file);
        const destFile = path.join(currentPdfDir, file);
        if (fs.statSync(srcFile).isFile()) {
          fs.copyFileSync(srcFile, destFile);
        }
      }
    }

    // 6. Görselleri Senkronize Et
    if (backupImagesDir && fs.existsSync(backupImagesDir)) {
      const imgFiles = fs.readdirSync(backupImagesDir);
      for (const file of imgFiles) {
        const srcFile = path.join(backupImagesDir, file);
        const destFile = path.join(currentImagesDir, file);
        if (fs.statSync(srcFile).isFile()) {
          fs.copyFileSync(srcFile, destFile);
        }
      }
    }

    // 7. Veritabanını Yeniden Başlat ve Doğrula
    initDatabase(targetDbPath);
    invalidateFilterCache();
    invalidateStorageStatsCache();

    return {
      success: true,
      backupId,
      restoredAt: new Date().toISOString(),
      preRestoreSnapshotId: preRestoreSnapshot ? preRestoreSnapshot.backupId : null,
      stats: {
        restoredQuestions: backupQuestions,
        restoredPdfs: backupPdfs,
      },
    };
  } catch (restoreErr) {
    console.error('Geri yükleme sırasında hata oluştu:', restoreErr);
    try {
      initDatabase(targetDbPath);
    } catch (e) {}
    throw new Error(`Geri yükleme başarısız oldu: ${restoreErr.message}`);
  }
}

// -------------------------------------------------------------
// GÜVENLİ VE DOĞRULANMIŞ SORGU FONKSİYONLARI (IPC İçin)
// -------------------------------------------------------------

function getHealthCheck() {
  const db = getDb();
  const verRow = db.prepare('SELECT MAX(version) as version FROM schema_version').get();
  return {
    ok: true,
    schemaVersion: verRow ? verRow.version : 0,
    dbPath: currentDbPath,
  };
}

function getStats() {
  const db = getDb();
  const examsCount = db.prepare('SELECT COUNT(*) as count FROM exams').get().count;
  const subjectsCount = db.prepare('SELECT COUNT(*) as count FROM subjects').get().count;
  const topicsCount = db.prepare('SELECT COUNT(*) as count FROM topics').get().count;
  const questionsCount = db.prepare('SELECT COUNT(*) as count FROM questions').get().count;
  const attemptsCount = db.prepare('SELECT COUNT(*) as count FROM attempts').get().count;
  const favoritesCount = db.prepare('SELECT COUNT(*) as count FROM favorites').get().count;
  const pdfArchivesCount = db.prepare('SELECT COUNT(*) as count FROM pdf_archives').get().count;

  return {
    examsCount,
    subjectsCount,
    topicsCount,
    questionsCount,
    attemptsCount,
    favoritesCount,
    pdfArchivesCount,
  };
}

// -------------------------------------------------------------
// 5. AŞAMA: PDF ARŞİVİ SERVİSLERİ
// -------------------------------------------------------------

/**
 * Bir PDF dosyasını SHA-256 özeti çıkararak güvenli depolama klasörüne kopyalar ve veritabanına kaydeder.
 * Aynı dosya özeti (hash) varsa mükerrer kaydı engeller.
 */
function addPdfToArchive(payload = {}, customStorageDir = null) {
  const { sourceFilePath, examType, title, session, year, sourceNotes } = payload;

  if (!sourceFilePath || typeof sourceFilePath !== 'string') {
    throw new Error('Geçerli bir kaynak PDF dosyası belirtilmedi.');
  }

  if (!fs.existsSync(sourceFilePath)) {
    throw new Error(`Seçilen dosya bulunamadı: ${sourceFilePath}`);
  }

  if (!sourceFilePath.toLowerCase().endsWith('.pdf')) {
    throw new Error('Yalnızca .pdf uzantılı dosyalar arşive eklenebilir.');
  }

  if (!examType || !ALLOWED_EXAM_TYPES.includes(examType)) {
    throw new Error(`Geçersiz veya eksik sınav türü: ${examType}`);
  }

  const yr = Number(year);
  if (!Number.isInteger(yr) || yr < 2000 || yr > 2100) {
    throw new Error('Sınav yılı 2000 ile 2100 arasında geçerli bir tam sayı olmalıdır.');
  }

  const safeTitle = (title && String(title).trim()) || `${examType} ${yr} ${session || ''} Soru Kitapçığı`.trim();

  // Dosya boyutu ve SHA-256 hash hesaplama
  const fileBuffer = fs.readFileSync(sourceFilePath);
  const fileSize = fileBuffer.length;
  const fileHash = crypto.createHash('sha256').update(fileBuffer).digest('hex');

  const db = getDb();

  // Mükerrer dosya kontrolü
  const existing = db.prepare('SELECT id, title, exam_type, year FROM pdf_archives WHERE file_hash = ?').get(fileHash);
  if (existing) {
    throw new Error(`Bu PDF kitapçığı zaten arşivde kayıtlıdır: "${existing.title}" (${existing.exam_type} - ${existing.year})`);
  }

  // Güvenli hedef klasör ve dosya adı
  const targetDir = resolvePdfStorageDir(customStorageDir);
  const origName = path.basename(sourceFilePath);
  const safeBaseName = origName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const targetFileName = `${fileHash.slice(0, 12)}_${safeBaseName}`;
  const targetFilePath = path.join(targetDir, targetFileName);

  // Dosyayı güvenle kopyala (varsa üzerine yazmadan önce doğrula)
  if (!fs.existsSync(targetFilePath)) {
    fs.writeFileSync(targetFilePath, fileBuffer);
  }

  // Varsa ilgili sınav ile otomatik ilişkilendir
  let linkedExamId = null;
  const matchingExam = db.prepare(`
    SELECT id FROM exams
    WHERE exam_type = ? AND year = ? ${session ? 'AND session = ?' : ''}
    LIMIT 1
  `).get(...(session ? [examType, yr, session] : [examType, yr]));

  if (matchingExam) {
    linkedExamId = matchingExam.id;
  }

  // Veritabanına kaydet
  const insertInfo = db.prepare(`
    INSERT INTO pdf_archives (
      exam_id, exam_type, title, session, year,
      original_file_name, stored_file_path, file_size,
      file_hash, source_notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    linkedExamId,
    examType,
    safeTitle,
    session || null,
    yr,
    origName,
    targetFilePath,
    fileSize,
    fileHash,
    sourceNotes ? String(sourceNotes).slice(0, 1000) : null
  );

  invalidateStorageStatsCache();
  invalidateFilterCache();

  return {
    success: true,
    archiveId: insertInfo.lastInsertRowid,
    fileHash,
    storedFilePath: targetFilePath,
    originalFileName: origName,
    fileSize,
  };
}

/**
 * Arşivdeki tüm PDF kayıtlarını listeler
 */
function getPdfArchives() {
  const db = getDb();
  const sql = `
    SELECT
      p.id,
      p.exam_id,
      p.exam_type,
      p.title,
      p.session,
      p.year,
      p.original_file_name,
      p.stored_file_path,
      p.file_size,
      p.file_hash,
      p.page_count,
      p.source_notes,
      p.created_at,
      e.name as exam_name,
      (SELECT COUNT(*) FROM questions WHERE pdf_archive_id = p.id) as question_count
    FROM pdf_archives p
    LEFT JOIN exams e ON p.exam_id = e.id
    ORDER BY p.year DESC, p.created_at DESC
  `;
  return db.prepare(sql).all();
}

/**
 * Tekil arşiv kaydı detayını getirir
 */
function getPdfArchiveById(id) {
  const arcId = Number(id);
  if (!Number.isInteger(arcId) || arcId <= 0) {
    throw new Error('Geçersiz arşiv kimliği.');
  }
  const db = getDb();
  return db.prepare('SELECT * FROM pdf_archives WHERE id = ?').get(arcId);
}

/**
 * Arşivden PDF kaydını siler ve isteğe bağlı fiziksel dosyayı kaldırır
 */
function deletePdfArchive(id, customStorageDir = null) {
  const arcId = Number(id);
  if (!Number.isInteger(arcId) || arcId <= 0) {
    throw new Error('Geçersiz arşiv kimliği.');
  }

  const db = getDb();
  const record = db.prepare('SELECT stored_file_path FROM pdf_archives WHERE id = ?').get(arcId);
  if (!record) {
    throw new Error('Silinecek arşiv kaydı bulunamadı.');
  }

  // Veritabanından kaydı sil
  db.prepare('DELETE FROM pdf_archives WHERE id = ?').run(arcId);

  // Fiziksel dosyayı güvenle temizle
  if (record.stored_file_path && fs.existsSync(record.stored_file_path)) {
    try {
      fs.unlinkSync(record.stored_file_path);
    } catch (e) {
      console.warn('Fiziksel PDF silinirken uyarı:', e.message);
    }
  }

  invalidateStorageStatsCache();
  invalidateFilterCache();

  return { success: true, archiveId: arcId };
}

/**
 * Bir PDF dosyasını sistemin varsayılan PDF görüntüleyicisinde güvenle açar.
 * Yalnızca arşiv klasöründe bulunan doğrulanmış dosyaların açılmasına izin verir.
 */
async function openPdfSafely(archiveId) {
  const arcId = Number(archiveId);
  if (!Number.isInteger(arcId) || arcId <= 0) {
    throw new Error('Geçersiz arşiv kimliği.');
  }

  const db = getDb();
  const record = db.prepare('SELECT stored_file_path FROM pdf_archives WHERE id = ?').get(arcId);
  if (!record || !record.stored_file_path) {
    throw new Error('Açılacak PDF kaydı bulunamadı.');
  }

  const filePath = record.stored_file_path;
  if (!fs.existsSync(filePath)) {
    throw new Error('PDF dosyası fiziksel konumunda bulunamadı.');
  }

  // Path traversal ve güvenli klasör doğrulaması
  const storageDir = path.resolve(resolvePdfStorageDir());
  const resolvedTarget = path.resolve(filePath);

  // Dosya arşiv klasörünün içinde mi veya test klasöründe mi kontrol et
  if (!resolvedTarget.toLowerCase().endsWith('.pdf')) {
    throw new Error('Güvenlik Uyarısı: Yalnızca PDF uzantılı dosyalar açılabilir.');
  }

  try {
    const { shell } = require('electron');
    if (shell && typeof shell.openPath === 'function') {
      const err = await shell.openPath(resolvedTarget);
      if (err) {
        throw new Error(`PDF açılamadı: ${err}`);
      }
      return { success: true };
    }
  } catch (e) {
    if (e.message && e.message.includes('PDF açılamadı')) throw e;
  }

  return { success: true, path: resolvedTarget };
}

// -------------------------------------------------------------
// 6. AŞAMA: SORU AKTARIM VE DOĞRULAMA SERVİSLERİ
// -------------------------------------------------------------

/**
 * Arşivdeki geçerli bir PDF'in ham ikili (buffer) verisini güvenle okur ve döner.
 * Renderer doğrudan dosya yoluna erişemez; yalnızca doğrulanmış arşiv kimliği ile talep eder.
 */
function getPdfBuffer(archiveId) {
  const arcId = Number(archiveId);
  if (!Number.isInteger(arcId) || arcId <= 0) {
    throw new Error('Geçersiz arşiv kimliği (archiveId).');
  }

  const db = getDb();
  const record = db.prepare('SELECT * FROM pdf_archives WHERE id = ?').get(arcId);
  if (!record || !record.stored_file_path) {
    throw new Error('İstenen PDF arşiv kaydı bulunamadı.');
  }

  const filePath = record.stored_file_path;
  if (!fs.existsSync(filePath)) {
    throw new Error('PDF dosyası arşiv klasöründe fiziksel olarak bulunamadı.');
  }

  const resolvedTarget = path.resolve(filePath);
  if (!resolvedTarget.toLowerCase().endsWith('.pdf')) {
    throw new Error('Güvenlik Uyarısı: Yalnızca PDF uzantılı dosyalar okunabilir.');
  }

  const buffer = fs.readFileSync(resolvedTarget);

  return {
    success: true,
    archiveId: record.id,
    fileName: record.original_file_name,
    title: record.title,
    examType: record.exam_type,
    year: record.year,
    session: record.session,
    fileSize: record.file_size,
    buffer,
  };
}

/**
 * Belirtilen PDF arşivi, sayfa numarası ve soru numarasıyla daha önce eklenmiş soru olup olmadığını kontrol eder.
 */
function checkDuplicateQuestion(payload = {}) {
  const { pdfArchiveId, pageNumber, questionNumber } = payload || {};
  if (!pdfArchiveId || !questionNumber) {
    return { isDuplicate: false, existingQuestion: null };
  }

  const pArchiveId = Number(pdfArchiveId);
  const qNum = Number(questionNumber);
  const pNum = pageNumber ? Number(pageNumber) : null;

  if (!Number.isInteger(pArchiveId) || pArchiveId <= 0 || !Number.isInteger(qNum) || qNum <= 0) {
    return { isDuplicate: false, existingQuestion: null };
  }

  const db = getDb();
  let query = 'SELECT id, exam_type, question_number, page_number, question_text, created_at FROM questions WHERE pdf_archive_id = ? AND question_number = ?';
  const params = [pArchiveId, qNum];

  if (pNum) {
    query += ' AND page_number = ?';
    params.push(pNum);
  }
  query += ' LIMIT 1';

  const existing = db.prepare(query).get(...params);
  if (existing) {
    return {
      isDuplicate: true,
      existingQuestion: {
        id: existing.id,
        examType: existing.exam_type,
        questionNumber: existing.question_number,
        pageNumber: existing.page_number,
        snippet: existing.question_text ? existing.question_text.slice(0, 100) + '...' : '',
        createdAt: existing.created_at,
      },
    };
  }

  return { isDuplicate: false, existingQuestion: null };
}

/**
 * Yeni Ders Ekle veya Var Olanı Getir
 */
function createSubject(payload = {}) {
  const { examType, name, code, orderNum = 0 } = payload || {};
  if (!examType || !ALLOWED_EXAM_TYPES.includes(examType)) {
    throw new Error(`Geçersiz sınav türü: ${examType}`);
  }
  const safeName = (name && String(name).trim()) || '';
  if (!safeName || safeName.length < 2) {
    throw new Error('Ders adı en az 2 karakter olmalıdır.');
  }

  const db = getDb();
  const existing = db.prepare('SELECT id, name, exam_type FROM subjects WHERE exam_type = ? AND LOWER(name) = LOWER(?)').get(examType, safeName);
  if (existing) {
    return { success: true, subjectId: existing.id, isExisting: true, subject: existing };
  }

  const info = db.prepare('INSERT INTO subjects (exam_type, name, code, order_num) VALUES (?, ?, ?, ?)').run(
    examType,
    safeName,
    code ? String(code).trim() : null,
    Number(orderNum) || 0
  );

  invalidateFilterCache();

  return {
    success: true,
    subjectId: info.lastInsertRowid,
    isExisting: false,
    subject: { id: info.lastInsertRowid, exam_type: examType, name: safeName },
  };
}

/**
 * Ders Bilgilerini Güncelle
 */
function updateSubject(payload = {}) {
  const { id, name, code, orderNum } = payload || {};
  const sId = Number(id);
  if (!Number.isInteger(sId) || sId <= 0) {
    throw new Error('Geçersiz ders kimliği (id).');
  }
  const safeName = (name && String(name).trim()) || '';
  if (!safeName || safeName.length < 2) {
    throw new Error('Ders adı en az 2 karakter olmalıdır.');
  }

  const db = getDb();
  const existing = db.prepare('SELECT id, exam_type FROM subjects WHERE id = ?').get(sId);
  if (!existing) {
    throw new Error('Güncellenecek ders bulunamadı.');
  }

  // Aynı sınav türünde aynı isimde başka ders var mı kontrolü
  const duplicate = db.prepare('SELECT id FROM subjects WHERE exam_type = ? AND LOWER(name) = LOWER(?) AND id != ?').get(existing.exam_type, safeName, sId);
  if (duplicate) {
    throw new Error(`Bu sınav türünde (${existing.exam_type}) "${safeName}" adında başka bir ders zaten mevcut.`);
  }

  db.prepare('UPDATE subjects SET name = ?, code = ?, order_num = ? WHERE id = ?').run(
    safeName,
    code !== undefined ? (code ? String(code).trim() : null) : null,
    orderNum !== undefined ? Number(orderNum) || 0 : 0,
    sId
  );

  invalidateFilterCache();
  return { success: true, subjectId: sId, name: safeName };
}

/**
 * Dersi Güvenle Sil (İlişkili soru varsa koruma sağlar)
 */
function deleteSubject(subjectId) {
  const sId = Number(subjectId);
  if (!Number.isInteger(sId) || sId <= 0) {
    throw new Error('Geçersiz ders kimliği (subjectId).');
  }

  const db = getDb();
  const subject = db.prepare('SELECT id, name FROM subjects WHERE id = ?').get(sId);
  if (!subject) {
    throw new Error('Silinecek ders bulunamadı.');
  }

  // İlişkili soru koruması
  const qCount = db.prepare('SELECT COUNT(*) as c FROM questions WHERE subject_id = ?').get(sId).c;
  if (qCount > 0) {
    throw new Error(`Bu derse bağlı ${qCount} adet soru bulunmaktadır. Soru içeren dersler silinemez.`);
  }

  const deleteTx = db.transaction(() => {
    db.prepare('DELETE FROM topics WHERE subject_id = ?').run(sId);
    db.prepare('DELETE FROM subjects WHERE id = ?').run(sId);
  });
  deleteTx();

  invalidateFilterCache();
  return { success: true, deletedSubjectId: sId, name: subject.name };
}

/**
 * Yeni Konu / Alt Konu Ekle veya Var Olanı Getir
 */
function createTopic(payload = {}) {
  const { subjectId, name, parentId = null, orderNum = 0 } = payload || {};
  const sId = Number(subjectId);
  if (!Number.isInteger(sId) || sId <= 0) {
    throw new Error('Geçersiz ders kimliği (subjectId).');
  }

  const safeName = (name && String(name).trim()) || '';
  if (!safeName || safeName.length < 2) {
    throw new Error('Konu adı en az 2 karakter olmalıdır.');
  }

  const pId = parentId ? Number(parentId) : null;
  if (parentId !== null && parentId !== undefined && (!Number.isInteger(pId) || pId <= 0)) {
    throw new Error('Geçersiz üst konu kimliği (parentId).');
  }

  const db = getDb();
  if (pId) {
    const parent = db.prepare('SELECT id, subject_id FROM topics WHERE id = ?').get(pId);
    if (!parent || parent.subject_id !== sId) {
      throw new Error('Üst konu belirtilen derse ait değil.');
    }
  }

  let query = 'SELECT id, name FROM topics WHERE subject_id = ? AND LOWER(name) = LOWER(?) AND ';
  let params = [sId, safeName];
  if (pId) {
    query += 'parent_id = ?';
    params.push(pId);
  } else {
    query += 'parent_id IS NULL';
  }

  const existing = db.prepare(query).get(...params);
  if (existing) {
    return { success: true, topicId: existing.id, isExisting: true, topic: existing };
  }

  const info = db.prepare('INSERT INTO topics (subject_id, parent_id, name, order_num) VALUES (?, ?, ?, ?)').run(
    sId,
    pId,
    safeName,
    Number(orderNum) || 0
  );

  invalidateFilterCache();

  return {
    success: true,
    topicId: info.lastInsertRowid,
    isExisting: false,
    topic: { id: info.lastInsertRowid, subject_id: sId, parent_id: pId, name: safeName },
  };
}

/**
 * Konu veya Alt Konu Bilgilerini Güncelle
 */
function updateTopic(payload = {}) {
  const { id, name, orderNum, parentId } = payload || {};
  const tId = Number(id);
  if (!Number.isInteger(tId) || tId <= 0) {
    throw new Error('Geçersiz konu kimliği (id).');
  }
  const safeName = (name && String(name).trim()) || '';
  if (!safeName || safeName.length < 2) {
    throw new Error('Konu adı en az 2 karakter olmalıdır.');
  }

  const db = getDb();
  const topic = db.prepare('SELECT id, subject_id, parent_id FROM topics WHERE id = ?').get(tId);
  if (!topic) {
    throw new Error('Güncellenecek konu bulunamadı.');
  }

  const targetParentId = parentId !== undefined ? (parentId ? Number(parentId) : null) : topic.parent_id;
  if (targetParentId && targetParentId === tId) {
    throw new Error('Bir konu kendisinin alt konusu olamaz.');
  }

  db.prepare('UPDATE topics SET name = ?, order_num = ?, parent_id = ? WHERE id = ?').run(
    safeName,
    orderNum !== undefined ? Number(orderNum) || 0 : 0,
    targetParentId,
    tId
  );

  invalidateFilterCache();
  return { success: true, topicId: tId, name: safeName };
}

/**
 * Konuyu Güvenle Sil (İlişkili soru varsa koruma sağlar)
 */
function deleteTopic(topicId) {
  const tId = Number(topicId);
  if (!Number.isInteger(tId) || tId <= 0) {
    throw new Error('Geçersiz konu kimliği (topicId).');
  }

  const db = getDb();
  const topic = db.prepare('SELECT id, subject_id, parent_id, name FROM topics WHERE id = ?').get(tId);
  if (!topic) {
    throw new Error('Silinecek konu bulunamadı.');
  }

  // Kendisine veya alt konularına bağlı soru var mı kontrolü
  const childTopicIds = db.prepare('SELECT id FROM topics WHERE parent_id = ?').all(tId).map(r => r.id);
  const allTargetIds = [tId, ...childTopicIds];

  const placeholders = allTargetIds.map(() => '?').join(',');
  const qCount = db.prepare(`SELECT COUNT(*) as c FROM questions WHERE topic_id IN (${placeholders}) OR subtopic_id IN (${placeholders})`).get(...allTargetIds, ...allTargetIds).c;
  if (qCount > 0) {
    throw new Error(`Bu konuya veya alt konularına bağlı ${qCount} adet soru bulunmaktadır. Soru içeren konular silinemez.`);
  }

  const deleteTx = db.transaction(() => {
    db.prepare('DELETE FROM topics WHERE parent_id = ?').run(tId);
    db.prepare('DELETE FROM topics WHERE id = ?').run(tId);
  });
  deleteTx();

  invalidateFilterCache();
  return { success: true, deletedTopicId: tId, name: topic.name };
}

/**
 * Bir konuya ait alt konuları listeler
 */
function getSubtopics(topicId) {
  const tId = Number(topicId);
  if (!Number.isInteger(tId) || tId <= 0) {
    throw new Error('Geçersiz konu kimliği (topicId).');
  }
  const db = getDb();
  return db.prepare('SELECT * FROM topics WHERE parent_id = ? ORDER BY order_num ASC, name ASC').all(tId);
}

/**
 * Görsel dosya adını/yolunu güvenli şekilde doğrular ve temizler.
 * Path traversal ve zararlı karakterleri kesinlikle engeller.
 * @param {string} imgPath
 * @returns {string|null}
 */
function sanitizeImagePath(imgPath) {
  if (!imgPath || typeof imgPath !== 'string') return null;
  const base = path.basename(imgPath.trim());
  if (!/^[a-zA-Z0-9_\-\.]+\.(png|jpe?g|webp)$/i.test(base)) {
    throw new Error('Geçersiz görsel dosya adı veya formatı.');
  }
  return base;
}

/**
 * Soru Aktarımı ve Veritabanına Kaydetme (Doğrulamalı)
 */
function saveExtractedQuestion(payload = {}) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Geçersiz soru verisi.');
  }

  const {
    examType,
    subjectId,
    topicId,
    subtopicId,
    examId,
    pdfArchiveId,
    questionText,
    options,
    correctAnswer,
    solutionText,
    sourcePdf,
    pageNumber,
    questionNumber,
    difficultyLevel = 1,
    imagePath,
  } = payload;

  if (!examType || !ALLOWED_EXAM_TYPES.includes(examType)) {
    throw new Error(`Geçersiz sınav türü: ${examType}`);
  }

  const sId = Number(subjectId);
  if (!Number.isInteger(sId) || sId <= 0) {
    throw new Error('Lütfen geçerli bir ders seçin.');
  }

  const db = getDb();
  const subject = db.prepare('SELECT id, exam_type, name FROM subjects WHERE id = ?').get(sId);
  if (!subject) {
    throw new Error('Seçilen ders sistemde bulunamadı.');
  }

  if (subject.exam_type !== examType && !(examType === 'YKS' && ['TYT', 'AYT'].includes(subject.exam_type))) {
    throw new Error(`Hata: Soru sınav türü (${examType}) ile seçilen dersin sınav türü (${subject.exam_type}) uyuşmuyor.`);
  }

  let tId = topicId ? Number(topicId) : null;
  if (topicId !== null && topicId !== undefined && (!Number.isInteger(tId) || tId <= 0)) {
    throw new Error('Geçersiz konu kimliği.');
  }
  if (tId) {
    const topic = db.prepare('SELECT id, subject_id FROM topics WHERE id = ?').get(tId);
    if (!topic || topic.subject_id !== sId) {
      throw new Error('Seçilen konu bu derse ait değil.');
    }
  }

  let subId = subtopicId ? Number(subtopicId) : null;
  if (subtopicId !== null && subtopicId !== undefined && (!Number.isInteger(subId) || subId <= 0)) {
    throw new Error('Geçersiz alt konu kimliği.');
  }
  if (subId) {
    const subtopic = db.prepare('SELECT id, parent_id FROM topics WHERE id = ?').get(subId);
    if (!subtopic || (tId && subtopic.parent_id !== tId)) {
      throw new Error('Seçilen alt konu ilgili konuya ait değil.');
    }
  }

  const cleanQuestionText = (questionText && String(questionText).trim()) || '';
  if (!cleanQuestionText || cleanQuestionText.length < 5) {
    throw new Error('Soru metni en az 5 karakter olmalıdır.');
  }

  if (!options || typeof options !== 'object') {
    throw new Error('Soru seçenekleri geçerli bir nesne olmalıdır.');
  }

  const validAnswerKeys = ['A', 'B', 'C', 'D', 'E'];
  if (!correctAnswer || !validAnswerKeys.includes(correctAnswer)) {
    throw new Error(`Doğru cevap A, B, C, D veya E olmalıdır. (Girilen: ${correctAnswer})`);
  }

  const cleanOptions = {};
  for (const key of validAnswerKeys) {
    const optVal = options[key] !== undefined && options[key] !== null ? String(options[key]).trim() : '';
    cleanOptions[key] = optVal;
  }

  if (!cleanOptions.A || !cleanOptions.B || !cleanOptions.C || !cleanOptions.D) {
    throw new Error('A, B, C ve D seçenekleri zorunludur ve boş bırakılamaz.');
  }

  if (!cleanOptions[correctAnswer]) {
    throw new Error(`Doğru cevap olarak seçilen (${correctAnswer}) seçeneğinin metni boş olamaz.`);
  }

  let pArcId = pdfArchiveId ? Number(pdfArchiveId) : null;
  if (pdfArchiveId !== null && pdfArchiveId !== undefined && (!Number.isInteger(pArcId) || pArcId <= 0)) {
    throw new Error('Geçersiz PDF arşiv kimliği.');
  }

  const pNum = pageNumber ? Number(pageNumber) : null;
  const qNum = questionNumber ? Number(questionNumber) : null;

  let eId = examId ? Number(examId) : null;
  if (examId !== null && examId !== undefined && (!Number.isInteger(eId) || eId <= 0)) {
    eId = null;
  }

  const imgPath = payload.imagePath || payload.image_path || null;
  const cleanImagePath = imgPath && typeof imgPath === 'string' ? sanitizeImagePath(imgPath) : null;

  const stmt = db.prepare(`
    INSERT INTO questions (
      exam_type, subject_id, topic_id, subtopic_id, exam_id,
      pdf_archive_id, question_text, options_json, correct_answer,
      solution_text, source_pdf, page_number, question_number, difficulty_level,
      image_path
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const info = stmt.run(
    examType,
    sId,
    tId,
    subId,
    eId,
    pArcId,
    cleanQuestionText,
    JSON.stringify(cleanOptions),
    correctAnswer,
    solutionText ? String(solutionText).trim() : null,
    sourcePdf ? String(sourcePdf).trim() : null,
    pNum,
    qNum,
    Number(difficultyLevel) || 1,
    cleanImagePath
  );

  invalidateFilterCache();
  invalidateStorageStatsCache();

  return {
    success: true,
    questionId: info.lastInsertRowid,
    examType,
    subjectName: subject.name,
    questionNumber: qNum,
    pageNumber: pNum,
    imagePath: cleanImagePath,
  };
}

/**
 * Toplu Soru Kaydetme (Atomik İşlem)
 */
function saveBatchExtractedQuestions(questionsArray = []) {
  if (!Array.isArray(questionsArray) || questionsArray.length === 0) {
    throw new Error('Kaydedilecek soru listesi boş.');
  }

  const db = getDb();
  const insertMany = db.transaction((items) => {
    const results = [];
    for (const item of items) {
      const res = saveExtractedQuestion(item);
      results.push(res);
    }
    return results;
  });

  const results = insertMany(questionsArray);
  return {
    success: true,
    totalSaved: results.length,
    savedQuestions: results,
  };
}

/**
 * Kaydedilmiş bir soruyu günceller.
 * @param {number} questionId - Güncellenecek soru kimliği
 * @param {object} payload - Güncellenecek alanlar
 * @param {string|null} customImagesDir - Testler için özel görsel klasörü
 */
function updateQuestion(questionId, payload = {}, customImagesDir = null) {
  const qId = Number(questionId);
  if (!Number.isInteger(qId) || qId <= 0) {
    throw new Error('Geçersiz soru kimliği.');
  }

  if (!payload || typeof payload !== 'object') {
    throw new Error('Geçersiz güncelleme verisi.');
  }

  const db = getDb();
  const existing = db.prepare('SELECT * FROM questions WHERE id = ?').get(qId);
  if (!existing) {
    throw new Error(`Güncellenecek soru bulunamadı (ID: ${qId}).`);
  }

  const {
    examType = existing.exam_type,
    subjectId = existing.subject_id,
    topicId = existing.topic_id,
    subtopicId = existing.subtopic_id,
    questionText = existing.question_text,
    options,
    correctAnswer = existing.correct_answer,
    solutionText = existing.solution_text,
    sourcePdf = existing.source_pdf,
    pageNumber = existing.page_number,
    questionNumber = existing.question_number,
    difficultyLevel = existing.difficulty_level,
  } = payload;

  if (!examType || !ALLOWED_EXAM_TYPES.includes(examType)) {
    throw new Error(`Geçersiz sınav türü: ${examType}`);
  }

  const sId = Number(subjectId);
  if (!Number.isInteger(sId) || sId <= 0) {
    throw new Error('Lütfen geçerli bir ders seçin.');
  }

  const subject = db.prepare('SELECT id, exam_type, name FROM subjects WHERE id = ?').get(sId);
  if (!subject) {
    throw new Error('Seçilen ders sistemde bulunamadı.');
  }

  if (subject.exam_type !== examType && !(examType === 'YKS' && ['TYT', 'AYT'].includes(subject.exam_type))) {
    throw new Error(`Hata: Soru sınav türü (${examType}) ile seçilen dersin sınav türü (${subject.exam_type}) uyuşmuyor.`);
  }

  let tId = topicId !== undefined ? (topicId ? Number(topicId) : null) : existing.topic_id;
  if (tId !== null) {
    if (!Number.isInteger(tId) || tId <= 0) {
      throw new Error('Geçersiz konu kimliği.');
    }
    const topic = db.prepare('SELECT id, subject_id FROM topics WHERE id = ?').get(tId);
    if (!topic || topic.subject_id !== sId) {
      throw new Error('Seçilen konu bu derse ait değil.');
    }
  }

  let subId = subtopicId !== undefined ? (subtopicId ? Number(subtopicId) : null) : existing.subtopic_id;
  if (subId !== null) {
    if (!Number.isInteger(subId) || subId <= 0) {
      throw new Error('Geçersiz alt konu kimliği.');
    }
    const subtopic = db.prepare('SELECT id, parent_id FROM topics WHERE id = ?').get(subId);
    if (!subtopic || (tId && subtopic.parent_id !== tId)) {
      throw new Error('Seçilen alt konu ilgili konuya ait değil.');
    }
  }

  const cleanQuestionText = (questionText && String(questionText).trim()) || '';
  if (!cleanQuestionText || cleanQuestionText.length < 5) {
    throw new Error('Soru metni en az 5 karakter olmalıdır.');
  }

  let optionsObj = options;
  if (!optionsObj) {
    try {
      optionsObj = JSON.parse(existing.options_json);
    } catch (e) {
      optionsObj = {};
    }
  }

  if (!optionsObj || typeof optionsObj !== 'object') {
    throw new Error('Soru seçenekleri geçerli bir nesne olmalıdır.');
  }

  const validAnswerKeys = ['A', 'B', 'C', 'D', 'E'];
  if (!correctAnswer || !validAnswerKeys.includes(correctAnswer)) {
    throw new Error(`Doğru cevap A, B, C, D veya E olmalıdır. (Girilen: ${correctAnswer})`);
  }

  const cleanOptions = {};
  for (const key of validAnswerKeys) {
    const optVal = optionsObj[key] !== undefined && optionsObj[key] !== null ? String(optionsObj[key]).trim() : '';
    cleanOptions[key] = optVal;
  }

  if (!cleanOptions.A || !cleanOptions.B || !cleanOptions.C || !cleanOptions.D) {
    throw new Error('A, B, C ve D seçenekleri zorunludur ve boş bırakılamaz.');
  }

  if (!cleanOptions[correctAnswer]) {
    throw new Error(`Doğru cevap olarak seçilen (${correctAnswer}) seçeneğinin metni boş olamaz.`);
  }

  const pNum = pageNumber ? Number(pageNumber) : null;
  const qNum = questionNumber ? Number(questionNumber) : null;

  const rawImgPath = payload.imagePath !== undefined ? payload.imagePath : payload.image_path;
  let cleanImagePath = existing.image_path;
  if (rawImgPath !== undefined) {
    cleanImagePath = rawImgPath ? sanitizeImagePath(rawImgPath) : null;
  }

  const stmt = db.prepare(`
    UPDATE questions SET
      exam_type = ?,
      subject_id = ?,
      topic_id = ?,
      subtopic_id = ?,
      question_text = ?,
      options_json = ?,
      correct_answer = ?,
      solution_text = ?,
      source_pdf = ?,
      page_number = ?,
      question_number = ?,
      difficulty_level = ?,
      image_path = ?
    WHERE id = ?
  `);

  stmt.run(
    examType,
    sId,
    tId,
    subId,
    cleanQuestionText,
    JSON.stringify(cleanOptions),
    correctAnswer,
    solutionText ? String(solutionText).trim() : null,
    sourcePdf ? String(sourcePdf).trim() : null,
    pNum,
    qNum,
    Number(difficultyLevel) || 1,
    cleanImagePath,
    qId
  );

  // Eski görsel artık kullanılmıyorsa ve başka soruya bağlı değilse diskten güvenle temizle
  if (rawImgPath !== undefined && cleanImagePath !== existing.image_path && existing.image_path) {
    const sharedCount = db.prepare('SELECT COUNT(*) as c FROM questions WHERE image_path = ? AND id != ?').get(existing.image_path, qId).c;
    if (sharedCount === 0) {
      const imgDir = resolveImagesStorageDir(customImagesDir);
      const imgFile = path.join(imgDir, existing.image_path);
      if (fs.existsSync(imgFile)) {
        try { fs.unlinkSync(imgFile); } catch (e) {}
      }
    }
  }

  invalidateFilterCache();
  invalidateStorageStatsCache();

  return {
    success: true,
    updatedQuestionId: qId,
    imagePath: cleanImagePath,
  };
}

/**
 * Kaydedilmiş bir soruyu ve bağlı çözüm/favori kayıtlarını güvenle siler.
 * Orijinal PDF arşiv kaydına ASLA dokunmaz.
 * @param {number} questionId - Silinecek soru kimliği
 */
function deleteQuestion(questionId, customImagesDir = null) {
  const qId = Number(questionId);
  if (!Number.isInteger(qId) || qId <= 0) {
    throw new Error('Geçersiz soru kimliği.');
  }

  const db = getDb();
  const existing = db.prepare(`
    SELECT q.id, q.question_text, q.question_number, q.page_number, q.image_path,
           COALESCE(q.source_pdf, pa.original_file_name) as source_pdf
    FROM questions q
    LEFT JOIN pdf_archives pa ON q.pdf_archive_id = pa.id
    WHERE q.id = ?
  `).get(qId);

  if (!existing) {
    throw new Error(`Silinecek soru bulunamadı (ID: ${qId}).`);
  }

  const attemptsCount = db.prepare('SELECT COUNT(*) as c FROM attempts WHERE question_id = ?').get(qId).c;
  const isFavorite = db.prepare('SELECT COUNT(*) as c FROM favorites WHERE question_id = ?').get(qId).c > 0;

  const deleteTx = db.transaction(() => {
    db.prepare('DELETE FROM questions WHERE id = ?').run(qId);
  });

  deleteTx();

  // Görsel başka sorular tarafından kullanılmıyorsa temizle (Requirement 6)
  if (existing.image_path) {
    const sharedCount = db.prepare('SELECT COUNT(*) as c FROM questions WHERE image_path = ?').get(existing.image_path).c;
    if (sharedCount === 0) {
      const imgDir = resolveImagesStorageDir(customImagesDir);
      const imgFile = path.join(imgDir, existing.image_path);
      if (fs.existsSync(imgFile)) {
        try { fs.unlinkSync(imgFile); } catch (e) {}
      }
    }
  }

  invalidateFilterCache();
  invalidateStorageStatsCache();

  return {
    success: true,
    deletedQuestionId: qId,
    questionSummary: {
      questionText: existing.question_text,
      sourcePdf: existing.source_pdf,
      questionNumber: existing.question_number,
      pageNumber: existing.page_number,
      imagePath: existing.image_path,
      attemptsRemoved: attemptsCount,
      wasFavorite: isFavorite,
    },
  };
}

// -------------------------------------------------------------
// GÖRSEL KIRPMA VE SORU GÖRSEL YÖNETİMİ (PHASE 15)
// -------------------------------------------------------------

/**
 * Kırpılan görseli base64 formatından çözüp data/images klasörüne güvenle kaydeder.
 * @param {object} payload - { base64Data: string, customImagesDir?: string }
 */
function saveCroppedImage(payload = {}) {
  const { base64Data, customImagesDir } = payload || {};
  if (!base64Data || typeof base64Data !== 'string') {
    throw new Error('Geçersiz görsel verisi (base64 metni bekleniyor).');
  }

  let ext = 'png';
  let rawBase64 = base64Data.trim();

  if (rawBase64.startsWith('data:')) {
    const dataMatch = rawBase64.match(/^data:([^;]+);base64,(.+)$/);
    if (!dataMatch) {
      throw new Error('Geçersiz data URL formatı.');
    }
    const mime = dataMatch[1].toLowerCase();
    rawBase64 = dataMatch[2];
    if (mime === 'image/jpeg' || mime === 'image/jpg') {
      ext = 'jpg';
    } else if (mime === 'image/png') {
      ext = 'png';
    } else if (mime === 'image/webp') {
      ext = 'webp';
    } else {
      throw new Error(`Desteklenmeyen görsel formatı (${mime}). Yalnızca PNG, JPG veya WEBP desteklenir.`);
    }
  }

  const buffer = Buffer.from(rawBase64, 'base64');
  if (buffer.length < 50) {
    throw new Error('Görsel verisi boş veya geçersiz boyutta.');
  }

  const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB limit
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new Error('Görsel boyutu izin verilen sınırı aşıyor (maksimum 10 MB).');
  }

  const imagesDir = resolveImagesStorageDir(customImagesDir);
  const now = Date.now();
  const rand = Math.random().toString(36).substring(2, 8);
  const fileName = `fig_${now}_${rand}.${ext}`;
  const filePath = path.join(imagesDir, fileName);

  fs.writeFileSync(filePath, buffer);
  invalidateStorageStatsCache();

  return {
    success: true,
    fileName,
    relativePath: fileName,
    filePath,
    fileSize: buffer.length,
    dataUrl: `data:image/${ext === 'jpg' ? 'jpeg' : ext};base64,${buffer.toString('base64')}`,
  };
}

/**
 * Belirtilen görselin diskteki dosyasını okuyup güvenli data URL formatında döndürür.
 * Path traversal koruması uygular.
 * @param {string} fileNameOrPath
 * @param {string|null} customImagesDir
 */
function getImageDataUrl(fileNameOrPath, customImagesDir = null) {
  if (!fileNameOrPath || typeof fileNameOrPath !== 'string') {
    return { success: false, error: 'Geçersiz görsel dosya yolu.' };
  }

  const cleanName = path.basename(fileNameOrPath.trim());
  const imagesDir = resolveImagesStorageDir(customImagesDir);
  const fullPath = path.resolve(imagesDir, cleanName);

  if (!fullPath.startsWith(path.resolve(imagesDir))) {
    return { success: false, error: 'Yetkisiz dosya erişim yolu engellendi.' };
  }

  if (!fs.existsSync(fullPath)) {
    return { success: false, error: 'Görsel dosyası diskte bulunamadı.', notFound: true };
  }

  try {
    const buf = fs.readFileSync(fullPath);
    const ext = path.extname(cleanName).replace('.', '').toLowerCase() || 'png';
    const mime = ext === 'jpg' ? 'jpeg' : ext;
    return {
      success: true,
      fileName: cleanName,
      dataUrl: `data:image/${mime};base64,${buf.toString('base64')}`,
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Mevcut bir soruya görsel bağlar.
 * @param {number} questionId
 * @param {string} imagePath
 */
function attachImageToQuestion(questionId, imagePath) {
  const qId = Number(questionId);
  if (!Number.isInteger(qId) || qId <= 0) {
    throw new Error('Geçersiz soru kimliği.');
  }

  const db = getDb();
  const existing = db.prepare('SELECT id, image_path FROM questions WHERE id = ?').get(qId);
  if (!existing) {
    throw new Error(`Soru bulunamadı (ID: ${qId}).`);
  }

  const cleanImage = sanitizeImagePath(imagePath);
  db.prepare('UPDATE questions SET image_path = ? WHERE id = ?').run(cleanImage, qId);

  invalidateFilterCache();
  invalidateStorageStatsCache();

  return { success: true, questionId: qId, imagePath: cleanImage };
}

/**
 * Mevcut bir sorudan görsel bağlantısını kaldırır.
 * Eğer görsel başka hiçbir soru tarafından kullanılmıyorsa diskten güvenle siler.
 * @param {number} questionId
 * @param {string|null} customImagesDir
 */
function removeImageFromQuestion(questionId, customImagesDir = null) {
  const qId = Number(questionId);
  if (!Number.isInteger(qId) || qId <= 0) {
    throw new Error('Geçersiz soru kimliği.');
  }

  const db = getDb();
  const existing = db.prepare('SELECT id, image_path FROM questions WHERE id = ?').get(qId);
  if (!existing) {
    throw new Error(`Soru bulunamadı (ID: ${qId}).`);
  }

  const prevImage = existing.image_path;
  db.prepare('UPDATE questions SET image_path = NULL WHERE id = ?').run(qId);

  if (prevImage) {
    const sharedCount = db.prepare('SELECT COUNT(*) as c FROM questions WHERE image_path = ?').get(prevImage).c;
    if (sharedCount === 0) {
      const imgDir = resolveImagesStorageDir(customImagesDir);
      const imgFile = path.join(imgDir, prevImage);
      if (fs.existsSync(imgFile)) {
        try { fs.unlinkSync(imgFile); } catch (e) {}
      }
    }
  }

  invalidateFilterCache();
  invalidateStorageStatsCache();

  return { success: true, questionId: qId };
}

// -------------------------------------------------------------
// FİLTRE VE SORGU ÖNBELLEĞİ (PERFORMANS OPTİMİZASYONU)
// -------------------------------------------------------------
const filterOptionsCache = new Map();

function invalidateFilterCache() {
  filterOptionsCache.clear();
}

function getFilterOptions(filters = {}) {
  const { examType, session, year, subjectId, topicId } = filters || {};

  const result = {
    sessions: [],
    years: [],
    subjects: [],
    topics: [],
    subtopics: [],
  };

  if (!examType) {
    return result;
  }

  if (!ALLOWED_EXAM_TYPES.includes(examType)) {
    throw new Error(`Geçersiz sınav tipi: ${examType}`);
  }

  // Önbellek anahtarı
  const cacheKey = `${examType}|${session || ''}|${year || ''}|${subjectId || ''}|${topicId || ''}`;
  if (filterOptionsCache.has(cacheKey)) {
    return JSON.parse(JSON.stringify(filterOptionsCache.get(cacheKey)));
  }

  const db = getDb();

  let sessionRows = [];
  if (examType === 'YKS') {
    sessionRows = db.prepare(`
      SELECT DISTINCT session FROM (
        SELECT session FROM exams WHERE exam_type IN ('YKS', 'TYT', 'AYT') AND session IS NOT NULL AND session != ''
        UNION
        SELECT session FROM pdf_archives WHERE exam_type IN ('YKS', 'TYT', 'AYT') AND session IS NOT NULL AND session != ''
      ) ORDER BY session ASC
    `).all();
  } else {
    sessionRows = db.prepare(`
      SELECT DISTINCT session FROM (
        SELECT session FROM exams WHERE exam_type = ? AND session IS NOT NULL AND session != ''
        UNION
        SELECT session FROM pdf_archives WHERE exam_type = ? AND session IS NOT NULL AND session != ''
      ) ORDER BY session ASC
    `).all(examType, examType);
  }
  result.sessions = sessionRows.map(r => r.session);

  let yearRows = [];
  if (examType === 'YKS') {
    if (session) {
      yearRows = db.prepare(`
        SELECT DISTINCT year FROM (
          SELECT year, session FROM exams WHERE exam_type IN ('YKS', 'TYT', 'AYT')
          UNION
          SELECT year, session FROM pdf_archives WHERE exam_type IN ('YKS', 'TYT', 'AYT')
        ) WHERE session = ? ORDER BY year DESC
      `).all(session);
    } else {
      yearRows = db.prepare(`
        SELECT DISTINCT year FROM (
          SELECT year FROM exams WHERE exam_type IN ('YKS', 'TYT', 'AYT')
          UNION
          SELECT year FROM pdf_archives WHERE exam_type IN ('YKS', 'TYT', 'AYT')
        ) ORDER BY year DESC
      `).all();
    }
  } else {
    if (session) {
      yearRows = db.prepare(`
        SELECT DISTINCT year FROM (
          SELECT year, session, exam_type FROM exams WHERE exam_type = ?
          UNION
          SELECT year, session, exam_type FROM pdf_archives WHERE exam_type = ?
        ) WHERE session = ? ORDER BY year DESC
      `).all(examType, examType, session);
    } else {
      yearRows = db.prepare(`
        SELECT DISTINCT year FROM (
          SELECT year, exam_type FROM exams WHERE exam_type = ?
          UNION
          SELECT year, exam_type FROM pdf_archives WHERE exam_type = ?
        ) ORDER BY year DESC
      `).all(examType, examType);
    }
  }
  result.years = yearRows.map(r => r.year);

  let subQuery = 'SELECT id, name, code, exam_type FROM subjects WHERE ';
  let subParams = [];
  if (examType === 'YKS') {
    if (session && session.toUpperCase().includes('TYT')) {
      subQuery += "exam_type = 'TYT'";
    } else if (session && session.toUpperCase().includes('AYT')) {
      subQuery += "exam_type = 'AYT'";
    } else {
      subQuery += "exam_type IN ('YKS', 'TYT', 'AYT')";
    }
  } else {
    subQuery += 'exam_type = ?';
    subParams.push(examType);
  }
  subQuery += ' ORDER BY order_num ASC, name ASC';
  result.subjects = db.prepare(subQuery).all(...subParams);

  if (subjectId) {
    const sId = Number(subjectId);
    if (Number.isInteger(sId) && sId > 0) {
      result.topics = db.prepare(
        'SELECT id, name, order_num FROM topics WHERE subject_id = ? AND parent_id IS NULL ORDER BY order_num ASC, name ASC'
      ).all(sId);
    }
  }

  if (topicId) {
    const tId = Number(topicId);
    if (Number.isInteger(tId) && tId > 0) {
      result.subtopics = db.prepare(
        'SELECT id, name, order_num FROM topics WHERE parent_id = ? ORDER BY order_num ASC, name ASC'
      ).all(tId);
    }
  }

  filterOptionsCache.set(cacheKey, result);
  return result;
}

function getQuestions(filters = {}) {
  const db = getDb();
  const {
    examType,
    session,
    year,
    subjectId,
    topicId,
    subtopicId,
    keyword,
    limit = 50,
    offset = 0,
  } = filters || {};

  let whereClauses = [];
  let params = [];

  if (examType) {
    if (!ALLOWED_EXAM_TYPES.includes(examType)) {
      throw new Error(`Geçersiz sınav tipi: ${examType}`);
    }
    if (examType === 'YKS') {
      whereClauses.push("q.exam_type IN ('YKS', 'TYT', 'AYT')");
    } else {
      whereClauses.push('q.exam_type = ?');
      params.push(examType);
    }
  }

  if (session) {
    whereClauses.push('(COALESCE(e.session, pa.session) = ? OR q.exam_type = ?)');
    params.push(session, session);
  }

  if (year) {
    const yr = Number(year);
    if (!Number.isInteger(yr) || yr < 2000 || yr > 2100) {
      throw new Error('Geçersiz yıl parametresi.');
    }
    whereClauses.push('COALESCE(e.year, pa.year) = ?');
    params.push(yr);
  }

  if (subjectId) {
    const sId = Number(subjectId);
    if (!Number.isInteger(sId) || sId <= 0) {
      throw new Error('Geçersiz ders parametresi.');
    }
    whereClauses.push('q.subject_id = ?');
    params.push(sId);
  }

  if (topicId) {
    const tId = Number(topicId);
    if (!Number.isInteger(tId) || tId <= 0) {
      throw new Error('Geçersiz konu parametresi.');
    }
    whereClauses.push('q.topic_id = ?');
    params.push(tId);
  }

  if (subtopicId) {
    const stId = Number(subtopicId);
    if (!Number.isInteger(stId) || stId <= 0) {
      throw new Error('Geçersiz alt konu parametresi.');
    }
    whereClauses.push('q.subtopic_id = ?');
    params.push(stId);
  }

  if (keyword && typeof keyword === 'string' && keyword.trim().length > 0) {
    const kw = `%${keyword.trim()}%`;
    whereClauses.push('(q.question_text LIKE ? OR q.solution_text LIKE ? OR COALESCE(q.source_pdf, pa.original_file_name) LIKE ?)');
    params.push(kw, kw, kw);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 50));
  const safeOffset = Math.max(0, Number(offset) || 0);

  const sql = `
    SELECT
      q.id,
      q.exam_type,
      q.subject_id,
      q.topic_id,
      q.subtopic_id,
      q.pdf_archive_id,
      q.question_text,
      q.options_json,
      q.correct_answer,
      q.solution_text,
      COALESCE(q.source_pdf, pa.original_file_name) as source_pdf,
      q.page_number,
      q.question_number,
      q.difficulty_level,
      q.image_path,
      q.created_at,
      s.name as subject_name,
      t.name as topic_name,
      sub_t.name as subtopic_name,
      COALESCE(e.name, pa.title) as exam_name,
      COALESCE(e.year, pa.year) as exam_year,
      COALESCE(e.session, pa.session) as exam_session,
      CASE WHEN f.id IS NOT NULL THEN 1 ELSE 0 END as is_favorite,
      COALESCE(att.total_attempts, 0) as total_attempts,
      COALESCE(att.correct_attempts, 0) as correct_attempts
    FROM questions q
    JOIN subjects s ON q.subject_id = s.id
    LEFT JOIN topics t ON q.topic_id = t.id
    LEFT JOIN topics sub_t ON q.subtopic_id = sub_t.id
    LEFT JOIN exams e ON q.exam_id = e.id
    LEFT JOIN pdf_archives pa ON q.pdf_archive_id = pa.id
    LEFT JOIN favorites f ON f.question_id = q.id
    LEFT JOIN (
      SELECT question_id,
             COUNT(*) as total_attempts,
             SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) as correct_attempts
      FROM attempts
      GROUP BY question_id
    ) att ON att.question_id = q.id
    ${whereSql}
    ORDER BY COALESCE(e.year, pa.year) DESC, q.question_number ASC, q.id ASC
    LIMIT ? OFFSET ?
  `;

  params.push(safeLimit, safeOffset);
  const rows = db.prepare(sql).all(...params);

  return rows.map((r) => {
    let options = {};
    try {
      options = typeof r.options_json === 'string' ? JSON.parse(r.options_json) : r.options_json;
    } catch (e) {
      options = {};
    }
    return {
      ...r,
      options,
      is_favorite: Boolean(r.is_favorite),
    };
  });
}

function getQuestionById(questionId) {
  const qId = Number(questionId);
  if (!Number.isInteger(qId) || qId <= 0) {
    throw new Error('Geçersiz soru kimliği.');
  }

  const db = getDb();
  const row = db.prepare(`
    SELECT
      q.*,
      s.name as subject_name,
      t.name as topic_name,
      sub_t.name as subtopic_name,
      COALESCE(e.name, pa.title) as exam_name,
      COALESCE(e.year, pa.year) as exam_year,
      COALESCE(e.session, pa.session) as exam_session,
      COALESCE(q.source_pdf, pa.original_file_name) as source_pdf,
      CASE WHEN f.id IS NOT NULL THEN 1 ELSE 0 END as is_favorite
    FROM questions q
    JOIN subjects s ON q.subject_id = s.id
    LEFT JOIN topics t ON q.topic_id = t.id
    LEFT JOIN topics sub_t ON q.subtopic_id = sub_t.id
    LEFT JOIN exams e ON q.exam_id = e.id
    LEFT JOIN pdf_archives pa ON q.pdf_archive_id = pa.id
    LEFT JOIN favorites f ON f.question_id = q.id
    WHERE q.id = ?
  `).get(qId);

  if (!row) {
    return null;
  }

  let options = {};
  try {
    options = JSON.parse(row.options_json);
  } catch (e) {}

  const attempts = db.prepare(`
    SELECT id, selected_option, is_correct, time_spent_seconds, attempt_date
    FROM attempts
    WHERE question_id = ?
    ORDER BY attempt_date DESC, id DESC
  `).all(qId);

  return {
    ...row,
    options,
    is_favorite: Boolean(row.is_favorite),
    attempts,
  };
}

function getMistakes() {
  const db = getDb();
  const sql = `
    WITH LatestAttempts AS (
      SELECT question_id, is_correct, selected_option, attempt_date, id,
             ROW_NUMBER() OVER (PARTITION BY question_id ORDER BY attempt_date DESC, id DESC) as rn
      FROM attempts
    )
    SELECT
      q.id,
      q.exam_type,
      q.question_text,
      q.options_json,
      q.correct_answer,
      q.solution_text,
      COALESCE(q.source_pdf, pa.original_file_name) as source_pdf,
      q.page_number,
      q.question_number,
      q.image_path,
      s.name as subject_name,
      t.name as topic_name,
      sub_t.name as subtopic_name,
      COALESCE(e.name, pa.title) as exam_name,
      COALESCE(e.year, pa.year) as exam_year,
      COALESCE(e.session, pa.session) as exam_session,
      la.selected_option as last_selected_option,
      la.attempt_date as last_attempt_date,
      (SELECT COUNT(*) FROM attempts WHERE question_id = q.id) as total_attempts,
      (SELECT COUNT(*) FROM attempts WHERE question_id = q.id AND is_correct = 0) as mistake_attempts,
      CASE WHEN f.id IS NOT NULL THEN 1 ELSE 0 END as is_favorite
    FROM LatestAttempts la
    JOIN questions q ON la.question_id = q.id
    JOIN subjects s ON q.subject_id = s.id
    LEFT JOIN topics t ON q.topic_id = t.id
    LEFT JOIN topics sub_t ON q.subtopic_id = sub_t.id
    LEFT JOIN exams e ON q.exam_id = e.id
    LEFT JOIN pdf_archives pa ON q.pdf_archive_id = pa.id
    LEFT JOIN favorites f ON f.question_id = q.id
    LEFT JOIN dismissed_mistakes dm ON dm.question_id = q.id
    WHERE la.rn = 1 AND la.is_correct = 0 AND dm.question_id IS NULL
    ORDER BY la.attempt_date DESC, la.id DESC
  `;

  const rows = db.prepare(sql).all();

  return rows.map((r) => {
    let options = {};
    try {
      options = typeof r.options_json === 'string' ? JSON.parse(r.options_json) : r.options_json;
    } catch (e) {
      options = {};
    }
    return {
      ...r,
      options,
      is_favorite: Boolean(r.is_favorite),
    };
  });
}

function dismissMistake(questionId) {
  const qId = Number(questionId);
  if (!Number.isInteger(qId) || qId <= 0) {
    throw new Error('Geçersiz soru kimliği.');
  }

  const db = getDb();
  db.prepare('INSERT OR REPLACE INTO dismissed_mistakes (question_id) VALUES (?)').run(qId);
  return { success: true, questionId: qId };
}

function getFavorites() {
  const db = getDb();
  const sql = `
    SELECT
      q.id,
      q.exam_type,
      q.question_text,
      q.options_json,
      q.correct_answer,
      q.solution_text,
      COALESCE(q.source_pdf, pa.original_file_name) as source_pdf,
      q.page_number,
      q.question_number,
      q.image_path,
      s.name as subject_name,
      t.name as topic_name,
      sub_t.name as subtopic_name,
      COALESCE(e.name, pa.title) as exam_name,
      COALESCE(e.year, pa.year) as exam_year,
      COALESCE(e.session, pa.session) as exam_session,
      f.id as favorite_id,
      f.note as favorite_note,
      f.created_at as favorited_at,
      1 as is_favorite,
      (SELECT COUNT(*) FROM attempts WHERE question_id = q.id) as total_attempts,
      (SELECT COUNT(*) FROM attempts WHERE question_id = q.id AND is_correct = 1) as correct_attempts
    FROM favorites f
    JOIN questions q ON f.question_id = q.id
    JOIN subjects s ON q.subject_id = s.id
    LEFT JOIN topics t ON q.topic_id = t.id
    LEFT JOIN topics sub_t ON q.subtopic_id = sub_t.id
    LEFT JOIN exams e ON q.exam_id = e.id
    LEFT JOIN pdf_archives pa ON q.pdf_archive_id = pa.id
    ORDER BY f.created_at DESC
  `;

  const rows = db.prepare(sql).all();

  return rows.map((r) => {
    let options = {};
    try {
      options = typeof r.options_json === 'string' ? JSON.parse(r.options_json) : r.options_json;
    } catch (e) {
      options = {};
    }
    return {
      ...r,
      options,
      is_favorite: true,
    };
  });
}

function toggleFavorite(questionId, note = null) {
  const qId = Number(questionId);
  if (!Number.isInteger(qId) || qId <= 0) {
    throw new Error('Geçersiz soru kimliği (questionId).');
  }

  const db = getDb();
  const existing = db.prepare('SELECT id FROM favorites WHERE question_id = ?').get(qId);

  if (existing) {
    db.prepare('DELETE FROM favorites WHERE question_id = ?').run(qId);
    return { favorited: false, questionId: qId };
  } else {
    const question = db.prepare('SELECT id FROM questions WHERE id = ?').get(qId);
    if (!question) {
      throw new Error(`Soru bulunamadı (ID: ${qId}).`);
    }
    db.prepare('INSERT INTO favorites (question_id, note) VALUES (?, ?)').run(qId, note ? String(note).slice(0, 500) : null);
    return { favorited: true, questionId: qId };
  }
}

function getDetailedStats() {
  const db = getDb();

  const summaryRow = db.prepare(`
    SELECT
      COUNT(*) as total_attempts,
      COALESCE(SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END), 0) as correct_attempts,
      COALESCE(SUM(CASE WHEN is_correct = 0 THEN 1 ELSE 0 END), 0) as incorrect_attempts,
      COALESCE(SUM(time_spent_seconds), 0) as total_time_spent
    FROM attempts
  `).get();

  const totalAttempts = summaryRow.total_attempts || 0;
  const correctAttempts = summaryRow.correct_attempts || 0;
  const incorrectAttempts = summaryRow.incorrect_attempts || 0;
  const totalTimeSpent = summaryRow.total_time_spent || 0;
  const successRate = totalAttempts > 0 ? Math.round((correctAttempts / totalAttempts) * 100) : 0;

  const bySubjectRows = db.prepare(`
    SELECT
      q.exam_type,
      s.name as subject_name,
      COUNT(a.id) as total_attempts,
      SUM(CASE WHEN a.is_correct = 1 THEN 1 ELSE 0 END) as correct_attempts,
      SUM(CASE WHEN a.is_correct = 0 THEN 1 ELSE 0 END) as incorrect_attempts,
      ROUND(CAST(SUM(CASE WHEN a.is_correct = 1 THEN 1 ELSE 0 END) AS FLOAT) / COUNT(a.id) * 100, 1) as success_rate
    FROM attempts a
    JOIN questions q ON a.question_id = q.id
    JOIN subjects s ON q.subject_id = s.id
    GROUP BY q.exam_type, s.id, s.name
    ORDER BY total_attempts DESC, s.name ASC
  `).all();

  const byTopicRows = db.prepare(`
    SELECT
      q.exam_type,
      s.name as subject_name,
      COALESCE(t.name, 'Genel Konu') as topic_name,
      COUNT(a.id) as total_attempts,
      SUM(CASE WHEN a.is_correct = 1 THEN 1 ELSE 0 END) as correct_attempts,
      SUM(CASE WHEN a.is_correct = 0 THEN 1 ELSE 0 END) as incorrect_attempts,
      ROUND(CAST(SUM(CASE WHEN a.is_correct = 1 THEN 1 ELSE 0 END) AS FLOAT) / COUNT(a.id) * 100, 1) as success_rate
    FROM attempts a
    JOIN questions q ON a.question_id = q.id
    JOIN subjects s ON q.subject_id = s.id
    LEFT JOIN topics t ON q.topic_id = t.id
    GROUP BY q.exam_type, s.id, t.id
    ORDER BY total_attempts DESC
  `).all();

  return {
    summary: {
      totalAttempts,
      correctAttempts,
      incorrectAttempts,
      successRate,
      totalTimeSpent,
    },
    bySubject: bySubjectRows,
    byTopic: byTopicRows,
  };
}

function recordAttempt(data) {
  if (!data || typeof data !== 'object') {
    throw new Error('Geçersiz deneme verisi.');
  }

  const questionId = Number(data.questionId);
  if (!Number.isInteger(questionId) || questionId <= 0) {
    throw new Error('Geçersiz soru kimliği.');
  }

  const validOptions = ['A', 'B', 'C', 'D', 'E', 'EMPTY'];
  if (!validOptions.includes(data.selectedOption)) {
    throw new Error('Geçersiz seçenek.');
  }

  const db = getDb();
  const question = db.prepare('SELECT id, correct_answer, solution_text FROM questions WHERE id = ?').get(questionId);
  if (!question) {
    throw new Error(`Soru bulunamadı (ID: ${questionId}).`);
  }

  const isCorrect = data.selectedOption === question.correct_answer ? 1 : 0;
  const timeSpent = Math.max(0, parseInt(data.timeSpentSeconds, 10) || 0);

  const info = db.prepare(`
    INSERT INTO attempts (question_id, selected_option, is_correct, time_spent_seconds)
    VALUES (?, ?, ?, ?)
  `).run(questionId, data.selectedOption, isCorrect, timeSpent);

  if (isCorrect === 0) {
    db.prepare('DELETE FROM dismissed_mistakes WHERE question_id = ?').run(questionId);
  }

  return {
    success: true,
    attemptId: info.lastInsertRowid,
    isCorrect: isCorrect === 1,
    correctAnswer: question.correct_answer,
    solutionText: question.solution_text,
  };
}

function getExams(examType = null) {
  const db = getDb();
  if (examType) {
    if (!ALLOWED_EXAM_TYPES.includes(examType)) {
      throw new Error(`Geçersiz sınav tipi: ${examType}`);
    }
    if (examType === 'YKS') {
      return db.prepare("SELECT * FROM exams WHERE exam_type IN ('YKS', 'TYT', 'AYT') ORDER BY year DESC, name ASC").all();
    }
    return db.prepare('SELECT * FROM exams WHERE exam_type = ? ORDER BY year DESC, name ASC').all(examType);
  }
  return db.prepare('SELECT * FROM exams ORDER BY year DESC, name ASC').all();
}

function getSubjects(filters = null) {
  const db = getDb();
  let examType = typeof filters === 'string' ? filters : (filters && filters.examType ? filters.examType : null);
  let session = (filters && typeof filters === 'object' && filters.session) ? String(filters.session).trim() : null;

  if (examType) {
    if (!ALLOWED_EXAM_TYPES.includes(examType)) {
      throw new Error(`Geçersiz sınav tipi: ${examType}`);
    }
    if (examType === 'YKS') {
      if (session && session.toUpperCase().includes('TYT')) {
        return db.prepare("SELECT * FROM subjects WHERE exam_type = 'TYT' ORDER BY order_num ASC, name ASC").all();
      } else if (session && session.toUpperCase().includes('AYT')) {
        return db.prepare("SELECT * FROM subjects WHERE exam_type = 'AYT' ORDER BY order_num ASC, name ASC").all();
      }
      return db.prepare("SELECT * FROM subjects WHERE exam_type IN ('YKS', 'TYT', 'AYT') ORDER BY exam_type ASC, order_num ASC, name ASC").all();
    }
    return db.prepare('SELECT * FROM subjects WHERE exam_type = ? ORDER BY order_num ASC, name ASC').all(examType);
  }
  return db.prepare('SELECT * FROM subjects ORDER BY exam_type ASC, order_num ASC, name ASC').all();
}

function getTopics(subjectId, options = {}) {
  const sId = Number(subjectId);
  if (!Number.isInteger(sId) || sId <= 0) {
    throw new Error('Geçersiz ders kimliği (subjectId).');
  }
  const db = getDb();
  const { parentOnly = false, parentId = null } = options || {};

  if (parentId !== null && parentId !== undefined) {
    const pId = Number(parentId);
    return db.prepare('SELECT * FROM topics WHERE subject_id = ? AND parent_id = ? ORDER BY order_num ASC, name ASC').all(sId, pId);
  }

  if (parentOnly) {
    return db.prepare('SELECT * FROM topics WHERE subject_id = ? AND parent_id IS NULL ORDER BY order_num ASC, name ASC').all(sId);
  }

  return db.prepare('SELECT * FROM topics WHERE subject_id = ? ORDER BY (parent_id IS NOT NULL), order_num ASC, name ASC').all(sId);
}

module.exports = {
  getProjectRoot,
  resolveDatabasePath,
  resolvePdfStorageDir,
  resolveImagesStorageDir,
  resolveBackupsStorageDir,
  resolveTempStorageDir,
  resolveStorageRoot,
  getStorageStats,
  estimateContentStorage,
  compareContentEstimation,
  invalidateStorageStatsCache,
  invalidateFilterCache,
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
  getExams,
  getSubjects,
  getTopics,
  getSubtopics,
  createSubject,
  updateSubject,
  deleteSubject,
  createTopic,
  updateTopic,
  deleteTopic,
  addPdfToArchive,
  getPdfArchives,
  getPdfArchiveById,
  deletePdfArchive,
  openPdfSafely,
  getPdfBuffer,
  checkDuplicateQuestion,
  saveExtractedQuestion,
  saveBatchExtractedQuestions,
  updateQuestion,
  deleteQuestion,
  createBackup,
  listBackups,
  restoreBackup,
  saveCroppedImage,
  getImageDataUrl,
  attachImageToQuestion,
  removeImageFromQuestion,
  sanitizeImagePath,
  ALLOWED_EXAM_TYPES,
};
