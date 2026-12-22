const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const dbService = require('../src/database/db');
const ocrEngine = require('../src/extractor/ocrEngine');

app.whenReady().then(async () => {
  try {
    dbService.initDatabase();
    const archives = dbService.getPdfArchives();
    const arc = archives.find(a => a.id === 3) || archives[0];

    const win = new BrowserWindow({
      show: false,
      webPreferences: { nodeIntegration: true, contextIsolation: false },
    });
    await win.loadFile(path.join(__dirname, '../renderer/index.html'));

    const testRes = await win.webContents.executeJavaScript(`
      (async () => {
        const pdfjsLib = await import('./vendor/pdfjs/pdf.min.mjs');
        pdfjsLib.GlobalWorkerOptions.workerSrc = './vendor/pdfjs/pdf.worker.min.mjs';
        const fs = require('fs');
        const buf = fs.readFileSync('${arc.stored_file_path.replace(/\\/g, '\\\\')}');
        const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
        const page = await doc.getPage(2);
        const viewport = page.getViewport({ scale: 2.0 });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');
        await page.render({ canvasContext: ctx, viewport }).promise;

        const imgData = ctx.getImageData(0, 0, viewport.width, viewport.height);
        const d = imgData.data;

        // Auto-detect the divider line between 45% and 60% of width
        const minX = Math.floor(viewport.width * 0.45);
        const maxX = Math.floor(viewport.width * 0.60);
        let bestX = Math.floor(viewport.width / 2);
        let maxDark = 0;
        for (let x = minX; x <= maxX; x++) {
          let darkCount = 0;
          for (let y = Math.floor(viewport.height * 0.15); y < Math.floor(viewport.height * 0.85); y += 3) {
            const idx = (y * viewport.width + x) * 4;
            if (d[idx] < 170 && d[idx+1] < 170 && d[idx+2] < 170) {
              darkCount++;
            }
          }
          if (darkCount > maxDark) {
            maxDark = darkCount;
            bestX = x;
          }
        }

        // Left column from 0 to bestX
        const leftCanvas = document.createElement('canvas');
        leftCanvas.width = bestX;
        leftCanvas.height = viewport.height;
        const leftCtx = leftCanvas.getContext('2d');
        leftCtx.drawImage(canvas, 0, 0, bestX, viewport.height, 0, 0, bestX, viewport.height);

        // Right column from bestX to width
        const rightCanvas = document.createElement('canvas');
        rightCanvas.width = viewport.width - bestX;
        rightCanvas.height = viewport.height;
        const rightCtx = rightCanvas.getContext('2d');
        rightCtx.drawImage(canvas, bestX, 0, rightCanvas.width, viewport.height, 0, 0, rightCanvas.width, viewport.height);

        return {
          bestX,
          maxDark,
          leftBase64: leftCanvas.toDataURL('image/png'),
          rightBase64: rightCanvas.toDataURL('image/png')
        };
      })()
    `);

    console.log(`Detected divider at X = ${testRes.bestX} (maxDark: ${testRes.maxDark})`);
    const leftBuffer = Buffer.from(testRes.leftBase64.split(',')[1], 'base64');
    const rightBuffer = Buffer.from(testRes.rightBase64.split(',')[1], 'base64');

    const leftRes = await ocrEngine.recognizeColumnBuffer(leftBuffer, 'tur');
    const rightRes = await ocrEngine.recognizeColumnBuffer(rightBuffer, 'tur');

    console.log('\n=== SOL SÜTUN (YENİ DİVİDER İLE) ===');
    leftRes.lines.forEach((l, idx) => console.log(`${idx}: ${l}`));

    console.log('\n=== SAĞ SÜTUN (YENİ DİVİDER İLE) ===');
    rightRes.lines.forEach((l, idx) => console.log(`${idx}: ${l}`));

    await ocrEngine.terminateOcrWorker();
    dbService.closeDatabase();
    app.quit();
  } catch (err) {
    console.error(err);
    app.exit(1);
  }
});
