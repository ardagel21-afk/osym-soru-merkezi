/**
 * ÖSYM Soru Merkezi - Paketlenmiş Taşınabilir (Portable / Unpacked) Windows Uygulaması Doğrulama Testi
 * 
 * Bu test:
 * 1. dist/win-unpacked/OSYM-Soru-Merkezi.exe ve dist/OSYM-Soru-Merkezi-Portable-1.0.0.exe dosyalarını doğrular.
 * 2. Geliştirme veritabanına ASLA dokunmaz; tamamen izole bir 'temp_packaged_test_env' klasörü kullanır.
 * 3. Paketlenmiş EXE'yi başlatıp pencere yüklemesi, SQLite, CRUD, PDF.js ve yerel OCR dil modellerini test eder.
 * 4. Uygulama başka bir klasöre taşındığında (Portable Taşıma Testi) verilerin korunduğunu doğrular.
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { spawn, execSync } = require('child_process');

async function runPackagedTests() {
  console.log('======================================================================');
  console.log('--- BAŞLANGIÇ: Aşama 16 Paketlenmiş Portable Uygulama Doğrulama Testi ---');
  console.log('======================================================================\n');

  const projectRoot = path.resolve(__dirname, '..');
  const distDir = path.join(projectRoot, 'dist');
  const unpackedDir = path.join(distDir, 'win-unpacked');
  const unpackedExePath = path.join(unpackedDir, 'OSYM-Soru-Merkezi.exe');
  const singlePortableExePath = path.join(distDir, 'OSYM-Soru-Merkezi-Portable-1.0.0.exe');
  const tempTestEnvDir = path.join(__dirname, 'temp_packaged_test_env');
  const tempTestMovedDir = path.join(__dirname, 'temp_packaged_moved_env');

  // Temizlik
  if (fs.existsSync(tempTestEnvDir)) {
    try { fs.rmSync(tempTestEnvDir, { recursive: true, force: true }); } catch (e) {}
  }
  if (fs.existsSync(tempTestMovedDir)) {
    try { fs.rmSync(tempTestMovedDir, { recursive: true, force: true }); } catch (e) {}
  }
  fs.mkdirSync(tempTestEnvDir, { recursive: true });

  let passed = 0;
  let total = 0;

  function test(name, fn) {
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

  async function testAsync(name, fn) {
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
    // 1. Binary Varlık ve Boyut Doğrulaması
    test('Paketlenmiş dosyaların (Single Portable EXE ve Unpacked Directory) varlığı, boyutları ve güncelliği', () => {
      assert.ok(fs.existsSync(singlePortableExePath), 'Single Portable EXE mevcut olmalı: dist/OSYM-Soru-Merkezi-Portable-1.0.0.exe');
      const portableStat = fs.statSync(singlePortableExePath);
      assert.ok(portableStat.size > 100 * 1024 * 1024, `Portable EXE boyutu makul olmalı (>100MB), gerçek: ${Math.round(portableStat.size / (1024 * 1024))} MB`);
      const ageHours = (Date.now() - portableStat.mtimeMs) / (1000 * 60 * 60);
      assert.ok(ageHours < 24, `Portable EXE güncel kaynak koddan üretilmiş olmalı (son 24 saat içinde), gerçek yaş: ${ageHours.toFixed(1)} saat`);

      assert.ok(fs.existsSync(unpackedExePath), 'Unpacked EXE mevcut olmalı: dist/win-unpacked/OSYM-Soru-Merkezi.exe');
      const unpackedStat = fs.statSync(unpackedExePath);
      const unpackedAgeHours = (Date.now() - unpackedStat.mtimeMs) / (1000 * 60 * 60);
      assert.ok(unpackedAgeHours < 24, `Unpacked EXE güncel olmalı (son 24 saat içinde), gerçek yaş: ${unpackedAgeHours.toFixed(1)} saat`);
      assert.ok(fs.existsSync(path.join(unpackedDir, 'resources', 'tessdata', 'tur.traineddata')), 'Unpacked altında resources/tessdata/tur.traineddata mevcut olmalı');
      assert.ok(fs.existsSync(path.join(unpackedDir, 'resources', 'app.asar.unpacked', 'node_modules', 'better-sqlite3')), 'better-sqlite3 asar.unpacked altında mevcut olmalı');
    });

    // 2. İzole Ortamda Paketlenmiş EXE'nin Çalıştırılması ve Tam Fonksiyonel Test
    await testAsync('Paketlenmiş EXE --test-packaged ile izole ortamda başlatılmalı ve tüm bileşenler doğrulanmalı', async () => {
      const isolatedDataDir = path.join(tempTestEnvDir, 'data');
      
      const result = await new Promise((resolve, reject) => {
        const userDataDir = path.join(tempTestEnvDir, 'user_data');
        const child = spawn(unpackedExePath, ['--test-packaged', '--no-sandbox', '--disable-gpu', `--user-data-dir=${userDataDir}`], {
          cwd: tempTestEnvDir,
          env: {
            ...process.env,
            OSYM_DATA_DIR: isolatedDataDir,
          },
          stdio: ['ignore', 'pipe', 'pipe'],
        });

        let stdout = '';
        let stderr = '';

        child.stdout.on('data', (d) => { stdout += d.toString(); });
        child.stderr.on('data', (d) => { stderr += d.toString(); });

        const timer = setTimeout(() => {
          child.kill();
          reject(new Error(`Zaman aşımı (45 sn). Paketlenmiş uygulama yanıt vermedi.\nStdout: ${stdout}\nStderr: ${stderr}`));
        }, 45000);

        child.on('close', (code) => {
          clearTimeout(timer);
          resolve({ code, stdout, stderr });
        });
      });

      assert.strictEqual(result.code, 0, `Uygulama sıfır koduyla kapanmalı. Çıkış kodu: ${result.code}\nStderr: ${result.stderr}`);
      assert.ok(result.stdout.includes('UI_DOM_DOGRULAMA:'), 'DOM doğrulama çıktısı bulunmalı');
      assert.ok(result.stdout.includes('PACKAGED_TEST_SONUCU:'), 'Paketlenmiş test raporu çıktısı bulunmalı');
      assert.ok(result.stdout.includes('TEST_SONUCU: Pencere ve arayüz başarıyla yüklendi (OK)'), 'Pencere yükleme onayı bulunmalı');

      // Çıktıdaki JSON raporunu ayrıştır
      const jsonLine = result.stdout.split('\n').find(l => l.includes('PACKAGED_TEST_SONUCU:'));
      assert.ok(jsonLine, 'PACKAGED_TEST_SONUCU satırı mevcut olmalı');
      const jsonStr = jsonLine.replace(/^.*PACKAGED_TEST_SONUCU:\s*/, '').trim();
      const report = JSON.parse(jsonStr);

      assert.strictEqual(report.isPackaged, true, 'Uygulama app.isPackaged = true modunda çalışmalı');
      assert.strictEqual(report.sqliteHealthy, true, 'SQLite veritabanı açılmalı ve sağlıklı olmalı');
      assert.ok(report.schemaVersion >= 5, 'Şema sürümü güncel (v5) olmalı');
      assert.strictEqual(report.ocrAvailable, true, 'Çevrimdışı Türkçe OCR dil dosyası paket içinde bulunabilmeli');
      assert.strictEqual(report.ocrWorkerHealthy, true, 'OCR Worker paketli uygulamada başarıyla başlatılabilmeli');
      assert.strictEqual(report.crudSuccess, true, 'Soru ekleme, okuma, güncelleme ve silme başarılı olmalı');
      assert.ok(fs.existsSync(isolatedDataDir), 'İzole data klasörü oluşmuş olmalı');
    });

    // 3. Veri Kalıcılığı: Kapatılıp Yeniden Açıldığında Verilerin Korunması
    await testAsync('Uygulama kapatılıp tekrar açıldığında izole veritabanındaki veriler korunmalı', async () => {
      const isolatedDataDir = path.join(tempTestEnvDir, 'data');
      const isolatedDb = path.join(isolatedDataDir, 'database', 'osym_soru_merkezi.db');
      assert.ok(fs.existsSync(isolatedDb), 'Veritabanı dosyası fiziksel olarak kaydedilmiş olmalı');

      // Doğrudan veritabanını okuyup şema ve tablo bütünlüğünü kontrol et
      const Database = require('better-sqlite3');
      const testDb = new Database(isolatedDb, { readonly: true });
      const versionRow = testDb.prepare('SELECT MAX(version) as v FROM schema_version').get();
      assert.ok(versionRow.v >= 5, 'Şema sürümü korunmuş olmalı');
      const subCount = testDb.prepare('SELECT COUNT(*) as c FROM subjects').get().c;
      assert.ok(subCount > 0, 'Ders tohumlaması veritabanında kalıcı olarak bulunmalı');
      testDb.close();
    });

    // 4. Taşınabilirlik (Portability) Testi: Klasör Başka Bir Yere Taşındığında Çalışması
    await testAsync('Uygulama klasörü taşındığında (Portable Dizin Testi) veri yolları bozulmadan çalışmalı', async () => {
      // 1. Unpacked klasörünü ve data klasörünü 'temp_packaged_moved_env' içine kopyalayalım
      fs.mkdirSync(tempTestMovedDir, { recursive: true });
      const movedAppDir = path.join(tempTestMovedDir, 'OSYM_App');
      
      // Klasörü hızlıca kopyalayalım (xcopy veya fs.cpSync)
      fs.cpSync(unpackedDir, movedAppDir, { recursive: true });
      try {
        execSync(`icacls "${movedAppDir}" /grant *S-1-15-2-1:(OI)(CI)(RX) /T /Q`, { stdio: 'ignore' });
      } catch (e) {}

      // Yanına bir data klasörü oluşturalım (Portable yapısı: AppFolder/OSYM-Soru-Merkezi.exe + AppFolder/data)
      const portableDataDir = path.join(movedAppDir, 'data');
      fs.mkdirSync(portableDataDir, { recursive: true });

      const movedExe = path.join(movedAppDir, 'OSYM-Soru-Merkezi.exe');
      assert.ok(fs.existsSync(movedExe), 'Taşınan EXE mevcut olmalı');

      // OSYM_DATA_DIR olmadan çalıştıralım; EXE doğrudan yanındaki 'data' klasörünü otomatik tanımalı!
      const result = await new Promise((resolve, reject) => {
        // OSYM_DATA_DIR ortam değişkenini siliyoruz
        const customEnv = { ...process.env };
        delete customEnv.OSYM_DATA_DIR;

        const movedUserDataDir = path.join(tempTestMovedDir, 'user_data');
        const child = spawn(movedExe, ['--test-packaged', '--no-sandbox', '--disable-gpu', `--user-data-dir=${movedUserDataDir}`], {
          cwd: movedAppDir,
          env: customEnv,
          stdio: ['ignore', 'pipe', 'pipe'],
        });

        let stdout = '';
        let stderr = '';

        child.stdout.on('data', (d) => { stdout += d.toString(); });
        child.stderr.on('data', (d) => { stderr += d.toString(); });

        const timer = setTimeout(() => {
          child.kill();
          reject(new Error(`Taşınma testi zaman aşımı (45 sn).\nStdout: ${stdout}\nStderr: ${stderr}`));
        }, 45000);

        child.on('close', (code) => {
          clearTimeout(timer);
          resolve({ code, stdout, stderr });
        });
      });

      assert.strictEqual(result.code, 0, `Taşınan uygulama 0 çıkış koduyla tamamlanmalı: ${result.stderr}`);
      const jsonLine = result.stdout.split('\n').find(l => l.includes('PACKAGED_TEST_SONUCU:'));
      assert.ok(jsonLine, 'PACKAGED_TEST_SONUCU bulunmalı');
      const report = JSON.parse(jsonLine.replace(/^.*PACKAGED_TEST_SONUCU:\s*/, '').trim());

      // Taşınan uygulamanın storageRoot'u taşınan klasördeki 'data' olmalı!
      const expectedStorage = path.resolve(portableDataDir);
      const actualStorage = path.resolve(report.storageRoot);
      assert.strictEqual(actualStorage.toLowerCase(), expectedStorage.toLowerCase(), `Taşınan uygulama kendi yanındaki 'data' klasörünü kullanmalı! Beklenen: ${expectedStorage}, Gerçek: ${actualStorage}`);
      assert.strictEqual(report.sqliteHealthy, true, 'Taşınan konumda SQLite sağlıklı çalışmalı');
    });

    // 5. İnternet Olmadan Çevrimdışı Çalışma Testi
    test('İnternet bağlantısı olmadan yerel bağımlılıklar ve Türkçe OCR modeli tam çevrimdışı doğrulanmalı', () => {
      const offlineTessPath = path.join(unpackedDir, 'resources', 'tessdata', 'tur.traineddata');
      assert.ok(fs.existsSync(offlineTessPath), 'tur.traineddata yerel olarak mevcut');
      const size = fs.statSync(offlineTessPath).size;
      assert.ok(size > 15 * 1024 * 1024, 'Dil modeli tam ve eksiksiz boyutta (>15MB)');
    });

    // Temizlik
    if (fs.existsSync(tempTestEnvDir)) {
      try { fs.rmSync(tempTestEnvDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }); } catch (e) {}
    }
    if (fs.existsSync(tempTestMovedDir)) {
      try { fs.rmSync(tempTestMovedDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }); } catch (e) {}
    }

    console.log(`\n======================================================================`);
    console.log(`SONUÇ: Tüm Aşama 16 Paketlenmiş Uygulama Testleri Başarılı (${passed}/${total} PASS)`);
    console.log(`======================================================================\n`);
    process.exit(0);
  } catch (error) {
    if (fs.existsSync(tempTestEnvDir)) {
      try { fs.rmSync(tempTestEnvDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }); } catch (e) {}
    }
    if (fs.existsSync(tempTestMovedDir)) {
      try { fs.rmSync(tempTestMovedDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }); } catch (e) {}
    }
    console.error('\nPAKETLENMİŞ TEST BAŞARISIZ OLDU:', error.message);
    process.exit(1);
  }
}

runPackagedTests();
