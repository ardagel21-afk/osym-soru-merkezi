const dbService = require('../src/database/db');
dbService.initDatabase();
const db = dbService.getDb();

const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
console.log("Tables in DB:", tables.map(t => t.name));

const subjects = db.prepare("SELECT * FROM subjects").all();
console.log("Subjects count:", subjects.length);
console.log("Subjects:", subjects);

const topics = db.prepare("SELECT * FROM topics").all();
console.log("Topics count:", topics.length);
console.log("Sample Topics (up to 15):", topics.slice(0, 15));

// const subtopics = db.prepare("SELECT * FROM subtopics").all();
// console.log("Subtopics count:", subtopics.length);

const questions = db.prepare("SELECT id, exam_type, year, subject_id, topic_id, question_number FROM questions").all();
console.log("Questions count:", questions.length);
console.log("Sample Questions (up to 5):", questions.slice(0, 5));

dbService.closeDatabase();
