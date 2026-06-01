const DEFAULT_CUSTOM_PHRASES = [
  {
    id: 'boiler-1',
    phrases: ['что такое котел', 'котельное оборудование', 'водогрейный котел'],
    answer: 'Котельное оборудование — это комплекс устройств для нагрева воды или получения пара. В него входят котел, горелка, насосы, автоматика безопасности, теплообменники и контрольно-измерительные приборы.'
  },
  {
    id: 'boiler-2',
    phrases: ['как работает котел', 'принцип работы котла'],
    answer: 'Принцип работы котла основан на передаче тепла от горелки или другого источника энергии теплоносителю. Нагретая вода затем поступает в систему отопления или горячего водоснабжения.'
  },
  {
    id: 'boiler-3',
    phrases: ['что такое горелка', 'горелочное устройство'],
    answer: 'Горелка предназначена для подготовки и сжигания топлива. Она обеспечивает стабильное пламя, смешивание топлива с воздухом и передачу тепла теплообменнику котла.'
  },
  {
    id: 'boiler-4',
    phrases: ['автоматика безопасности', 'безопасность котла', 'защита котла'],
    answer: 'Автоматика безопасности контролирует давление, температуру, наличие пламени и тягу. При аварийных отклонениях она отключает подачу топлива и предотвращает опасные режимы работы котла.'
  },
  {
    id: 'boiler-5',
    phrases: ['техническое обслуживание котла', 'обслуживание котельного оборудования', 'как обслуживать котел'],
    answer: 'Техническое обслуживание котельного оборудования включает проверку горелки, автоматики, насосов, датчиков, состояния теплообменника, герметичности соединений и параметров работы системы.'
  },
  {
    id: 'boiler-6',
    phrases: ['ошибка котла', 'котел не запускается', 'неисправность котла', 'что делать при ошибке котла'],
    answer: 'Если котел не запускается, необходимо проверить питание, давление в системе, наличие топлива, состояние датчиков, тягу и сообщения автоматики. При сложной неисправности следует обратиться к специалисту.'
  },
];

const STORAGE_KEY = 'customPhrases';

const els = {
  phraseForm: document.querySelector('#phraseForm'),
  phraseId: document.querySelector('#phraseId'),
  phrasesInput: document.querySelector('#phrasesInput'),
  answerInput: document.querySelector('#answerInput'),
  phraseList: document.querySelector('#phraseList'),
  phraseCount: document.querySelector('#phraseCount'),
  formTitle: document.querySelector('#formTitle'),
  cancelEditBtn: document.querySelector('#cancelEditBtn'),
  resetDefaultsBtn: document.querySelector('#resetDefaultsBtn'),
  settingsStatus: document.querySelector('#settingsStatus'),
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function createId(prefix = 'phrase') {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') {
    return window.crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function loadPhrases() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) {
      const defaults = clone(DEFAULT_CUSTOM_PHRASES);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(defaults));
      return defaults;
    }
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) throw new Error('customPhrases должен быть массивом');
    return parsed
      .filter((entry) => entry && Array.isArray(entry.phrases) && typeof entry.answer === 'string')
      .map((entry) => ({
        id: entry.id || createId(),
        phrases: entry.phrases.map(String).map((phrase) => phrase.trim()).filter(Boolean),
        answer: String(entry.answer).trim(),
      }))
      .filter((entry) => entry.phrases.length && entry.answer);
  } catch (error) {
    console.warn('Не удалось прочитать пользовательские фразы', error);
    const defaults = clone(DEFAULT_CUSTOM_PHRASES);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(defaults));
    return defaults;
  }
}

let phrases = loadPhrases();

function savePhrases() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(phrases));
}

function renderPhrases() {
  if (!els.phraseList || !els.phraseCount) return;
  els.phraseCount.textContent = `${phrases.length} записей`;
  if (!phrases.length) {
    els.phraseList.innerHTML = '<p class="help-text">Фразы пока не добавлены.</p>';
    return;
  }

  els.phraseList.innerHTML = '';
  phrases.forEach((item, index) => {
    const card = document.createElement('div');
    card.className = 'phrase-item';
    card.innerHTML = `
      <strong>Запись ${index + 1}</strong>
      <div class="phrase-tags">${item.phrases.map((phrase) => `<span class="phrase-tag">${escapeHtml(phrase)}</span>`).join('')}</div>
      <p>${escapeHtml(item.answer)}</p>
    `;

    const actions = document.createElement('div');
    actions.className = 'phrase-actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.textContent = 'Редактировать';
    editBtn.addEventListener('click', () => startEdit(item.id));

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.textContent = 'Удалить';
    deleteBtn.addEventListener('click', () => removePhrase(item.id));

    actions.append(editBtn, deleteBtn);
    card.append(actions);
    els.phraseList.append(card);
  });
}

function parsePhrases(value) {
  return String(value || '')
    .split(/\n|;/)
    .map((phrase) => phrase.trim())
    .filter(Boolean);
}

function handleSubmit(event) {
  event.preventDefault();
  const phraseList = parsePhrases(els.phrasesInput ? els.phrasesInput.value : '');
  const answer = els.answerInput ? els.answerInput.value.trim() : '';

  if (!phraseList.length || !answer) {
    setStatus('Заполните фразы и ответ');
    return;
  }

  const id = (els.phraseId && els.phraseId.value) || createId();
  const item = { id, phrases: phraseList, answer };
  const existingIndex = phrases.findIndex((entry) => entry.id === id);

  if (existingIndex === -1) phrases.push(item);
  else phrases[existingIndex] = item;

  savePhrases();
  resetForm();
  renderPhrases();
  setStatus('Изменения сохранены');
}

function startEdit(id) {
  const item = phrases.find((entry) => entry.id === id);
  if (!item) return;
  if (els.phraseId) els.phraseId.value = item.id;
  if (els.phrasesInput) els.phrasesInput.value = item.phrases.join('\n');
  if (els.answerInput) els.answerInput.value = item.answer;
  if (els.formTitle) els.formTitle.textContent = 'Редактировать фразу';
  setStatus('Редактирование записи');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function removePhrase(id) {
  phrases = phrases.filter((entry) => entry.id !== id);
  savePhrases();
  renderPhrases();
  resetForm();
  setStatus('Запись удалена');
}

function resetForm() {
  if (els.phraseId) els.phraseId.value = '';
  if (els.phrasesInput) els.phrasesInput.value = '';
  if (els.answerInput) els.answerInput.value = '';
  if (els.formTitle) els.formTitle.textContent = 'Добавить фразу';
}

function resetDefaults() {
  phrases = clone(DEFAULT_CUSTOM_PHRASES);
  savePhrases();
  resetForm();
  renderPhrases();
  setStatus('Дефолтные фразы восстановлены');
}

function setStatus(text) {
  if (els.settingsStatus) els.settingsStatus.textContent = text;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#039;', '"': '&quot;'
  }[char]));
}

function safeOn(element, eventName, handler) {
  if (!element || typeof element.addEventListener !== 'function') return false;
  element.addEventListener(eventName, handler);
  return true;
}

function startSettingsPage() {
  safeOn(els.phraseForm, 'submit', handleSubmit);
  safeOn(els.cancelEditBtn, 'click', (event) => {
    event.preventDefault();
    resetForm();
    setStatus('Редактирование отменено');
  });
  safeOn(els.resetDefaultsBtn, 'click', (event) => {
    event.preventDefault();
    resetDefaults();
  });
  renderPhrases();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', startSettingsPage);
} else {
  startSettingsPage();
}
