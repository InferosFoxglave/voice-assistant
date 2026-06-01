const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

const STORAGE_KEYS = {
  speechEnabled: 'speechEnabled',
  todos: 'todos',
  history: 'chatHistory',
  customPhrases: 'customPhrases',
  theme: 'assistantTheme',
};

const DEFAULT_CUSTOM_PHRASES = [
  { id: 'boiler-1', phrases: ['что такое котел', 'котельное оборудование', 'водогрейный котел'], answer: 'Котельное оборудование — это комплекс устройств для нагрева воды или получения пара. В него входят котел, горелка, насосы, автоматика безопасности, теплообменники и контрольно-измерительные приборы.' },
  { id: 'boiler-2', phrases: ['как работает котел', 'принцип работы котла'], answer: 'Принцип работы котла основан на передаче тепла от горелки или другого источника энергии теплоносителю. Нагретая вода затем поступает в систему отопления или горячего водоснабжения.' },
  { id: 'boiler-3', phrases: ['что такое горелка', 'горелочное устройство'], answer: 'Горелка предназначена для подготовки и сжигания топлива. Она обеспечивает стабильное пламя, смешивание топлива с воздухом и передачу тепла теплообменнику котла.' },
  { id: 'boiler-4', phrases: ['автоматика безопасности', 'безопасность котла', 'защита котла'], answer: 'Автоматика безопасности контролирует давление, температуру, наличие пламени и тягу. При аварийных отклонениях она отключает подачу топлива и предотвращает опасные режимы работы котла.' },
  { id: 'boiler-5', phrases: ['техническое обслуживание котла', 'обслуживание котельного оборудования', 'как обслуживать котел'], answer: 'Техническое обслуживание котельного оборудования включает проверку горелки, автоматики, насосов, датчиков, состояния теплообменника, герметичности соединений и параметров работы системы.' },
  { id: 'boiler-6', phrases: ['ошибка котла', 'котел не запускается', 'неисправность котла', 'что делать при ошибке котла'], answer: 'Если котел не запускается, необходимо проверить питание, давление в системе, наличие топлива, состояние датчиков, тягу и сообщения автоматики. При сложной неисправности следует обратиться к специалисту.' },
];

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function safeJsonParse(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null || raw === undefined || raw === '') return fallback;
    return JSON.parse(raw);
  } catch (error) {
    console.warn(`Не удалось прочитать ${key} из localStorage`, error);
    localStorage.removeItem(key);
    return fallback;
  }
}

function createId(prefix = 'id') {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') {
    return window.crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function getCustomPhrases() {
  const saved = safeJsonParse(STORAGE_KEYS.customPhrases, null);
  if (!Array.isArray(saved)) {
    const defaults = clone(DEFAULT_CUSTOM_PHRASES);
    localStorage.setItem(STORAGE_KEYS.customPhrases, JSON.stringify(defaults));
    return defaults;
  }
  return saved
    .filter((entry) => entry && Array.isArray(entry.phrases) && typeof entry.answer === 'string')
    .map((entry) => ({
      id: entry.id || createId('phrase'),
      phrases: entry.phrases.map(String).map((phrase) => phrase.trim()).filter(Boolean),
      answer: String(entry.answer).trim(),
    }))
    .filter((entry) => entry.phrases.length && entry.answer);
}

const state = {
  recognition: null,
  isListening: false,
  isStarting: false,
  speechEnabled: Boolean(safeJsonParse(STORAGE_KEYS.speechEnabled, true)),
  todos: Array.isArray(safeJsonParse(STORAGE_KEYS.todos, [])) ? safeJsonParse(STORAGE_KEYS.todos, []) : [],
  history: Array.isArray(safeJsonParse(STORAGE_KEYS.history, [])) ? safeJsonParse(STORAGE_KEYS.history, []) : [],
  voices: [],
  customPhrases: getCustomPhrases(),
};

const els = {
  listenBtn: document.querySelector('#listenBtn') || document.querySelector('#voiceBtn'),
  stopBtn: document.querySelector('#stopBtn'),
  speakToggleBtn: document.querySelector('#speakToggleBtn'),
  clearBtn: document.querySelector('#clearBtn'),
  textForm: document.querySelector('#textForm'),
  textInput: document.querySelector('#textInput') || document.querySelector('#commandInput'),
  sendBtn: document.querySelector('#sendBtn') || document.querySelector('#sendMessageBtn'),
  languageSelect: document.querySelector('#languageSelect'),
  voiceSelect: document.querySelector('#voiceSelect'),
  rateInput: document.querySelector('#rateInput'),
  chat: document.querySelector('#chat'),
  statusDot: document.querySelector('#statusDot'),
  statusText: document.querySelector('#statusText'),
  statusHint: document.querySelector('#statusHint'),
  avatar: document.querySelector('#avatar'),
  confidenceBadge: document.querySelector('#confidenceBadge'),
  commandList: document.querySelector('#commandList'),
  todoForm: document.querySelector('#todoForm'),
  todoInput: document.querySelector('#todoInput'),
  todoList: document.querySelector('#todoList'),
};

const commands = [
  'привет / здравствуй',
  'помощь / что ты умеешь',
  'который час / какая дата',
  'найди в интернете ...',
  'открой youtube / google / github / wikipedia',
  'посчитай 15 * 7',
  'добавь задачу подготовить отчет',
  'покажи задачи / очисти задачи',
  'включи озвучку / выключи озвучку',
  'смени тему / включи светлую тему / включи темную тему',
  'что такое котел / как работает котел / ошибка котла',
  'фразы можно изменить на странице «Настройка фраз»',
];

function init() {
  applySavedTheme();
  renderCommands();
  renderTodos();
  renderHistory();
  updateSpeechToggle();
  setupRecognition();
  loadVoices();
  setStatus('Готов к работе', SpeechRecognition ? 'Введите команду или нажмите микрофон' : 'Голосовой ввод недоступен, используйте текстовое поле');
  setSttBadge('Голосовой ввод: готов');

  if (!state.history.length) {
    addMessage('bot', 'Здравствуйте! Я голосовой ассистент. Введите или скажите «помощь», чтобы увидеть доступные команды.');
  }
}

function setupRecognition() {
  if (!SpeechRecognition) {
    if (els.listenBtn) els.listenBtn.disabled = true;
    if (els.stopBtn) els.stopBtn.disabled = true;
    return;
  }

  state.recognition = new SpeechRecognition();
  state.recognition.lang = els.languageSelect ? els.languageSelect.value : 'ru-RU';
  state.recognition.continuous = false;
  state.recognition.interimResults = true;
  state.recognition.maxAlternatives = 3;

  state.recognition.onstart = () => setListening(true);
  state.recognition.onend = () => {
    state.isStarting = false;
    setListening(false);
  };
  state.recognition.onerror = (event) => {
    state.isStarting = false;
    const message = getRecognitionErrorMessage(event.error);
    setStatus('Ошибка распознавания', message);
    addMessage('bot', message);
  };

  state.recognition.onresult = (event) => {
    let finalTranscript = '';
    let interimTranscript = '';
    let confidence = 0;

    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const result = event.results[i];
      const transcript = result[0].transcript.trim();
      confidence = Math.max(confidence, result[0].confidence || 0);
      if (result.isFinal) finalTranscript += transcript;
      else interimTranscript += transcript;
    }

    if (interimTranscript) setSttBadge(`Промежуточно: ${interimTranscript}`);
    if (finalTranscript) {
      setSttBadge(`STT: ${Math.round(confidence * 100) || '—'}%`);
      handleUserInput(finalTranscript);
    }
  };
}

function getRecognitionErrorMessage(errorCode) {
  const map = {
    'no-speech': 'Речь не обнаружена. Попробуйте произнести команду ближе к микрофону.',
    'audio-capture': 'Микрофон не найден или недоступен.',
    'not-allowed': 'Доступ к микрофону запрещён. Разрешите доступ в настройках браузера.',
    'network': 'Возникла сетевая ошибка сервиса распознавания речи.',
  };
  return map[errorCode] || `Не удалось распознать речь: ${errorCode}`;
}

function setListening(value) {
  state.isListening = value;
  state.isStarting = false;
  if (els.listenBtn) {
    els.listenBtn.disabled = value;
    els.listenBtn.textContent = value ? '🎙️ Слушаю...' : '🎙️ Начать запись';
  }
  if (els.stopBtn) els.stopBtn.disabled = !value;
  if (els.statusDot) els.statusDot.classList.toggle('listening', value);
  if (els.avatar) els.avatar.classList.toggle('listening', value);
  setStatus(value ? 'Слушаю...' : 'Готов к работе', value ? 'Говорите команду' : 'Введите команду или нажмите микрофон');
  if (!value) setSttBadge('Голосовой ввод: готов');
}

function setStatus(title, hint) {
  if (els.statusText) els.statusText.textContent = title;
  if (els.statusHint) els.statusHint.textContent = hint;
}

function setSttBadge(text) {
  if (els.confidenceBadge) els.confidenceBadge.textContent = text;
}

function startListening() {
  if (!state.recognition) {
    addMessage('bot', 'Ваш браузер не поддерживает голосовой ввод. Используйте текстовое поле.');
    return;
  }

  // Защита от двойного клика: SpeechRecognition нельзя запускать повторно,
  // пока предыдущий запуск ещё активен или находится в процессе старта.
  if (state.isListening || state.isStarting) return;

  try {
    state.isStarting = true;
    if (els.listenBtn) els.listenBtn.disabled = true;
    state.recognition.lang = els.languageSelect ? els.languageSelect.value : 'ru-RU';
    state.recognition.start();
  } catch (error) {
    state.isStarting = false;

    // В некоторых браузерах при быстром повторном нажатии возникает InvalidStateError.
    // Это не критическая ошибка: распознавание уже запущено, поэтому просто игнорируем её.
    if (error && error.name === 'InvalidStateError') {
      state.isListening = true;
      setListening(true);
      return;
    }

    if (els.listenBtn) els.listenBtn.disabled = false;
    setStatus('Не удалось начать запись', 'Попробуйте ещё раз или используйте текстовый ввод');
    console.warn(error);
  }
}

function stopListening() {
  if (!state.recognition) return;
  if (!state.isListening && !state.isStarting) return;

  try {
    state.recognition.stop();
  } catch (error) {
    state.isStarting = false;
    state.isListening = false;
    setListening(false);
  }
}

function handleUserInput(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return;
  addMessage('user', text);
  const result = processIntent(text);
  if (result.action) result.action();
  addMessage('bot', result.answer, result.intent);
  speak(result.answer);
}


// Совместимость со старыми версиями кода и разметки.
// Если где-то в HTML/JS используется processUserMessage или sendBtn,
// приложение не упадёт из-за отсутствующего элемента.
function processUserMessage(value) {
  handleUserInput(value);
  if (els.textInput) els.textInput.value = '';
}

function processIntent(text) {
  const normalized = normalize(text);

  if (matches(normalized, ['привет', 'здравствуй', 'добрый день', 'hello', 'hi'])) {
    return response('greeting', 'Здравствуйте! Чем могу помочь?');
  }

  if (matches(normalized, ['помощь', 'что ты умеешь', 'команды', 'список команд', 'help'])) {
    return response('help', `Я умею отвечать на голосовые и текстовые команды, выполнять поиск, открывать сайты, считать выражения, вести список задач и отвечать на настраиваемые фразы. Примеры: ${commands.join('; ')}.`);
  }

  if (matches(normalized, ['который час', 'время', 'сколько времени'])) {
    return response('time', `Сейчас ${new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}.`);
  }

  if (matches(normalized, ['какая дата', 'какое сегодня число', 'дата', 'какой сегодня день'])) {
    return response('date', `Сегодня ${new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}.`);
  }

  const customAnswer = findCustomPhraseAnswer(normalized);
  if (customAnswer) return response('custom_phrase', customAnswer);

  if (matches(normalized, ['выключи озвучку', 'отключи озвучку', 'без голоса', 'не говори', 'отключи голос'])) {
    return response('tts_off', 'Озвучка отключена.', () => setSpeechEnabled(false));
  }

  if (matches(normalized, ['включи озвучку', 'включи голос', 'говори', 'озвучивай'])) {
    return response('tts_on', 'Озвучка включена.', () => setSpeechEnabled(true));
  }

  if (matches(normalized, ['включи светлую тему', 'светлая тема'])) {
    return response('theme_light', 'Светлая тема включена.', () => setTheme('light'));
  }

  if (matches(normalized, ['включи темную тему', 'включи тёмную тему', 'темная тема', 'тёмная тема'])) {
    return response('theme_dark', 'Тёмная тема включена.', () => setTheme('dark'));
  }

  if (matches(normalized, ['смени тему', 'поменяй тему'])) {
    return response('theme_toggle', 'Тема интерфейса изменена.', toggleTheme);
  }

  const site = detectSite(normalized);
  if (site) {
    return response('open_site', `Открываю ${site.title}.`, () => window.open(site.url, '_blank', 'noopener'));
  }

  const searchQuery = extractAfter(text, ['найди в интернете', 'поищи в интернете', 'найди', 'поиск', 'search']);
  if (searchQuery) {
    return response('web_search', `Ищу в интернете: ${searchQuery}.`, () => window.open(`https://www.google.com/search?q=${encodeURIComponent(searchQuery)}`, '_blank', 'noopener'));
  }

  const calculation = extractAfter(text, ['посчитай', 'вычисли', 'сколько будет', 'calculate']);
  if (calculation) return calculate(calculation);

  const todoText = extractAfter(text, ['добавь задачу', 'создай задачу', 'запиши задачу', 'напомни']);
  if (todoText) return response('todo_add', `Добавляю задачу: ${todoText}.`, () => addTodo(todoText));

  if (matches(normalized, ['покажи задачи', 'список задач', 'мои задачи'])) {
    const activeTodos = state.todos.filter((todo) => !todo.done);
    const answer = activeTodos.length ? `Активные задачи: ${activeTodos.map((todo) => todo.text).join('; ')}.` : 'Активных задач пока нет.';
    return response('todo_list', answer);
  }

  if (matches(normalized, ['очисти задачи', 'удали задачи', 'удали все задачи', 'сбрось задачи'])) {
    return response('todo_clear', 'Список задач очищен.', () => {
      state.todos = [];
      saveTodos();
      renderTodos();
    });
  }

  return response('fallback', 'Я не понял команду. Попробуйте сказать «помощь» или добавьте свою фразу на странице «Настройка фраз».');
}

function findCustomPhraseAnswer(normalizedText) {
  state.customPhrases = getCustomPhrases();
  const item = state.customPhrases.find((entry) =>
    entry.phrases.some((phrase) => {
      const normalizedPhrase = normalize(phrase);
      return normalizedPhrase && normalizedText.includes(normalizedPhrase);
    })
  );
  return item ? item.answer : '';
}

function response(intent, answer, action = null) {
  return { intent, answer, action };
}

function normalize(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[.,!?;:]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function matches(text, phrases) {
  return phrases.some((phrase) => text.includes(normalize(phrase)));
}

function extractAfter(text, triggers) {
  const original = String(text || '').trim();
  const normalized = normalize(original);
  for (const trigger of triggers) {
    const normalizedTrigger = normalize(trigger);
    if (normalized.startsWith(normalizedTrigger)) {
      return original.slice(trigger.length).trim().replace(/^[,.:;\s]+/, '');
    }
    const marker = ` ${normalizedTrigger} `;
    const index = normalized.indexOf(marker);
    if (index !== -1) {
      const start = index + marker.length;
      return normalized.slice(start).trim();
    }
  }
  return '';
}

function detectSite(text) {
  const sites = [
    { keys: ['открой google', 'открой гугл'], title: 'Google', url: 'https://google.com' },
    { keys: ['открой youtube', 'открой ютуб'], title: 'YouTube', url: 'https://youtube.com' },
    { keys: ['открой github', 'открой гитхаб'], title: 'GitHub', url: 'https://github.com' },
    { keys: ['открой wikipedia', 'открой википедию'], title: 'Wikipedia', url: 'https://ru.wikipedia.org' },
  ];
  return sites.find((site) => site.keys.some((key) => text.includes(normalize(key))));
}

function calculate(expression) {
  const prepared = String(expression || '')
    .replace(/плюс/gi, '+')
    .replace(/минус/gi, '-')
    .replace(/умножить на|умножить|x|х|×/gi, '*')
    .replace(/разделить на|разделить|делить на|÷/gi, '/')
    .replace(/,/g, '.');

  const safe = prepared.replace(/[^0-9+\-*/().\s]/g, '');
  if (!safe || !/[0-9]/.test(safe)) return response('calc_error', 'Не удалось выделить математическое выражение.');

  try {
    const result = Function(`"use strict"; return (${safe})`)();
    if (!Number.isFinite(result)) throw new Error('Invalid result');
    return response('calculate', `Результат: ${result}.`);
  } catch {
    return response('calc_error', 'Не удалось выполнить вычисление. Проверьте выражение.');
  }
}

function speak(text) {
  if (!state.speechEnabled || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = els.languageSelect ? els.languageSelect.value : 'ru-RU';
  utterance.rate = els.rateInput ? Number(els.rateInput.value) : 1;
  const selectedVoice = state.voices.find((voice) => els.voiceSelect && voice.name === els.voiceSelect.value);
  if (selectedVoice) utterance.voice = selectedVoice;
  window.speechSynthesis.speak(utterance);
}

function loadVoices() {
  if (!els.voiceSelect) return;
  if (!window.speechSynthesis) {
    els.voiceSelect.innerHTML = '<option>Синтез речи не поддерживается</option>';
    return;
  }
  state.voices = window.speechSynthesis.getVoices();
  const preferredLang = (els.languageSelect ? els.languageSelect.value : 'ru-RU').slice(0, 2).toLowerCase();
  const filtered = state.voices.filter((voice) => voice.lang.toLowerCase().startsWith(preferredLang));
  const voices = filtered.length ? filtered : state.voices;
  els.voiceSelect.innerHTML = voices.map((voice) => `<option value="${escapeHtml(voice.name)}">${escapeHtml(voice.name)} (${voice.lang})</option>`).join('');
}

function addMessage(role, text, intent = '') {
  const item = { role, text, intent, date: new Date().toISOString() };
  state.history.push(item);
  state.history = state.history.slice(-80);
  localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(state.history));
  renderMessage(item);
  if (els.chat) els.chat.scrollTop = els.chat.scrollHeight;
}

function renderHistory() {
  if (!els.chat) return;
  els.chat.innerHTML = '';
  state.history.forEach(renderMessage);
  els.chat.scrollTop = els.chat.scrollHeight;
}

function renderMessage(item) {
  if (!els.chat) return;
  const message = document.createElement('div');
  message.className = `message ${item.role}`;
  const time = new Date(item.date).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  message.innerHTML = `${escapeHtml(item.text)}<small>${item.role === 'user' ? 'Пользователь' : 'Ассистент'}${item.intent ? ` · intent: ${escapeHtml(item.intent)}` : ''} · ${time}</small>`;
  els.chat.append(message);
}

function clearChat() {
  state.history = [];
  localStorage.removeItem(STORAGE_KEYS.history);
  if (els.chat) els.chat.innerHTML = '';
  addMessage('bot', 'История диалога очищена.');
}

function renderCommands() {
  if (!els.commandList) return;
  els.commandList.innerHTML = commands.map((command) => `<li>${escapeHtml(command)}</li>`).join('');
}

function addTodo(text) {
  state.todos.push({ id: createId('todo'), text, done: false });
  saveTodos();
  renderTodos();
}

function toggleTodo(id) {
  state.todos = state.todos.map((todo) => todo.id === id ? { ...todo, done: !todo.done } : todo);
  saveTodos();
  renderTodos();
}

function removeTodo(id) {
  state.todos = state.todos.filter((todo) => todo.id !== id);
  saveTodos();
  renderTodos();
}

function saveTodos() {
  localStorage.setItem(STORAGE_KEYS.todos, JSON.stringify(state.todos));
}

function renderTodos() {
  if (!els.todoList) return;
  if (!state.todos.length) {
    els.todoList.innerHTML = '<li>Список задач пуст</li>';
    return;
  }
  els.todoList.innerHTML = '';
  state.todos.forEach((todo) => {
    const li = document.createElement('li');
    li.innerHTML = `<span class="${todo.done ? 'done' : ''}">${escapeHtml(todo.text)}</span>`;
    const actions = document.createElement('div');
    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.textContent = todo.done ? '↩' : '✓';
    doneBtn.addEventListener('click', () => toggleTodo(todo.id));
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.textContent = '×';
    delBtn.addEventListener('click', () => removeTodo(todo.id));
    actions.append(doneBtn, delBtn);
    li.append(actions);
    els.todoList.append(li);
  });
}

function setSpeechEnabled(value) {
  state.speechEnabled = Boolean(value);
  localStorage.setItem(STORAGE_KEYS.speechEnabled, JSON.stringify(state.speechEnabled));
  updateSpeechToggle();
  if (!state.speechEnabled && window.speechSynthesis) window.speechSynthesis.cancel();
}

function updateSpeechToggle() {
  if (!els.speakToggleBtn) return;
  els.speakToggleBtn.textContent = state.speechEnabled ? '🔊 Озвучка включена' : '🔇 Озвучка выключена';
  els.speakToggleBtn.setAttribute('aria-pressed', String(state.speechEnabled));
}

function applySavedTheme() {
  const theme = localStorage.getItem(STORAGE_KEYS.theme);
  if (theme === 'light') document.body.classList.add('light-theme');
}

function setTheme(theme) {
  document.body.classList.toggle('light-theme', theme === 'light');
  localStorage.setItem(STORAGE_KEYS.theme, theme);
}

function toggleTheme() {
  const isLight = document.body.classList.toggle('light-theme');
  localStorage.setItem(STORAGE_KEYS.theme, isLight ? 'light' : 'dark');
}

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#039;', '"': '&quot;'
  }[char]));
}


function refreshElements() {
  els.listenBtn = document.querySelector('#listenBtn') || document.querySelector('#voiceBtn');
  els.stopBtn = document.querySelector('#stopBtn');
  els.speakToggleBtn = document.querySelector('#speakToggleBtn');
  els.clearBtn = document.querySelector('#clearBtn');
  els.textForm = document.querySelector('#textForm') || document.querySelector('#messageForm');
  els.textInput = document.querySelector('#textInput') || document.querySelector('#commandInput');
  els.sendBtn = document.querySelector('#sendBtn') || document.querySelector('#sendMessageBtn');
  els.languageSelect = document.querySelector('#languageSelect');
  els.voiceSelect = document.querySelector('#voiceSelect');
  els.rateInput = document.querySelector('#rateInput');
  els.chat = document.querySelector('#chat') || document.querySelector('#chatBox') || document.querySelector('#messages');
  els.statusDot = document.querySelector('#statusDot');
  els.statusText = document.querySelector('#statusText');
  els.statusHint = document.querySelector('#statusHint');
  els.avatar = document.querySelector('#avatar');
  els.confidenceBadge = document.querySelector('#confidenceBadge');
  els.commandList = document.querySelector('#commandList');
  els.todoForm = document.querySelector('#todoForm');
  els.todoInput = document.querySelector('#todoInput');
  els.todoList = document.querySelector('#todoList');
}

function safeOn(element, eventName, handler) {
  if (!element || typeof element.addEventListener !== 'function') return false;
  element.addEventListener(eventName, handler);
  return true;
}

function bindEvents() {
  refreshElements();

  safeOn(els.listenBtn, 'click', (event) => {
    event.preventDefault();
    startListening();
  });
  safeOn(els.stopBtn, 'click', (event) => {
    event.preventDefault();
    stopListening();
  });
  safeOn(els.clearBtn, 'click', (event) => {
    event.preventDefault();
    clearChat();
  });
  safeOn(els.speakToggleBtn, 'click', (event) => {
    event.preventDefault();
    setSpeechEnabled(!state.speechEnabled);
  });

  safeOn(els.languageSelect, 'change', () => {
    loadVoices();
    if (state.recognition && els.languageSelect) state.recognition.lang = els.languageSelect.value;
  });

  safeOn(els.textForm, 'submit', (event) => {
    event.preventDefault();
    processUserMessage(els.textInput ? els.textInput.value : '');
  });

  // Дополнительная защита: если кнопка отправки находится в форме или имеет type="submit",
  // страница не будет перезагружаться, а чат не будет пропадать.
  safeOn(els.sendBtn, 'click', (event) => {
    event.preventDefault();
    processUserMessage(els.textInput ? els.textInput.value : '');
  });

  safeOn(els.todoForm, 'submit', (event) => {
    event.preventDefault();
    const text = els.todoInput ? els.todoInput.value.trim() : '';
    if (text) addTodo(text);
    if (els.todoInput) els.todoInput.value = '';
  });

  if (window.speechSynthesis && typeof window.speechSynthesis.addEventListener === 'function') {
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
  }
}

function startApp() {
  refreshElements();
  bindEvents();
  init();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', startApp);
} else {
  startApp();
}
