// SQLite Şema Tanımı ve Sürüm 3 Migrasyonu
const SCHEMA_V1 = `
-- Şema Sürüm Tablosu
CREATE TABLE IF NOT EXISTS schema_version (
  version INTEGER PRIMARY KEY,
  applied_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 1. Sınavlar Tablosu (exams)
CREATE TABLE IF NOT EXISTS exams (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exam_type TEXT NOT NULL CHECK(exam_type IN ('YKS', 'TYT', 'AYT', 'KPSS', 'MSU', 'DGS', 'ALES')),
  name TEXT NOT NULL,
  session TEXT,
  year INTEGER NOT NULL CHECK(year >= 2000 AND year <= 2100),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(exam_type, year, session)
);

-- 2. Dersler Tablosu (subjects)
CREATE TABLE IF NOT EXISTS subjects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exam_type TEXT NOT NULL CHECK(exam_type IN ('YKS', 'TYT', 'AYT', 'KPSS', 'MSU', 'DGS', 'ALES')),
  name TEXT NOT NULL,
  code TEXT,
  order_num INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(exam_type, name)
);

-- 3. Konular ve Alt Konular Tablosu (topics)
CREATE TABLE IF NOT EXISTS topics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  parent_id INTEGER REFERENCES topics(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  order_num INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(subject_id, parent_id, name)
);

-- 4. PDF Kitapçık Arşivi Tablosu (pdf_archives)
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

-- 5. Sorular Tablosu (questions)
CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exam_type TEXT NOT NULL CHECK(exam_type IN ('YKS', 'TYT', 'AYT', 'KPSS', 'MSU', 'DGS', 'ALES')),
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
  topic_id INTEGER REFERENCES topics(id) ON DELETE SET NULL,
  subtopic_id INTEGER REFERENCES topics(id) ON DELETE SET NULL,
  exam_id INTEGER REFERENCES exams(id) ON DELETE SET NULL,
  pdf_archive_id INTEGER REFERENCES pdf_archives(id) ON DELETE SET NULL,
  question_text TEXT NOT NULL,
  options_json TEXT NOT NULL,
  correct_answer TEXT NOT NULL CHECK(correct_answer IN ('A', 'B', 'C', 'D', 'E')),
  solution_text TEXT,
  source_pdf TEXT,
  page_number INTEGER,
  question_number INTEGER,
  difficulty_level INTEGER DEFAULT 1 CHECK(difficulty_level BETWEEN 1 AND 5),
  image_path TEXT DEFAULT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 6. Çözüm Denemeleri Tablosu (attempts)
CREATE TABLE IF NOT EXISTS attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  selected_option TEXT NOT NULL CHECK(selected_option IN ('A', 'B', 'C', 'D', 'E', 'EMPTY')),
  is_correct INTEGER NOT NULL CHECK(is_correct IN (0, 1)),
  time_spent_seconds INTEGER DEFAULT 0 CHECK(time_spent_seconds >= 0),
  attempt_date DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 7. Favoriler Tablosu (favorites)
CREATE TABLE IF NOT EXISTS favorites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  question_id INTEGER NOT NULL UNIQUE REFERENCES questions(id) ON DELETE CASCADE,
  note TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 8. Listeden Kaldırılan Yanlışlar Tablosu (dismissed_mistakes)
CREATE TABLE IF NOT EXISTS dismissed_mistakes (
  question_id INTEGER PRIMARY KEY REFERENCES questions(id) ON DELETE CASCADE,
  dismissed_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- İndeksler
CREATE INDEX IF NOT EXISTS idx_pdf_archives_hash ON pdf_archives(file_hash);
CREATE INDEX IF NOT EXISTS idx_pdf_archives_exam ON pdf_archives(exam_type, year);
CREATE INDEX IF NOT EXISTS idx_questions_exam_subject ON questions(exam_type, subject_id);
CREATE INDEX IF NOT EXISTS idx_questions_exam_id ON questions(exam_id);
CREATE INDEX IF NOT EXISTS idx_questions_pdf_archive_id ON questions(pdf_archive_id);
CREATE INDEX IF NOT EXISTS idx_questions_topic_id ON questions(topic_id);
CREATE INDEX IF NOT EXISTS idx_questions_subtopic_id ON questions(subtopic_id);
CREATE INDEX IF NOT EXISTS idx_questions_image_path ON questions(image_path);
CREATE INDEX IF NOT EXISTS idx_topics_subject ON topics(subject_id);
CREATE INDEX IF NOT EXISTS idx_topics_parent ON topics(parent_id);
CREATE INDEX IF NOT EXISTS idx_attempts_question ON attempts(question_id);
CREATE INDEX IF NOT EXISTS idx_attempts_is_correct ON attempts(is_correct);
CREATE INDEX IF NOT EXISTS idx_attempts_date ON attempts(attempt_date);
CREATE INDEX IF NOT EXISTS idx_favorites_question ON favorites(question_id);

-- Tetikleyiciler: Soru sınav tipi ile bağlı sınav ve ders tipinin tutarlılığını zorunlu kılar
CREATE TRIGGER IF NOT EXISTS trg_validate_question_category_insert
BEFORE INSERT ON questions
BEGIN
  SELECT CASE
    WHEN NEW.exam_id IS NOT NULL
      AND (SELECT exam_type FROM exams WHERE id = NEW.exam_id) != NEW.exam_type
      AND NOT (NEW.exam_type IN ('TYT', 'AYT') AND (SELECT exam_type FROM exams WHERE id = NEW.exam_id) = 'YKS') THEN
      RAISE(ABORT, 'HATA: Soru kategorisi ile bagli sinav kategorisi uyusmuyor.')
  END;
  SELECT CASE
    WHEN (SELECT exam_type FROM subjects WHERE id = NEW.subject_id) != NEW.exam_type
      AND NOT (NEW.exam_type = 'YKS' AND (SELECT exam_type FROM subjects WHERE id = NEW.subject_id) IN ('TYT', 'AYT')) THEN
      RAISE(ABORT, 'HATA: Soru kategorisi ile bagli ders kategorisi uyusmuyor.')
  END;
END;

CREATE TRIGGER IF NOT EXISTS trg_validate_question_category_update
BEFORE UPDATE OF exam_type, subject_id, exam_id ON questions
BEGIN
  SELECT CASE
    WHEN NEW.exam_id IS NOT NULL
      AND (SELECT exam_type FROM exams WHERE id = NEW.exam_id) != NEW.exam_type
      AND NOT (NEW.exam_type IN ('TYT', 'AYT') AND (SELECT exam_type FROM exams WHERE id = NEW.exam_id) = 'YKS') THEN
      RAISE(ABORT, 'HATA: Soru kategorisi ile bagli sinav kategorisi uyusmuyor.')
  END;
  SELECT CASE
    WHEN (SELECT exam_type FROM subjects WHERE id = NEW.subject_id) != NEW.exam_type
      AND NOT (NEW.exam_type = 'YKS' AND (SELECT exam_type FROM subjects WHERE id = NEW.subject_id) IN ('TYT', 'AYT')) THEN
      RAISE(ABORT, 'HATA: Soru kategorisi ile bagli ders kategorisi uyusmuyor.')
  END;
END;
`;

const CURRENT_SCHEMA_VERSION = 4;

// Sürüm 4 Migrasyonu: Sınav/Ders/Konu Filtreleri ve Performans İndeksleri
const MIGRATION_V4_INDEXES = `
CREATE INDEX IF NOT EXISTS idx_subjects_exam_order ON subjects(exam_type, order_num, name);
CREATE INDEX IF NOT EXISTS idx_exams_type_session ON exams(exam_type, session);
CREATE INDEX IF NOT EXISTS idx_exams_type_year ON exams(exam_type, year DESC);
CREATE INDEX IF NOT EXISTS idx_questions_filter ON questions(exam_type, subject_id, topic_id, subtopic_id);
CREATE INDEX IF NOT EXISTS idx_topics_subject_parent ON topics(subject_id, parent_id, order_num);
`;

module.exports = {
  SCHEMA_V1,
  CURRENT_SCHEMA_VERSION,
  MIGRATION_V4_INDEXES,
};
