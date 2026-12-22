const { ipcMain, dialog, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const dbService = require('../database/db');
const pdfExtractor = require('../extractor/pdfExtractor');
const ocrEngine = require('../extractor/ocrEngine');

/**
 * Güvenli IPC kanallarını sisteme kaydeder.
 * Renderer'a genel amaçlı SQL çalıştırma yetkisi ASLA verilmez.
 */
function registerDatabaseIpc() {
  ipcMain.handle('db:health-check', async () => {
    try {
      const result = dbService.getHealthCheck();
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('db:get-stats', async () => {
    try {
      const stats = dbService.getStats();
      return { success: true, data: stats };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('db:get-detailed-stats', async () => {
    try {
      const stats = dbService.getDetailedStats();
      return { success: true, data: stats };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('db:get-mistakes', async () => {
    try {
      const mistakes = dbService.getMistakes();
      return { success: true, data: mistakes };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('db:dismiss-mistake', async (_event, payload = {}) => {
    try {
      const { questionId } = payload || {};
      const result = dbService.dismissMistake(questionId);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('db:get-favorites', async () => {
    try {
      const favorites = dbService.getFavorites();
      return { success: true, data: favorites };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('db:toggle-favorite', async (_event, payload = {}) => {
    try {
      const { questionId, note } = payload || {};
      const result = dbService.toggleFavorite(questionId, note);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('db:get-filter-options', async (_event, payload = {}) => {
    try {
      const options = dbService.getFilterOptions(payload);
      return { success: true, data: options };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('db:get-questions', async (_event, payload = {}) => {
    try {
      const questions = dbService.getQuestions(payload);
      return { success: true, data: questions };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('db:get-question-by-id', async (_event, payload = {}) => {
    try {
      const { questionId } = payload || {};
      const question = dbService.getQuestionById(questionId);
      return { success: true, data: question };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('db:record-attempt', async (_event, payload = {}) => {
    try {
      const result = dbService.recordAttempt(payload);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('db:get-exams', async (_event, payload = {}) => {
    try {
      const { examType } = payload || {};
      const exams = dbService.getExams(examType);
      return { success: true, data: exams };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('db:get-subjects', async (_event, payload = {}) => {
    try {
      const subjects = dbService.getSubjects(payload);
      return { success: true, data: subjects };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('db:get-topics', async (_event, payload = {}) => {
    try {
      const { subjectId, parentOnly, parentId } = payload || {};
      const topics = dbService.getTopics(subjectId, { parentOnly, parentId });
      return { success: true, data: topics };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('db:get-subtopics', async (_event, payload = {}) => {
    try {
      const { topicId } = payload || {};
      const subtopics = dbService.getSubtopics(topicId);
      return { success: true, data: subtopics };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  // -------------------------------------------------------------
  // 5. AŞAMA: PDF ARŞİVİ IPC KANALLARI
  // -------------------------------------------------------------

  ipcMain.handle('pdf:select-file', async () => {
    try {
      const win = BrowserWindow.getFocusedWindow();
      const result = await dialog.showOpenDialog(win, {
        title: 'ÖSYM Soru Kitapçığı PDF Seç',
        properties: ['openFile'],
        filters: [{ name: 'PDF Belgeleri (*.pdf)', extensions: ['pdf'] }],
      });

      if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
        return { success: true, canceled: true };
      }

      const filePath = result.filePaths[0];
      const stats = fs.statSync(filePath);

      return {
        success: true,
        canceled: false,
        data: {
          filePath,
          fileName: path.basename(filePath),
          fileSize: stats.size,
        },
      };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('pdf:add-to-archive', async (_event, payload = {}) => {
    try {
      const result = dbService.addPdfToArchive(payload);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('pdf:get-archives', async () => {
    try {
      const archives = dbService.getPdfArchives();
      return { success: true, data: archives };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('pdf:get-archive-by-id', async (_event, payload = {}) => {
    try {
      const { archiveId } = payload || {};
      const archive = dbService.getPdfArchiveById(archiveId);
      return { success: true, data: archive };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('pdf:delete-archive', async (_event, payload = {}) => {
    try {
      const { archiveId } = payload || {};
      const result = dbService.deletePdfArchive(archiveId);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('pdf:open-file', async (_event, payload = {}) => {
    try {
      const { archiveId } = payload || {};
      const result = await dbService.openPdfSafely(archiveId);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('pdf:get-file-buffer', async (_event, payload = {}) => {
    try {
      const { archiveId } = payload || {};
      const result = dbService.getPdfBuffer(archiveId);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  // -------------------------------------------------------------
  // 6. & 7. AŞAMA: SORU AKTARIM VE OTOMATİK ÇIKARMA IPC KANALLARI
  // -------------------------------------------------------------

  ipcMain.handle('question:check-duplicate', async (_event, payload = {}) => {
    try {
      const result = dbService.checkDuplicateQuestion(payload);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('question:create', async (_event, payload = {}) => {
    try {
      const result = dbService.saveExtractedQuestion(payload);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('question:batch-create', async (_event, payload = {}) => {
    try {
      const { questions } = payload || {};
      const result = dbService.saveBatchExtractedQuestions(questions);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('question:update', async (_event, payload = {}) => {
    try {
      const { questionId, data } = payload || {};
      const result = dbService.updateQuestion(questionId, data);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('question:delete', async (_event, payload = {}) => {
    try {
      const { questionId } = payload || {};
      const result = dbService.deleteQuestion(questionId);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('pdf:auto-extract', async (_event, payload = {}) => {
    try {
      const { archiveId, filePath, buffer, startPage, endPage, examType, year, session } = payload || {};
      let input = null;
      let targetExamType = examType;
      let targetYear = year;
      let targetSession = session;
      let sourcePdf = null;
      let pdfArchiveId = null;

      if (archiveId) {
        const arcId = Number(archiveId);
        if (!Number.isInteger(arcId) || arcId <= 0) {
          throw new Error(`Geçersiz arşiv kimliği (archiveId): ${archiveId}`);
        }
        const archive = dbService.getPdfArchiveById(arcId);
        if (!archive) {
          throw new Error(`Arşivde ${arcId} numaralı ID ile PDF bulunamadı.`);
        }
        pdfArchiveId = archive.id;
        sourcePdf = archive.original_file_name || archive.title || 'Belge.pdf';
        targetExamType = targetExamType || archive.exam_type;
        targetYear = targetYear || archive.year;
        targetSession = targetSession || archive.session;

        // Fiziksel dosya yolunu veya tampon (buffer) veriyi güvenle temin et
        const storedPath = archive.stored_file_path;
        if (storedPath && fs.existsSync(storedPath)) {
          input = storedPath;
        } else {
          const bufRes = dbService.getPdfBuffer(arcId);
          if (bufRes && bufRes.success && bufRes.data && bufRes.data.buffer) {
            input = bufRes.data.buffer;
          } else {
            throw new Error(`Arşivdeki PDF dosyası diskte bulunamadı: ${storedPath || 'Bilinmeyen yol'}`);
          }
        }
      } else if (filePath) {
        input = filePath;
        sourcePdf = path.basename(filePath);
      } else if (buffer) {
        input = buffer;
        sourcePdf = 'Buffer.pdf';
      } else {
        throw new Error('Çıkarma için geçerli bir archiveId, filePath veya buffer belirtilmelidir.');
      }

      const result = await pdfExtractor.extractQuestionsFromPdf(input, {
        examType: targetExamType,
        year: targetYear,
        session: targetSession,
        pdfArchiveId,
        sourcePdf,
        startPage,
        endPage,
      });

      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  // -------------------------------------------------------------
  // 8. AŞAMA: ÇEVRİMDIŞI TÜRKÇE OCR IPC KANALLARI
  // -------------------------------------------------------------

  ipcMain.handle('ocr:is-ready', async () => {
    try {
      const check = ocrEngine.checkOcrLanguageAvailable('tur');
      return { success: true, data: check };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('ocr:cancel', async () => {
    ocrEngine.setOcrCancelled(true);
    return { success: true };
  });

  ipcMain.handle('ocr:reset-cancel', async () => {
    ocrEngine.setOcrCancelled(false);
    return { success: true };
  });

  ipcMain.handle('ocr:recognize-page', async (_event, payload = {}) => {
    try {
      const {
        leftImageData,
        rightImageData,
        pageNumber,
        startQuestionNumber,
        answerKeyMap,
        examType,
        year,
        session,
        pdfArchiveId,
        sourcePdf,
      } = payload || {};

      function toBuffer(data) {
        if (!data) return null;
        if (Buffer.isBuffer(data)) return data;
        if (typeof data === 'string') {
          const base64Index = data.indexOf(';base64,');
          const base64Str = base64Index !== -1 ? data.substring(base64Index + 8) : data;
          return Buffer.from(base64Str, 'base64');
        }
        return null;
      }

      const leftBuffer = toBuffer(leftImageData);
      const rightBuffer = toBuffer(rightImageData);

      const result = await ocrEngine.processScannedPageColumns({
        leftImageBuffer: leftBuffer,
        rightImageBuffer: rightBuffer,
        pageNumber,
        startQuestionNumber,
        answerKeyMap,
        examType,
        year,
        session,
        pdfArchiveId,
        sourcePdf,
      });

      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('db:create-subject', async (_event, payload = {}) => {
    try {
      const result = dbService.createSubject(payload);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('db:update-subject', async (_event, payload = {}) => {
    try {
      const result = dbService.updateSubject(payload);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('db:delete-subject', async (_event, payload = {}) => {
    try {
      const { subjectId } = payload || {};
      const result = dbService.deleteSubject(subjectId);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('db:create-topic', async (_event, payload = {}) => {
    try {
      const result = dbService.createTopic(payload);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('db:update-topic', async (_event, payload = {}) => {
    try {
      const result = dbService.updateTopic(payload);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('db:delete-topic', async (_event, payload = {}) => {
    try {
      const { topicId } = payload || {};
      const result = dbService.deleteTopic(topicId);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('classifier:classify-question', async (_event, payload = {}) => {
    try {
      const { classifyQuestion } = require('../extractor/categoryClassifier');
      const { questionText, options, examType, session, year } = payload || {};
      const db = dbService.getDb();
      const result = classifyQuestion(questionText, options, { examType, session, year, db });
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  // -------------------------------------------------------------
  // DEPOLAMA YÖNETİMİ VE AKILLI TAHMİN IPC KANALLARI
  // -------------------------------------------------------------

  ipcMain.handle('storage:get-stats', async (_event, options = {}) => {
    try {
      const stats = dbService.getStorageStats(options);
      return { success: true, data: stats };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('storage:open-folder', async () => {
    try {
      const rootPath = dbService.resolveStorageRoot();
      const { shell } = require('electron');
      if (shell && typeof shell.openPath === 'function') {
        const err = await shell.openPath(rootPath);
        if (err) {
          throw new Error(err);
        }
        return { success: true, path: rootPath };
      }
      return { success: false, error: 'shell.openPath mevcut değil.' };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('storage:estimate-content', async (_event, payload = {}) => {
    try {
      const estimation = dbService.estimateContentStorage(payload);
      return { success: true, data: estimation };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('storage:select-estimate-pdfs', async () => {
    try {
      const { dialog } = require('electron');
      if (!dialog || typeof dialog.showOpenDialog !== 'function') {
        throw new Error('dialog.showOpenDialog API mevcut değil.');
      }

      const result = await dialog.showOpenDialog({
        title: 'Depolama Tahmini İçin PDF Kitapçıkları Seçin',
        buttonLabel: 'Seçilenleri Analiz Et',
        properties: ['openFile', 'multiSelections'],
        filters: [
          { name: 'PDF Dosyaları (*.pdf)', extensions: ['pdf'] },
        ],
      });

      if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
        return { success: true, canceled: true, filePaths: [] };
      }

      const estimation = dbService.estimateContentStorage({ filePaths: result.filePaths });
      return {
        success: true,
        canceled: false,
        filePaths: result.filePaths,
        data: estimation,
      };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('storage:compare-estimation', async () => {
    try {
      const comparison = dbService.compareContentEstimation();
      return { success: true, data: comparison };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  // -------------------------------------------------------------
  // 11. AŞAMA: GÜVENLİ YEDEKLEME VE GERİ YÜKLEME IPC KANALLARI (PHASE 14)
  // -------------------------------------------------------------

  ipcMain.handle('backup:create', async (_event, payload = {}) => {
    try {
      const result = await dbService.createBackup(payload);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('backup:list', async () => {
    try {
      const result = dbService.listBackups();
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('backup:restore', async (_event, payload = {}) => {
    try {
      const { backupId } = payload || {};
      const result = await dbService.restoreBackup(backupId);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  // -------------------------------------------------------------
  // 12. AŞAMA: GÖRSEL KIRPMA VE SORU GÖRSELLERİ IPC KANALLARI (PHASE 15)
  // -------------------------------------------------------------

  ipcMain.handle('images:save-crop', async (_event, payload = {}) => {
    try {
      const result = dbService.saveCroppedImage(payload);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('images:get-data-url', async (_event, payload = {}) => {
    try {
      const { imagePath } = payload || {};
      const result = dbService.getImageDataUrl(imagePath);
      return result;
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('images:attach-to-question', async (_event, payload = {}) => {
    try {
      const { questionId, imagePath } = payload || {};
      const result = dbService.attachImageToQuestion(questionId, imagePath);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('images:remove-from-question', async (_event, payload = {}) => {
    try {
      const { questionId } = payload || {};
      const result = dbService.removeImageFromQuestion(questionId);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });
}

module.exports = {
  registerDatabaseIpc,
};
