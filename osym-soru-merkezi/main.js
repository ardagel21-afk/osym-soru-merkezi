const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const dbService = require('./src/database/db');
const { registerDatabaseIpc } = require('./src/ipc/dbIpc');

// Beklenmeyen alt işlem ve asenkron hataların ana işlemi sonlandırmasını önle
process.on('uncaughtException', (err) => {
  console.error('Kritik Ana İşlem Hatası (uncaughtException):', err);
});

process.on('unhandledRejection', (reason) => {
  console.error('Kritik Promise Hatası (unhandledRejection):', reason);
});

const isTestRun = process.env.APP_TEST_RUN === 'true' || process.argv.includes('--test') || process.argv.includes('--test-packaged');

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1120,
    height: 740,
    minWidth: 920,
    minHeight: 620,
    title: 'ÖSYM Soru Merkezi',
    backgroundColor: '#0f172a',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  // Test modu: Pencerenin başarıyla yüklendiğini teyit edip otomatik kapanır
  if (isTestRun) {
    mainWindow.webContents.on('did-finish-load', async () => {
      try {
        const domCheck = await mainWindow.webContents.executeJavaScript(`
          (() => {
            const extractorSec = document.getElementById('section-extractor');
            const reviewModal = document.getElementById('extractReviewModal');
            const pdfSelect = document.getElementById('extractPdfSelect');
            const reviewBtn = document.getElementById('btnReviewExtractQuestion');
            const navBtn = document.querySelector('.nav-btn[data-section="extractor"]');
            const autoExtractBtn = document.getElementById('btnStartAutoExtract');
            const stagingTab = document.getElementById('tabBtnStagingList');
            const stagingContainer = document.getElementById('containerStagingList');
            const manageSec = document.getElementById('section-manage');
            const manageEditModal = document.getElementById('manageEditModal');
            const manageDeleteModal = document.getElementById('manageDeleteModal');
            const restoreConfirmModal = document.getElementById('restoreConfirmModal');
            const btnCreateBackup = document.getElementById('btnCreateBackup');
            const cropPreviewModal = document.getElementById('cropPreviewModal');
            const btnToggleCropMode = document.getElementById('btnToggleCropMode');
            return {
              hasExtractor: !!extractorSec,
              hasReviewModal: !!reviewModal,
              hasPdfSelect: !!pdfSelect,
              hasReviewBtn: !!reviewBtn,
              hasNavBtn: !!navBtn,
              hasAutoExtractBtn: !!autoExtractBtn,
              hasStagingTab: !!stagingTab,
              hasStagingContainer: !!stagingContainer,
              hasManageSec: !!manageSec,
              hasManageEditModal: !!manageEditModal,
              hasManageDeleteModal: !!manageDeleteModal,
              hasRestoreModal: !!restoreConfirmModal,
              hasBackupBtn: !!btnCreateBackup,
              hasCropModal: !!cropPreviewModal,
              hasCropBtn: !!btnToggleCropMode,
            };
          })()
        `);
        console.log('UI_DOM_DOGRULAMA:', JSON.stringify(domCheck));

        // Paketlenmiş ortam için ek doğrulamalar (SQLite, Depolama, OCR dil dosyası, Soru CRUD)
        if (process.argv.includes('--test-packaged')) {
          const { checkOcrLanguageAvailable, getOcrWorker, terminateOcrWorker } = require('./src/extractor/ocrEngine');
          const storageRoot = dbService.resolveStorageRoot();
          const health = dbService.getHealthCheck();
          const ocrCheck = checkOcrLanguageAvailable('tur');

          // Tesseract worker paket içi başlatma doğrulaması
          let ocrWorkerHealthy = false;
          try {
            const worker = await getOcrWorker('tur');
            ocrWorkerHealthy = !!worker;
            await terminateOcrWorker();
          } catch (ocrErr) {
            console.error('Test OCR Worker Başlatma Hatası:', ocrErr);
          }

          // Test sorusu CRUD doğrulama
          const sub = dbService.getSubjects({})[0];
          const testQ = dbService.saveExtractedQuestion({
            examType: sub.exam_type,
            subjectId: sub.id,
            questionText: 'Paketlenmiş Portable Test Sorusu Metni?',
            options: { A: 'A', B: 'B', C: 'C', D: 'D', E: 'E' },
            correctAnswer: 'A',
          });
          const fetchedQ = dbService.getQuestionById(testQ.questionId);
          dbService.updateQuestion(testQ.questionId, { questionText: 'Güncellenmiş Portable Test Sorusu?' });
          dbService.deleteQuestion(testQ.questionId);

          const pkgReport = {
            storageRoot,
            sqliteHealthy: health.ok,
            schemaVersion: health.schemaVersion,
            ocrAvailable: ocrCheck.isAvailable,
            ocrPath: ocrCheck.filePath,
            ocrWorkerHealthy,
            crudSuccess: !!fetchedQ && fetchedQ.id === testQ.questionId,
            isPackaged: app.isPackaged,
          };
          console.log('PACKAGED_TEST_SONUCU:', JSON.stringify(pkgReport));
        }

        console.log('TEST_SONUCU: Pencere ve arayüz başarıyla yüklendi (OK)');
        setTimeout(() => {
          app.quit();
        }, 1000);
      } catch (err) {
        console.error('TEST_HATASI:', err);
        app.exit(1);
      }
    });

    mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription) => {
      console.error(`TEST_HATASI: Yükleme başarısız (${errorCode}): ${errorDescription}`);
      app.exit(1);
    });
  }

  if (process.env.DEBUG_MODE === 'true') {
    mainWindow.webContents.openDevTools();
  }
}

app.whenReady().then(() => {
  // SQLite veritabanını başlat ve IPC dinleyicilerini kaydet
  try {
    dbService.initDatabase();
    registerDatabaseIpc();
  } catch (err) {
    console.error('Veritabanı başlatılırken hata oluştu:', err);
  }

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('will-quit', () => {
  // Veritabanı bağlantısını güvenle kapat
  dbService.closeDatabase();
});

// Güvenli IPC dinleyicisi
ipcMain.handle('app:get-version', () => app.getVersion());
