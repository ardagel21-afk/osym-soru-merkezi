const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');

app.whenReady().then(async () => {
  try {
    const win = new BrowserWindow({ show: false, webPreferences: { nodeIntegration: true, contextIsolation: false } });
    await win.loadFile(path.join(__dirname, '../renderer/index.html'));

    await win.webContents.executeJavaScript(`
      (async () => {
        const fs = require('fs');
        const imgPath = '${path.join(__dirname, 'page2_full.png').replace(/\\/g, '\\\\')}';
        const img = new Image();
        img.src = 'data:image/png;base64,' + fs.readFileSync(imgPath).toString('base64');
        await new Promise(r => img.onload = r);

        // Crop y: 250 to 550, x: 0 to 550
        const canvas = document.createElement('canvas');
        canvas.width = 550;
        canvas.height = 300;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 250, 550, 300, 0, 0, 550, 300);

        const base64 = canvas.toDataURL('image/png').split(',')[1];
        fs.writeFileSync('${path.join(__dirname, 'q5_full_area.png').replace(/\\/g, '\\\\')}', Buffer.from(base64, 'base64'));
      })()
    `);

    console.log('Saved q5_full_area.png');
    app.quit();
  } catch (err) {
    console.error(err);
    app.exit(1);
  }
});
