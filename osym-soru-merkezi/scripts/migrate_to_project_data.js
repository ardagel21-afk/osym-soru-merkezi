const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Database = require('better-sqlite3');

const projectRoot = path.resolve(__dirname, '..');
const targetDataDir = path.join(projectRoot, 'data');
const targetDbDir = path.join(targetDataDir, 'database');
const targetPdfDir = path.join(targetDataDir, 'pdf-archive');
const targetImagesDir = path.join(targetDataDir, 'images');
const targetBackupsDir = path.join(targetDataDir, 'backups');
const targetTempDir = path.join(targetDataDir, 'temp');

console.log('Project root:', projectRoot);
console.log('Target data dir:', targetDataDir);

// 1. Create target directories
[targetDataDir, targetDbDir, targetPdfDir, targetImagesDir, targetBackupsDir, targetTempDir].forEach(d => {
  if (!fs.existsSync(d)) {
    fs.mkdirSync(d, { recursive: true });
    console.log('Created dir:', d);
  }
});

// 2. Source database
const sourceDbPath = 'D:\\OSYM_SORU_MERKEZI_VERI\\database\\osym_soru_merkezi.db';
const targetDbPath = path.join(targetDbDir, 'osym_soru_merkezi.db');

if (fs.existsSync(sourceDbPath)) {
  const sourceBuf = fs.readFileSync(sourceDbPath);
  const sourceHash = crypto.createHash('sha256').update(sourceBuf).digest('hex');

  // Backup first
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(targetBackupsDir, `pre_migration_${timestamp}_osym_soru_merkezi.db`);
  fs.writeFileSync(backupPath, sourceBuf);
  console.log('Backup written to:', backupPath);

  // Copy to destination
  fs.writeFileSync(targetDbPath, sourceBuf);
  const targetBuf = fs.readFileSync(targetDbPath);
  const targetHash = crypto.createHash('sha256').update(targetBuf).digest('hex');

  console.log('Source hash:', sourceHash);
  console.log('Target hash:', targetHash);
  console.log('Hash match?', sourceHash === targetHash);

  // SQLite integrity check
  const db = new Database(targetDbPath);
  const integrity = db.pragma('integrity_check');
  console.log('Integrity check:', JSON.stringify(integrity));

  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(t => t.name);
  console.log('Tables in new DB:', tables);

  const counts = {};
  for (const t of tables) {
    if (t.startsWith('sqlite_')) continue;
    counts[t] = db.prepare(`SELECT count(*) as c FROM "${t}"`).get().c;
  }
  console.log('Table counts:', counts);

  db.close();
} else {
  console.log('Source DB does not exist at:', sourceDbPath);
}
