document.addEventListener('DOMContentLoaded', async () => {
  // --------------------------------------------------------------------------
  // 1. Sol Menü ve Bölüm Yönetimi
  // --------------------------------------------------------------------------
  const navButtons = document.querySelectorAll('.nav-btn');
  const viewSections = document.querySelectorAll('.view-section');
  const appVersionEl = document.getElementById('appVersion');
  const settingsVersionEl = document.getElementById('settingsAppVersion');

  navButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetSectionId = btn.getAttribute('data-section');

      navButtons.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');

      viewSections.forEach((section) => {
        if (section.id === `section-${targetSectionId}`) {
          section.classList.add('active');
        } else {
          section.classList.remove('active');
        }
      });

      // Sekmeye tıklandığında ilgili modülü otomatik yükle
      if (targetSectionId === 'manage') {
        loadManageQuestions();
      } else if (targetSectionId === 'archive') {
        loadPdfArchives();
      } else if (targetSectionId === 'extractor') {
        loadExtractorPdfList();
      } else if (targetSectionId === 'mistakes') {
        loadMistakes();
      } else if (targetSectionId === 'favorites') {
        loadFavorites();
      } else if (targetSectionId === 'statistics') {
        loadStatistics();
      } else if (targetSectionId === 'settings') {
        loadStorageSettings();
      }
    });
  });

  function switchToSection(targetSectionId) {
    navButtons.forEach((b) => {
      if (b.getAttribute('data-section') === targetSectionId) {
        b.classList.add('active');
      } else {
        b.classList.remove('active');
      }
    });

    viewSections.forEach((section) => {
      if (section.id === `section-${targetSectionId}`) {
        section.classList.add('active');
      } else {
        section.classList.remove('active');
      }
    });

    if (targetSectionId === 'manage') {
      loadManageQuestions();
    } else if (targetSectionId === 'archive') {
      loadPdfArchives();
    } else if (targetSectionId === 'extractor') {
      loadExtractorPdfList();
    } else if (targetSectionId === 'mistakes') {
      loadMistakes();
    } else if (targetSectionId === 'favorites') {
      loadFavorites();
    } else if (targetSectionId === 'statistics') {
      loadStatistics();
    } else if (targetSectionId === 'settings') {
      loadStorageSettings();
    }
  }

  // --------------------------------------------------------------------------
  // 2. Sürüm ve Veritabanı Durum Bilgisi
  // --------------------------------------------------------------------------
  if (window.electronAPI && typeof window.electronAPI.getVersion === 'function') {
    try {
      const version = await window.electronAPI.getVersion();
      if (appVersionEl) appVersionEl.textContent = `v${version}`;
      if (settingsVersionEl) settingsVersionEl.textContent = version;
    } catch (err) {
      console.warn('Sürüm bilgisi alınamadı:', err);
    }
  }

  const dbStatusBadge = document.getElementById('dbStatusBadge');
  if (window.electronAPI && window.electronAPI.db && typeof window.electronAPI.db.healthCheck === 'function') {
    try {
      const res = await window.electronAPI.db.healthCheck();
      if (res && res.success && res.data.ok) {
        if (dbStatusBadge) {
          dbStatusBadge.textContent = `SQLite Aktif (Şema v${res.data.schemaVersion})`;
          dbStatusBadge.classList.remove('badge-neutral');
          dbStatusBadge.classList.add('badge-success');
        }
      } else {
        if (dbStatusBadge) {
          dbStatusBadge.textContent = 'Veritabanı Hatası';
          dbStatusBadge.classList.remove('badge-neutral');
          dbStatusBadge.classList.add('badge-warning');
        }
      }
    } catch (err) {
      console.warn('Veritabanı durumu alınamadı:', err);
    }
  }

  // Ayarlar ve Depolama Yönetimini ilk açılışta da hazırla
  loadStorageSettings();

  // --------------------------------------------------------------------------
  // 3. Soru Çöz Ekranı ve Birbirine Bağlı Filtreler
  // --------------------------------------------------------------------------
  const filterExamType = document.getElementById('filterExamType');
  const filterSession = document.getElementById('filterSession');
  const filterYear = document.getElementById('filterYear');
  const filterSubject = document.getElementById('filterSubject');
  const filterTopic = document.getElementById('filterTopic');
  const filterSubtopic = document.getElementById('filterSubtopic');
  const btnResetFilters = document.getElementById('btnResetFilters');

  const solveEmptyState = document.getElementById('solveEmptyState');
  const solveEmptyTitle = document.getElementById('solveEmptyTitle');
  const solveEmptySubtitle = document.getElementById('solveEmptySubtitle');

  const solveQuestionCard = document.getElementById('solveQuestionCard');
  const badgeExam = document.getElementById('badgeExam');
  const badgeYear = document.getElementById('badgeYear');
  const badgeSubject = document.getElementById('badgeSubject');
  const badgeTopic = document.getElementById('badgeTopic');
  const badgeSource = document.getElementById('badgeSource');
  const questionCounter = document.getElementById('questionCounter');
  const btnToggleFavorite = document.getElementById('btnToggleFavorite');

  const questionText = document.getElementById('questionText');
  const questionOptions = document.getElementById('questionOptions');

  const answerFeedback = document.getElementById('answerFeedback');
  const feedbackBanner = document.getElementById('feedbackBanner');
  const feedbackIcon = document.getElementById('feedbackIcon');
  const feedbackText = document.getElementById('feedbackText');
  const solutionBox = document.getElementById('solutionBox');
  const solutionContent = document.getElementById('solutionContent');

  const btnSubmitAnswer = document.getElementById('btnSubmitAnswer');
  const btnRetryQuestion = document.getElementById('btnRetryQuestion');
  const btnPrevQuestion = document.getElementById('btnPrevQuestion');
  const btnNextQuestion = document.getElementById('btnNextQuestion');

  let questions = [];
  let currentIndex = 0;
  let selectedOption = null;
  let isAnswered = false;
  let questionStartTime = null;

  // İstemci tarafı filtre önbelleği (Performans optimizasyonu)
  const clientFilterCache = new Map();

  function populateSelect(selectEl, items, defaultPlaceholder, emptyPlaceholder, valueKey = null, textKey = null) {
    if (!selectEl) return;
    const fragment = document.createDocumentFragment();

    if (!items || items.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = emptyPlaceholder;
      fragment.appendChild(opt);
      selectEl.innerHTML = '';
      selectEl.appendChild(fragment);
      selectEl.disabled = true;
      return;
    }

    const defaultOpt = document.createElement('option');
    defaultOpt.value = '';
    defaultOpt.textContent = defaultPlaceholder;
    fragment.appendChild(defaultOpt);

    items.forEach((item) => {
      const opt = document.createElement('option');
      if (typeof item === 'object') {
        opt.value = item[valueKey || 'id'];
        opt.textContent = item[textKey || 'name'];
      } else {
        opt.value = item;
        opt.textContent = item;
      }
      fragment.appendChild(opt);
    });

    selectEl.innerHTML = '';
    selectEl.appendChild(fragment);
    selectEl.disabled = false;
  }

  async function refreshFilters(level = 'examType') {
    if (!window.electronAPI || !window.electronAPI.db) return;

    const examType = filterExamType.value;

    if (!examType) {
      populateSelect(filterSession, [], '', 'Önce Sınav Türü Seçin');
      populateSelect(filterYear, [], '', 'Önce Sınav Türü Seçin');
      populateSelect(filterSubject, [], '', 'Önce Sınav Türü Seçin');
      populateSelect(filterTopic, [], '', 'Önce Ders Seçin');
      populateSelect(filterSubtopic, [], '', 'Önce Konu Seçin');
      await fetchQuestions();
      return;
    }

    try {
      const payload = {
        examType,
        session: filterSession.value || undefined,
        year: filterYear.value || undefined,
        subjectId: filterSubject.value || undefined,
        topicId: filterTopic.value || undefined,
      };

      const cacheKey = `${examType}|${filterSession.value || ''}|${filterYear.value || ''}|${filterSubject.value || ''}|${filterTopic.value || ''}`;
      let data = clientFilterCache.get(cacheKey);

      if (!data) {
        const res = await window.electronAPI.db.getFilterOptions(payload);
        if (!res || !res.success) {
          console.error('Filtre seçenekleri alınamadı:', res ? res.error : 'Hata');
          return;
        }
        data = res.data;
        clientFilterCache.set(cacheKey, data);
      }

      const { sessions, years, subjects, topics, subtopics } = data;

      if (level === 'examType') {
        populateSelect(filterSession, sessions, 'Tüm Oturumlar', 'Kayıtlı oturum bulunmuyor');
        populateSelect(filterYear, years, 'Tüm Yıllar', 'Kayıtlı yıl bulunmuyor');
        populateSelect(filterSubject, subjects, 'Tüm Dersler', 'Kayıtlı ders bulunmuyor', 'id', 'name');
        populateSelect(filterTopic, [], '', 'Önce Ders Seçin');
        populateSelect(filterSubtopic, [], '', 'Önce Konu Seçin');
      } else if (level === 'session') {
        populateSelect(filterYear, years, 'Tüm Yıllar', 'Kayıtlı yıl bulunmuyor');
        populateSelect(filterSubject, subjects, 'Tüm Dersler', 'Kayıtlı ders bulunmuyor', 'id', 'name');
      } else if (level === 'subject') {
        populateSelect(filterTopic, topics, 'Tüm Konular', 'Bu derse ait konu bulunmuyor', 'id', 'name');
        populateSelect(filterSubtopic, [], '', 'Önce Konu Seçin');
      } else if (level === 'topic') {
        populateSelect(filterSubtopic, subtopics, 'Tüm Alt Konular', 'Alt konu bulunmuyor', 'id', 'name');
      }

      await fetchQuestions();
    } catch (err) {
      console.error('Filtre yenilenirken hata oluştu:', err);
    }
  }

  async function fetchQuestions() {
    if (!window.electronAPI || !window.electronAPI.db) return;

    const payload = {
      examType: filterExamType.value || undefined,
      session: filterSession.value || undefined,
      year: filterYear.value ? Number(filterYear.value) : undefined,
      subjectId: filterSubject.value ? Number(filterSubject.value) : undefined,
      topicId: filterTopic.value ? Number(filterTopic.value) : undefined,
      subtopicId: filterSubtopic.value ? Number(filterSubtopic.value) : undefined,
    };

    try {
      const res = await window.electronAPI.db.getQuestions(payload);
      if (res && res.success) {
        questions = res.data || [];
        currentIndex = 0;
        renderCurrentQuestion();
      } else {
        questions = [];
        renderCurrentQuestion();
      }
    } catch (err) {
      console.error('Sorular getirilirken hata oluştu:', err);
      questions = [];
      renderCurrentQuestion();
    }
  }

  function renderCurrentQuestion() {
    selectedOption = null;
    isAnswered = false;
    questionStartTime = Date.now();

    if (!questions || questions.length === 0) {
      solveQuestionCard.style.display = 'none';
      solveEmptyState.style.display = 'flex';
      solveEmptyTitle.textContent = 'Bu filtrelerde henüz soru bulunmuyor.';

      const activeFilters = [];
      if (filterExamType.value) activeFilters.push(`Sınav: ${filterExamType.value}`);
      if (filterSession.value) activeFilters.push(`Oturum: ${filterSession.value}`);
      if (filterYear.value) activeFilters.push(`Yıl: ${filterYear.value}`);
      if (filterSubject.value && filterSubject.value !== 'all') {
        const subjText = filterSubject.options[filterSubject.selectedIndex]?.textContent || filterSubject.value;
        activeFilters.push(`Ders: ${subjText}`);
      }
      if (filterTopic.value && filterTopic.value !== 'all') {
        const topText = filterTopic.options[filterTopic.selectedIndex]?.textContent || filterTopic.value;
        activeFilters.push(`Konu: ${topText}`);
      }

      if (activeFilters.length > 0) {
        solveEmptySubtitle.textContent = `Seçili filtreler (${activeFilters.join(', ')}) ile eşleşen kayıtlı soru bulunamadı. Filtreleri genişleterek veya "Soru Aktar" ekranından onaylayarak soru çözebilirsiniz.`;
      } else {
        solveEmptySubtitle.textContent = 'Soru çözmeye başlamak için lütfen yukarıdan bir Sınav Türü seçin veya filtreleri temizleyin.';
      }
      return;
    }

    solveEmptyState.style.display = 'none';
    solveQuestionCard.style.display = 'flex';

    const q = questions[currentIndex];

    badgeExam.textContent = q.exam_session ? `${q.exam_type} (${q.exam_session})` : q.exam_type;
    badgeYear.textContent = q.exam_year ? `${q.exam_year}` : 'Yıl Belirtilmedi';
    badgeSubject.textContent = q.subject_name || 'Genel';
    const topicText = [q.topic_name, q.subtopic_name].filter(Boolean).join(' • ');
    badgeTopic.textContent = topicText || 'Genel Konu';
    badgeTopic.style.display = topicText ? 'inline-block' : 'none';

    if (badgeSource) {
      const srcParts = [];
      if (q.source_pdf) {
        const fName = q.source_pdf.split(/[/\\]/).pop();
        srcParts.push(`📄 ${fName}`);
      }
      if (q.page_number) srcParts.push(`Sayfa ${q.page_number}`);
      if (q.question_number) srcParts.push(`Soru ${q.question_number}`);
      const srcText = srcParts.join(' • ');
      badgeSource.textContent = srcText;
      badgeSource.style.display = srcText ? 'inline-block' : 'none';
      badgeSource.title = q.source_pdf ? `Kaynak: ${q.source_pdf}` : '';
    }

    questionCounter.textContent = `Soru ${currentIndex + 1} / ${questions.length}`;
    btnToggleFavorite.classList.toggle('favorited', Boolean(q.is_favorite));
    btnToggleFavorite.title = q.is_favorite ? 'Favorilerden Çıkar' : 'Favorilere Ekle';

    questionText.textContent = q.question_text || '';
    if (typeof loadQuestionImage === 'function') {
      loadQuestionImage(q.image_path, questionFigureImg, questionFigureContainer);
    }

    questionOptions.innerHTML = '';
    const optionsObj = q.options || {};
    const optionKeys = ['A', 'B', 'C', 'D', 'E'].filter((key) => key in optionsObj);

    optionKeys.forEach((key) => {
      const optItem = document.createElement('div');
      optItem.className = 'option-item';
      optItem.setAttribute('data-option', key);

      const badge = document.createElement('div');
      badge.className = 'option-badge';
      badge.textContent = key;

      const text = document.createElement('div');
      text.className = 'option-text';
      text.textContent = optionsObj[key];

      optItem.appendChild(badge);
      optItem.appendChild(text);

      optItem.addEventListener('click', () => {
        if (isAnswered) return;
        selectedOption = key;
        document.querySelectorAll('#questionOptions .option-item').forEach((item) => item.classList.remove('selected'));
        optItem.classList.add('selected');
        btnSubmitAnswer.disabled = false;
      });

      questionOptions.appendChild(optItem);
    });

    answerFeedback.style.display = 'none';
    solutionBox.style.display = 'none';
    btnSubmitAnswer.style.display = 'inline-flex';
    btnSubmitAnswer.disabled = true;
    btnRetryQuestion.style.display = 'none';

    btnPrevQuestion.disabled = currentIndex === 0;
    btnNextQuestion.disabled = currentIndex >= questions.length - 1;
  }

  async function submitAnswer() {
    if (!selectedOption || isAnswered || !questions[currentIndex]) return;

    const q = questions[currentIndex];
    const timeSpentSeconds = Math.max(1, Math.round((Date.now() - questionStartTime) / 1000));

    try {
      btnSubmitAnswer.disabled = true;
      const res = await window.electronAPI.db.recordAttempt({
        questionId: q.id,
        selectedOption,
        timeSpentSeconds,
      });

      if (!res || !res.success) {
        alert('Cevap kaydedilirken hata oluştu: ' + (res ? res.error : 'Bilinmeyen hata'));
        btnSubmitAnswer.disabled = false;
        return;
      }

      isAnswered = true;
      const { isCorrect, correctAnswer, solutionText } = (res && res.data) ? res.data : res;

      const allOptItems = document.querySelectorAll('#questionOptions .option-item');
      allOptItems.forEach((optItem) => {
        optItem.classList.add('locked');
        const optKey = optItem.getAttribute('data-option');

        if (optKey === correctAnswer) {
          optItem.classList.add('correct');
        } else if (optKey === selectedOption && !isCorrect) {
          optItem.classList.add('incorrect');
        }
      });

      answerFeedback.style.display = 'flex';
      feedbackBanner.className = 'feedback-banner ' + (isCorrect ? 'correct' : 'incorrect');

      if (isCorrect) {
        feedbackIcon.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
        feedbackText.textContent = 'Tebrikler! Doğru cevap verdiniz.';
      } else {
        feedbackIcon.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;
        feedbackText.textContent = `Yanlış cevap. Doğru seçenek: ${correctAnswer}`;
      }

      if (solutionText && solutionText.trim().length > 0) {
        solutionBox.style.display = 'block';
        solutionContent.textContent = solutionText;
      } else {
        solutionBox.style.display = 'none';
      }

      btnSubmitAnswer.style.display = 'none';
      btnRetryQuestion.style.display = 'inline-flex';
    } catch (err) {
      console.error('Cevap kontrol hatası:', err);
      btnSubmitAnswer.disabled = false;
    }
  }

  function retryQuestion() {
    isAnswered = false;
    selectedOption = null;
    questionStartTime = Date.now();

    const allOptItems = document.querySelectorAll('#questionOptions .option-item');
    allOptItems.forEach((optItem) => {
      optItem.classList.remove('locked', 'selected', 'correct', 'incorrect');
    });

    answerFeedback.style.display = 'none';
    solutionBox.style.display = 'none';

    btnRetryQuestion.style.display = 'none';
    btnSubmitAnswer.style.display = 'inline-flex';
    btnSubmitAnswer.disabled = true;
  }

  async function toggleFavorite() {
    if (!questions[currentIndex]) return;
    const q = questions[currentIndex];

    try {
      const res = await window.electronAPI.db.toggleFavorite({ questionId: q.id });
      if (res && res.success) {
        q.is_favorite = res.data.favorited;
        btnToggleFavorite.classList.toggle('favorited', q.is_favorite);
        btnToggleFavorite.title = q.is_favorite ? 'Favorilerden Çıkar' : 'Favorilere Ekle';
      }
    } catch (err) {
      console.error('Favori güncellenirken hata oluştu:', err);
    }
  }

  filterExamType.addEventListener('change', () => refreshFilters('examType'));
  filterSession.addEventListener('change', () => refreshFilters('session'));
  filterYear.addEventListener('change', () => fetchQuestions());
  filterSubject.addEventListener('change', () => refreshFilters('subject'));
  filterTopic.addEventListener('change', () => refreshFilters('topic'));
  filterSubtopic.addEventListener('change', () => fetchQuestions());

  btnResetFilters.addEventListener('click', () => {
    filterExamType.value = '';
    refreshFilters('examType');
  });

  btnSubmitAnswer.addEventListener('click', submitAnswer);
  btnRetryQuestion.addEventListener('click', retryQuestion);
  btnToggleFavorite.addEventListener('click', toggleFavorite);

  btnPrevQuestion.addEventListener('click', () => {
    if (currentIndex > 0) {
      currentIndex--;
      renderCurrentQuestion();
    }
  });

  btnNextQuestion.addEventListener('click', () => {
    if (currentIndex < questions.length - 1) {
      currentIndex++;
      renderCurrentQuestion();
    }
  });

  refreshFilters('examType');

  // --------------------------------------------------------------------------
  // 4. YANLIŞLARIM MODÜLÜ
  // --------------------------------------------------------------------------
  const mistakesEmptyState = document.getElementById('mistakesEmptyState');
  const mistakesList = document.getElementById('mistakesList');

  async function loadMistakes() {
    if (!window.electronAPI || !window.electronAPI.db) return;

    try {
      const res = await window.electronAPI.db.getMistakes();
      if (!res || !res.success || !res.data || res.data.length === 0) {
        mistakesEmptyState.style.display = 'flex';
        mistakesList.style.display = 'none';
        mistakesList.innerHTML = '';
        return;
      }

      mistakesEmptyState.style.display = 'none';
      mistakesList.style.display = 'flex';
      mistakesList.innerHTML = '';

      res.data.forEach((item) => {
        const card = document.createElement('div');
        card.className = 'item-card';

        const header = document.createElement('div');
        header.className = 'item-card-header';

        const badges = document.createElement('div');
        badges.className = 'item-card-badges';

        const examBadge = document.createElement('span');
        examBadge.className = 'meta-badge';
        examBadge.textContent = item.exam_session ? `${item.exam_type} (${item.exam_session})` : item.exam_type;

        const subjectBadge = document.createElement('span');
        subjectBadge.className = 'meta-badge';
        subjectBadge.textContent = item.subject_name;

        badges.appendChild(examBadge);
        if (item.exam_year) {
          const yearBadge = document.createElement('span');
          yearBadge.className = 'meta-badge';
          yearBadge.textContent = item.exam_year;
          badges.appendChild(yearBadge);
        }
        badges.appendChild(subjectBadge);

        if (item.topic_name) {
          const topicBadge = document.createElement('span');
          topicBadge.className = 'meta-badge-subtle';
          topicBadge.textContent = item.subtopic_name ? `${item.topic_name} • ${item.subtopic_name}` : item.topic_name;
          badges.appendChild(topicBadge);
        }

        if (item.source_pdf || item.question_number) {
          const srcBadge = document.createElement('span');
          srcBadge.className = 'meta-badge-subtle';
          const p = [];
          if (item.source_pdf) p.push(`📄 ${item.source_pdf.split(/[/\\]/).pop()}`);
          if (item.page_number) p.push(`S.${item.page_number}`);
          if (item.question_number) p.push(`No.${item.question_number}`);
          srcBadge.textContent = p.join(' • ');
          if (item.source_pdf) srcBadge.title = item.source_pdf;
          badges.appendChild(srcBadge);
        }

        const dateEl = document.createElement('div');
        dateEl.className = 'item-card-date';
        dateEl.textContent = `Son Hata: ${item.last_attempt_date || ''} (İşaretlenen: ${item.last_selected_option || '-'})`;

        header.appendChild(badges);
        header.appendChild(dateEl);

        const body = document.createElement('div');
        body.className = 'item-card-body';
        body.textContent = item.question_text;

        const footer = document.createElement('div');
        footer.className = 'item-card-footer';

        const btnSolve = document.createElement('button');
        btnSolve.className = 'btn btn-primary';
        btnSolve.textContent = 'Soruyu Tekrar Çöz';
        btnSolve.addEventListener('click', () => openQuestionModal(item, 'mistakes'));

        const btnDismiss = document.createElement('button');
        btnDismiss.className = 'btn btn-outline';
        btnDismiss.textContent = 'Listeden Kaldır';
        btnDismiss.addEventListener('click', async () => {
          try {
            await window.electronAPI.db.dismissMistake({ questionId: item.id });
            await loadMistakes();
          } catch (e) {
            console.error('Yanlış soruyu kaldırırken hata:', e);
          }
        });

        footer.appendChild(btnDismiss);
        footer.appendChild(btnSolve);

        card.appendChild(header);
        card.appendChild(body);
        card.appendChild(footer);

        mistakesList.appendChild(card);
      });
    } catch (err) {
      console.error('Yanlışlar yüklenirken hata:', err);
    }
  }

  // --------------------------------------------------------------------------
  // 5. FAVORİLERİM MODÜLÜ
  // --------------------------------------------------------------------------
  const favoritesEmptyState = document.getElementById('favoritesEmptyState');
  const favoritesList = document.getElementById('favoritesList');

  async function loadFavorites() {
    if (!window.electronAPI || !window.electronAPI.db) return;

    try {
      const res = await window.electronAPI.db.getFavorites();
      if (!res || !res.success || !res.data || res.data.length === 0) {
        favoritesEmptyState.style.display = 'flex';
        favoritesList.style.display = 'none';
        favoritesList.innerHTML = '';
        return;
      }

      favoritesEmptyState.style.display = 'none';
      favoritesList.style.display = 'flex';
      favoritesList.innerHTML = '';

      res.data.forEach((item) => {
        const card = document.createElement('div');
        card.className = 'item-card';

        const header = document.createElement('div');
        header.className = 'item-card-header';

        const badges = document.createElement('div');
        badges.className = 'item-card-badges';

        const examBadge = document.createElement('span');
        examBadge.className = 'meta-badge';
        examBadge.textContent = item.exam_session ? `${item.exam_type} (${item.exam_session})` : item.exam_type;

        const subjectBadge = document.createElement('span');
        subjectBadge.className = 'meta-badge';
        subjectBadge.textContent = item.subject_name;

        badges.appendChild(examBadge);
        if (item.exam_year) {
          const yearBadge = document.createElement('span');
          yearBadge.className = 'meta-badge';
          yearBadge.textContent = item.exam_year;
          badges.appendChild(yearBadge);
        }
        badges.appendChild(subjectBadge);

        if (item.topic_name) {
          const topicBadge = document.createElement('span');
          topicBadge.className = 'meta-badge-subtle';
          topicBadge.textContent = item.subtopic_name ? `${item.topic_name} • ${item.subtopic_name}` : item.topic_name;
          badges.appendChild(topicBadge);
        }

        if (item.source_pdf || item.question_number) {
          const srcBadge = document.createElement('span');
          srcBadge.className = 'meta-badge-subtle';
          const p = [];
          if (item.source_pdf) p.push(`📄 ${item.source_pdf.split(/[/\\]/).pop()}`);
          if (item.page_number) p.push(`S.${item.page_number}`);
          if (item.question_number) p.push(`No.${item.question_number}`);
          srcBadge.textContent = p.join(' • ');
          if (item.source_pdf) srcBadge.title = item.source_pdf;
          badges.appendChild(srcBadge);
        }

        const dateEl = document.createElement('div');
        dateEl.className = 'item-card-date';
        dateEl.textContent = `Eklendi: ${item.favorited_at || ''}`;

        header.appendChild(badges);
        header.appendChild(dateEl);

        const body = document.createElement('div');
        body.className = 'item-card-body';
        body.textContent = item.question_text;

        const footer = document.createElement('div');
        footer.className = 'item-card-footer';

        const btnSolve = document.createElement('button');
        btnSolve.className = 'btn btn-primary';
        btnSolve.textContent = 'Soruyu Çöz';
        btnSolve.addEventListener('click', () => openQuestionModal(item, 'favorites'));

        const btnRemoveFav = document.createElement('button');
        btnRemoveFav.className = 'btn btn-outline';
        btnRemoveFav.textContent = 'Favorilerden Çıkar';
        btnRemoveFav.addEventListener('click', async () => {
          try {
            await window.electronAPI.db.toggleFavorite({ questionId: item.id });
            await loadFavorites();
          } catch (e) {
            console.error('Favori çıkarılırken hata:', e);
          }
        });

        footer.appendChild(btnRemoveFav);
        footer.appendChild(btnSolve);

        card.appendChild(header);
        card.appendChild(body);
        card.appendChild(footer);

        favoritesList.appendChild(card);
      });
    } catch (err) {
      console.error('Favoriler yüklenirken hata:', err);
    }
  }

  // --------------------------------------------------------------------------
  // 6. İSTATİSTİKLER MODÜLÜ
  // --------------------------------------------------------------------------
  const statsEmptyState = document.getElementById('statsEmptyState');
  const statsContent = document.getElementById('statsContent');
  const statTotalAttempts = document.getElementById('statTotalAttempts');
  const statTotalTime = document.getElementById('statTotalTime');
  const statCorrectAttempts = document.getElementById('statCorrectAttempts');
  const statIncorrectAttempts = document.getElementById('statIncorrectAttempts');
  const statSuccessRate = document.getElementById('statSuccessRate');
  const statsBySubjectBody = document.getElementById('statsBySubjectBody');
  const statsByTopicBody = document.getElementById('statsByTopicBody');

  async function loadStatistics() {
    if (!window.electronAPI || !window.electronAPI.db) return;

    try {
      const res = await window.electronAPI.db.getDetailedStats();
      if (!res || !res.success || !res.data) {
        statsEmptyState.style.display = 'flex';
        statsContent.style.display = 'none';
        return;
      }

      const { summary, bySubject, byTopic } = res.data;

      if (!summary || summary.totalAttempts === 0) {
        statsEmptyState.style.display = 'flex';
        statsContent.style.display = 'none';
        return;
      }

      statsEmptyState.style.display = 'none';
      statsContent.style.display = 'block';

      // Özet Kartları
      statTotalAttempts.textContent = summary.totalAttempts;
      const minutesSpent = Math.max(1, Math.round(summary.totalTimeSpent / 60));
      statTotalTime.textContent = `${minutesSpent} dk harcandı`;
      statCorrectAttempts.textContent = summary.correctAttempts;
      statIncorrectAttempts.textContent = summary.incorrectAttempts;
      statSuccessRate.textContent = `%${summary.successRate}`;

      // Ders Bazlı Tablo
      statsBySubjectBody.innerHTML = '';
      if (bySubject && bySubject.length > 0) {
        bySubject.forEach((row) => {
          const tr = document.createElement('tr');
          tr.innerHTML = `
            <td><span class="meta-badge">${row.exam_type}</span></td>
            <td><strong>${row.subject_name}</strong></td>
            <td>${row.total_attempts}</td>
            <td class="text-success font-weight-bold">${row.correct_attempts}</td>
            <td class="text-danger font-weight-bold">${row.incorrect_attempts}</td>
            <td><span class="meta-badge-subtle">%${row.success_rate}</span></td>
          `;
          statsBySubjectBody.appendChild(tr);
        });
      }

      // Konu Bazlı Tablo
      statsByTopicBody.innerHTML = '';
      if (byTopic && byTopic.length > 0) {
        byTopic.forEach((row) => {
          const tr = document.createElement('tr');
          tr.innerHTML = `
            <td>${row.subject_name}</td>
            <td><strong>${row.topic_name}</strong></td>
            <td>${row.total_attempts}</td>
            <td class="text-success font-weight-bold">${row.correct_attempts}</td>
            <td class="text-danger font-weight-bold">${row.incorrect_attempts}</td>
            <td><span class="meta-badge-subtle">%${row.success_rate}</span></td>
          `;
          statsByTopicBody.appendChild(tr);
        });
      }
    } catch (err) {
      console.error('İstatistikler yüklenirken hata:', err);
    }
  }

  // --------------------------------------------------------------------------
  // 7. YENİDEN ÇÖZÜM MODAL DİYALOĞU (Yanlışlarım & Favorilerim İçin)
  // --------------------------------------------------------------------------
  const questionModal = document.getElementById('questionModal');
  const btnCloseModal = document.getElementById('btnCloseModal');
  const modalBtnClose = document.getElementById('modalBtnClose');
  const modalBadgeExam = document.getElementById('modalBadgeExam');
  const modalBadgeYear = document.getElementById('modalBadgeYear');
  const modalBadgeSubject = document.getElementById('modalBadgeSubject');
  const modalBadgeTopic = document.getElementById('modalBadgeTopic');
  const modalBadgeSource = document.getElementById('modalBadgeSource');
  const modalQuestionText = document.getElementById('modalQuestionText');
  const modalQuestionOptions = document.getElementById('modalQuestionOptions');
  const modalAnswerFeedback = document.getElementById('modalAnswerFeedback');
  const modalFeedbackBanner = document.getElementById('modalFeedbackBanner');
  const modalFeedbackIcon = document.getElementById('modalFeedbackIcon');
  const modalFeedbackText = document.getElementById('modalFeedbackText');
  const modalSolutionBox = document.getElementById('modalSolutionBox');
  const modalSolutionContent = document.getElementById('modalSolutionContent');
  const modalBtnSubmit = document.getElementById('modalBtnSubmit');
  const modalBtnRetry = document.getElementById('modalBtnRetry');

  let activeModalQuestion = null;
  let activeModalContext = null;
  let modalSelectedOption = null;
  let isModalAnswered = false;
  let modalStartTime = null;

  function openQuestionModal(q, context = 'mistakes') {
    activeModalQuestion = q;
    activeModalContext = context;
    modalSelectedOption = null;
    isModalAnswered = false;
    modalStartTime = Date.now();

    modalBadgeExam.textContent = q.exam_session ? `${q.exam_type} (${q.exam_session})` : q.exam_type;
    modalBadgeYear.textContent = q.exam_year || '';
    modalBadgeYear.style.display = q.exam_year ? 'inline-block' : 'none';
    modalBadgeSubject.textContent = q.subject_name;
    const topicText = [q.topic_name, q.subtopic_name].filter(Boolean).join(' • ');
    modalBadgeTopic.textContent = topicText;
    modalBadgeTopic.style.display = topicText ? 'inline-block' : 'none';

    if (modalBadgeSource) {
      const modalSrcParts = [];
      if (q.source_pdf) {
        const fName = q.source_pdf.split(/[/\\]/).pop();
        modalSrcParts.push(`📄 ${fName}`);
      }
      if (q.page_number) modalSrcParts.push(`Sayfa ${q.page_number}`);
      if (q.question_number) modalSrcParts.push(`Soru ${q.question_number}`);
      const mSrcText = modalSrcParts.join(' • ');
      modalBadgeSource.textContent = mSrcText;
      modalBadgeSource.style.display = mSrcText ? 'inline-block' : 'none';
      modalBadgeSource.title = q.source_pdf ? `Kaynak: ${q.source_pdf}` : '';
    }

    modalQuestionText.textContent = q.question_text;
    if (typeof loadQuestionImage === 'function') {
      loadQuestionImage(q.image_path, modalQuestionFigureImg, modalQuestionFigureContainer);
    }

    modalQuestionOptions.innerHTML = '';
    const optionsObj = q.options || {};
    const optionKeys = ['A', 'B', 'C', 'D', 'E'].filter((key) => key in optionsObj);

    optionKeys.forEach((key) => {
      const optItem = document.createElement('div');
      optItem.className = 'option-item';
      optItem.setAttribute('data-option', key);

      const badge = document.createElement('div');
      badge.className = 'option-badge';
      badge.textContent = key;

      const text = document.createElement('div');
      text.className = 'option-text';
      text.textContent = optionsObj[key];

      optItem.appendChild(badge);
      optItem.appendChild(text);

      optItem.addEventListener('click', () => {
        if (isModalAnswered) return;
        modalSelectedOption = key;
        document.querySelectorAll('#modalQuestionOptions .option-item').forEach((item) => item.classList.remove('selected'));
        optItem.classList.add('selected');
        modalBtnSubmit.disabled = false;
      });

      modalQuestionOptions.appendChild(optItem);
    });

    modalAnswerFeedback.style.display = 'none';
    modalSolutionBox.style.display = 'none';
    modalBtnSubmit.style.display = 'inline-flex';
    modalBtnSubmit.disabled = true;
    modalBtnRetry.style.display = 'none';

    questionModal.style.display = 'flex';
  }

  function closeQuestionModal() {
    questionModal.style.display = 'none';
    activeModalQuestion = null;
    if (activeModalContext === 'mistakes') {
      loadMistakes();
    } else if (activeModalContext === 'favorites') {
      loadFavorites();
    }
  }

  async function submitModalAnswer() {
    if (!modalSelectedOption || isModalAnswered || !activeModalQuestion) return;

    const timeSpentSeconds = Math.max(1, Math.round((Date.now() - modalStartTime) / 1000));

    try {
      modalBtnSubmit.disabled = true;
      const res = await window.electronAPI.db.recordAttempt({
        questionId: activeModalQuestion.id,
        selectedOption: modalSelectedOption,
        timeSpentSeconds,
      });

      if (!res || !res.success) {
        alert('Cevap kaydedilemedi: ' + (res ? res.error : 'Hata'));
        modalBtnSubmit.disabled = false;
        return;
      }

      isModalAnswered = true;
      const { isCorrect, correctAnswer, solutionText } = (res && res.data) ? res.data : res;

      const allOptItems = document.querySelectorAll('#modalQuestionOptions .option-item');
      allOptItems.forEach((optItem) => {
        optItem.classList.add('locked');
        const optKey = optItem.getAttribute('data-option');

        if (optKey === correctAnswer) {
          optItem.classList.add('correct');
        } else if (optKey === modalSelectedOption && !isCorrect) {
          optItem.classList.add('incorrect');
        }
      });

      modalAnswerFeedback.style.display = 'flex';
      modalFeedbackBanner.className = 'feedback-banner ' + (isCorrect ? 'correct' : 'incorrect');

      if (isCorrect) {
        modalFeedbackIcon.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
        modalFeedbackText.textContent = 'Tebrikler! Doğru cevap verdiniz.';
      } else {
        modalFeedbackIcon.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;
        modalFeedbackText.textContent = `Yanlış cevap. Doğru seçenek: ${correctAnswer}`;
      }

      if (solutionText && solutionText.trim().length > 0) {
        modalSolutionBox.style.display = 'block';
        modalSolutionContent.textContent = solutionText;
      } else {
        modalSolutionBox.style.display = 'none';
      }

      modalBtnSubmit.style.display = 'none';
      modalBtnRetry.style.display = 'inline-flex';
    } catch (err) {
      console.error('Modal cevap kontrol hatası:', err);
      modalBtnSubmit.disabled = false;
    }
  }

  function retryModalQuestion() {
    isModalAnswered = false;
    modalSelectedOption = null;
    modalStartTime = Date.now();

    const allOptItems = document.querySelectorAll('#modalQuestionOptions .option-item');
    allOptItems.forEach((optItem) => {
      optItem.classList.remove('locked', 'selected', 'correct', 'incorrect');
    });

    modalAnswerFeedback.style.display = 'none';
    modalSolutionBox.style.display = 'none';

    modalBtnRetry.style.display = 'none';
    modalBtnSubmit.style.display = 'inline-flex';
    modalBtnSubmit.disabled = true;
  }

  btnCloseModal.addEventListener('click', closeQuestionModal);
  modalBtnClose.addEventListener('click', closeQuestionModal);
  modalBtnSubmit.addEventListener('click', submitModalAnswer);
  modalBtnRetry.addEventListener('click', retryModalQuestion);

  questionModal.addEventListener('click', (e) => {
    if (e.target === questionModal) {
      closeQuestionModal();
    }
  });

  // --------------------------------------------------------------------------
  // 8. SORU ARŞİVİ VE PDF YÖNETİMİ
  // --------------------------------------------------------------------------
  const archiveEmptyState = document.getElementById('archiveEmptyState');
  const archiveList = document.getElementById('archiveList');
  const btnOpenAddPdfModal = document.getElementById('btnOpenAddPdfModal');
  const pdfUploadModal = document.getElementById('pdfUploadModal');
  const btnClosePdfModal = document.getElementById('btnClosePdfModal');
  const btnCancelPdfModal = document.getElementById('btnCancelPdfModal');
  const btnSelectPdfFile = document.getElementById('btnSelectPdfFile');
  const selectedPdfInfo = document.getElementById('selectedPdfInfo');
  const selectedPdfName = document.getElementById('selectedPdfName');
  const selectedPdfSize = document.getElementById('selectedPdfSize');
  const pdfExamType = document.getElementById('pdfExamType');
  const pdfYear = document.getElementById('pdfYear');
  const pdfSession = document.getElementById('pdfSession');
  const pdfTitle = document.getElementById('pdfTitle');
  const pdfNotes = document.getElementById('pdfNotes');
  const pdfUploadStatus = document.getElementById('pdfUploadStatus');
  const btnSavePdfArchive = document.getElementById('btnSavePdfArchive');

  let selectedSourceFilePath = null;

  function formatBytes(bytes) {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  async function loadPdfArchives() {
    if (!window.electronAPI || !window.electronAPI.pdf) return;

    try {
      const res = await window.electronAPI.pdf.getArchives();
      if (!res || !res.success || !res.data || res.data.length === 0) {
        archiveEmptyState.style.display = 'flex';
        archiveList.style.display = 'none';
        archiveList.innerHTML = '';
        return;
      }

      archiveEmptyState.style.display = 'none';
      archiveList.style.display = 'flex';
      archiveList.innerHTML = '';

      res.data.forEach((item) => {
        const card = document.createElement('div');
        card.className = 'item-card';

        const header = document.createElement('div');
        header.className = 'item-card-header';

        const badges = document.createElement('div');
        badges.className = 'item-card-badges';

        const examBadge = document.createElement('span');
        examBadge.className = 'meta-badge';
        examBadge.textContent = item.session ? `${item.exam_type} (${item.session})` : item.exam_type;

        const yearBadge = document.createElement('span');
        yearBadge.className = 'meta-badge';
        yearBadge.textContent = item.year;

        badges.appendChild(examBadge);
        badges.appendChild(yearBadge);

        const dateEl = document.createElement('div');
        dateEl.className = 'item-card-date';
        dateEl.textContent = `Arşivlenme: ${item.created_at || ''}`;

        header.appendChild(badges);
        header.appendChild(dateEl);

        const body = document.createElement('div');
        body.className = 'item-card-body';
        body.innerHTML = `
          <div style="font-weight: 600; font-size: 15px; margin-bottom: 6px;">${item.title}</div>
          <div style="font-size: 12.5px; color: var(--text-secondary); margin-bottom: 4px;">
            <strong>Orijinal Dosya:</strong> ${item.original_file_name} (${formatBytes(item.file_size)})
          </div>
          <div style="margin-bottom: 6px;">
            <span class="hash-badge" title="SHA-256 Özeti: ${item.file_hash}">SHA-256: ${item.file_hash.slice(0, 16)}...</span>
          </div>
          ${item.source_notes ? `<div style="font-size: 12px; color: var(--text-muted); line-height: 1.4;">${item.source_notes}</div>` : ''}
        `;

        const footer = document.createElement('div');
        footer.className = 'item-card-footer';

        const btnOpen = document.createElement('button');
        btnOpen.className = 'btn btn-primary';
        btnOpen.innerHTML = `
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
            <polyline points="15 3 21 3 21 9"></polyline>
            <line x1="10" y1="14" x2="21" y2="3"></line>
          </svg>
          <span>PDF'yi Aç</span>
        `;
        btnOpen.addEventListener('click', async () => {
          try {
            const openRes = await window.electronAPI.pdf.openFile(item.id);
            if (!openRes || !openRes.success) {
              alert('PDF açılamadı: ' + (openRes ? openRes.error : 'Bilinmeyen hata'));
            }
          } catch (e) {
            alert('PDF açılırken hata: ' + e.message);
          }
        });

        const btnDelete = document.createElement('button');
        btnDelete.className = 'btn btn-outline';
        btnDelete.textContent = 'Arşivden Sil';
        btnDelete.addEventListener('click', async () => {
          if (confirm(`"${item.title}" kitapçığını arşivden silmek istediğinize emin misiniz?`)) {
            try {
              await window.electronAPI.pdf.deleteArchive(item.id);
              await loadPdfArchives();
            } catch (e) {
              alert('Arşivden silinirken hata: ' + e.message);
            }
          }
        });

        const btnExtract = document.createElement('button');
        btnExtract.className = 'btn btn-secondary';
        btnExtract.innerHTML = `
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
          </svg>
          <span>Soru Aktar</span>
        `;
        btnExtract.addEventListener('click', () => {
          switchToSection('extractor');
          loadExtractorPdfList(item.id);
        });

        footer.appendChild(btnDelete);
        footer.appendChild(btnExtract);
        footer.appendChild(btnOpen);

        card.appendChild(header);
        card.appendChild(body);
        card.appendChild(footer);

        archiveList.appendChild(card);
      });
    } catch (err) {
      console.error('PDF arşivi yüklenirken hata:', err);
    }
  }

  function validatePdfForm() {
    const hasFile = Boolean(selectedSourceFilePath);
    const hasExam = Boolean(pdfExamType.value);
    const hasYear = Boolean(pdfYear.value) && Number(pdfYear.value) >= 2000 && Number(pdfYear.value) <= 2100;
    const hasTitle = Boolean(pdfTitle.value.trim());

    btnSavePdfArchive.disabled = !(hasFile && hasExam && hasYear && hasTitle);
  }

  function openPdfUploadModal() {
    selectedSourceFilePath = null;
    selectedPdfInfo.style.display = 'none';
    pdfExamType.value = '';
    pdfYear.value = new Date().getFullYear();
    pdfSession.value = '';
    pdfTitle.value = '';
    pdfNotes.value = '';
    pdfUploadStatus.style.display = 'none';
    btnSavePdfArchive.disabled = true;
    pdfUploadModal.style.display = 'flex';
  }

  function closePdfUploadModal() {
    pdfUploadModal.style.display = 'none';
  }

  async function handleSelectPdf() {
    try {
      const res = await window.electronAPI.pdf.selectFile();
      if (!res || !res.success || res.canceled || !res.data) {
        return;
      }

      selectedSourceFilePath = res.data.filePath;
      selectedPdfName.textContent = res.data.fileName;
      selectedPdfSize.textContent = formatBytes(res.data.fileSize);
      selectedPdfInfo.style.display = 'flex';

      // Otomatik başlık öner
      if (!pdfTitle.value.trim()) {
        pdfTitle.value = res.data.fileName.replace(/\.pdf$/i, '').replace(/_/g, ' ');
      }

      validatePdfForm();
    } catch (e) {
      console.error('Dosya seçme hatası:', e);
    }
  }

  async function handleSavePdfArchive() {
    if (!selectedSourceFilePath) return;

    pdfUploadStatus.style.display = 'none';
    btnSavePdfArchive.disabled = true;

    try {
      const payload = {
        sourceFilePath: selectedSourceFilePath,
        examType: pdfExamType.value,
        title: pdfTitle.value.trim(),
        session: pdfSession.value.trim() || undefined,
        year: Number(pdfYear.value),
        sourceNotes: pdfNotes.value.trim() || undefined,
      };

      const res = await window.electronAPI.pdf.addToArchive(payload);
      if (!res || !res.success) {
        pdfUploadStatus.className = 'form-status error';
        pdfUploadStatus.textContent = res ? res.error : 'Arşive eklenirken hata oluştu.';
        pdfUploadStatus.style.display = 'block';
        btnSavePdfArchive.disabled = false;
        return;
      }

      closePdfUploadModal();
      await loadPdfArchives();
    } catch (e) {
      pdfUploadStatus.className = 'form-status error';
      pdfUploadStatus.textContent = e.message;
      pdfUploadStatus.style.display = 'block';
      btnSavePdfArchive.disabled = false;
    }
  }

  if (btnOpenAddPdfModal) btnOpenAddPdfModal.addEventListener('click', openPdfUploadModal);
  if (btnClosePdfModal) btnClosePdfModal.addEventListener('click', closePdfUploadModal);
  if (btnCancelPdfModal) btnCancelPdfModal.addEventListener('click', closePdfUploadModal);
  if (btnSelectPdfFile) btnSelectPdfFile.addEventListener('click', handleSelectPdf);
  if (btnSavePdfArchive) btnSavePdfArchive.addEventListener('click', handleSavePdfArchive);

  [pdfExamType, pdfYear, pdfTitle].forEach((el) => {
    if (el) el.addEventListener('input', validatePdfForm);
  });

  const btnGoToExtractor = document.getElementById('btnGoToExtractor');
  if (btnGoToExtractor) {
    btnGoToExtractor.addEventListener('click', () => {
      switchToSection('extractor');
    });
  }

  const btnBackToArchiveFromExtractor = document.getElementById('btnBackToArchiveFromExtractor');
  if (btnBackToArchiveFromExtractor) {
    btnBackToArchiveFromExtractor.addEventListener('click', () => {
      switchToSection('archive');
    });
  }

  // --------------------------------------------------------------------------
  // 6. AŞAMA: Soru Aktarım ve Doğrulama Arayüzü Mantığı (Extractor)
  // --------------------------------------------------------------------------
  let pdfjsLib = null;
  let currentPdfDoc = null;
  let currentPdfPage = 1;
  let totalPdfPages = 0;
  let pdfZoomLevel = 1.0;
  let isRenderingPage = false;
  let pageRenderingQueue = null;
  let activeArchiveRecord = null;
  let cachedArchives = [];

  // PDF Viewer DOM Elementleri
  const extractPdfSelect = document.getElementById('extractPdfSelect');
  const btnRefreshPdfList = document.getElementById('btnRefreshPdfList');
  const extractPdfMetaBadges = document.getElementById('extractPdfMetaBadges');
  const badgeExtractExamType = document.getElementById('badgeExtractExamType');
  const badgeExtractYear = document.getElementById('badgeExtractYear');
  const badgeExtractSession = document.getElementById('badgeExtractSession');
  const badgeExtractPages = document.getElementById('badgeExtractPages');

  const btnPdfPrev = document.getElementById('btnPdfPrev');
  const btnPdfNext = document.getElementById('btnPdfNext');
  const pdfPageInput = document.getElementById('pdfPageInput');
  const pdfTotalPages = document.getElementById('pdfTotalPages');
  const btnPdfZoomOut = document.getElementById('btnPdfZoomOut');
  const btnPdfZoomFit = document.getElementById('btnPdfZoomFit');
  const btnPdfZoomIn = document.getElementById('btnPdfZoomIn');
  const btnSyncPageToForm = document.getElementById('btnSyncPageToForm');

  const pdfCanvas = document.getElementById('pdfCanvas');
  const pdfViewerLoading = document.getElementById('pdfViewerLoading');
  const pdfViewerError = document.getElementById('pdfViewerError');
  const pdfNoSelectState = document.getElementById('pdfNoSelectState');

  // Phase 7: Otomatik Soru Çıkarma ve Taslak Havuzu DOM Elementleri
  const btnStartAutoExtract = document.getElementById('btnStartAutoExtract');
  const btnCancelAutoExtract = document.getElementById('btnCancelAutoExtract');
  const chkEnableOcr = document.getElementById('chkEnableOcr');
  const ocrStatusBadge = document.getElementById('ocrStatusBadge');
  const autoExtractProgressWrap = document.getElementById('autoExtractProgressWrap');
  const autoExtractProgressFill = document.getElementById('autoExtractProgressFill');
  const extractPageRangeStart = document.getElementById('extractPageRangeStart');
  const extractPageRangeEnd = document.getElementById('extractPageRangeEnd');
  const autoExtractStatusBox = document.getElementById('autoExtractStatusBox');

  const tabBtnManualForm = document.getElementById('tabBtnManualForm');
  const tabBtnStagingList = document.getElementById('tabBtnStagingList');
  const stagingCountBadge = document.getElementById('stagingCountBadge');
  const containerManualForm = document.getElementById('containerManualForm');
  const containerStagingList = document.getElementById('containerStagingList');

  const stagingSummaryCard = document.getElementById('stagingSummaryCard');
  const stgTotalCount = document.getElementById('stgTotalCount');
  const stgDigitalPages = document.getElementById('stgDigitalPages');
  const stgScannedPages = document.getElementById('stgScannedPages');
  const stgAnswerKeyCount = document.getElementById('stgAnswerKeyCount');
  const stgReliableCount = document.getElementById('stgReliableCount');
  const stgReviewNeededCount = document.getElementById('stgReviewNeededCount');
  const stgScannedAlert = document.getElementById('stgScannedAlert');

  const stgBulkSubjectSelect = document.getElementById('stgBulkSubjectSelect');
  const stgBulkTopicSelect = document.getElementById('stgBulkTopicSelect');
  const btnApplyBulkCategory = document.getElementById('btnApplyBulkCategory');
  const btnApproveAllValidStaging = document.getElementById('btnApproveAllValidStaging');
  const btnClearStagingList = document.getElementById('btnClearStagingList');
  const stagingEmptyState = document.getElementById('stagingEmptyState');
  const stagingCardsList = document.getElementById('stagingCardsList');

  let activeStagingQuestions = [];
  let stagingAvailableSubjects = [];
  let stagingSubjectTopicsMap = new Map();

  // Soru Formu DOM Elementleri
  const extractExamType = document.getElementById('extractExamType');
  const extractSession = document.getElementById('extractSession');
  const extractYear = document.getElementById('extractYear');
  const extractSubject = document.getElementById('extractSubject');
  const extractTopic = document.getElementById('extractTopic');
  const extractSubtopic = document.getElementById('extractSubtopic');
  const extractQuestionNum = document.getElementById('extractQuestionNum');
  const extractPageNum = document.getElementById('extractPageNum');

  const duplicateAlertBox = document.getElementById('duplicateAlertBox');
  const duplicateAlertText = document.getElementById('duplicateAlertText');
  const extractQuestionText = document.getElementById('extractQuestionText');

  const optionInputs = {
    A: document.getElementById('extractOptionA'),
    B: document.getElementById('extractOptionB'),
    C: document.getElementById('extractOptionC'),
    D: document.getElementById('extractOptionD'),
    E: document.getElementById('extractOptionE'),
  };

  const optionRows = {
    A: document.getElementById('optionRowA'),
    B: document.getElementById('optionRowB'),
    C: document.getElementById('optionRowC'),
    D: document.getElementById('optionRowD'),
    E: document.getElementById('optionRowE'),
  };

  const extractSolutionText = document.getElementById('extractSolutionText');
  const extractFormStatus = document.getElementById('extractFormStatus');
  const btnResetExtractForm = document.getElementById('btnResetExtractForm');
  const btnReviewExtractQuestion = document.getElementById('btnReviewExtractQuestion');

  // İnceleme / Onay Modalı DOM Elementleri
  const extractReviewModal = document.getElementById('extractReviewModal');
  const btnCloseReviewModal = document.getElementById('btnCloseReviewModal');
  const btnCancelReviewModal = document.getElementById('btnCancelReviewModal');
  const btnConfirmSaveExtracted = document.getElementById('btnConfirmSaveExtracted');

  const revBadgeExam = document.getElementById('revBadgeExam');
  const revBadgeSubject = document.getElementById('revBadgeSubject');
  const revBadgeTopic = document.getElementById('revBadgeTopic');
  const revBadgePos = document.getElementById('revBadgePos');
  const revQuestionText = document.getElementById('revQuestionText');
  const revOptionsList = document.getElementById('revOptionsList');
  const revSolutionBox = document.getElementById('revSolutionBox');
  const revSolutionText = document.getElementById('revSolutionText');
  const revDuplicateNotice = document.getElementById('revDuplicateNotice');
  const reviewModalStatus = document.getElementById('reviewModalStatus');

  // Hızlı Ders / Konu Ekleme Modalları DOM Elementleri
  const btnOpenAddSubjectModal = document.getElementById('btnOpenAddSubjectModal');
  const newSubjectModal = document.getElementById('newSubjectModal');
  const btnCloseNewSubjectModal = document.getElementById('btnCloseNewSubjectModal');
  const btnCancelNewSubjectModal = document.getElementById('btnCancelNewSubjectModal');
  const newSubjectExamType = document.getElementById('newSubjectExamType');
  const newSubjectName = document.getElementById('newSubjectName');
  const newSubjectStatus = document.getElementById('newSubjectStatus');
  const btnSaveNewSubject = document.getElementById('btnSaveNewSubject');

  const btnOpenAddTopicModal = document.getElementById('btnOpenAddTopicModal');
  const newTopicModal = document.getElementById('newTopicModal');
  const btnCloseNewTopicModal = document.getElementById('btnCloseNewTopicModal');
  const btnCancelNewTopicModal = document.getElementById('btnCancelNewTopicModal');
  const newTopicSubjectDisplay = document.getElementById('newTopicSubjectDisplay');
  const newTopicName = document.getElementById('newTopicName');
  const newTopicStatus = document.getElementById('newTopicStatus');
  const btnSaveNewTopic = document.getElementById('btnSaveNewTopic');

  let currentPendingPayload = null;

  async function getPdfJsEngine() {
    if (!pdfjsLib) {
      try {
        pdfjsLib = await import('./vendor/pdfjs/pdf.min.mjs');
        if (pdfjsLib && pdfjsLib.GlobalWorkerOptions) {
          pdfjsLib.GlobalWorkerOptions.workerSrc = './vendor/pdfjs/pdf.worker.min.mjs';
        }
      } catch (err) {
        console.error('PDF.js başlatılamadı:', err);
        throw new Error('PDF motoru yüklenemedi: ' + err.message);
      }
    }
    return pdfjsLib;
  }

  async function loadExtractorPdfList(preselectedId = null) {
    if (!window.electronAPI || !window.electronAPI.pdf) return;

    try {
      const res = await window.electronAPI.pdf.getArchives();
      if (!res || !res.success) return;

      cachedArchives = res.data || [];
      extractPdfSelect.innerHTML = '<option value="">-- Arşivden PDF Kitapçığı Seçin --</option>';

      if (cachedArchives.length === 0) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = '(Arşivde henüz PDF bulunmuyor)';
        opt.disabled = true;
        extractPdfSelect.appendChild(opt);
        pdfNoSelectState.innerHTML = `
          <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
            <polyline points="14 2 14 8 20 8"></polyline>
          </svg>
          <p>Arşivde kayıtlı PDF bulunmuyor. Soru aktarmak için önce Soru Arşivi bölümünden bir kitapçık yükleyin.</p>
        `;
        pdfNoSelectState.style.display = 'flex';
        pdfCanvas.style.display = 'none';
        return;
      }

      cachedArchives.forEach((item) => {
        const opt = document.createElement('option');
        opt.value = item.id;
        opt.textContent = `${item.title} (${item.exam_type} - ${item.year})`;
        extractPdfSelect.appendChild(opt);
      });

      if (preselectedId) {
        extractPdfSelect.value = preselectedId;
        await handleExtractorPdfSelected(preselectedId);
      }
    } catch (err) {
      console.error('Extractor PDF listesi yükleme hatası:', err);
    }
  }

  async function handleExtractorPdfSelected(archiveId) {
    if (!archiveId) {
      activeArchiveRecord = null;
      currentPdfDoc = null;
      if (btnStartAutoExtract) btnStartAutoExtract.disabled = true;
      extractPdfMetaBadges.style.display = 'none';
      btnPdfPrev.disabled = true;
      btnPdfNext.disabled = true;
      pdfPageInput.disabled = true;
      btnPdfZoomOut.disabled = true;
      btnPdfZoomFit.disabled = true;
      btnPdfZoomIn.disabled = true;
      btnSyncPageToForm.disabled = true;
      pdfTotalPages.textContent = '0';
      pdfCanvas.style.display = 'none';
      pdfViewerError.style.display = 'none';
      pdfNoSelectState.style.display = 'flex';
      return;
    }

    const arcId = Number(archiveId);
    activeArchiveRecord = cachedArchives.find((a) => a.id === arcId) || null;

    if (activeArchiveRecord) {
      if (btnStartAutoExtract) btnStartAutoExtract.disabled = false;
      badgeExtractExamType.textContent = activeArchiveRecord.exam_type;
      badgeExtractYear.textContent = activeArchiveRecord.year;
      badgeExtractSession.textContent = activeArchiveRecord.session || 'Standart';
      extractPdfMetaBadges.style.display = 'flex';

      // Formu ön doldur
      extractExamType.value = activeArchiveRecord.exam_type;
      extractYear.value = activeArchiveRecord.year;
      extractSession.value = activeArchiveRecord.session || '';

      await loadExtractorSubjects(activeArchiveRecord.exam_type);
    }

    pdfViewerLoading.style.display = 'flex';
    pdfViewerError.style.display = 'none';
    pdfNoSelectState.style.display = 'none';

    try {
      const res = await window.electronAPI.pdf.getFileBuffer(arcId);
      if (!res || !res.success || !res.data) {
        throw new Error((res && res.error) || 'PDF verisi okunamadı.');
      }

      function toUint8Array(data) {
        if (!data) return new Uint8Array(0);
        if (data instanceof Uint8Array) return data;
        if (data instanceof ArrayBuffer) return new Uint8Array(data);
        if (data && data.buffer instanceof ArrayBuffer) {
          return new Uint8Array(data.buffer, data.byteOffset || 0, data.byteLength || data.length);
        }
        if (data && typeof data === 'object' && Array.isArray(data.data)) {
          return new Uint8Array(data.data);
        }
        if (Array.isArray(data)) {
          return new Uint8Array(data);
        }
        return new Uint8Array(data);
      }

      const pdfEngine = await getPdfJsEngine();
      const rawBuffer = (res.data && res.data.buffer) ? res.data.buffer : res.data;
      const uint8 = toUint8Array(rawBuffer);

      if (!uint8 || uint8.length === 0) {
        throw new Error('Alınan PDF ikili verisi (Buffer) boş veya geçersiz.');
      }

      const loadingTask = pdfEngine.getDocument({ data: uint8 });
      currentPdfDoc = await loadingTask.promise;
      totalPdfPages = currentPdfDoc.numPages;
      badgeExtractPages.textContent = `${totalPdfPages} Sayfa`;
      pdfTotalPages.textContent = totalPdfPages;

      pdfPageInput.disabled = false;
      pdfPageInput.max = totalPdfPages;
      btnPdfZoomOut.disabled = false;
      btnPdfZoomFit.disabled = false;
      btnPdfZoomIn.disabled = false;
      btnSyncPageToForm.disabled = false;

      currentPdfPage = 1;
      await renderExtractorPdfPage(1);

      if (!extractPageNum.value) {
        extractPageNum.value = 1;
      }
      if (!extractQuestionNum.value) {
        extractQuestionNum.value = 1;
      }

      checkExtractorDuplicate();
    } catch (err) {
      console.error('PDF belgesi işlenemedi:', err);
      currentPdfDoc = null;
      pdfCanvas.style.display = 'none';
      pdfViewerError.textContent = `PDF belgesi görüntülenemedi: ${err.message}`;
      pdfViewerError.style.display = 'flex';
    } finally {
      pdfViewerLoading.style.display = 'none';
    }
  }

  let activeRenderTask = null;

  async function renderExtractorPdfPage(num) {
    if (!currentPdfDoc) return;
    if (isRenderingPage) {
      pageRenderingQueue = num;
      if (activeRenderTask && typeof activeRenderTask.cancel === 'function') {
        try { activeRenderTask.cancel(); } catch (e) {}
      }
      return;
    }
    isRenderingPage = true;

    try {
      pdfViewerLoading.style.display = 'flex';
      pdfViewerError.style.display = 'none';

      const page = await currentPdfDoc.getPage(num);
      const dpr = window.devicePixelRatio || 1;
      const viewport = page.getViewport({ scale: pdfZoomLevel * dpr });

      pdfCanvas.width = viewport.width;
      pdfCanvas.height = viewport.height;
      pdfCanvas.style.width = `${viewport.width / dpr}px`;
      pdfCanvas.style.height = `${viewport.height / dpr}px`;

      const ctx = pdfCanvas.getContext('2d');
      ctx.clearRect(0, 0, pdfCanvas.width, pdfCanvas.height);

      activeRenderTask = page.render({
        canvasContext: ctx,
        viewport: viewport,
      });

      await activeRenderTask.promise;
      activeRenderTask = null;

      currentPdfPage = num;
      pdfPageInput.value = num;
      btnPdfPrev.disabled = num <= 1;
      btnPdfNext.disabled = num >= totalPdfPages;
      pdfCanvas.style.display = 'block';
      if (btnToggleCropMode) btnToggleCropMode.disabled = false;
    } catch (err) {
      if (err && err.name === 'RenderingCancelledException') {
        return; // Normal iptal, hata gösterme
      }
      console.error('PDF sayfa render hatası:', err);
      pdfViewerError.textContent = `Sayfa ${num} çizilemedi: ${err.message}`;
      pdfViewerError.style.display = 'flex';
      pdfCanvas.style.display = 'none';
      if (btnToggleCropMode) btnToggleCropMode.disabled = true;
    } finally {
      pdfViewerLoading.style.display = 'none';
      isRenderingPage = false;
      if (pageRenderingQueue !== null) {
        const nextNum = pageRenderingQueue;
        pageRenderingQueue = null;
        renderExtractorPdfPage(nextNum);
      }
    }
  }

  // PDF Navigasyon Eylemleri
  if (extractPdfSelect) {
    extractPdfSelect.addEventListener('change', (e) => {
      handleExtractorPdfSelected(e.target.value);
    });
  }

  if (btnRefreshPdfList) {
    btnRefreshPdfList.addEventListener('click', () => {
      loadExtractorPdfList(extractPdfSelect.value || null);
    });
  }

  if (btnPdfPrev) {
    btnPdfPrev.addEventListener('click', () => {
      if (currentPdfDoc && currentPdfPage > 1) {
        renderExtractorPdfPage(currentPdfPage - 1);
      }
    });
  }

  if (btnPdfNext) {
    btnPdfNext.addEventListener('click', () => {
      if (currentPdfDoc && currentPdfPage < totalPdfPages) {
        renderExtractorPdfPage(currentPdfPage + 1);
      }
    });
  }

  if (pdfPageInput) {
    pdfPageInput.addEventListener('change', () => {
      const p = parseInt(pdfPageInput.value, 10);
      if (currentPdfDoc && Number.isInteger(p) && p >= 1 && p <= totalPdfPages) {
        renderExtractorPdfPage(p);
      } else {
        pdfPageInput.value = currentPdfPage;
      }
    });
  }

  if (btnPdfZoomIn) {
    btnPdfZoomIn.addEventListener('click', () => {
      if (pdfZoomLevel < 2.5) {
        pdfZoomLevel = +(pdfZoomLevel + 0.25).toFixed(2);
        btnPdfZoomFit.textContent = `%${Math.round(pdfZoomLevel * 100)}`;
        renderExtractorPdfPage(currentPdfPage);
      }
    });
  }

  if (btnPdfZoomOut) {
    btnPdfZoomOut.addEventListener('click', () => {
      if (pdfZoomLevel > 0.5) {
        pdfZoomLevel = +(pdfZoomLevel - 0.25).toFixed(2);
        btnPdfZoomFit.textContent = `%${Math.round(pdfZoomLevel * 100)}`;
        renderExtractorPdfPage(currentPdfPage);
      }
    });
  }

  if (btnPdfZoomFit) {
    btnPdfZoomFit.addEventListener('click', () => {
      pdfZoomLevel = 1.0;
      btnPdfZoomFit.textContent = '%100';
      renderExtractorPdfPage(currentPdfPage);
    });
  }

  if (btnSyncPageToForm) {
    btnSyncPageToForm.addEventListener('click', () => {
      extractPageNum.value = currentPdfPage;
      checkExtractorDuplicate();
    });
  }

  // --------------------------------------------------------------------------
  // Ders, Konu, Alt Konu Bağlantılı Seçimleri
  // --------------------------------------------------------------------------
  async function loadExtractorSubjects(examType) {
    extractSubject.innerHTML = '<option value="">Yükleniyor...</option>';
    extractTopic.innerHTML = '<option value="">Önce Ders Seçin</option>';
    extractTopic.disabled = true;
    extractSubtopic.innerHTML = '<option value="">Önce Konu Seçin</option>';
    extractSubtopic.disabled = true;

    if (!examType) {
      extractSubject.innerHTML = '<option value="">Önce Sınav Türü Seçin</option>';
      return;
    }

    try {
      const res = await window.electronAPI.db.getSubjects({ examType });
      if (!res || !res.success) {
        extractSubject.innerHTML = '<option value="">Dersler alınamadı</option>';
        return;
      }

      const subjects = res.data || [];
      if (subjects.length === 0) {
        extractSubject.innerHTML = '<option value="">Bu sınav için kayıtlı ders yok (Yeni Ders ekleyin)</option>';
        return;
      }

      extractSubject.innerHTML = '<option value="">Ders Seçiniz...</option>';
      subjects.forEach((s) => {
        const opt = document.createElement('option');
        opt.value = s.id;
        opt.textContent = `${s.name} (${s.exam_type})`;
        extractSubject.appendChild(opt);
      });
    } catch (err) {
      console.error('Dersler alınamadı:', err);
    }
  }

  async function loadExtractorTopics(subjectId) {
    extractTopic.innerHTML = '<option value="">Yükleniyor...</option>';
    extractTopic.disabled = true;
    extractSubtopic.innerHTML = '<option value="">Önce Konu Seçin</option>';
    extractSubtopic.disabled = true;

    if (!subjectId) {
      extractTopic.innerHTML = '<option value="">Önce Ders Seçin</option>';
      return;
    }

    try {
      const res = await window.electronAPI.db.getTopics(subjectId);
      if (!res || !res.success) {
        extractTopic.innerHTML = '<option value="">Konular alınamadı</option>';
        return;
      }

      const allTopics = res.data || [];
      const parentTopics = allTopics.filter((t) => !t.parent_id);

      if (parentTopics.length === 0) {
        extractTopic.innerHTML = '<option value="">Kayıtlı konu yok (İsteğe bağlı veya Yeni Konu ekleyin)</option>';
        extractTopic.disabled = false;
        return;
      }

      extractTopic.innerHTML = '<option value="">Konu Seçiniz (İsteğe Bağlı)...</option>';
      parentTopics.forEach((t) => {
        const opt = document.createElement('option');
        opt.value = t.id;
        opt.textContent = t.name;
        extractTopic.appendChild(opt);
      });
      extractTopic.disabled = false;
    } catch (err) {
      console.error('Konular alınamadı:', err);
    }
  }

  async function loadExtractorSubtopics(parentTopicId) {
    extractSubtopic.innerHTML = '<option value="">Alt Konu Seçiniz (İsteğe Bağlı)...</option>';
    extractSubtopic.disabled = true;

    const subjectId = extractSubject.value;
    if (!subjectId || !parentTopicId) {
      return;
    }

    try {
      const res = await window.electronAPI.db.getTopics(subjectId);
      if (!res || !res.success) return;

      const subtopics = (res.data || []).filter((t) => t.parent_id === Number(parentTopicId));
      if (subtopics.length > 0) {
        subtopics.forEach((st) => {
          const opt = document.createElement('option');
          opt.value = st.id;
          opt.textContent = st.name;
          extractSubtopic.appendChild(opt);
        });
        extractSubtopic.disabled = false;
      }
    } catch (err) {
      console.error('Alt konular alınamadı:', err);
    }
  }

  if (extractExamType) {
    extractExamType.addEventListener('change', (e) => {
      loadExtractorSubjects(e.target.value);
    });
  }

  if (extractSubject) {
    extractSubject.addEventListener('change', (e) => {
      loadExtractorTopics(e.target.value);
    });
  }

  if (extractTopic) {
    extractTopic.addEventListener('change', (e) => {
      loadExtractorSubtopics(e.target.value);
    });
  }

  // Seçenek Doğru Cevap Satır Vurgulama
  const correctRadios = document.querySelectorAll('input[name="extractCorrectAnswer"]');
  correctRadios.forEach((radio) => {
    radio.addEventListener('change', () => {
      Object.keys(optionRows).forEach((k) => {
        if (optionRows[k]) optionRows[k].classList.remove('correct-marked');
      });
      if (radio.checked && optionRows[radio.value]) {
        optionRows[radio.value].classList.add('correct-marked');
      }
    });
  });

  // Mükerrer Soru Kontrolü
  let duplicateCheckTimeout = null;
  function triggerDuplicateCheckDebounced() {
    clearTimeout(duplicateCheckTimeout);
    duplicateCheckTimeout = setTimeout(checkExtractorDuplicate, 300);
  }

  async function checkExtractorDuplicate() {
    const pdfArchiveId = extractPdfSelect ? extractPdfSelect.value : null;
    const questionNumber = extractQuestionNum ? extractQuestionNum.value : null;
    const pageNumber = extractPageNum ? extractPageNum.value : null;

    if (!pdfArchiveId || !questionNumber) {
      duplicateAlertBox.style.display = 'none';
      return { isDuplicate: false };
    }

    try {
      const res = await window.electronAPI.questions.checkDuplicate({
        pdfArchiveId,
        pageNumber,
        questionNumber,
      });

      if (res && res.success && res.data.isDuplicate) {
        const ex = res.data.existingQuestion;
        duplicateAlertText.textContent = `Bu kitapçıkta ${ex.pageNumber ? ex.pageNumber + '. sayfada ' : ''}${ex.questionNumber}. soru daha önce kaydedilmiş! (Soru ID: #${ex.id} - "${ex.snippet}")`;
        duplicateAlertBox.style.display = 'flex';
        return { isDuplicate: true, existing: ex };
      } else {
        duplicateAlertBox.style.display = 'none';
        return { isDuplicate: false };
      }
    } catch (err) {
      console.warn('Mükerrer kontrol hatası:', err);
      return { isDuplicate: false };
    }
  }

  if (extractQuestionNum) extractQuestionNum.addEventListener('input', triggerDuplicateCheckDebounced);
  if (extractPageNum) extractPageNum.addEventListener('input', triggerDuplicateCheckDebounced);

  // Form Temizleme
  function resetExtractorForm() {
    extractQuestionText.value = '';
    Object.keys(optionInputs).forEach((k) => {
      if (optionInputs[k]) optionInputs[k].value = '';
    });
    correctRadios.forEach((r) => {
      r.checked = false;
    });
    Object.keys(optionRows).forEach((k) => {
      if (optionRows[k]) optionRows[k].classList.remove('correct-marked');
    });
    extractSolutionText.value = '';
    if (extractImagePath) extractImagePath.value = '';
    if (extractFigureGroup) extractFigureGroup.style.display = 'none';
    if (extractFigureImg) extractFigureImg.src = '';
    extractFormStatus.style.display = 'none';
    duplicateAlertBox.style.display = 'none';
  }

  if (btnResetExtractForm) {
    btnResetExtractForm.addEventListener('click', () => {
      if (confirm('Soru metni ve seçenekleri temizlemek istediğinize emin misiniz?')) {
        resetExtractorForm();
      }
    });
  }

  // Doğrulama ve İnceleme Modalı
  if (btnReviewExtractQuestion) {
    btnReviewExtractQuestion.addEventListener('click', async () => {
      extractFormStatus.style.display = 'none';

      // 1. Temel zorunlu alan doğrulamaları
      const examType = extractExamType.value;
      if (!examType) {
        showExtractStatus('Lütfen sınav türünü seçin.', 'error');
        return;
      }

      const subjectId = extractSubject.value;
      if (!subjectId || isNaN(Number(subjectId))) {
        showExtractStatus('Lütfen geçerli bir ders seçin (veya yeni ders ekleyin).', 'error');
        return;
      }

      const qNum = extractQuestionNum.value ? Number(extractQuestionNum.value) : null;
      if (!qNum || qNum <= 0) {
        showExtractStatus('Lütfen geçerli bir orijinal soru numarası girin (Örn: 1).', 'error');
        return;
      }

      const qText = extractQuestionText.value.trim();
      if (!qText || qText.length < 5) {
        showExtractStatus('Soru metni en az 5 karakter olmalıdır.', 'error');
        return;
      }

      // Seçenekler
      const optA = optionInputs.A.value.trim();
      const optB = optionInputs.B.value.trim();
      const optC = optionInputs.C.value.trim();
      const optD = optionInputs.D.value.trim();
      const optE = optionInputs.E.value.trim();

      if (!optA || !optB || !optC || !optD) {
        showExtractStatus('A, B, C ve D seçenekleri zorunludur ve boş bırakılamaz.', 'error');
        return;
      }

      let selectedCorrect = null;
      correctRadios.forEach((r) => {
        if (r.checked) selectedCorrect = r.value;
      });

      if (!selectedCorrect) {
        showExtractStatus('Lütfen sorunun doğru cevabını (A, B, C, D veya E) işaretleyin.', 'error');
        return;
      }

      const optionsMap = { A: optA, B: optB, C: optC, D: optD, E: optE };
      if (!optionsMap[selectedCorrect]) {
        showExtractStatus(`Doğru cevap olarak seçilen (${selectedCorrect}) seçeneğinin metni boş olamaz!`, 'error');
        return;
      }

      const dupCheck = await checkExtractorDuplicate();

      // İnceleme modalını doldur
      revBadgeExam.textContent = examType;
      const selectedSubjectName = extractSubject.options[extractSubject.selectedIndex] ? extractSubject.options[extractSubject.selectedIndex].text : 'Ders';
      revBadgeSubject.textContent = selectedSubjectName;

      const selectedTopicName = extractTopic.value && extractTopic.options[extractTopic.selectedIndex] ? extractTopic.options[extractTopic.selectedIndex].text : 'Genel Konu';
      revBadgeTopic.textContent = selectedTopicName;

      const pNum = extractPageNum.value ? extractPageNum.value : '-';
      revBadgePos.textContent = `Soru #${qNum} (Sayfa: ${pNum})`;

      revQuestionText.textContent = qText;

      revOptionsList.innerHTML = '';
      ['A', 'B', 'C', 'D', 'E'].forEach((k) => {
        if (optionsMap[k] || k !== 'E') {
          const item = document.createElement('div');
          item.className = 'review-option-item';
          if (k === selectedCorrect) {
            item.classList.add('is-correct');
          }
          item.innerHTML = `
            <span class="review-option-badge">${k}</span>
            <span style="flex: 1;">${optionsMap[k] || '<em style="color:var(--text-muted)">Boş</em>'}</span>
            ${k === selectedCorrect ? '<span style="font-size:11.5px; font-weight:700;">✓ Doğru Cevap</span>' : ''}
          `;
          revOptionsList.appendChild(item);
        }
      });

      const solText = extractSolutionText.value.trim();
      if (solText) {
        revSolutionText.textContent = solText;
        revSolutionBox.style.display = 'block';
      } else {
        revSolutionBox.style.display = 'none';
      }

      revDuplicateNotice.style.display = dupCheck.isDuplicate ? 'flex' : 'none';
      reviewModalStatus.style.display = 'none';

      // Payload'ı sakla
      currentPendingPayload = {
        examType,
        subjectId: Number(subjectId),
        topicId: extractTopic.value ? Number(extractTopic.value) : undefined,
        subtopicId: extractSubtopic.value ? Number(extractSubtopic.value) : undefined,
        pdfArchiveId: extractPdfSelect.value ? Number(extractPdfSelect.value) : undefined,
        pageNumber: extractPageNum.value ? Number(extractPageNum.value) : undefined,
        questionNumber: qNum,
        questionText: qText,
        options: optionsMap,
        correctAnswer: selectedCorrect,
        solutionText: solText || undefined,
        difficultyLevel: 1,
        imagePath: (extractImagePath && extractImagePath.value) ? extractImagePath.value : undefined,
      };

      extractReviewModal.style.display = 'flex';
    });
  }

  function showExtractStatus(msg, type = 'error') {
    extractFormStatus.className = `form-status ${type}`;
    extractFormStatus.textContent = msg;
    extractFormStatus.style.display = 'block';
  }

  if (btnCloseReviewModal) {
    btnCloseReviewModal.addEventListener('click', () => {
      extractReviewModal.style.display = 'none';
    });
  }
  if (btnCancelReviewModal) {
    btnCancelReviewModal.addEventListener('click', () => {
      extractReviewModal.style.display = 'none';
    });
  }

  // Veritabanına Kesin Kayıt
  if (btnConfirmSaveExtracted) {
    btnConfirmSaveExtracted.addEventListener('click', async () => {
      if (!currentPendingPayload) return;

      btnConfirmSaveExtracted.disabled = true;
      reviewModalStatus.style.display = 'none';

      try {
        const res = await window.electronAPI.questions.create(currentPendingPayload);
        if (!res || !res.success) {
          reviewModalStatus.className = 'form-status error';
          reviewModalStatus.textContent = res ? res.error : 'Soru kaydedilemedi.';
          reviewModalStatus.style.display = 'block';
          btnConfirmSaveExtracted.disabled = false;
          return;
        }

        extractReviewModal.style.display = 'none';
        btnConfirmSaveExtracted.disabled = false;

        // Başarı bildirimi
        showExtractStatus(`✓ Soru başarıyla kaydedildi! (Soru ID: #${res.data.questionId}). Soru Çöz bölümünde çözülmeye hazır.`, 'success');

        // Bir sonraki soru numarasına otomatik geç
        if (extractQuestionNum.value) {
          extractQuestionNum.value = Number(extractQuestionNum.value) + 1;
        }

        // Metin ve seçenekleri temizle, sınav/ders/konu kalsın
        extractQuestionText.value = '';
        Object.keys(optionInputs).forEach((k) => {
          if (optionInputs[k]) optionInputs[k].value = '';
        });
        correctRadios.forEach((r) => {
          r.checked = false;
        });
        Object.keys(optionRows).forEach((k) => {
          if (optionRows[k]) optionRows[k].classList.remove('correct-marked');
        });
        extractSolutionText.value = '';
        if (extractImagePath) extractImagePath.value = '';
        if (extractFigureGroup) extractFigureGroup.style.display = 'none';
        if (extractFigureImg) extractFigureImg.src = '';

        checkExtractorDuplicate();
      } catch (err) {
        reviewModalStatus.className = 'form-status error';
        reviewModalStatus.textContent = 'Kayıt sırasında hata: ' + err.message;
        reviewModalStatus.style.display = 'block';
        btnConfirmSaveExtracted.disabled = false;
      }
    });
  }

  // Hızlı Ders Ekleme
  const btnStgOpenAddSubjectModal = document.getElementById('btnStgOpenAddSubjectModal');
  const btnStgOpenAddTopicModal = document.getElementById('btnStgOpenAddTopicModal');

  function openNewSubjectDialog() {
    newSubjectExamType.value = (activeArchiveRecord && activeArchiveRecord.exam_type) || extractExamType.value || 'KPSS';
    newSubjectName.value = '';
    newSubjectStatus.style.display = 'none';
    newSubjectModal.style.display = 'flex';
  }

  if (btnOpenAddSubjectModal) {
    btnOpenAddSubjectModal.addEventListener('click', openNewSubjectDialog);
  }
  if (btnStgOpenAddSubjectModal) {
    btnStgOpenAddSubjectModal.addEventListener('click', openNewSubjectDialog);
  }
  if (btnCloseNewSubjectModal) btnCloseNewSubjectModal.addEventListener('click', () => { newSubjectModal.style.display = 'none'; });
  if (btnCancelNewSubjectModal) btnCancelNewSubjectModal.addEventListener('click', () => { newSubjectModal.style.display = 'none'; });

  if (btnSaveNewSubject) {
    btnSaveNewSubject.addEventListener('click', async () => {
      const name = newSubjectName.value.trim();
      const examType = newSubjectExamType.value;
      if (!name) {
        newSubjectStatus.className = 'form-status error';
        newSubjectStatus.textContent = 'Lütfen ders adını girin.';
        newSubjectStatus.style.display = 'block';
        return;
      }

      try {
        const res = await window.electronAPI.db.createSubject({ examType, name });
        if (!res || !res.success) {
          newSubjectStatus.className = 'form-status error';
          newSubjectStatus.textContent = res ? res.error : 'Ders eklenemedi.';
          newSubjectStatus.style.display = 'block';
          return;
        }

        newSubjectModal.style.display = 'none';
        extractExamType.value = examType;
        await loadExtractorSubjects(examType);
        extractSubject.value = res.data.subjectId;
        await loadExtractorTopics(res.data.subjectId);

        const curExam = (activeArchiveRecord && activeArchiveRecord.exam_type) || examType;
        await loadStagingCategories(curExam);
        if (typeof loadFilterOptions === 'function') await loadFilterOptions();
      } catch (e) {
        newSubjectStatus.className = 'form-status error';
        newSubjectStatus.textContent = e.message;
        newSubjectStatus.style.display = 'block';
      }
    });
  }

  // Hızlı Konu Ekleme
  function openNewTopicDialog() {
    const sId = (extractSubject && extractSubject.value) || (stgBulkSubjectSelect && stgBulkSubjectSelect.value);
    if (!sId) {
      alert('Lütfen önce bir ders seçin!');
      return;
    }
    let sName = '';
    const subjectObj = stagingAvailableSubjects.find(s => s.id === Number(sId));
    if (subjectObj) {
      sName = subjectObj.name;
    } else if (extractSubject && extractSubject.selectedIndex >= 0) {
      sName = extractSubject.options[extractSubject.selectedIndex].text;
    }
    newTopicSubjectDisplay.value = sName;
    newTopicName.value = '';
    newTopicStatus.style.display = 'none';
    newTopicModal.style.display = 'flex';
  }

  if (btnOpenAddTopicModal) {
    btnOpenAddTopicModal.addEventListener('click', openNewTopicDialog);
  }
  if (btnStgOpenAddTopicModal) {
    btnStgOpenAddTopicModal.addEventListener('click', openNewTopicDialog);
  }
  if (btnCloseNewTopicModal) btnCloseNewTopicModal.addEventListener('click', () => { newTopicModal.style.display = 'none'; });
  if (btnCancelNewTopicModal) btnCancelNewTopicModal.addEventListener('click', () => { newTopicModal.style.display = 'none'; });

  if (btnSaveNewTopic) {
    btnSaveNewTopic.addEventListener('click', async () => {
      const subjectId = (extractSubject && extractSubject.value) || (stgBulkSubjectSelect && stgBulkSubjectSelect.value);
      const name = newTopicName.value.trim();
      if (!name) {
        newTopicStatus.className = 'form-status error';
        newTopicStatus.textContent = 'Lütfen konu adını girin.';
        newTopicStatus.style.display = 'block';
        return;
      }

      try {
        const res = await window.electronAPI.db.createTopic({ subjectId, name });
        if (!res || !res.success) {
          newTopicStatus.className = 'form-status error';
          newTopicStatus.textContent = res ? res.error : 'Konu eklenemedi.';
          newTopicStatus.style.display = 'block';
          return;
        }

        newTopicModal.style.display = 'none';
        if (extractSubject && extractSubject.value === subjectId) {
          await loadExtractorTopics(subjectId);
          extractTopic.value = res.data.topicId;
          await loadExtractorSubtopics(res.data.topicId);
        }

        const curExam = (activeArchiveRecord && activeArchiveRecord.exam_type) || extractExamType.value;
        await loadStagingCategories(curExam);
        if (typeof loadFilterOptions === 'function') await loadFilterOptions();
      } catch (e) {
        newTopicStatus.className = 'form-status error';
        newTopicStatus.textContent = e.message;
        newTopicStatus.style.display = 'block';
      }
    });
  }

  // --------------------------------------------------------------------------
  // 7. AŞAMA: Otomatik Soru Çıkarma ve Taslak (Staging) Yönetimi
  // --------------------------------------------------------------------------

  function switchExtractorTab(tab) {
    if (tab === 'manual') {
      if (tabBtnManualForm) tabBtnManualForm.classList.add('active');
      if (tabBtnStagingList) tabBtnStagingList.classList.remove('active');
      if (containerManualForm) containerManualForm.style.display = 'block';
      if (containerStagingList) containerStagingList.style.display = 'none';
    } else {
      if (tabBtnStagingList) tabBtnStagingList.classList.add('active');
      if (tabBtnManualForm) tabBtnManualForm.classList.remove('active');
      if (containerStagingList) containerStagingList.style.display = 'block';
      if (containerManualForm) containerManualForm.style.display = 'none';
    }
  }

  if (tabBtnManualForm) {
    tabBtnManualForm.addEventListener('click', () => switchExtractorTab('manual'));
  }
  if (tabBtnStagingList) {
    tabBtnStagingList.addEventListener('click', () => switchExtractorTab('staging'));
  }

  async function loadStagingCategories(examType, session = null) {
    if (!window.electronAPI || !window.electronAPI.db) return;
    try {
      const res = await window.electronAPI.db.getSubjects({ examType, session });
      stagingAvailableSubjects = (res && res.success) ? (res.data || []) : [];

      if (stgBulkSubjectSelect) {
        stgBulkSubjectSelect.innerHTML = '<option value="">-- Tümüne Ders Ata --</option>';
        for (const sub of stagingAvailableSubjects) {
          const opt = document.createElement('option');
          opt.value = sub.id;
          opt.textContent = sub.name;
          stgBulkSubjectSelect.appendChild(opt);
        }
      }

      // Taslak sorularda önceden atanmış subjectId varsa konularını önceden yükle
      const distinctSubIds = [...new Set(activeStagingQuestions.map(q => q.subjectId).filter(Boolean))];
      for (const sId of distinctSubIds) {
        if (!stagingSubjectTopicsMap.has(sId)) {
          const tRes = await window.electronAPI.db.getTopics(sId);
          if (tRes && tRes.success) {
            stagingSubjectTopicsMap.set(sId, tRes.data || []);
          }
        }
      }
    } catch (err) {
      console.error('Taslak kategorileri yüklenirken hata:', err);
    }
  }

  if (stgBulkSubjectSelect) {
    stgBulkSubjectSelect.addEventListener('change', async (e) => {
      const sId = Number(e.target.value);
      if (!sId) {
        stgBulkTopicSelect.innerHTML = '<option value="">-- Tümüne Konu Ata --</option>';
        stgBulkTopicSelect.disabled = true;
        return;
      }

      try {
        const res = await window.electronAPI.db.getTopics(sId);
        const topics = (res && res.success) ? (res.data || []) : [];
        stagingSubjectTopicsMap.set(sId, topics);

        stgBulkTopicSelect.innerHTML = '<option value="">-- Tümüne Konu Ata --</option>';
        for (const t of topics.filter(t => !t.parent_id)) {
          const opt = document.createElement('option');
          opt.value = t.id;
          opt.textContent = t.name;
          stgBulkTopicSelect.appendChild(opt);
        }
        stgBulkTopicSelect.disabled = false;
      } catch (err) {
        console.error('Toplu konu listesi yüklenemedi:', err);
      }
    });
  }

  if (btnApplyBulkCategory) {
    btnApplyBulkCategory.addEventListener('click', () => {
      const selectedSubjectId = stgBulkSubjectSelect ? stgBulkSubjectSelect.value : '';
      const selectedTopicId = stgBulkTopicSelect ? stgBulkTopicSelect.value : '';

      if (!selectedSubjectId) {
        alert('Lütfen önce tüm taslaklara atanacak bir ders seçin.');
        return;
      }

      const subjectObj = stagingAvailableSubjects.find(s => s.id === Number(selectedSubjectId));
      const subjectName = subjectObj ? subjectObj.name : '';

      activeStagingQuestions.forEach((q) => {
        if (!q.isSaved) {
          q.subjectId = Number(selectedSubjectId);
          q.subjectName = subjectName;
          q.topicId = selectedTopicId ? Number(selectedTopicId) : null;
        }
      });

      renderStagingCards();
    });
  }

  if (btnClearStagingList) {
    btnClearStagingList.addEventListener('click', () => {
      if (activeStagingQuestions.length === 0) return;
      if (confirm('Taslak listesindeki tüm soruları temizlemek istediğinize emin misiniz?')) {
        activeStagingQuestions = [];
        renderStagingCards();
      }
    });
  }

  // Çevrimdışı OCR Motoru Durumunu Kontrol Et
  async function checkOcrEngineStatus() {
    if (!window.electronAPI || !window.electronAPI.ocr) return;
    try {
      const res = await window.electronAPI.ocr.isReady();
      if (res && res.success && res.data && res.data.isAvailable) {
        if (ocrStatusBadge) {
          ocrStatusBadge.textContent = '● Çevrimdışı Türkçe OCR Hazır';
          ocrStatusBadge.style.color = '#34d399';
        }
      } else if (ocrStatusBadge) {
        ocrStatusBadge.textContent = '○ OCR Dil Modeli Eksik';
        ocrStatusBadge.style.color = '#f87171';
      }
    } catch (e) {
      if (ocrStatusBadge) {
        ocrStatusBadge.textContent = '○ OCR Başlatılamadı';
        ocrStatusBadge.style.color = '#f87171';
      }
    }
  }
  checkOcrEngineStatus();

  /**
   * PDF sayfasını 2.0x ölçekte render eder ve iki sütuna (sol ve sağ) böler.
   * JPEG sıkıştırmasıyla UI bloke edilmeden ve IPC üzerinden hızla aktarılır.
   */
  async function renderPageToColumnImages(pdfDoc, pageNum, scale = 2.0) {
    const page = await pdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale });

    const fullCanvas = document.createElement('canvas');
    fullCanvas.width = viewport.width;
    fullCanvas.height = viewport.height;
    const fullCtx = fullCanvas.getContext('2d');

    await page.render({ canvasContext: fullCtx, viewport }).promise;

    const midX = Math.floor(viewport.width / 2);

    // Sol Sütun
    const leftCanvas = document.createElement('canvas');
    leftCanvas.width = midX;
    leftCanvas.height = viewport.height;
    const leftCtx = leftCanvas.getContext('2d');
    leftCtx.drawImage(fullCanvas, 0, 0, midX, viewport.height, 0, 0, midX, viewport.height);

    // Sağ Sütun
    const rightCanvas = document.createElement('canvas');
    rightCanvas.width = viewport.width - midX;
    rightCanvas.height = viewport.height;
    const rightCtx = rightCanvas.getContext('2d');
    rightCtx.drawImage(fullCanvas, midX, 0, rightCanvas.width, viewport.height, 0, 0, rightCanvas.width, viewport.height);

    const leftDataUrl = leftCanvas.toDataURL('image/jpeg', 0.92);
    const rightDataUrl = rightCanvas.toDataURL('image/jpeg', 0.92);

    // Belleği hızlıca serbest bırak
    fullCanvas.width = 0; fullCanvas.height = 0;
    leftCanvas.width = 0; leftCanvas.height = 0;
    rightCanvas.width = 0; rightCanvas.height = 0;

    return {
      leftDataUrl,
      rightDataUrl,
    };
  }

  let isOcrRunning = false;

  if (btnCancelAutoExtract) {
    btnCancelAutoExtract.addEventListener('click', async () => {
      isOcrRunning = false;
      if (window.electronAPI && window.electronAPI.ocr) {
        await window.electronAPI.ocr.cancel();
      }
      if (btnCancelAutoExtract) btnCancelAutoExtract.style.display = 'none';
      if (autoExtractStatusBox) {
        autoExtractStatusBox.innerHTML = '<span style="color:#fbbf24;">İşlem durduruldu. Şu ana kadar çıkarılan sorular listelenmektedir.</span>';
      }
      renderStagingCards();
      switchExtractorTab('staging');
      if (btnStartAutoExtract) btnStartAutoExtract.disabled = false;
    });
  }

  // Otomatik Soru Çıkarma Butonu
  if (btnStartAutoExtract) {
    btnStartAutoExtract.addEventListener('click', async () => {
      const selectedId = extractPdfSelect ? extractPdfSelect.value : null;
      let targetArchive = activeArchiveRecord;
      if (!targetArchive && selectedId) {
        targetArchive = cachedArchives.find(a => a.id === Number(selectedId)) || null;
      }

      if (!targetArchive) {
        alert('Lütfen önce arşivden bir PDF kitapçığı seçin.');
        return;
      }

      const startPageVal = extractPageRangeStart ? parseInt(extractPageRangeStart.value, 10) : null;
      const endPageVal = extractPageRangeEnd ? parseInt(extractPageRangeEnd.value, 10) : null;

      btnStartAutoExtract.disabled = true;
      if (btnCancelAutoExtract) btnCancelAutoExtract.style.display = 'inline-flex';
      if (autoExtractProgressWrap) {
        autoExtractProgressWrap.style.display = 'block';
        if (autoExtractProgressFill) autoExtractProgressFill.style.width = '10%';
      }

      if (autoExtractStatusBox) {
        autoExtractStatusBox.style.display = 'block';
        autoExtractStatusBox.innerHTML = '<div style="display:flex;align-items:center;gap:8px;"><div class="status-dot" style="width:10px;height:10px;"></div><span>PDF taranıyor, metin katmanı ve cevap anahtarı inceleniyor...</span></div>';
      }

      if (window.electronAPI && window.electronAPI.ocr) {
        await window.electronAPI.ocr.resetCancel();
      }
      isOcrRunning = true;

      try {
        const payload = {
          archiveId: Number(targetArchive.id),
          examType: targetArchive.exam_type,
          year: targetArchive.year,
          session: targetArchive.session,
          startPage: (startPageVal && startPageVal > 0) ? startPageVal : 1,
          endPage: (endPageVal && endPageVal > 0) ? endPageVal : null,
        };

        const res = await window.electronAPI.pdf.autoExtract(payload);
        if (!res || !res.success) {
          throw new Error(res ? res.error : 'Soru çıkarma işlemi başarısız oldu.');
        }

        const data = res.data;
        activeStagingQuestions = (data.stagingQuestions || []).map((q) => ({
          ...q,
          subjectId: q.subjectId || null,
          topicId: q.topicId || null,
          isSaved: false,
          savedQuestionId: null,
        }));

        await loadStagingCategories(targetArchive.exam_type);

        // Taranmış sayfaları filtrele (Belirtilen sayfa aralığına göre)
        const scannedPagesToProcess = (data.pagesSummary || []).filter((p) => {
          if (!p.isScanned) return false;
          if (startPageVal && p.pageNumber < startPageVal) return false;
          if (endPageVal && p.pageNumber > endPageVal) return false;
          return true;
        });

        // 2. Aşama: Taranmış Sayfaları Çevrimdışı OCR ile İki Sütunlu Olarak Çıkar
        let ocrQuestionsCount = 0;
        let totalProcessedScannedPages = 0;
        let totalOcrCharacters = 0;
        let totalLeftQuestions = 0;
        let totalRightQuestions = 0;
        const failedOcrPages = [];
        const doOcr = chkEnableOcr ? chkEnableOcr.checked : true;

        if (scannedPagesToProcess.length > 0 && doOcr && currentPdfDoc) {
          let runningQuestionNumber = (startPageVal && startPageVal > 1) ? ((startPageVal - 1) * 4 + 1) : 1;
          if (activeStagingQuestions.length > 0) {
            const maxExisting = Math.max(...activeStagingQuestions.map((q) => q.questionNumber || 0));
            if (maxExisting > 0) {
              runningQuestionNumber = maxExisting + 1;
            }
          }

          for (let i = 0; i < scannedPagesToProcess.length; i++) {
            if (!isOcrRunning) break;

            const pInfo = scannedPagesToProcess[i];
            const pageNum = pInfo.pageNumber;
            const pct = Math.round(15 + ((i + 1) / scannedPagesToProcess.length) * 80);

            if (autoExtractProgressFill) autoExtractProgressFill.style.width = `${pct}%`;
            if (autoExtractStatusBox) {
              autoExtractStatusBox.innerHTML = `
                <div style="display:flex;align-items:center;gap:8px;">
                  <div class="status-dot" style="width:10px;height:10px;"></div>
                  <span>Sayfa ${pageNum} taranıyor (${i + 1} / ${scannedPagesToProcess.length}) — Çift sütunlu Türkçe OCR işleniyor...</span>
                </div>
              `;
            }

            try {
              // Sayfayı sol ve sağ sütun olarak render et
              const colImages = await renderPageToColumnImages(currentPdfDoc, pageNum, 2.0);

              if (!isOcrRunning) break;

              const ocrRes = await window.electronAPI.ocr.recognizePage({
                leftImageData: colImages.leftDataUrl,
                rightImageData: colImages.rightDataUrl,
                pageNumber: pageNum,
                startQuestionNumber: runningQuestionNumber,
                answerKeyMap: data.answerKeyMap || {},
                examType: targetArchive.exam_type,
                year: targetArchive.year,
                session: targetArchive.session,
                pdfArchiveId: targetArchive.id,
                sourcePdf: targetArchive.original_file_name,
              });

              if (ocrRes && ocrRes.success && ocrRes.data && ocrRes.data.questions) {
                totalProcessedScannedPages++;
                totalOcrCharacters += (ocrRes.data.leftRawCharCount || 0) + (ocrRes.data.rightRawCharCount || 0);
                totalLeftQuestions += (ocrRes.data.leftQuestionsCount || 0);
                totalRightQuestions += (ocrRes.data.rightQuestionsCount || 0);

                for (const ocrQ of ocrRes.data.questions) {
                  ocrQ.subjectId = ocrQ.subjectId || null;
                  ocrQ.topicId = ocrQ.topicId || null;
                  ocrQ.isSaved = false;
                  ocrQ.savedQuestionId = null;
                  activeStagingQuestions.push(ocrQ);
                  ocrQuestionsCount++;
                  if (ocrQ.questionNumber >= runningQuestionNumber) {
                    runningQuestionNumber = ocrQ.questionNumber + 1;
                  }
                }
                if (ocrRes.data.nextQuestionNumber) {
                  runningQuestionNumber = ocrRes.data.nextQuestionNumber;
                }
                // Sayfa içi soru rozeti sayısını güncelle
                if (stagingCountBadge) stagingCountBadge.textContent = activeStagingQuestions.length;
              } else {
                const errMsg = (ocrRes && ocrRes.error) || 'OCR yanıtı alınamadı';
                console.warn(`Sayfa ${pageNum} OCR uyarısı:`, errMsg);
                failedOcrPages.push({ pageNumber: pageNum, error: errMsg });
              }
            } catch (pageOcrErr) {
              console.error(`Sayfa ${pageNum} işlenirken hata oluştu:`, pageOcrErr);
              failedOcrPages.push({ pageNumber: pageNum, error: pageOcrErr.message });
            }

            // Arayüzün akıcı kalması ve iptal butonunun anında yanıt vermesi için olay döngüsüne nefes ver
            await new Promise((resolve) => setTimeout(resolve, 25));
          }
        }

        if (autoExtractProgressFill) autoExtractProgressFill.style.width = '100%';

        // Özet kartını güncelle
        if (stagingSummaryCard) stagingSummaryCard.style.display = 'flex';
        if (stgTotalCount) stgTotalCount.textContent = activeStagingQuestions.length;
        if (stgDigitalPages) stgDigitalPages.textContent = data.digitalPagesCount || 0;
        if (stgScannedPages) stgScannedPages.textContent = data.scannedPagesCount || 0;
        if (stgAnswerKeyCount) stgAnswerKeyCount.textContent = data.answerKeysFoundCount || 0;

        if (stgScannedAlert) {
          if (data.scannedPagesCount > 0) {
            stgScannedAlert.innerHTML = `
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
              </svg>
              <span><strong>Taranmış Sayfalar:</strong> Kitapçıkta ${data.scannedPagesCount} taranmış sayfa tespit edildi. Çevrimdışı Türkçe OCR ile ${ocrQuestionsCount} soru taslak olarak ayrıştırıldı.</span>
            `;
            stgScannedAlert.style.display = 'flex';
          } else {
            stgScannedAlert.style.display = 'none';
          }
        }

        const totalExtracted = activeStagingQuestions.length;
        const matchedWithAnswerKey = activeStagingQuestions.filter((q) => q.hasAnswerKey && q.correctAnswer).length;
        const answerKeyCountInPdf = data.answerKeysFoundCount || 0;
        const stdCount = data.standardQuestionsCount || activeStagingQuestions.filter((q) => !q.isAlternative).length;
        const altCount = data.alternativeQuestionsCount || activeStagingQuestions.filter((q) => q.isAlternative).length;

        if (autoExtractStatusBox) {
          autoExtractStatusBox.innerHTML = `
            <div style="font-size: 12.5px; line-height: 1.6;">
              <div style="font-weight: 600; color: #34d399; margin-bottom: 6px;">İşlem Tamamlandı</div>
              <div style="display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 6px;">
                <div style="background: rgba(255,255,255,0.06); padding: 4px 10px; border-radius: 6px;">
                  <span style="color: var(--text-muted);">Çıkarılan Soru:</span> <strong>${altCount > 0 ? `${stdCount} standart + ${altCount} alternatif (${totalExtracted} taslak)` : `${totalExtracted} adet`}</strong>
                </div>
                <div style="background: rgba(255,255,255,0.06); padding: 4px 10px; border-radius: 6px;">
                  <span style="color: var(--text-muted);">Cevap Eşleşen:</span> <strong>${matchedWithAnswerKey} / ${totalExtracted} soru</strong>
                </div>
                <div style="background: rgba(255,255,255,0.06); padding: 4px 10px; border-radius: 6px;">
                  <span style="color: var(--text-muted);">Kitapçık Cevap Anahtarı:</span> <strong>${answerKeyCountInPdf} yanıt</strong>
                </div>
                ${doOcr && scannedPagesToProcess.length > 0 ? `
                <div style="background: rgba(255,255,255,0.06); padding: 4px 10px; border-radius: 6px;">
                  <span style="color: var(--text-muted);">OCR İşlenen:</span> <strong>${totalProcessedScannedPages} sayfa (${totalOcrCharacters} krk)</strong>
                </div>
                <div style="background: rgba(255,255,255,0.06); padding: 4px 10px; border-radius: 6px;">
                  <span style="color: var(--text-muted);">Sütun Dağılımı:</span> <strong>Sol: ${totalLeftQuestions} / Sağ: ${totalRightQuestions}</strong>
                </div>
                ` : ''}
                ${failedOcrPages.length > 0 ? `
                <div style="background: rgba(239, 68, 68, 0.15); border: 1px solid rgba(239, 68, 68, 0.3); padding: 4px 10px; border-radius: 6px; width: 100%;">
                  <span style="color: #f87171;">Atlanan Taranmış Sayfalar (${failedOcrPages.length}):</span> <strong>Sayfa ${failedOcrPages.map(p => p.pageNumber).join(', ')}</strong>
                </div>
                ` : ''}
              </div>
              <div style="color: var(--text-muted); font-size: 11.5px;">
                Soruları incelemek ve veritabanına aktarmak için <strong>Otomatik Taslaklar</strong> sekmesine geçiniz.
              </div>
            </div>
          `;
        }

        renderStagingCards();
        switchExtractorTab('staging');
      } catch (err) {
        console.error('Otomatik çıkarma hatası:', err);
        if (autoExtractStatusBox) {
          autoExtractStatusBox.innerHTML = `<span style="color:#f87171;">Hata: ${err.message}</span>`;
        }
      } finally {
        isOcrRunning = false;
        btnStartAutoExtract.disabled = false;
        if (btnCancelAutoExtract) btnCancelAutoExtract.style.display = 'none';
        setTimeout(() => {
          if (autoExtractProgressWrap) autoExtractProgressWrap.style.display = 'none';
        }, 3000);
      }
    });
  }

  function renderStagingCards() {
    if (!stagingCardsList || !stagingCountBadge) return;

    const remainingCount = activeStagingQuestions.filter(q => !q.isSaved).length;
    stagingCountBadge.textContent = remainingCount;
    if (stgTotalCount) stgTotalCount.textContent = activeStagingQuestions.length;

    const remainingQuestions = activeStagingQuestions.filter(q => !q.isSaved);
    const reliableCount = remainingQuestions.filter(q => !q.confidence || !q.confidence.startsWith('Düşük')).length;
    const reviewNeededCount = remainingQuestions.filter(q => q.confidence && q.confidence.startsWith('Düşük')).length;
    if (stgReliableCount) stgReliableCount.textContent = reliableCount;
    if (stgReviewNeededCount) stgReviewNeededCount.textContent = reviewNeededCount;

    if (activeStagingQuestions.length === 0) {
      stagingEmptyState.style.display = 'flex';
      stagingCardsList.style.display = 'none';
      if (stagingSummaryCard) stagingSummaryCard.style.display = 'none';
      return;
    }

    stagingEmptyState.style.display = 'none';
    stagingCardsList.style.display = 'flex';
    if (stagingSummaryCard) stagingSummaryCard.style.display = 'flex';

    stagingCardsList.innerHTML = '';

    activeStagingQuestions.forEach((q, index) => {
      const card = document.createElement('div');
      card.className = 'staging-card' + (q.isSaved ? ' saved' : '');
      card.id = `stagingCard_${index}`;

      const confBadgeClass = q.confidence === 'Yüksek'
        ? 'staging-badge-high'
        : (q.confidence === 'Orta' ? 'staging-badge-medium' : 'staging-badge-low');

      let warningsHtml = '';
      if (q.warnings && q.warnings.length > 0) {
        warningsHtml = `
          <div class="staging-warnings-box">
            ${q.warnings.map(w => `<div>• ${w}</div>`).join('')}
          </div>
        `;
      }

      card.innerHTML = `
        <div class="staging-card-header">
          <div class="staging-card-title">
            <span>Soru #${q.questionNumber || (index + 1)}</span>
            <span style="font-size:12px;color:var(--text-muted);font-weight:normal;">(Sayfa: ${q.pageNumber})</span>
            ${q.isSaved ? `<span style="color:#10b981;font-weight:700;font-size:12px;">✓ Kaydedildi (#${q.savedQuestionId})</span>` : ''}
          </div>
          <div class="staging-badges">
            <span class="staging-badge ${confBadgeClass}">Güven: ${q.confidence}</span>
            ${q.suggestedSubjectName ? `
              <span class="staging-badge staging-badge-high" style="background:rgba(59,130,246,0.18);color:#60a5fa;border:1px solid rgba(59,130,246,0.35);" title="${q.categoryRationale || ''}">
                💡 Öneri: ${q.suggestedSubjectName}${q.suggestedTopicName ? ' › ' + q.suggestedTopicName : ''} (%${q.categoryConfidencePercent || 85})
              </span>
            ` : ''}
            ${q.hasFigure ? `<span class="staging-badge staging-badge-figure">Şekil / Grafik</span>` : ''}
            ${q.isAlternative ? `<span class="staging-badge" style="background:rgba(234,179,8,0.18);color:#facc15;border:1px solid rgba(234,179,8,0.35);" title="${q.alternativeFor ? q.alternativeFor + ' Muafiyet Alternatifi' : 'Muafiyet Alternatifi'}">⚡ Din Muafiyeti Alternatifi</span>` : ''}
            ${q.hasAnswerKey ? `<span class="staging-badge staging-badge-high">Anahtar: ${q.correctAnswer}</span>` : ''}
          </div>
        </div>

        ${warningsHtml}

        <div>
          <label style="font-size:11.5px;color:var(--text-muted);font-weight:600;display:block;margin-bottom:4px;">Soru Metni:</label>
          <textarea class="staging-question-textarea" id="stgQText_${index}" ${q.isSaved ? 'disabled' : ''}>${q.questionText || ''}</textarea>
        </div>

        <div class="staging-options-grid">
          ${['A', 'B', 'C', 'D', 'E'].map(optKey => `
            <div class="staging-option-row">
              <span class="staging-option-label">${optKey}</span>
              <input type="text" class="staging-option-input" id="stgOpt_${index}_${optKey}" value="${(q.options && q.options[optKey]) || ''}" ${q.isSaved ? 'disabled' : ''}>
              <label class="correct-selector-label" style="font-size:11.5px;">
                <input type="radio" name="stgCorrect_${index}" value="${optKey}" ${q.correctAnswer === optKey ? 'checked' : ''} ${q.isSaved ? 'disabled' : ''}>
                <span>Doğru</span>
              </label>
            </div>
          `).join('')}
        </div>

        <div class="staging-card-footer">
          <div class="staging-card-cats">
            <select class="filter-select" id="stgSubSelect_${index}" style="font-size:12px;" ${q.isSaved ? 'disabled' : ''}>
              <option value="">-- Ders Seçin * --</option>
              ${stagingAvailableSubjects.map(s => `<option value="${s.id}" ${q.subjectId === s.id ? 'selected' : ''}>${s.name}</option>`).join('')}
            </select>
            <select class="filter-select" id="stgTopicSelect_${index}" style="font-size:12px;" ${q.isSaved ? 'disabled' : ''}>
              <option value="">-- Konu Seçin --</option>
              ${((q.subjectId && stagingSubjectTopicsMap.get(q.subjectId)) || []).filter(t => !t.parent_id).map(t => `<option value="${t.id}" ${q.topicId === t.id ? 'selected' : ''}>${t.name}</option>`).join('')}
            </select>
          </div>
          <div style="display:flex;gap:6px;align-items:center;">
            ${!q.isSaved ? `
              <button type="button" class="btn btn-outline btn-sm" id="btnTransfer_${index}" title="Manuel Forma Aktar">Formda Aç</button>
              <button type="button" class="btn btn-primary btn-sm" id="btnSaveCard_${index}">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <polyline points="20 6 9 17 4 12"></polyline>
                </svg>
                <span>Onayla ve Kaydet</span>
              </button>
              <button type="button" class="btn btn-tool" id="btnDismiss_${index}" title="Listeden Kaldır" style="color:#f87171;">✕</button>
            ` : `
              <span style="font-size:12px;color:#34d399;font-weight:600;">Soru Havuzunda Mevcut</span>
            `}
          </div>
        </div>
      `;

      stagingCardsList.appendChild(card);

      // Kart Event Dinleyicileri
      if (!q.isSaved) {
        const subSelect = document.getElementById(`stgSubSelect_${index}`);
        const topicSelect = document.getElementById(`stgTopicSelect_${index}`);
        const qTextArea = document.getElementById(`stgQText_${index}`);
        const saveBtn = document.getElementById(`btnSaveCard_${index}`);
        const transferBtn = document.getElementById(`btnTransfer_${index}`);
        const dismissBtn = document.getElementById(`btnDismiss_${index}`);

        if (subSelect) {
          subSelect.addEventListener('change', async (e) => {
            const sId = Number(e.target.value);
            q.subjectId = sId || null;
            q.topicId = null;
            if (sId) {
              const res = await window.electronAPI.db.getTopics(sId);
              const topics = (res && res.success) ? (res.data || []) : [];
              stagingSubjectTopicsMap.set(sId, topics);
              if (topicSelect) {
                topicSelect.innerHTML = '<option value="">-- Konu Seçin --</option>' +
                  topics.filter(t => !t.parent_id).map(t => `<option value="${t.id}">${t.name}</option>`).join('');
              }
            } else if (topicSelect) {
              topicSelect.innerHTML = '<option value="">-- Konu Seçin --</option>';
            }
          });
        }

        if (topicSelect) {
          topicSelect.addEventListener('change', (e) => {
            q.topicId = Number(e.target.value) || null;
          });
        }

        if (qTextArea) {
          qTextArea.addEventListener('input', (e) => {
            q.questionText = e.target.value;
          });
        }

        ['A', 'B', 'C', 'D', 'E'].forEach(optKey => {
          const optInput = document.getElementById(`stgOpt_${index}_${optKey}`);
          if (optInput) {
            optInput.addEventListener('input', (e) => {
              if (!q.options) q.options = {};
              q.options[optKey] = e.target.value;
            });
          }
        });

        const radios = card.querySelectorAll(`input[name="stgCorrect_${index}"]`);
        radios.forEach(radio => {
          radio.addEventListener('change', (e) => {
            q.correctAnswer = e.target.value;
          });
        });

        if (transferBtn) {
          transferBtn.addEventListener('click', () => {
            if (extractExamType) extractExamType.value = q.examType;
            if (extractQuestionNum) extractQuestionNum.value = q.questionNumber || '';
            if (extractPageNum) extractPageNum.value = q.pageNumber || '';
            if (extractQuestionText) extractQuestionText.value = q.questionText || '';

            if (q.options) {
              for (const k of ['A', 'B', 'C', 'D', 'E']) {
                if (optionInputs[k]) optionInputs[k].value = q.options[k] || '';
              }
            }

            const cr = document.querySelector(`input[name="extractCorrectAnswer"][value="${q.correctAnswer}"]`);
            if (cr) cr.checked = true;

            if (q.subjectId && extractSubject) {
              extractSubject.value = q.subjectId;
            }

            switchExtractorTab('manual');
          });
        }

        if (dismissBtn) {
          dismissBtn.addEventListener('click', () => {
            activeStagingQuestions.splice(index, 1);
            renderStagingCards();
          });
        }

        if (saveBtn) {
          saveBtn.addEventListener('click', async () => {
            if (!q.subjectId) {
              alert(`Lütfen ${q.questionNumber || (index + 1)}. soru için bir Ders seçin.`);
              return;
            }
            if (!q.correctAnswer) {
              alert(`Lütfen ${q.questionNumber || (index + 1)}. soru için doğru cevabı işaretleyin.`);
              return;
            }
            if (!q.questionText || q.questionText.trim().length < 5) {
              alert('Soru metni en az 5 karakter olmalıdır.');
              return;
            }

            saveBtn.disabled = true;
            try {
              const payload = {
                examType: q.examType || (activeArchiveRecord ? activeArchiveRecord.exam_type : 'YKS'),
                subjectId: q.subjectId,
                topicId: q.topicId || undefined,
                pdfArchiveId: q.pdfArchiveId || (activeArchiveRecord ? activeArchiveRecord.id : undefined),
                pageNumber: q.pageNumber,
                questionNumber: q.questionNumber,
                questionText: q.questionText,
                options: q.options,
                correctAnswer: q.correctAnswer,
                sourcePdf: q.sourcePdf || (activeArchiveRecord ? activeArchiveRecord.file_name : undefined),
                difficultyLevel: 1,
              };

              const res = await window.electronAPI.questions.create(payload);
              if (!res || !res.success) {
                throw new Error(res ? res.error : 'Soru kaydedilemedi.');
              }

              q.isSaved = true;
              q.savedQuestionId = res.data.questionId;

              try {
                if (typeof loadFilterOptions === 'function') await loadFilterOptions();
                if (typeof loadStats === 'function') await loadStats();
                if (typeof loadQuestions === 'function' && typeof currentFilterParams === 'object') {
                  await loadQuestions(currentFilterParams);
                }
              } catch (e) {}

              renderStagingCards();
            } catch (err) {
              alert('Kaydetme hatası: ' + err.message);
              saveBtn.disabled = false;
            }
          });
        }
      }
    });
  }

  // Toplu Onay ve Aktarım Butonu
  if (btnApproveAllValidStaging) {
    btnApproveAllValidStaging.addEventListener('click', async () => {
      const unsavedQuestions = activeStagingQuestions.filter(q => !q.isSaved);
      if (unsavedQuestions.length === 0) {
        alert('Kaydedilecek taslak soru bulunmuyor.');
        return;
      }

      // Güvenilir soruları düşük güvenilirlikli/inceleme gerektiren sorulardan ayır
      const reliableQuestions = unsavedQuestions.filter(q => !q.confidence || !q.confidence.startsWith('Düşük'));
      const lowConfidenceQuestions = unsavedQuestions.filter(q => q.confidence && q.confidence.startsWith('Düşük'));

      if (reliableQuestions.length === 0) {
        alert(`Mevcut ${lowConfidenceQuestions.length} adet taslak sorunun tümü inceleme gerektirmektedir (Düşük güvenilirlik / eksik şık). Lütfen soruları kartlar üzerinden inceleyip eksiklerini tamamlayarak tek tek onaylayınız.`);
        return;
      }

      const missingSubject = reliableQuestions.filter(q => !q.subjectId);
      if (missingSubject.length > 0) {
        alert(`${missingSubject.length} adet güvenilir taslak sorunun Dersi belirlenmemiş. Lütfen üstteki "Tümüne Ders Ata" aracını kullanın veya ilgili sorulara ders seçin.`);
        return;
      }

      const missingAnswer = reliableQuestions.filter(q => !q.correctAnswer);
      if (missingAnswer.length > 0) {
        alert(`${missingAnswer.length} adet güvenilir taslak sorunun Doğru Cevabı işaretlenmemiş. Lütfen eksik doğru cevapları belirleyin.`);
        return;
      }

      if (lowConfidenceQuestions.length > 0) {
        const confirmMsg = `${reliableQuestions.length} adet güvenilir taslak soru veritabanına aktarılacak.\n\n${lowConfidenceQuestions.length} adet soru düşük güvenilirlik veya eksik şık/metin nedeniyle taslak havuzunda bırakılacak ve aktarılmayacaktır.\n\nOnaylıyor musunuz?`;
        if (!confirm(confirmMsg)) {
          return;
        }
      }

      btnApproveAllValidStaging.disabled = true;

      try {
        const batchPayload = reliableQuestions.map(q => ({
          examType: q.examType || (activeArchiveRecord ? activeArchiveRecord.exam_type : 'YKS'),
          subjectId: q.subjectId,
          topicId: q.topicId || undefined,
          pdfArchiveId: q.pdfArchiveId || (activeArchiveRecord ? activeArchiveRecord.id : undefined),
          pageNumber: q.pageNumber,
          questionNumber: q.questionNumber,
          questionText: q.questionText,
          options: q.options,
          correctAnswer: q.correctAnswer,
          sourcePdf: q.sourcePdf || (activeArchiveRecord ? activeArchiveRecord.file_name : undefined),
          difficultyLevel: 1,
        }));

        const res = await window.electronAPI.questions.batchCreate({ questions: batchPayload });
        if (!res || !res.success) {
          throw new Error(res ? res.error : 'Toplu kaydetme başarısız oldu.');
        }

        const savedResults = res.data.savedQuestions || [];
        reliableQuestions.forEach((q, idx) => {
          q.isSaved = true;
          q.savedQuestionId = savedResults[idx] ? savedResults[idx].questionId : '✓';
        });

        const alertExtra = lowConfidenceQuestions.length > 0
          ? ` (${lowConfidenceQuestions.length} adet inceleme gerektiren soru taslak havuzunda korundu)`
          : '';
        alert(`Başarılı! Toplam ${res.data.totalSaved} adet güvenilir soru veritabanına aktarıldı ve Soru Çöz bölümünde çözülmeye hazır.${alertExtra}`);

        try {
          if (typeof loadFilterOptions === 'function') await loadFilterOptions();
          if (typeof loadStats === 'function') await loadStats();
          if (typeof loadQuestions === 'function' && typeof currentFilterParams === 'object') {
            await loadQuestions(currentFilterParams);
          }
        } catch (e) {}

        renderStagingCards();
      } catch (err) {
        alert('Toplu kaydetme hatası: ' + err.message);
      } finally {
        btnApproveAllValidStaging.disabled = false;
      }
    });
  }

  // --------------------------------------------------------------------------
  // Depolama Yönetimi ve Akıllı Tahmin (Aşama 1 & Aşama 3)
  // --------------------------------------------------------------------------
  const btnOpenStorageFolder = document.getElementById('btnOpenStorageFolder');
  const btnRefreshStorageStats = document.getElementById('btnRefreshStorageStats');
  const storageDataRoot = document.getElementById('storageDataRoot');
  const storageDriveLabel = document.getElementById('storageDriveLabel');
  const storageDriveUsageText = document.getElementById('storageDriveUsageText');
  const storageDriveProgress = document.getElementById('storageDriveProgress');
  const storageDriveSub = document.getElementById('storageDriveSub');
  const storageDbSize = document.getElementById('storageDbSize');
  const storagePdfSize = document.getElementById('storagePdfSize');
  const storageImagesSize = document.getElementById('storageImagesSize');
  const storageBackupsSize = document.getElementById('storageBackupsSize');
  const storageTempSize = document.getElementById('storageTempSize');
  const storageTotalDataSize = document.getElementById('storageTotalDataSize');
  const storageAlertBadge = document.getElementById('storageAlertBadge');
  const storageLowSpaceWarning = document.getElementById('storageLowSpaceWarning');

  // Akıllı Depolama Tahmini Elemanları
  const btnSelectEstimatePdfs = document.getElementById('btnSelectEstimatePdfs');
  const btnClearEstimate = document.getElementById('btnClearEstimate');
  const estimateEmptyState = document.getElementById('estimateEmptyState');
  const estimateResultContainer = document.getElementById('estimateResultContainer');
  const estimateFilesCountText = document.getElementById('estimateFilesCountText');
  const estimateFilesTotalSize = document.getElementById('estimateFilesTotalSize');
  const estimateFilesListItems = document.getElementById('estimateFilesListItems');
  const estPlannedPdfSize = document.getElementById('estPlannedPdfSize');
  const estPdfDetails = document.getElementById('estPdfDetails');
  const estDbSizeRange = document.getElementById('estDbSizeRange');
  const estQuestionsCountRange = document.getElementById('estQuestionsCountRange');
  const estImagesSizeRange = document.getElementById('estImagesSizeRange');
  const estImagesCountRange = document.getElementById('estImagesCountRange');
  const estTotalUsageRange = document.getElementById('estTotalUsageRange');
  const estPostFreeSpace = document.getElementById('estPostFreeSpace');
  const estConfidenceBadge = document.getElementById('estConfidenceBadge');
  const estMethodologyText = document.getElementById('estMethodologyText');
  const estimateComparisonBox = document.getElementById('estimateComparisonBox');
  const estComparisonAccuracyBadge = document.getElementById('estComparisonAccuracyBadge');
  const estComparisonDetails = document.getElementById('estComparisonDetails');

  async function loadStorageSettings(options = {}) {
    if (!window.electronAPI || !window.electronAPI.storage) return;

    try {
      const res = await window.electronAPI.storage.getStats(options);
      if (!res || !res.success || !res.data) return;

      const data = res.data;
      if (storageDataRoot) storageDataRoot.textContent = data.storageRoot || 'data';

      if (data.drive && data.drive.available) {
        const drive = data.drive;
        const totalGB = (drive.totalBytes / (1024 ** 3)).toFixed(1);
        const usedGB = (drive.usedBytes / (1024 ** 3)).toFixed(1);
        const freeGB = (drive.freeBytes / (1024 ** 3)).toFixed(1);
        const usedPercent = drive.totalBytes > 0 ? ((drive.usedBytes / drive.totalBytes) * 100).toFixed(1) : '0';

        if (storageDriveLabel) storageDriveLabel.textContent = `${drive.driveLetter} Sürücüsü Depolama Alanı`;
        if (storageDriveUsageText) storageDriveUsageText.textContent = `%${usedPercent} Dolu (${freeGB} GB Boş)`;

        if (storageDriveProgress) {
          storageDriveProgress.style.width = `${usedPercent}%`;
          storageDriveProgress.className = 'storage-progress-fill';
          if (drive.isLowSpace) {
            storageDriveProgress.classList.add('danger');
          } else if (parseFloat(usedPercent) > 85) {
            storageDriveProgress.classList.add('warn');
          }
        }

        if (storageDriveSub) {
          storageDriveSub.textContent = `Toplam: ${totalGB} GB | Kullanılan: ${usedGB} GB | Boş: ${freeGB} GB`;
        }

        if (storageAlertBadge) {
          if (drive.isLowSpace) {
            storageAlertBadge.textContent = 'Düşük Disk Alanı Uyarısı!';
            storageAlertBadge.className = 'setting-val badge-warning';
          } else {
            storageAlertBadge.textContent = 'Yeterli Alan Mevcut';
            storageAlertBadge.className = 'setting-val badge-success';
          }
        }

        if (storageLowSpaceWarning) {
          storageLowSpaceWarning.style.display = drive.isLowSpace ? 'flex' : 'none';
        }
      }

      if (storageDbSize && data.database) {
        storageDbSize.textContent = `${formatBytes(data.database.sizeBytes)} (${data.database.path})`;
      }

      if (storagePdfSize && data.pdfArchive) {
        storagePdfSize.textContent = `${formatBytes(data.pdfArchive.sizeBytes)} (${data.pdfArchive.fileCount} PDF Kitapçık)`;
      }

      if (storageImagesSize && data.images) {
        storageImagesSize.textContent = `${formatBytes(data.images.sizeBytes)} (${data.images.fileCount} Görsel)`;
      }

      if (storageBackupsSize && data.backups) {
        storageBackupsSize.textContent = `${formatBytes(data.backups.sizeBytes)} (${data.backups.fileCount} Dosya)`;
      }

      if (storageTempSize && data.temp) {
        storageTempSize.textContent = `${formatBytes(data.temp.sizeBytes)} (${data.temp.fileCount} Dosya)`;
      }

      if (storageTotalDataSize) {
        storageTotalDataSize.textContent = formatBytes(data.totalDataBytes || 0);
      }

      checkStorageComparison();
      loadBackupsList();
    } catch (err) {
      console.warn('Depolama bilgileri alınamadı:', err);
    }
  }

  function renderStorageEstimation(data) {
    if (!data) return;

    if (estimateEmptyState) estimateEmptyState.style.display = 'none';
    if (estimateResultContainer) estimateResultContainer.style.display = 'flex';
    if (btnClearEstimate) btnClearEstimate.style.display = 'inline-flex';

    if (estimateFilesCountText) {
      estimateFilesCountText.textContent = `Seçilen Dosyalar (${data.totalSelectedFiles}) • ${data.newPdfCount} Yeni, ${data.duplicateCount} Mükerrer`;
    }
    if (estimateFilesTotalSize) {
      estimateFilesTotalSize.textContent = formatBytes(data.plannedPdfBytes);
    }

    if (estimateFilesListItems) {
      estimateFilesListItems.innerHTML = '';
      (data.files || []).forEach((f) => {
        const row = document.createElement('div');
        row.className = 'estimate-file-row ' + (f.isDuplicate ? 'is-dup' : '');
        row.innerHTML = `
          <div style="display: flex; align-items: center; gap: 8px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
            <span style="font-weight: 500; color: var(--text-primary);">${f.name}</span>
            ${f.isDuplicate ? '<span class="hash-badge" style="color: #f59e0b; background: rgba(245,158,11,0.15);">Mükerrer (0 MB eklenecek)</span>' : ''}
          </div>
          <span style="font-size: 11.5px; color: var(--text-muted); flex-shrink: 0;">${formatBytes(f.sizeBytes)}</span>
        `;
        estimateFilesListItems.appendChild(row);
      });
    }

    if (estPlannedPdfSize) {
      estPlannedPdfSize.textContent = formatBytes(data.plannedPdfBytes);
    }
    if (estPdfDetails) {
      estPdfDetails.textContent = `${data.newPdfCount} yeni kitapçık (${data.duplicateCount} mükerrer elendi)`;
    }

    if (estDbSizeRange) {
      estDbSizeRange.textContent = `${formatBytes(data.estimatedDbBytes.min)} – ${formatBytes(data.estimatedDbBytes.max)}`;
    }
    if (estQuestionsCountRange) {
      estQuestionsCountRange.textContent = `Tahmini ${data.estimatedQuestions.min} – ${data.estimatedQuestions.max} soru kaydı`;
    }

    if (estImagesSizeRange) {
      estImagesSizeRange.textContent = `${formatBytes(data.estimatedImagesBytes.min)} – ${formatBytes(data.estimatedImagesBytes.max)}`;
    }
    if (estImagesCountRange) {
      estImagesCountRange.textContent = `Tahmini ${data.estimatedImages.min} – ${data.estimatedImages.max} soru görseli`;
    }

    if (estTotalUsageRange) {
      estTotalUsageRange.textContent = `${formatBytes(data.totalExtraBytes.min)} – ${formatBytes(data.totalExtraBytes.max)}`;
    }

    if (estPostFreeSpace) {
      const minF = formatBytes(data.postFreeBytes.min);
      const maxF = formatBytes(data.postFreeBytes.max);
      const curF = formatBytes(data.currentFreeBytes);
      estPostFreeSpace.textContent = `${minF} – ${maxF} (Şu An: ${curF})`;
    }

    if (estConfidenceBadge) {
      estConfidenceBadge.textContent = `${data.confidenceLevel} | ${data.uncertaintyMargin}`;
      estConfidenceBadge.className = 'setting-val ' + (data.confidenceLevel.includes('Yüksek') ? 'badge-success' : 'badge-neutral');
    }

    if (estMethodologyText) {
      estMethodologyText.textContent = `Bilimsel Metodoloji: ${data.methodology}`;
    }
  }

  async function checkStorageComparison() {
    if (!window.electronAPI || !window.electronAPI.storage || !window.electronAPI.storage.compareEstimation) return;
    try {
      const res = await window.electronAPI.storage.compareEstimation();
      if (!res || !res.success || !res.data || !res.data.hasEstimation) {
        if (estimateComparisonBox) estimateComparisonBox.style.display = 'none';
        return;
      }

      const cmp = res.data;
      if (estimateComparisonBox) {
        estimateComparisonBox.style.display = 'block';
        if (estComparisonAccuracyBadge) {
          if (cmp.isWithinRange) {
            estComparisonAccuracyBadge.textContent = 'Tahmin Aralığında (%' + Math.abs(cmp.deviationPercent) + ' sapma)';
            estComparisonAccuracyBadge.className = 'badge-success';
          } else {
            estComparisonAccuracyBadge.textContent = 'Aralık Dışı (%' + cmp.deviationPercent + ' sapma)';
            estComparisonAccuracyBadge.className = 'badge-warning';
          }
        }
        if (estComparisonDetails) {
          estComparisonDetails.textContent = `Tahmin Edilen Ek Kullanım: ${formatBytes(cmp.estimatedRange.min)} – ${formatBytes(cmp.estimatedRange.max)} | Gerçekleşen Fiziksel Büyüme: ${formatBytes(cmp.actualExtraBytes)}`;
        }
      }
    } catch (e) {
      console.warn('Tahmin karşılaştırması alınamadı:', e);
    }
  }

  if (btnSelectEstimatePdfs) {
    btnSelectEstimatePdfs.addEventListener('click', async () => {
      try {
        if (!window.electronAPI || !window.electronAPI.storage) return;
        const res = await window.electronAPI.storage.selectEstimatePdfs();
        if (!res || !res.success || res.canceled || !res.data) return;

        renderStorageEstimation(res.data);
      } catch (err) {
        alert('Tahmin analizi sırasında hata: ' + err.message);
      }
    });
  }

  if (btnClearEstimate) {
    btnClearEstimate.addEventListener('click', () => {
      if (estimateEmptyState) estimateEmptyState.style.display = 'flex';
      if (estimateResultContainer) estimateResultContainer.style.display = 'none';
      if (btnClearEstimate) btnClearEstimate.style.display = 'none';
    });
  }

  if (btnRefreshStorageStats) {
    btnRefreshStorageStats.addEventListener('click', () => {
      loadStorageSettings({ forceRefresh: true });
    });
  }

  if (btnOpenStorageFolder) {
    btnOpenStorageFolder.addEventListener('click', async () => {
      try {
        if (window.electronAPI && window.electronAPI.storage) {
          const res = await window.electronAPI.storage.openFolder();
          if (!res || !res.success) {
            alert('Klasör açılamadı: ' + (res ? res.error : 'Bilinmeyen hata'));
          }
        }
      } catch (err) {
        alert('Klasör açılırken hata: ' + err.message);
      }
    });
  }

  // --------------------------------------------------------------------------
  // 10. AŞAMA: SORU YÖNETİMİ MANTIĞI (PHASE 13)
  // --------------------------------------------------------------------------
  const manageTotalCountBadge = document.getElementById('manageTotalCountBadge');
  const btnRefreshManageList = document.getElementById('btnRefreshManageList');
  const manageSearchInput = document.getElementById('manageSearchInput');
  const manageFilterExam = document.getElementById('manageFilterExam');
  const manageFilterYear = document.getElementById('manageFilterYear');
  const manageFilterSubject = document.getElementById('manageFilterSubject');
  const manageFilterTopic = document.getElementById('manageFilterTopic');
  const btnResetManageFilters = document.getElementById('btnResetManageFilters');
  const manageQuestionsList = document.getElementById('manageQuestionsList');
  const manageEmptyState = document.getElementById('manageEmptyState');
  const manageEmptyTitle = document.getElementById('manageEmptyTitle');
  const manageEmptySubtitle = document.getElementById('manageEmptySubtitle');

  // Düzenleme Modalı Öğeleri
  const manageEditModal = document.getElementById('manageEditModal');
  const manageEditModalTitle = document.getElementById('manageEditModalTitle');
  const btnCloseManageEditModal = document.getElementById('btnCloseManageEditModal');
  const btnCancelManageEditModal = document.getElementById('btnCancelManageEditModal');
  const btnSaveEditQuestion = document.getElementById('btnSaveEditQuestion');
  const editModalStatus = document.getElementById('editModalStatus');

  const editQuestionId = document.getElementById('editQuestionId');
  const editExamType = document.getElementById('editExamType');
  const editExamYear = document.getElementById('editExamYear');
  const editDifficulty = document.getElementById('editDifficulty');
  const editSubject = document.getElementById('editSubject');
  const editTopic = document.getElementById('editTopic');
  const editSubtopic = document.getElementById('editSubtopic');
  const editSourcePdf = document.getElementById('editSourcePdf');
  const editPageNumber = document.getElementById('editPageNumber');
  const editQuestionNumber = document.getElementById('editQuestionNumber');
  const editQuestionText = document.getElementById('editQuestionText');
  const editOptionA = document.getElementById('editOptionA');
  const editOptionB = document.getElementById('editOptionB');
  const editOptionC = document.getElementById('editOptionC');
  const editOptionD = document.getElementById('editOptionD');
  const editOptionE = document.getElementById('editOptionE');
  const editSolutionText = document.getElementById('editSolutionText');

  // Silme Modalı Öğeleri
  const manageDeleteModal = document.getElementById('manageDeleteModal');
  const btnCloseManageDeleteModal = document.getElementById('btnCloseManageDeleteModal');
  const btnCancelManageDeleteModal = document.getElementById('btnCancelManageDeleteModal');
  const btnConfirmDeleteQuestion = document.getElementById('btnConfirmDeleteQuestion');
  const deleteQuestionId = document.getElementById('deleteQuestionId');
  const deleteModalBadges = document.getElementById('deleteModalBadges');
  const deleteModalTextPreview = document.getElementById('deleteModalTextPreview');

  let manageSearchTimeout = null;

  async function loadManageFilterOptions() {
    if (!manageFilterExam) return;
    const examType = manageFilterExam.value;

    if (manageFilterYear) manageFilterYear.innerHTML = '<option value="">Tüm Yıllar</option>';
    if (manageFilterSubject) manageFilterSubject.innerHTML = '<option value="">Tüm Dersler</option>';
    if (manageFilterTopic) {
      manageFilterTopic.innerHTML = '<option value="">Tüm Konular</option>';
      manageFilterTopic.disabled = true;
    }

    if (!examType) return;

    try {
      const res = await window.electronAPI.db.getFilterOptions({ examType });
      if (res && res.success && res.data) {
        const { years = [], subjects = [] } = res.data;
        if (manageFilterYear) {
          years.forEach((yr) => {
            const opt = document.createElement('option');
            opt.value = yr;
            opt.textContent = yr;
            manageFilterYear.appendChild(opt);
          });
        }
        if (manageFilterSubject) {
          subjects.forEach((subj) => {
            const opt = document.createElement('option');
            opt.value = subj.id;
            opt.textContent = subj.name;
            manageFilterSubject.appendChild(opt);
          });
        }
      }
    } catch (err) {
      console.error('Yönetim filtreleri yüklenirken hata:', err);
    }
  }

  async function loadManageTopics() {
    if (!manageFilterSubject || !manageFilterTopic) return;
    const subjectId = manageFilterSubject.value;
    manageFilterTopic.innerHTML = '<option value="">Tüm Konular</option>';

    if (!subjectId) {
      manageFilterTopic.disabled = true;
      return;
    }

    try {
      const res = await window.electronAPI.db.getTopics(subjectId);
      const topics = (res && res.success && res.data) ? res.data : (Array.isArray(res) ? res : []);
      if (topics && topics.length > 0) {
        manageFilterTopic.disabled = false;
        topics.forEach((t) => {
          const opt = document.createElement('option');
          opt.value = t.id;
          opt.textContent = t.name;
          manageFilterTopic.appendChild(opt);
        });
      } else {
        manageFilterTopic.disabled = true;
      }
    } catch (err) {
      console.error('Konular yüklenirken hata:', err);
    }
  }

  async function loadManageQuestions() {
    if (!manageQuestionsList) return;

    manageQuestionsList.innerHTML = '<div style="color: var(--text-muted); font-size: 13px; padding: 20px 0;">Sorular yükleniyor...</div>';
    if (manageEmptyState) manageEmptyState.style.display = 'none';

    const filters = {
      limit: 100,
      offset: 0,
    };

    if (manageFilterExam && manageFilterExam.value) filters.examType = manageFilterExam.value;
    if (manageFilterYear && manageFilterYear.value) filters.year = manageFilterYear.value;
    if (manageFilterSubject && manageFilterSubject.value) filters.subjectId = manageFilterSubject.value;
    if (manageFilterTopic && manageFilterTopic.value) filters.topicId = manageFilterTopic.value;
    if (manageSearchInput && manageSearchInput.value.trim()) filters.keyword = manageSearchInput.value.trim();

    try {
      const res = await window.electronAPI.db.getQuestions(filters);
      const questions = (res && res.success && res.data) ? res.data : (Array.isArray(res) ? res : []);

      if (manageTotalCountBadge) {
        manageTotalCountBadge.textContent = `${questions.length} Soru`;
      }

      manageQuestionsList.innerHTML = '';

      if (!questions || questions.length === 0) {
        if (manageEmptyState) {
          manageEmptyState.style.display = 'flex';
          const activeCriteria = [];
          if (filters.examType) activeCriteria.push(`Sınav: ${filters.examType}`);
          if (filters.year) activeCriteria.push(`Yıl: ${filters.year}`);
          if (filters.keyword) activeCriteria.push(`Arama: "${filters.keyword}"`);
          if (activeCriteria.length > 0) {
            manageEmptySubtitle.textContent = `Seçilen kriterlerle (${activeCriteria.join(', ')}) eşleşen kayıtlı soru bulunamadı. Filtreleri temizleyerek tekrar deneyebilirsiniz.`;
          } else {
            manageEmptySubtitle.textContent = 'Veritabanında henüz kayıtlı soru bulunmuyor. "Soru Aktar" ekranından yeni sorular ekleyebilirsiniz.';
          }
        }
        return;
      }

      if (manageEmptyState) manageEmptyState.style.display = 'none';

      questions.forEach((q) => {
        const card = document.createElement('div');
        card.className = 'item-card';

        // Header
        const header = document.createElement('div');
        header.className = 'item-card-header';

        const badges = document.createElement('div');
        badges.className = 'item-card-badges';

        const examBadge = document.createElement('span');
        examBadge.className = 'meta-badge';
        examBadge.textContent = q.exam_session ? `${q.exam_type} (${q.exam_session})` : q.exam_type;
        badges.appendChild(examBadge);

        if (q.exam_year) {
          const yearBadge = document.createElement('span');
          yearBadge.className = 'meta-badge';
          yearBadge.textContent = q.exam_year;
          badges.appendChild(yearBadge);
        }

        const subjectBadge = document.createElement('span');
        subjectBadge.className = 'meta-badge';
        subjectBadge.textContent = q.subject_name || 'Genel';
        badges.appendChild(subjectBadge);

        if (q.topic_name) {
          const topicBadge = document.createElement('span');
          topicBadge.className = 'meta-badge-subtle';
          topicBadge.textContent = q.subtopic_name ? `${q.topic_name} • ${q.subtopic_name}` : q.topic_name;
          badges.appendChild(topicBadge);
        }

        if (q.source_pdf || q.question_number) {
          const srcBadge = document.createElement('span');
          srcBadge.className = 'meta-badge-subtle';
          const p = [];
          if (q.source_pdf) p.push(`📄 ${q.source_pdf.split(/[/\\]/).pop()}`);
          if (q.page_number) p.push(`S.${q.page_number}`);
          if (q.question_number) p.push(`No.${q.question_number}`);
          srcBadge.textContent = p.join(' • ');
          if (q.source_pdf) srcBadge.title = q.source_pdf;
          badges.appendChild(srcBadge);
        }

        const ansBadge = document.createElement('span');
        ansBadge.className = 'meta-badge';
        ansBadge.style.background = 'rgba(16, 185, 129, 0.15)';
        ansBadge.style.color = '#34d399';
        ansBadge.style.borderColor = 'rgba(16, 185, 129, 0.3)';
        ansBadge.textContent = `Doğru: ${q.correct_answer}`;
        badges.appendChild(ansBadge);

        if (q.image_path) {
          const imgBadge = document.createElement('span');
          imgBadge.className = 'meta-badge-subtle';
          imgBadge.style.cssText = 'background: rgba(56, 189, 248, 0.15); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.3);';
          imgBadge.textContent = '🖼️ Görsel Mevcut';
          badges.appendChild(imgBadge);
        }

        const dateEl = document.createElement('div');
        dateEl.className = 'item-card-date';
        dateEl.textContent = `ID: #${q.id} • ${q.created_at ? q.created_at.slice(0, 10) : ''}`;

        header.appendChild(badges);
        header.appendChild(dateEl);

        // Body: Question Text
        const body = document.createElement('div');
        body.className = 'item-card-body';
        body.textContent = q.question_text;

        // Options Box Preview
        const optBox = document.createElement('div');
        optBox.style.cssText = 'display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; color: var(--text-secondary); background: rgba(0,0,0,0.2); padding: 8px 12px; border-radius: 6px;';

        let imgContainer = null;
        if (q.image_path) {
          imgContainer = document.createElement('div');
          imgContainer.style.cssText = 'margin: 6px 0 10px 0; display: flex; align-items: center; gap: 8px;';
          const thumb = document.createElement('img');
          thumb.className = 'figure-thumbnail';
          thumb.style.cursor = 'pointer';
          thumb.title = 'Görseli incelemek veya düzenlemek için tıklayın';
          thumb.addEventListener('click', () => openManageEditModal(q));
          if (typeof loadQuestionImage === 'function') {
            loadQuestionImage(q.image_path, thumb, imgContainer);
          }
        }

        const opts = q.options || {};
        ['A', 'B', 'C', 'D', 'E'].forEach((key) => {
          if (opts[key]) {
            const row = document.createElement('div');
            row.style.cssText = 'display: flex; gap: 8px; align-items: flex-start;';
            const isCorrect = (key === q.correct_answer);
            row.innerHTML = `
              <strong style="color: ${isCorrect ? '#34d399' : 'var(--text-muted)'}; min-width: 18px;">${key})</strong>
              <span style="color: ${isCorrect ? '#e2e8f0' : 'var(--text-secondary)'}; font-weight: ${isCorrect ? '500' : 'normal'};">${opts[key]}</span>
            `;
            optBox.appendChild(row);
          }
        });

        // Solution Box if exists
        if (q.solution_text && q.solution_text.trim().length > 0) {
          const solBox = document.createElement('div');
          solBox.style.cssText = 'font-size: 12px; color: var(--text-muted); background: rgba(255,255,255,0.02); padding: 6px 10px; border-radius: 4px; border-left: 2px solid #3b82f6;';
          solBox.innerHTML = `<strong>Açıklama:</strong> ${q.solution_text}`;
          card.appendChild(solBox);
        }

        // Footer with actions
        const footer = document.createElement('div');
        footer.className = 'item-card-footer';

        const statsInfo = document.createElement('div');
        statsInfo.style.cssText = 'margin-right: auto; font-size: 12px; color: var(--text-muted); display: flex; gap: 12px; align-items: center;';
        statsInfo.innerHTML = `
          <span>Çözüm: <strong>${q.total_attempts || 0}</strong></span>
          <span>Doğru: <strong style="color: #34d399;">${q.correct_attempts || 0}</strong></span>
          ${q.is_favorite ? '<span style="color: #fbbf24;">★ Favori</span>' : ''}
        `;

        const btnEdit = document.createElement('button');
        btnEdit.className = 'btn btn-outline';
        btnEdit.style.cssText = 'padding: 6px 12px; font-size: 12.5px;';
        btnEdit.innerHTML = `
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
          </svg>
          <span>Düzenle</span>
        `;
        btnEdit.addEventListener('click', () => openManageEditModal(q));

        const btnDelete = document.createElement('button');
        btnDelete.className = 'btn btn-outline-danger';
        btnDelete.style.cssText = 'padding: 6px 12px; font-size: 12.5px;';
        btnDelete.innerHTML = `
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="3 6 5 6 21 6"></polyline>
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
          </svg>
          <span>Sil</span>
        `;
        btnDelete.addEventListener('click', () => openManageDeleteModal(q));

        footer.appendChild(statsInfo);
        footer.appendChild(btnEdit);
        footer.appendChild(btnDelete);

        card.appendChild(header);
        card.appendChild(body);
        if (imgContainer) card.appendChild(imgContainer);
        card.appendChild(optBox);
        card.appendChild(footer);

        manageQuestionsList.appendChild(card);
      });
    } catch (err) {
      console.error('Sorular yüklenirken hata:', err);
      manageQuestionsList.innerHTML = `<div class="form-status form-status-error">Sorular yüklenirken hata oluştu: ${err.message}</div>`;
    }
  }

  // Düzenleme Modalı Fonksiyonları
  async function populateEditSubjects(examType, selectedSubjectId = null) {
    if (!editSubject) return;
    editSubject.innerHTML = '<option value="">Ders Seçiniz...</option>';
    try {
      const res = await window.electronAPI.db.getSubjects(examType ? { examType } : {});
      const subjects = (res && res.success && res.data) ? res.data : (Array.isArray(res) ? res : []);
      subjects.forEach((s) => {
        const opt = document.createElement('option');
        opt.value = s.id;
        opt.textContent = `${s.name} (${s.exam_type})`;
        if (selectedSubjectId && String(s.id) === String(selectedSubjectId)) {
          opt.selected = true;
        }
        editSubject.appendChild(opt);
      });
    } catch (e) {
      console.error('Düzenleme dersleri yüklenirken hata:', e);
    }
  }

  async function populateEditTopics(subjectId, selectedTopicId = null) {
    if (!editTopic) return;
    editTopic.innerHTML = '<option value="">Konu Seçiniz...</option>';
    if (!subjectId) return;

    try {
      const res = await window.electronAPI.db.getTopics(subjectId, { parentOnly: true });
      const topics = (res && res.success && res.data) ? res.data : (Array.isArray(res) ? res : []);
      topics.forEach((t) => {
        const opt = document.createElement('option');
        opt.value = t.id;
        opt.textContent = t.name;
        if (selectedTopicId && String(t.id) === String(selectedTopicId)) {
          opt.selected = true;
        }
        editTopic.appendChild(opt);
      });
    } catch (e) {
      console.error('Düzenleme konuları yüklenirken hata:', e);
    }
  }

  async function populateEditSubtopics(topicId, selectedSubtopicId = null) {
    if (!editSubtopic) return;
    editSubtopic.innerHTML = '<option value="">Alt Konu Seçiniz...</option>';
    if (!topicId) return;

    try {
      const res = await window.electronAPI.db.getSubtopics(topicId);
      const subtopics = (res && res.success && res.data) ? res.data : (Array.isArray(res) ? res : []);
      subtopics.forEach((st) => {
        const opt = document.createElement('option');
        opt.value = st.id;
        opt.textContent = st.name;
        if (selectedSubtopicId && String(st.id) === String(selectedSubtopicId)) {
          opt.selected = true;
        }
        editSubtopic.appendChild(opt);
      });
    } catch (e) {
      console.error('Düzenleme alt konuları yüklenirken hata:', e);
    }
  }

  async function openManageEditModal(q) {
    if (!manageEditModal) return;
    manageEditModalTitle.textContent = `Soruyu Düzenle (ID: #${q.id})`;
    editQuestionId.value = q.id;
    editExamType.value = q.exam_type || 'KPSS';
    editExamYear.value = q.exam_year || '';
    editDifficulty.value = q.difficulty_level || 3;
    editSourcePdf.value = q.source_pdf || '';
    editPageNumber.value = q.page_number || '';
    editQuestionNumber.value = q.question_number || '';
    editQuestionText.value = q.question_text || '';
    editSolutionText.value = q.solution_text || '';

    const opts = q.options || {};
    editOptionA.value = opts.A || '';
    editOptionB.value = opts.B || '';
    editOptionC.value = opts.C || '';
    editOptionD.value = opts.D || '';
    editOptionE.value = opts.E || '';

    const radios = document.getElementsByName('editCorrectChoice');
    radios.forEach((r) => {
      r.checked = (r.value === q.correct_answer);
    });

    if (editModalStatus) editModalStatus.style.display = 'none';

    if (editImagePath) editImagePath.value = q.image_path || '';
    if (editFigurePreviewBox && editFigureEmptyNotice) {
      if (q.image_path) {
        editFigurePreviewBox.style.display = 'flex';
        editFigureEmptyNotice.style.display = 'none';
        if (editFigureName) editFigureName.textContent = q.image_path;
        if (typeof loadQuestionImage === 'function') {
          loadQuestionImage(q.image_path, editFigureImg, editFigurePreviewBox);
        }
      } else {
        editFigurePreviewBox.style.display = 'none';
        editFigureEmptyNotice.style.display = 'flex';
        if (editFigureImg) editFigureImg.src = '';
      }
    }

    await populateEditSubjects(q.exam_type, q.subject_id);
    await populateEditTopics(q.subject_id, q.topic_id);
    await populateEditSubtopics(q.topic_id, q.subtopic_id);

    manageEditModal.style.display = 'flex';
  }

  function closeManageEditModal() {
    if (manageEditModal) manageEditModal.style.display = 'none';
  }

  async function saveManageEditQuestion() {
    const qId = Number(editQuestionId.value);
    if (!qId) return;

    const examType = editExamType.value;
    const subjectId = Number(editSubject.value);
    const topicId = editTopic.value ? Number(editTopic.value) : null;
    const subtopicId = editSubtopic.value ? Number(editSubtopic.value) : null;
    const questionText = editQuestionText.value.trim();
    const solutionText = editSolutionText.value.trim();
    const sourcePdf = editSourcePdf.value.trim();
    const pageNumber = editPageNumber.value ? Number(editPageNumber.value) : null;
    const questionNumber = editQuestionNumber.value ? Number(editQuestionNumber.value) : null;
    const difficultyLevel = Number(editDifficulty.value) || 3;

    let correctAnswer = null;
    const radios = document.getElementsByName('editCorrectChoice');
    radios.forEach((r) => {
      if (r.checked) correctAnswer = r.value;
    });

    const options = {
      A: editOptionA.value.trim(),
      B: editOptionB.value.trim(),
      C: editOptionC.value.trim(),
      D: editOptionD.value.trim(),
      E: editOptionE.value.trim(),
    };

    if (!subjectId) {
      alert('Lütfen geçerli bir ders seçiniz.');
      return;
    }
    if (!questionText || questionText.length < 5) {
      alert('Soru metni en az 5 karakter olmalıdır.');
      return;
    }
    if (!options.A || !options.B || !options.C || !options.D) {
      alert('A, B, C ve D seçenekleri zorunludur ve boş bırakılamaz.');
      return;
    }
    if (!correctAnswer) {
      alert('Lütfen sorunun doğru cevabını (A-E) radyo butonundan işaretleyiniz.');
      return;
    }
    if (!options[correctAnswer]) {
      alert(`Doğru cevap olarak seçilen (${correctAnswer}) seçeneğinin metni boş olamaz.`);
      return;
    }

    btnSaveEditQuestion.disabled = true;
    btnSaveEditQuestion.textContent = 'Kaydediliyor...';

    try {
      const payload = {
        questionId: qId,
        data: {
          examType,
          subjectId,
          topicId,
          subtopicId,
          questionText,
          options,
          correctAnswer,
          solutionText,
          sourcePdf,
          pageNumber,
          questionNumber,
          difficultyLevel,
          imagePath: editImagePath ? (editImagePath.value || null) : null,
        },
      };

      const res = await window.electronAPI.db.updateQuestion(payload);
      if (!res || !res.success) {
        throw new Error(res ? res.error : 'Soru güncellenirken bilinmeyen hata oluştu.');
      }

      closeManageEditModal();
      await loadManageQuestions();
      alert('Soru başarıyla güncellendi.');
    } catch (err) {
      if (editModalStatus) {
        editModalStatus.textContent = `Hata: ${err.message}`;
        editModalStatus.className = 'form-status form-status-error';
        editModalStatus.style.display = 'block';
      } else {
        alert('Güncelleme hatası: ' + err.message);
      }
    } finally {
      btnSaveEditQuestion.disabled = false;
      btnSaveEditQuestion.textContent = 'Değişiklikleri Kaydet';
    }
  }

  // Silme Modalı Fonksiyonları
  function openManageDeleteModal(q) {
    if (!manageDeleteModal) return;
    deleteQuestionId.value = q.id;

    if (deleteModalBadges) {
      deleteModalBadges.innerHTML = `
        <span class="meta-badge">${q.exam_type || 'KPSS'}</span>
        ${q.exam_year ? `<span class="meta-badge">${q.exam_year}</span>` : ''}
        <span class="meta-badge">${q.subject_name || 'Genel'}</span>
        ${q.source_pdf ? `<span class="meta-badge-subtle">📄 ${q.source_pdf.split(/[/\\]/).pop()}</span>` : ''}
        ${q.question_number ? `<span class="meta-badge-subtle">Soru ${q.question_number}</span>` : ''}
      `;
    }

    if (deleteModalTextPreview) {
      deleteModalTextPreview.textContent = q.question_text || '';
    }

    manageDeleteModal.style.display = 'flex';
  }

  function closeManageDeleteModal() {
    if (manageDeleteModal) manageDeleteModal.style.display = 'none';
  }

  async function confirmDeleteQuestion() {
    const qId = Number(deleteQuestionId.value);
    if (!qId) return;

    btnConfirmDeleteQuestion.disabled = true;
    btnConfirmDeleteQuestion.textContent = 'Siliniyor...';

    try {
      const res = await window.electronAPI.db.deleteQuestion({ questionId: qId });
      if (!res || !res.success) {
        throw new Error(res ? res.error : 'Soru silinirken hata oluştu.');
      }

      closeManageDeleteModal();
      await loadManageQuestions();
      if (typeof loadStatistics === 'function') loadStatistics();
      alert(`Soru (ID: #${qId}) ve bağlı kayıtları başarıyla silindi.`);
    } catch (err) {
      alert('Silme işlemi başarısız: ' + err.message);
    } finally {
      btnConfirmDeleteQuestion.disabled = false;
      btnConfirmDeleteQuestion.textContent = 'Evet, Bu Soruyu Sil';
    }
  }

  // Olay Dinleyicileri (Soru Yönetimi)
  if (btnRefreshManageList) {
    btnRefreshManageList.addEventListener('click', () => loadManageQuestions());
  }

  if (manageSearchInput) {
    manageSearchInput.addEventListener('input', () => {
      clearTimeout(manageSearchTimeout);
      manageSearchTimeout = setTimeout(() => {
        loadManageQuestions();
      }, 250);
    });
  }

  if (manageFilterExam) {
    manageFilterExam.addEventListener('change', async () => {
      await loadManageFilterOptions();
      await loadManageQuestions();
    });
  }

  if (manageFilterYear) {
    manageFilterYear.addEventListener('change', () => loadManageQuestions());
  }

  if (manageFilterSubject) {
    manageFilterSubject.addEventListener('change', async () => {
      await loadManageTopics();
      await loadManageQuestions();
    });
  }

  if (manageFilterTopic) {
    manageFilterTopic.addEventListener('change', () => loadManageQuestions());
  }

  if (btnResetManageFilters) {
    btnResetManageFilters.addEventListener('click', async () => {
      if (manageSearchInput) manageSearchInput.value = '';
      if (manageFilterExam) manageFilterExam.value = '';
      await loadManageFilterOptions();
      await loadManageQuestions();
    });
  }

  if (btnCloseManageEditModal) btnCloseManageEditModal.addEventListener('click', closeManageEditModal);
  if (btnCancelManageEditModal) btnCancelManageEditModal.addEventListener('click', closeManageEditModal);
  if (btnSaveEditQuestion) btnSaveEditQuestion.addEventListener('click', saveManageEditQuestion);

  if (editExamType) {
    editExamType.addEventListener('change', () => {
      populateEditSubjects(editExamType.value);
    });
  }

  if (editSubject) {
    editSubject.addEventListener('change', () => {
      populateEditTopics(editSubject.value);
    });
  }

  if (editTopic) {
    editTopic.addEventListener('change', () => {
      populateEditSubtopics(editTopic.value);
    });
  }

  if (btnCloseManageDeleteModal) btnCloseManageDeleteModal.addEventListener('click', closeManageDeleteModal);
  if (btnCancelManageDeleteModal) btnCancelManageDeleteModal.addEventListener('click', closeManageDeleteModal);
  if (btnConfirmDeleteQuestion) btnConfirmDeleteQuestion.addEventListener('click', confirmDeleteQuestion);

  // --------------------------------------------------------------------------
  // Phase 14 — Güvenli Yedekleme ve Geri Yükleme Yönetimi
  // --------------------------------------------------------------------------
  const btnCreateBackup = document.getElementById('btnCreateBackup');
  const btnRefreshBackupsList = document.getElementById('btnRefreshBackupsList');
  const lastBackupDateText = document.getElementById('lastBackupDateText');
  const backupActionStatus = document.getElementById('backupActionStatus');
  const backupsListContainer = document.getElementById('backupsListContainer');

  const restoreConfirmModal = document.getElementById('restoreConfirmModal');
  const btnCloseRestoreModal = document.getElementById('btnCloseRestoreModal');
  const btnCancelRestoreModal = document.getElementById('btnCancelRestoreModal');
  const btnConfirmRestoreBackup = document.getElementById('btnConfirmRestoreBackup');
  const restoreBackupId = document.getElementById('restoreBackupId');
  const restoreModalBackupName = document.getElementById('restoreModalBackupName');
  const restoreModalBackupMeta = document.getElementById('restoreModalBackupMeta');
  const restoreModalStatus = document.getElementById('restoreModalStatus');

  let activeBackupsCache = [];

  function showBackupStatus(msg, type = 'info', autoHideMs = 6000) {
    if (!backupActionStatus) return;
    backupActionStatus.className = `form-status ${type}`;
    backupActionStatus.textContent = msg;
    backupActionStatus.style.display = 'block';
    if (autoHideMs > 0) {
      setTimeout(() => {
        if (backupActionStatus.textContent === msg) {
          backupActionStatus.style.display = 'none';
        }
      }, autoHideMs);
    }
  }

  async function loadBackupsList() {
    if (!backupsListContainer) return;
    if (!window.electronAPI || !window.electronAPI.backup) return;

    try {
      const res = await window.electronAPI.backup.list();
      if (!res || !res.success) {
        throw new Error(res ? res.error : 'Yedek listesi alınamadı.');
      }

      const backups = res.data || [];
      activeBackupsCache = backups;

      const validBackups = backups.filter(b => b.isValid);
      if (validBackups.length > 0) {
        const latest = validBackups[0];
        const dateStr = latest.createdAt ? new Date(latest.createdAt).toLocaleString('tr-TR') : latest.id;
        if (lastBackupDateText) {
          lastBackupDateText.textContent = dateStr;
          lastBackupDateText.className = 'setting-val badge-success';
        }
      } else {
        if (lastBackupDateText) {
          lastBackupDateText.textContent = 'Henüz yedek alınmadı';
          lastBackupDateText.className = 'setting-val badge-neutral';
        }
      }

      backupsListContainer.innerHTML = '';

      if (backups.length === 0) {
        backupsListContainer.innerHTML = `
          <div style="font-size: 13px; color: var(--text-muted); padding: 12px; text-align: center; background: rgba(0,0,0,0.15); border-radius: var(--radius-sm);">
            Henüz kaydedilmiş sistem yedeği bulunmuyor. "Şimdi Yedek Al" butonuna basarak anlık tam yedek oluşturabilirsiniz.
          </div>
        `;
        return;
      }

      backups.forEach((b) => {
        const itemEl = document.createElement('div');
        itemEl.className = 'backup-list-item';
        itemEl.style.cssText = 'display: flex; align-items: center; justify-content: space-between; padding: 12px; background: rgba(0,0,0,0.2); border: 1px solid var(--border-color); border-radius: var(--radius-sm); gap: 12px; flex-wrap: wrap;';

        const isSnapshot = b.isSnapshot || (b.id && b.id.startsWith('pre_restore_'));
        const dateStr = b.createdAt ? new Date(b.createdAt).toLocaleString('tr-TR') : b.id;
        const totalSizeStr = formatBytes(b.totalSizeBytes || 0);

        const typeBadge = isSnapshot
          ? '<span class="meta-badge-subtle" style="background: rgba(245, 158, 11, 0.2); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.4);">Geri Yükleme Öncesi Emniyet Kopyası</span>'
          : '<span class="meta-badge-subtle" style="background: rgba(59, 130, 246, 0.15); color: #60a5fa; border: 1px solid rgba(59, 130, 246, 0.3);">Tam Yedek</span>';

        const integrityBadge = b.isValid
          ? '<span style="color: #34d399; font-size: 11px; display: inline-flex; align-items: center; gap: 4px;">✓ Bütünlük Doğrulandı (SQLite OK)</span>'
          : `<span style="color: #f87171; font-size: 11px;">✗ Bütünlük Hatası: ${b.error || 'Doğrulanamadı'}</span>`;

        const detailsText = b.items
          ? `${b.items.questionsCount || 0} Soru • ${b.items.pdfCount || 0} PDF Kitapçık • ${b.items.imageCount || 0} Görsel`
          : 'Standart Veritabanı Yedeği';

        itemEl.innerHTML = `
          <div style="flex: 1; min-width: 240px;">
            <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 4px;">
              <strong style="font-size: 13.5px; color: var(--text-primary);">${b.id}</strong>
              ${typeBadge}
            </div>
            <div style="font-size: 12px; color: var(--text-secondary); margin-bottom: 4px;">
              Tarih: <strong>${dateStr}</strong> • Toplam Boyut: <strong>${totalSizeStr}</strong> • (${detailsText})
            </div>
            <div>${integrityBadge}</div>
          </div>
          <div>
            <button class="btn btn-outline btn-restore-backup" data-id="${b.id}" style="font-size: 12px; padding: 6px 14px;" ${!b.isValid ? 'disabled title="Bozuk yedek geri yüklenemez"' : ''}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right: 4px;">
                <polyline points="1 4 1 10 7 10"></polyline>
                <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path>
              </svg>
              <span>Geri Yükle</span>
            </button>
          </div>
        `;

        backupsListContainer.appendChild(itemEl);
      });

      backupsListContainer.querySelectorAll('.btn-restore-backup').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-id');
          const backupObj = activeBackupsCache.find(x => x.id === id);
          if (backupObj) {
            openRestoreConfirmModal(backupObj);
          }
        });
      });

    } catch (err) {
      console.error('Yedek listesi yükleme hatası:', err);
      if (backupsListContainer) {
        backupsListContainer.innerHTML = `
          <div style="color: #f87171; font-size: 12.5px; padding: 8px;">
            Yedekler listelenirken hata oluştu: ${err.message}
          </div>
        `;
      }
    }
  }

  async function handleCreateBackup() {
    if (!window.electronAPI || !window.electronAPI.backup) return;

    if (btnCreateBackup) {
      btnCreateBackup.disabled = true;
      btnCreateBackup.textContent = 'Yedekleniyor...';
    }
    showBackupStatus('Yedek alınıyor... SQLite WAL güvenli anlık kopyası ve arşiv dosyaları kopyalanıyor.', 'info', 0);

    try {
      const res = await window.electronAPI.backup.create();
      if (!res || !res.success) {
        throw new Error(res ? res.error : 'Yedek alma işlemi tamamlanamadı.');
      }

      showBackupStatus(`Yedekleme başarıyla tamamlandı: ${res.data.backupId} (${formatBytes(res.data.manifest.totalSizeBytes)})`, 'success', 8000);
      await loadBackupsList();
      if (typeof loadStorageSettings === 'function') {
        loadStorageSettings({ forceRefresh: true });
      }
    } catch (err) {
      console.error('Yedekleme hatası:', err);
      showBackupStatus(`Yedekleme başarısız oldu: ${err.message}`, 'error', 10000);
    } finally {
      if (btnCreateBackup) {
        btnCreateBackup.disabled = false;
        btnCreateBackup.innerHTML = `
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
            <polyline points="17 21 17 13 7 13 7 21"></polyline>
            <polyline points="7 3 7 8 15 8"></polyline>
          </svg>
          <span>Şimdi Yedek Al</span>
        `;
      }
    }
  }

  function openRestoreConfirmModal(b) {
    if (!restoreConfirmModal) return;
    restoreBackupId.value = b.id;
    if (restoreModalBackupName) restoreModalBackupName.textContent = b.id;
    if (restoreModalBackupMeta) {
      const isSnapshot = b.isSnapshot || (b.id && b.id.startsWith('pre_restore_'));
      const typeLabel = isSnapshot ? 'Emniyet Kopyası' : 'Tam Sistem Yedeği';
      const itemsLabel = b.items ? `${b.items.questionsCount || 0} Soru • ${b.items.pdfCount || 0} PDF` : '';
      restoreModalBackupMeta.textContent = `${typeLabel} • Toplam: ${formatBytes(b.totalSizeBytes || 0)} • ${itemsLabel}`;
    }
    if (restoreModalStatus) {
      restoreModalStatus.style.display = 'none';
      restoreModalStatus.textContent = '';
    }
    restoreConfirmModal.style.display = 'flex';
  }

  function closeRestoreConfirmModal() {
    if (restoreConfirmModal) restoreConfirmModal.style.display = 'none';
  }

  async function handleConfirmRestore() {
    const backupId = restoreBackupId.value;
    if (!backupId) return;

    if (btnConfirmRestoreBackup) {
      btnConfirmRestoreBackup.disabled = true;
      btnConfirmRestoreBackup.textContent = 'Geri Yükleniyor...';
    }

    if (restoreModalStatus) {
      restoreModalStatus.className = 'form-status info';
      restoreModalStatus.textContent = 'Yedek doğrulanıyor, güvenlik kopyası alınıyor ve veritabanı geri yükleniyor...';
      restoreModalStatus.style.display = 'block';
    }

    try {
      const res = await window.electronAPI.backup.restore({ backupId });
      if (!res || !res.success) {
        throw new Error(res ? res.error : 'Geri yükleme başarısız oldu.');
      }

      closeRestoreConfirmModal();
      alert(`Yedek (${backupId}) başarıyla geri yüklendi!\nÖnceki durum otomatik olarak emniyet kopyasına (${res.data.safetyBackupId || 'pre_restore'}) kaydedildi.`);

      if (typeof loadStatistics === 'function') loadStatistics();
      if (typeof loadArchiveList === 'function') loadArchiveList();
      if (typeof loadExtractorPdfList === 'function') loadExtractorPdfList();
      if (typeof loadFilterOptions === 'function') loadFilterOptions();
      if (typeof loadManageFilterOptions === 'function') loadManageFilterOptions();
      if (typeof loadManageQuestions === 'function') loadManageQuestions();
      if (typeof loadStorageSettings === 'function') loadStorageSettings({ forceRefresh: true });
      await loadBackupsList();
    } catch (err) {
      console.error('Geri yükleme hatası:', err);
      if (restoreModalStatus) {
        restoreModalStatus.className = 'form-status error';
        restoreModalStatus.textContent = `Geri yükleme başarısız: ${err.message}`;
        restoreModalStatus.style.display = 'block';
      }
    } finally {
      if (btnConfirmRestoreBackup) {
        btnConfirmRestoreBackup.disabled = false;
        btnConfirmRestoreBackup.textContent = 'Geri Yüklemeyi Onayla';
      }
    }
  }

  if (btnCreateBackup) btnCreateBackup.addEventListener('click', handleCreateBackup);
  if (btnRefreshBackupsList) btnRefreshBackupsList.addEventListener('click', loadBackupsList);
  if (btnCloseRestoreModal) btnCloseRestoreModal.addEventListener('click', closeRestoreConfirmModal);
  if (btnCancelRestoreModal) btnCancelRestoreModal.addEventListener('click', closeRestoreConfirmModal);
  if (btnConfirmRestoreBackup) btnConfirmRestoreBackup.addEventListener('click', handleConfirmRestore);

  // --------------------------------------------------------------------------
  // Phase 15 — PDF Görsel Kırpma Aracı (Crop Tool) ve Soru Görselleri
  // --------------------------------------------------------------------------
  const btnToggleCropMode = document.getElementById('btnToggleCropMode');
  const cropFloatingBar = document.getElementById('cropFloatingBar');
  const btnClearCropSelection = document.getElementById('btnClearCropSelection');
  const btnPreviewCropped = document.getElementById('btnPreviewCropped');
  const btnCancelCropMode = document.getElementById('btnCancelCropMode');
  const cropSelectionBox = document.getElementById('cropSelectionBox');

  const cropPreviewModal = document.getElementById('cropPreviewModal');
  const cropPreviewImg = document.getElementById('cropPreviewImg');
  const cropPreviewDimensions = document.getElementById('cropPreviewDimensions');
  const radioTargetManualForm = document.getElementById('radioTargetManualForm');
  const radioTargetExistingQuestion = document.getElementById('radioTargetExistingQuestion');
  const cropTargetQuestionSelect = document.getElementById('cropTargetQuestionSelect');
  const cropPreviewStatus = document.getElementById('cropPreviewStatus');
  const btnConfirmSaveCrop = document.getElementById('btnConfirmSaveCrop');
  const btnRecrop = document.getElementById('btnRecrop');
  const btnCancelCropPreview = document.getElementById('btnCancelCropPreview');
  const btnCloseCropPreviewModal = document.getElementById('btnCloseCropPreviewModal');

  // Görsel Önizleme / Bağlantı Alanları
  const questionFigureContainer = document.getElementById('questionFigureContainer');
  const questionFigureImg = document.getElementById('questionFigureImg');
  const modalQuestionFigureContainer = document.getElementById('modalQuestionFigureContainer');
  const modalQuestionFigureImg = document.getElementById('modalQuestionFigureImg');

  const extractFigureGroup = document.getElementById('extractFigureGroup');
  const extractFigureImg = document.getElementById('extractFigureImg');
  const extractFigureName = document.getElementById('extractFigureName');
  const btnRemoveExtractFigure = document.getElementById('btnRemoveExtractFigure');
  const extractImagePath = document.getElementById('extractImagePath');

  const editFigurePreviewBox = document.getElementById('editFigurePreviewBox');
  const editFigureImg = document.getElementById('editFigureImg');
  const editFigureName = document.getElementById('editFigureName');
  const btnRemoveEditFigure = document.getElementById('btnRemoveEditFigure');
  const btnGoCropForEditQuestion = document.getElementById('btnGoCropForEditQuestion');
  const btnAddCropForEditQuestion = document.getElementById('btnAddCropForEditQuestion');
  const editFigureEmptyNotice = document.getElementById('editFigureEmptyNotice');
  const editImagePath = document.getElementById('editImagePath');

  const imageCache = new Map();
  let isCropMode = false;
  let isCroppingDrag = false;
  let cropStartClientX = 0;
  let cropStartClientY = 0;
  let currentCropRect = null;
  let currentCroppedDataUrl = null;
  let pendingCropTargetQuestionId = null;

  async function loadQuestionImage(imagePath, targetImgEl, containerEl) {
    if (!containerEl || !targetImgEl) return;
    if (!imagePath || typeof imagePath !== 'string') {
      containerEl.style.display = 'none';
      targetImgEl.src = '';
      return;
    }

    if (imageCache.has(imagePath)) {
      targetImgEl.src = imageCache.get(imagePath);
      containerEl.style.display = 'flex';
      return;
    }

    try {
      if (!window.electronAPI || !window.electronAPI.images) {
        containerEl.style.display = 'none';
        return;
      }
      const res = await window.electronAPI.images.getDataUrl({ imagePath });
      if (res && res.success && res.dataUrl) {
        imageCache.set(imagePath, res.dataUrl);
        targetImgEl.src = res.dataUrl;
        containerEl.style.display = 'flex';
      } else {
        containerEl.style.display = 'none';
        targetImgEl.src = '';
      }
    } catch (e) {
      console.warn('Görsel yüklenemedi:', e.message);
      containerEl.style.display = 'none';
      targetImgEl.src = '';
    }
  }

  function setCropMode(active) {
    isCropMode = active;
    if (!pdfCanvasContainer) return;

    if (active) {
      pdfCanvasContainer.classList.add('crop-active');
      if (btnToggleCropMode) btnToggleCropMode.classList.add('active-crop');
      if (cropFloatingBar) cropFloatingBar.style.display = 'flex';
      clearCropSelection();
    } else {
      pdfCanvasContainer.classList.remove('crop-active');
      if (btnToggleCropMode) btnToggleCropMode.classList.remove('active-crop');
      if (cropFloatingBar) cropFloatingBar.style.display = 'none';
      clearCropSelection();
    }
  }

  function clearCropSelection() {
    isCroppingDrag = false;
    currentCropRect = null;
    if (cropSelectionBox) {
      cropSelectionBox.style.display = 'none';
      cropSelectionBox.style.width = '0px';
      cropSelectionBox.style.height = '0px';
    }
    if (btnPreviewCropped) btnPreviewCropped.disabled = true;
  }

  if (pdfCanvasContainer) {
    pdfCanvasContainer.addEventListener('mousedown', (e) => {
      if (!isCropMode || !pdfCanvas || pdfCanvas.style.display === 'none') return;
      if (e.target.closest('#cropFloatingBar')) return;

      const rect = pdfCanvas.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const clickY = e.clientY - rect.top;

      if (clickX < 0 || clickX > rect.width || clickY < 0 || clickY > rect.height) return;

      e.preventDefault();
      isCroppingDrag = true;
      cropStartClientX = e.clientX;
      cropStartClientY = e.clientY;

      const canvasContainerRect = pdfCanvasContainer.getBoundingClientRect();
      const initLeft = e.clientX - canvasContainerRect.left + pdfCanvasContainer.scrollLeft;
      const initTop = e.clientY - canvasContainerRect.top + pdfCanvasContainer.scrollTop;

      cropSelectionBox.style.left = `${initLeft}px`;
      cropSelectionBox.style.top = `${initTop}px`;
      cropSelectionBox.style.width = '0px';
      cropSelectionBox.style.height = '0px';
      cropSelectionBox.style.display = 'block';
      if (btnPreviewCropped) btnPreviewCropped.disabled = true;
    });

    window.addEventListener('mousemove', (e) => {
      if (!isCropMode || !isCroppingDrag || !pdfCanvas) return;

      const canvasRect = pdfCanvas.getBoundingClientRect();
      const curX = Math.max(canvasRect.left, Math.min(canvasRect.right, e.clientX));
      const curY = Math.max(canvasRect.top, Math.min(canvasRect.bottom, e.clientY));

      const canvasContainerRect = pdfCanvasContainer.getBoundingClientRect();

      const boxLeft = Math.min(cropStartClientX, curX) - canvasContainerRect.left + pdfCanvasContainer.scrollLeft;
      const boxTop = Math.min(cropStartClientY, curY) - canvasContainerRect.top + pdfCanvasContainer.scrollTop;
      const boxW = Math.abs(curX - cropStartClientX);
      const boxH = Math.abs(curY - cropStartClientY);

      cropSelectionBox.style.left = `${boxLeft}px`;
      cropSelectionBox.style.top = `${boxTop}px`;
      cropSelectionBox.style.width = `${boxW}px`;
      cropSelectionBox.style.height = `${boxH}px`;

      const relLeft = Math.min(cropStartClientX, curX) - canvasRect.left;
      const relTop = Math.min(cropStartClientY, curY) - canvasRect.top;

      currentCropRect = {
        left: relLeft,
        top: relTop,
        width: boxW,
        height: boxH,
      };

      if (btnPreviewCropped) {
        btnPreviewCropped.disabled = (boxW < 15 || boxH < 15);
      }
    });

    window.addEventListener('mouseup', () => {
      if (isCroppingDrag) {
        isCroppingDrag = false;
        if (currentCropRect && (currentCropRect.width < 15 || currentCropRect.height < 15)) {
          clearCropSelection();
        }
      }
    });
  }

  async function handlePreviewCropped() {
    if (!currentCropRect || !pdfCanvas || currentCropRect.width < 15 || currentCropRect.height < 15) {
      alert('Lütfen en az 15x15 piksel boyutunda bir alan seçiniz.');
      return;
    }

    const rect = pdfCanvas.getBoundingClientRect();
    const scaleX = pdfCanvas.width / rect.width;
    const scaleY = pdfCanvas.height / rect.height;

    const srcX = Math.max(0, Math.round(currentCropRect.left * scaleX));
    const srcY = Math.max(0, Math.round(currentCropRect.top * scaleY));
    const srcW = Math.min(pdfCanvas.width - srcX, Math.round(currentCropRect.width * scaleX));
    const srcH = Math.min(pdfCanvas.height - srcY, Math.round(currentCropRect.height * scaleY));

    if (srcW <= 0 || srcH <= 0) {
      alert('Geçersiz kırpma koordinatları.');
      return;
    }

    const offCanvas = document.createElement('canvas');
    offCanvas.width = srcW;
    offCanvas.height = srcH;
    const offCtx = offCanvas.getContext('2d');
    offCtx.drawImage(pdfCanvas, srcX, srcY, srcW, srcH, 0, 0, srcW, srcH);

    currentCroppedDataUrl = offCanvas.toDataURL('image/png');

    cropPreviewImg.src = currentCroppedDataUrl;
    cropPreviewDimensions.textContent = `Çözünürlük: ${srcW} × ${srcH} piksel • Format: PNG`;

    if (cropPreviewStatus) cropPreviewStatus.style.display = 'none';

    await populateCropTargetQuestions();

    if (pendingCropTargetQuestionId) {
      radioTargetExistingQuestion.checked = true;
      cropTargetQuestionSelect.disabled = false;
      cropTargetQuestionSelect.value = String(pendingCropTargetQuestionId);
    } else {
      radioTargetManualForm.checked = true;
      cropTargetQuestionSelect.disabled = true;
    }

    cropPreviewModal.style.display = 'flex';
  }

  async function populateCropTargetQuestions() {
    if (!cropTargetQuestionSelect) return;
    cropTargetQuestionSelect.innerHTML = '<option value="">-- Hedef Soruyu Seçin --</option>';

    try {
      const res = await window.electronAPI.db.getQuestions({ limit: 100 });
      const questions = (res && res.success && res.data) ? res.data : (Array.isArray(res) ? res : []);
      questions.forEach((q) => {
        const opt = document.createElement('option');
        opt.value = q.id;
        const previewText = (q.question_text || '').substring(0, 50).replace(/\n/g, ' ');
        opt.textContent = `#${q.id} [${q.exam_type} - ${q.subject_name || ''}] ${previewText}...`;
        cropTargetQuestionSelect.appendChild(opt);
      });
    } catch (e) {
      console.warn('Hedef sorular yüklenemedi:', e);
    }
  }

  async function handleConfirmSaveCrop() {
    if (!currentCroppedDataUrl) return;

    btnConfirmSaveCrop.disabled = true;
    btnConfirmSaveCrop.textContent = 'Kaydediliyor...';
    if (cropPreviewStatus) {
      cropPreviewStatus.className = 'form-status info';
      cropPreviewStatus.textContent = 'Görsel kaydediliyor ve soruya bağlanıyor...';
      cropPreviewStatus.style.display = 'block';
    }

    try {
      const isManual = radioTargetManualForm.checked;
      const targetQId = radioTargetExistingQuestion.checked ? Number(cropTargetQuestionSelect.value) : null;

      if (!isManual && (!targetQId || targetQId <= 0)) {
        throw new Error('Lütfen görselin bağlanacağı soruyu seçiniz.');
      }

      const saveRes = await window.electronAPI.images.saveCrop({ base64Data: currentCroppedDataUrl });
      if (!saveRes || !saveRes.success || !saveRes.data) {
        throw new Error(saveRes ? saveRes.error : 'Görsel kaydedilemedi.');
      }

      const fileName = saveRes.data.fileName;
      imageCache.set(fileName, saveRes.data.dataUrl);

      if (isManual) {
        if (extractImagePath) extractImagePath.value = fileName;
        if (extractFigureImg) extractFigureImg.src = saveRes.data.dataUrl;
        if (extractFigureName) extractFigureName.textContent = fileName;
        if (extractFigureGroup) extractFigureGroup.style.display = 'block';

        if (tabBtnManualForm) tabBtnManualForm.click();

        alert('Görsel başarıyla kırpıldı ve Manuel Soru Formuna eklendi.');
      } else {
        const attachRes = await window.electronAPI.images.attachToQuestion({
          questionId: targetQId,
          imagePath: fileName,
        });
        if (!attachRes || !attachRes.success) {
          throw new Error(attachRes ? attachRes.error : 'Görsel soruya bağlanamadı.');
        }

        if (typeof loadManageQuestions === 'function') loadManageQuestions();
        if (typeof loadPracticeQuestions === 'function') loadPracticeQuestions();

        alert(`Görsel başarıyla kaydedildi ve #${targetQId} numaralı soruya bağlandı.`);
      }

      pendingCropTargetQuestionId = null;
      cropPreviewModal.style.display = 'none';
      setCropMode(false);
    } catch (err) {
      console.error('Kırpma kaydetme hatası:', err);
      if (cropPreviewStatus) {
        cropPreviewStatus.className = 'form-status error';
        cropPreviewStatus.textContent = `Hata: ${err.message}`;
        cropPreviewStatus.style.display = 'block';
      }
    } finally {
      btnConfirmSaveCrop.disabled = false;
      btnConfirmSaveCrop.textContent = 'Görseli Kaydet ve Bağla';
    }
  }

  function goToCropForQuestion(qId) {
    pendingCropTargetQuestionId = qId;
    closeManageEditModal();
    const extractorNavBtn = document.querySelector('.nav-btn[data-section="extractor"]');
    if (extractorNavBtn) extractorNavBtn.click();
    setCropMode(true);
    alert(`Lütfen sol taraftaki PDF kitapçığından #${qId} numaralı soruya ait şekli fareyle seçip "Kırp ve Önizle" butonuna basınız.`);
  }

  if (btnToggleCropMode) btnToggleCropMode.addEventListener('click', () => setCropMode(!isCropMode));
  if (btnClearCropSelection) btnClearCropSelection.addEventListener('click', clearCropSelection);
  if (btnCancelCropMode) btnCancelCropMode.addEventListener('click', () => setCropMode(false));
  if (btnPreviewCropped) btnPreviewCropped.addEventListener('click', handlePreviewCropped);
  if (btnConfirmSaveCrop) btnConfirmSaveCrop.addEventListener('click', handleConfirmSaveCrop);
  if (btnRecrop) btnRecrop.addEventListener('click', () => {
    cropPreviewModal.style.display = 'none';
    setCropMode(true);
  });
  if (btnCancelCropPreview) btnCancelCropPreview.addEventListener('click', () => {
    cropPreviewModal.style.display = 'none';
    setCropMode(false);
  });
  if (btnCloseCropPreviewModal) btnCloseCropPreviewModal.addEventListener('click', () => {
    cropPreviewModal.style.display = 'none';
    setCropMode(false);
  });

  if (radioTargetManualForm) {
    radioTargetManualForm.addEventListener('change', () => {
      if (cropTargetQuestionSelect) cropTargetQuestionSelect.disabled = true;
    });
  }
  if (radioTargetExistingQuestion) {
    radioTargetExistingQuestion.addEventListener('change', () => {
      if (cropTargetQuestionSelect) cropTargetQuestionSelect.disabled = false;
    });
  }

  if (btnRemoveExtractFigure) {
    btnRemoveExtractFigure.addEventListener('click', () => {
      if (extractImagePath) extractImagePath.value = '';
      if (extractFigureGroup) extractFigureGroup.style.display = 'none';
      if (extractFigureImg) extractFigureImg.src = '';
    });
  }

  if (btnRemoveEditFigure) {
    btnRemoveEditFigure.addEventListener('click', () => {
      if (confirm('Bu soruya bağlı görseli kaldırmak istediğinize emin misiniz?')) {
        if (editImagePath) editImagePath.value = '';
        if (editFigurePreviewBox) editFigurePreviewBox.style.display = 'none';
        if (editFigureEmptyNotice) editFigureEmptyNotice.style.display = 'flex';
        if (editFigureImg) editFigureImg.src = '';
      }
    });
  }

  if (btnGoCropForEditQuestion) {
    btnGoCropForEditQuestion.addEventListener('click', () => {
      if (editQuestionId && editQuestionId.value) {
        goToCropForQuestion(Number(editQuestionId.value));
      }
    });
  }

  if (btnAddCropForEditQuestion) {
    btnAddCropForEditQuestion.addEventListener('click', () => {
      if (editQuestionId && editQuestionId.value) {
        goToCropForQuestion(Number(editQuestionId.value));
      }
    });
  }
});

