const dbService = require('../src/database/db');
dbService.initDatabase();
const db = dbService.getDb();

const tables = db.prepare("SELECT name, sql FROM sqlite_master WHERE type='table'").all();
tables.forEach(t => {
  console.log(`\n=== Table: ${t.name} ===`);
  console.log(t.sql);
});

const exams = db.prepare("SELECT * FROM exams").all();
console.log("\n=== Exams count:", exams.length, "===");
console.log(exams);

const questions = db.prepare("SELECT * FROM questions").all();
console.log("\n=== Questions count:", questions.length, "===");
console.log(questions.slice(0, 3));

dbService.closeDatabase();
