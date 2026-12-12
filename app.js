/* Remindoholic — lógica principal */
(() => {
  'use strict';

  const STORAGE_KEY = 'remindoholic:profile:v1';
  const DB_NAME = 'remindoholic';
  const DB_VERSION = 1;
  const DB_STORE = 'state';
  const DB_KEY = 'profile';
  const REMINDER_HOUR = 20;
  const REMINDER_MINUTE = 0;
  const NOTIFICATION_TAG = 'remindoholic-daily';
  const MAX_INSTALL_PROMPTS = 6;
  const INSTALL_DELAYS_DAYS = [3, 7, 7, 7, 7];
  const SINCERITY_DELAY_DAYS = 2;

  const STREAK_MESSAGES = [
    {
      max: 0,
      messages: [
        'Cero días, pero con actitud. El contador se enciende hoy: mañana ya es un día ganado. 💪',
        'La racha está a cero. No es un fracaso, es un punto de partida con estilo. 🌱',
      ],
    },
    {
      max: 1,
      messages: [
        'Un día sin fresquita. No es un récord olímpico, pero algo se mueve. 🚀',
        '24 horas de aguante. Tu hígado acaba de mandar un pulgar arriba. 👍',
      ],
    },
    {
      max: 6,
      messages: [
        '{days} días de sequía. El grifo de la tentación sigue cerrado. 🚰',
        '{days} días. Ya empiezas a oler a leyenda (y no precisamente a cerveza). 🕶️',
        '{days} días. Ni una gota, ni un drama. Así se hace. 🧃',
      ],
    },
    {
      max: 29,
      messages: [
        '{days} días. Esto ya no es suerte, es un estilo de vida. 🧘',
        '{days} días. Tu cartera y tu hígado han firmado una tregua. 🤝',
        '{days} días. La fresquita te echa de menos; tú, ni te enteras. 😎',
      ],
    },
    {
      max: 364,
      messages: [
        '{days} días. Tu hígado te ha puesto una foto en el altar. 🛐',
        '{days} días. Eres oficialmente un ejemplo de moderación. O de miedo. 😎',
      ],
    },
    {
      max: Infinity,
      messages: [
        '{days} días. Más de un año sin fresquitas. Esto merece un brindis... de agua con gas. 🥂',
        '{days} días. Tu hígado ya no sabe qué hacer con tanto tiempo libre. 🏖️',
      ],
    },
  ];

  const CONFETTI = ['🍋', '🍹', '✨', '🥳', '💚', '🍒', '⭐', '🫧', '🎉', '🥂', '🍊', '💫'];

  const LEVELS = [
    { days: 2, name: 'Chimpancé de la sequía' },
    { days: 3, name: 'Orangután de pelo rojo de secano' },
    { days: 4, name: 'Gorila pecho plateado de la sabana' },
    { days: 7, name: 'Rinoceronte de la estepa sedienta' },
    { days: 9, name: 'Mastodonte del grifo cerrado' },
    { days: 12, name: 'Cocodrilo de la cantimplora' },
    { days: 14, name: 'Caudillo de la barra vacía' },
    { days: 17, name: 'Adalid del agua con gas' },
    { days: 19, name: 'Cid Campeador de la sobriedad' },
    { days: 22, name: 'Coloso de la terraza sin cerveza' },
    { days: 24, name: 'Tanque de la templanza' },
    { days: 27, name: 'Gigante del botellín' },
    { days: 29, name: 'Emperador de la sequía' },
    { days: 32, name: 'Faraón del grifo de oro' },
    { days: 34, name: 'Dragón de la hidratación' },
    { days: 37, name: 'Fénix de la resaca evitada' },
    { days: 39, name: 'Hércules del aperitivo sin alcohol' },
    { days: 42, name: 'Semidiós de la ronda de agua' },
    { days: 44, name: 'Mito de la barra vacía' },
    { days: 47, name: 'Leyenda del hígado feliz' },
    { days: 49, name: 'Guardián de la sobriedad' },
    { days: 52, name: 'Campeón de la cuenta sin alcohol' },
    { days: 54, name: 'Héroe de la moderación' },
    { days: 57, name: 'Elegido de la sequía' },
    { days: 59, name: 'Inmortal del agua con gas' },
    { days: 62, name: 'Titán de la sobriedad absoluta' },
  ];

  const el = {};
  let state = null;
  let serviceWorkerReady = null;
  let deferredInstallPrompt = null;
  let reminderTimer = null;
  let toastTimer = null;
  let modalContext = null;
  let modalQueue = Promise.resolve();
  let startupFlowRunning = false;
  let lastSeenDay = '';

  document.addEventListener('DOMContentLoaded', init);

  async function init() {
    cacheElements();
    setDateMax();
    bindEvents();
    setupServiceWorker();
    setupPWA();

    state = loadProfile();
    lastSeenDay = getTodayISO();

    if (!state) {
      showOnboarding();
      return;
    }

    if (detectStandalone()) {
      markInstalled('', { silent: true });
    }

    showDashboard();
    renderDashboard();

    await syncFromSharedState();
    renderDashboard();
    handleUrlQuestionAnswer();
    await runStartupFlow();
  }

  function cacheElements() {
    el.onboarding = document.getElementById('screen-onboarding');
    el.dashboard = document.getElementById('screen-dashboard');
    el.onboardingOpen = document.getElementById('open-onboarding');
    el.onboardingDialog = document.getElementById('onboarding-dialog');
    el.onboardingStep1 = document.getElementById('onboarding-step-1');
    el.onboardingStep2 = document.getElementById('onboarding-step-2');
    el.onboardingStepLabel = document.getElementById('onboarding-step-label');
    el.onboardingNext = document.getElementById('onboarding-next');
    el.onboardingBack = document.getElementById('onboarding-back');
    el.form = document.getElementById('welcome-form');
    el.name = document.getElementById('name');
    el.lastDrink = document.getElementById('last-drink');
    el.nameError = document.getElementById('name-error');
    el.dateError = document.getElementById('last-drink-error');
    el.startButton = document.getElementById('start-button');

    el.userName = document.getElementById('user-name');
    el.greetingTitle = document.getElementById('greeting-title');
    el.streakPill = document.getElementById('streak-pill');
    el.streakNumber = document.getElementById('streak-number');
    el.streakUnit = document.getElementById('streak-unit');
    el.streakMessage = document.getElementById('streak-message');
    el.streakNext = document.getElementById('streak-next');
    el.streakGoal = document.getElementById('streak-goal');
    el.levelTrack = document.getElementById('level-track');
    el.bestLevelChip = document.getElementById('best-level-chip');
    el.streakSince = document.getElementById('streak-since');

    el.dailyTitle = document.getElementById('daily-title');
    el.dailyBadge = document.getElementById('daily-badge');
    el.dailyCopy = document.getElementById('daily-copy');
    el.dailyActions = document.getElementById('daily-actions');
    el.dailyCard = document.querySelector('.daily-card');
    el.checkToday = document.getElementById('check-today');
    el.btnNo = document.getElementById('btn-no');
    el.btnYes = document.getElementById('btn-yes');
    el.btnConfess = document.getElementById('btn-confess');

    el.modal = document.getElementById('modal');
    el.modalIcon = document.getElementById('modal-icon');
    el.modalTitle = document.getElementById('modal-title');
    el.modalText = document.getElementById('modal-text');
    el.modalField = document.getElementById('modal-field');
    el.modalDate = document.getElementById('modal-date');
    el.modalActions = document.getElementById('modal-actions');
    el.confetti = document.getElementById('confetti');
    el.toast = document.getElementById('toast');
  }

  function bindEvents() {
    el.onboardingOpen.addEventListener('click', openOnboardingDialog);
    el.onboardingNext.addEventListener('click', handleOnboardingNext);
    el.onboardingBack.addEventListener('click', () => showOnboardingStep(1));
    el.onboardingDialog.addEventListener('close', () => showOnboardingStep(1));
    el.form.addEventListener('submit', handleWelcomeSubmit);
    el.name.addEventListener('input', () => clearFieldError('name'));
    el.lastDrink.addEventListener('input', () => clearFieldError('date'));
    el.btnNo.addEventListener('click', () => handleDashboardAnswer('no'));
    el.btnYes.addEventListener('click', () => handleDashboardAnswer('yes'));
    el.btnConfess.addEventListener('click', handleConfession);

    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      deferredInstallPrompt = event;
    });

    window.addEventListener('appinstalled', () => {
      markInstalled('¡Remindoholic instalada! Ya no te doy más la lata con esto. 📲');
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || !state) return;
      const today = getTodayISO();
      if (today !== lastSeenDay) {
        lastSeenDay = today;
        renderDashboard();
        if (!el.modal.open && !startupFlowRunning) {
          void runStartupFlow();
        }
      } else {
        renderDashboard();
      }
      scheduleReminder();
    });
  }

  function setupServiceWorker() {
    if (!('serviceWorker' in navigator) || !window.isSecureContext || location.protocol === 'file:') return;

    serviceWorkerReady = navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then(async (registration) => {
        try {
          await navigator.serviceWorker.ready;
        } catch {
          /* Si no llega a activarse, seguimos sin notificaciones del sistema. */
        }
        return registration;
      })
      .catch((error) => {
        console.warn('Remindoholic: service worker no disponible.', error);
        return null;
      });

    navigator.serviceWorker.addEventListener('message', handleServiceWorkerMessage);
  }

  function setupPWA() {
    if (detectStandalone() && state) {
      markInstalled('', { silent: true });
    }
  }

  function getTodayISO() {
    return toISO(new Date());
  }

  function toISO(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function isValidISODate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(year, month - 1, day, 12, 0, 0, 0);
    return (
      date.getFullYear() === year &&
      date.getMonth() === month - 1 &&
      date.getDate() === day
    );
  }

  function parseISODate(value) {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day, 12, 0, 0, 0);
  }

  function addDaysISO(value, days) {
    const date = parseISODate(value);
    date.setDate(date.getDate() + days);
    return toISO(date);
  }

  function daysBetween(fromISO, toISOValue) {
    const [fromYear, fromMonth, fromDay] = fromISO.split('-').map(Number);
    const [toYear, toMonth, toDay] = toISOValue.split('-').map(Number);
    const from = Date.UTC(fromYear, fromMonth - 1, fromDay);
    const to = Date.UTC(toYear, toMonth - 1, toDay);
    return Math.max(0, Math.round((to - from) / 86400000));
  }

  function formatLongDate(value) {
    return new Intl.DateTimeFormat('es-ES', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(parseISODate(value));
  }

  function formatFriendlyDate(value) {
    const date = parseISODate(value);
    const weekday = new Intl.DateTimeFormat('es-ES', { weekday: 'long' }).format(date);
    const month = new Intl.DateTimeFormat('es-ES', { month: 'long' }).format(date);
    const day = date.getDate();
    const capitalized = weekday.charAt(0).toUpperCase() + weekday.slice(1);
    return `${capitalized} ${day} de ${month}`;
  }

  function getGapReferenceDate() {
    if (!state) return null;
    if (state.lastCheckInDate) return state.lastCheckInDate;
    if (!state.createdAt) return null;
    const created = new Date(state.createdAt);
    if (Number.isNaN(created.getTime())) return null;
    return toISO(created);
  }

  function isLongGapPending() {
    const reference = getGapReferenceDate();
    if (!reference) return false;
    const today = getTodayISO();
    if (reference === today) return false;
    return daysBetween(reference, today) > 1;
  }

  function setDateMax() {
    const today = getTodayISO();
    el.lastDrink.max = today;
  }

  function loadProfile() {
    let raw = null;
    try {
      raw = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
    if (!raw) return null;

    try {
      return normalizeProfile(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  function normalizeProfile(raw) {
    if (!raw || typeof raw !== 'object') return null;

    const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 32) : '';
    if (!name || !isValidISODate(raw.lastDrinkDate)) return null;

    const today = getTodayISO();
    const lastDrinkDate = raw.lastDrinkDate > today ? today : raw.lastDrinkDate;
    const install = raw.install && typeof raw.install === 'object' ? raw.install : {};
    const currentLevel = getLevelInfo(daysBetween(lastDrinkDate, today)).level;
    const hasStoredBestLevel = Number.isInteger(raw.bestLevel) && raw.bestLevel >= 0;
    const storedBestLevel = hasStoredBestLevel ? Math.min(raw.bestLevel, LEVELS.length) : currentLevel;
    const hasStoredNotifiedLevel = Number.isInteger(raw.notifiedLevel) && raw.notifiedLevel >= 0;
    const storedNotifiedLevel = hasStoredNotifiedLevel
      ? Math.min(raw.notifiedLevel, LEVELS.length)
      : currentLevel;

    return {
      version: 1,
      name,
      lastDrinkDate,
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
      bestLevel: storedBestLevel,
      notifiedLevel: storedNotifiedLevel,
      lastCheckInDate:
        isValidISODate(raw.lastCheckInDate) && raw.lastCheckInDate <= today
          ? raw.lastCheckInDate
          : null,
      lastCheckInAnswer:
        raw.lastCheckInAnswer === 'yes' || raw.lastCheckInAnswer === 'no'
          ? raw.lastCheckInAnswer
          : null,
      sincerityCheckDate:
        isValidISODate(raw.sincerityCheckDate) ? raw.sincerityCheckDate : null,
      notificationPromptSeen: Boolean(raw.notificationPromptSeen),
      lastNotifiedDate:
        isValidISODate(raw.lastNotifiedDate) && raw.lastNotifiedDate <= today
          ? raw.lastNotifiedDate
          : null,
      install: {
        shownCount:
          Number.isInteger(install.shownCount) && install.shownCount > 0
            ? Math.min(install.shownCount, MAX_INSTALL_PROMPTS + 3)
            : 0,
        nextDate: isValidISODate(install.nextDate) ? install.nextDate : null,
        installed: Boolean(install.installed),
        finished: Boolean(install.finished),
      },
    };
  }

  function saveProfile({ shared = true } = {}) {
    if (!state) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      showToast('No he podido guardar los datos en este dispositivo. 😬');
    }
    if (shared) {
      void writeSharedState();
    }
  }

  function saveLocalOnly() {
    saveProfile({ shared: false });
  }

  function openStateDatabase() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('IndexedDB no disponible'));
        return;
      }
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(DB_STORE)) {
          database.createObjectStore(DB_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function readSharedState() {
    let database = null;
    try {
      database = await openStateDatabase();
      const value = await new Promise((resolve, reject) => {
        const transaction = database.transaction(DB_STORE, 'readonly');
        const request = transaction.objectStore(DB_STORE).get(DB_KEY);
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => reject(request.error);
      });
      return value;
    } catch {
      return null;
    } finally {
      if (database) database.close();
    }
  }

  async function writeSharedState() {
    if (!state) return;
    let database = null;
    try {
      database = await openStateDatabase();
      await new Promise((resolve, reject) => {
        const transaction = database.transaction(DB_STORE, 'readwrite');
        transaction.objectStore(DB_STORE).put(JSON.parse(JSON.stringify(state)), DB_KEY);
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      });
    } catch {
      /* La app sigue funcionando con localStorage aunque IndexedDB falle. */
    } finally {
      if (database) database.close();
    }
  }

  async function syncFromSharedState() {
    if (!state) return;
    const shared = await readSharedState();
    if (!shared) return;
    if (
      isValidISODate(shared.lastNotifiedDate) &&
      shared.lastNotifiedDate > (state.lastNotifiedDate || '')
    ) {
      state.lastNotifiedDate = shared.lastNotifiedDate;
      saveLocalOnly();
    }
  }

  function showOnboarding() {
    el.onboarding.hidden = false;
    el.dashboard.hidden = true;
    el.lastDrink.max = getTodayISO();
    openOnboardingDialog();
  }

  function openOnboardingDialog() {
    if (!el.onboardingDialog) return;
    setDateMax();
    clearFieldError('name');
    clearFieldError('date');
    if (!el.onboardingDialog.open) {
      if (typeof el.onboardingDialog.showModal === 'function') {
        el.onboardingDialog.showModal();
      } else {
        el.onboardingDialog.setAttribute('open', '');
      }
    }
    showOnboardingStep(1);
  }

  function showOnboardingStep(step) {
    const firstStep = step === 1;
    el.onboardingStep1.hidden = !firstStep;
    el.onboardingStep2.hidden = firstStep;
    el.onboardingStepLabel.textContent = firstStep ? 'Paso 1 de 2' : 'Paso 2 de 2';
    el.onboardingDialog.setAttribute(
      'aria-labelledby',
      firstStep ? 'onboarding-name-title' : 'onboarding-date-title'
    );

    if (el.onboardingDialog.open) {
      const target = firstStep ? el.name : el.lastDrink;
      window.setTimeout(() => target.focus(), 80);
    }
  }

  function handleOnboardingNext() {
    if (validateNameField()) {
      showOnboardingStep(2);
    }
  }

  function showDashboard() {
    el.onboarding.hidden = true;
    el.dashboard.hidden = false;
  }

  function clearFieldError(field) {
    if (field === 'name') {
      el.nameError.textContent = '';
      el.name.removeAttribute('aria-invalid');
    } else {
      el.dateError.textContent = '';
      el.lastDrink.removeAttribute('aria-invalid');
    }
  }

  function validateNameField() {
    const name = el.name.value.trim();
    clearFieldError('name');

    if (!name) {
      el.nameError.textContent = 'Necesito un nombre o mote para poder saludarte.';
      el.name.setAttribute('aria-invalid', 'true');
      el.name.focus();
      return false;
    }

    return true;
  }

  function validateDateField() {
    const lastDrinkDate = el.lastDrink.value;
    const today = getTodayISO();
    clearFieldError('date');

    if (!lastDrinkDate) {
      el.dateError.textContent = 'Elige el último día que tomaste una fresquita.';
      el.lastDrink.setAttribute('aria-invalid', 'true');
      el.lastDrink.focus();
      return false;
    }

    if (!isValidISODate(lastDrinkDate)) {
      el.dateError.textContent = 'Esa fecha no parece válida. Revisa el día.';
      el.lastDrink.setAttribute('aria-invalid', 'true');
      el.lastDrink.focus();
      return false;
    }

    if (lastDrinkDate > today) {
      el.dateError.textContent = 'La fecha no puede ser futura. Aún no sabemos beber del mañana.';
      el.lastDrink.setAttribute('aria-invalid', 'true');
      el.lastDrink.focus();
      return false;
    }

    return true;
  }

  async function handleWelcomeSubmit(event) {
    event.preventDefault();

    if (!el.onboardingStep2.hidden) {
      if (!validateDateField()) return;
    }

    if (!validateNameField()) {
      showOnboardingStep(1);
      return;
    }

    if (el.onboardingStep2.hidden) {
      showOnboardingStep(2);
      return;
    }

    const name = el.name.value.trim();
    const lastDrinkDate = el.lastDrink.value;
    const today = getTodayISO();

    if (!validateDateField()) return;

    const drankToday = lastDrinkDate === today;
    const initialLevel = getLevelInfo(daysBetween(lastDrinkDate, today)).level;
    state = {
      version: 1,
      name: name.slice(0, 32),
      lastDrinkDate,
      createdAt: new Date().toISOString(),
      bestLevel: initialLevel,
      notifiedLevel: initialLevel,
      lastCheckInDate: drankToday ? today : null,
      lastCheckInAnswer: drankToday ? 'yes' : null,
      sincerityCheckDate: drankToday ? addDaysISO(today, SINCERITY_DELAY_DAYS) : null,
      notificationPromptSeen: false,
      lastNotifiedDate: null,
      install: {
        shownCount: 0,
        nextDate: null,
        installed: detectStandalone(),
        finished: detectStandalone(),
      },
    };

    saveProfile();
    if (el.onboardingDialog.open) el.onboardingDialog.close();
    showDashboard();
    renderDashboard();
    lastSeenDay = today;

    if (location.protocol === 'file:') {
      showToast('Estás abriendo el archivo directamente. Para instalarla y recibir avisos, ábrela desde su dirección web. 🌐');
    }

    await runStartupFlow({ firstRun: true });
  }

  function renderDashboard() {
    if (!state) return;

    const today = getTodayISO();
    const streak = daysBetween(state.lastDrinkDate, today);
    const unit = streak === 1 ? 'día' : 'días';
    const answeredToday = state.lastCheckInDate === today;
    const relapsedToday = answeredToday && state.lastCheckInAnswer === 'yes';

    el.userName.textContent = state.name;
    el.streakNumber.textContent = String(streak);
    el.streakUnit.textContent = unit;
    el.streakMessage.textContent = getStreakMessage(streak, today);
    el.streakSince.textContent =
      state.lastDrinkDate === today
        ? 'La cuenta empieza hoy'
        : `Desde el ${formatLongDate(state.lastDrinkDate)}`;

    renderLevel(streak);

    el.greetingTitle.textContent = relapsedToday
      ? 'Hoy se vuelve a empezar.'
      : streak >= 30
        ? 'Tu hígado te manda un abrazo.'
        : streak >= 7
          ? 'Esto ya es una racha seria.'
          : streak >= 1
            ? 'Un día más, un brindis menos.'
            : 'Hoy empieza la nueva racha.';

    el.streakPill.classList.toggle('pill--reset', relapsedToday);
    el.streakPill.textContent = relapsedToday ? '🫠 Racha reiniciada' : '🌱 En racha';

    if (answeredToday) {
      el.dailyCard.classList.add('daily-card--done');
      el.dailyBadge.hidden = true;
      el.dailyTitle.hidden = true;
      el.checkToday.hidden = false;
      el.dailyCopy.hidden = true;
      el.dailyActions.hidden = true;
    } else {
      el.dailyCard.classList.remove('daily-card--done');
      el.dailyBadge.hidden = false;
      el.dailyBadge.textContent = '🍺';
      el.dailyTitle.hidden = false;
      el.dailyTitle.textContent = '¿Ha caído una fresquita?';
      el.checkToday.hidden = true;
      el.dailyCopy.hidden = false;
      el.dailyCopy.textContent = 'Una respuesta rápida y seguimos.';
      el.dailyActions.hidden = false;
    }

    document.title = `${streak} ${streak === 1 ? 'día' : 'días'} sin fresquita · Remindoholic`;
  }

  function renderLevel(streak) {
    const info = getLevelInfo(streak);
    let shouldSave = false;

    if (info.level > state.bestLevel) {
      state.bestLevel = info.level;
      shouldSave = true;
    }

    if (info.level > state.notifiedLevel) {
      state.notifiedLevel = info.level;
      shouldSave = true;
      showToast(`¡Nuevo nivel: ${info.name}! 🏅`, 4800);
    } else if (info.level < state.notifiedLevel) {
      state.notifiedLevel = info.level;
      shouldSave = true;
    }

    if (shouldSave) saveLocalOnly();

    el.streakNext.textContent =
      info.level > 0
        ? `Nivel ${info.level}/${LEVELS.length} · ${info.name}`
        : `Nivel 0/${LEVELS.length} · Calentando motores`;

    if (info.level >= LEVELS.length) {
      el.streakGoal.textContent = 'Nivel máximo: ya no hay escalera, solo leyenda.';
    } else {
      const next = LEVELS[info.level];
      const remaining = next.days - streak;
      el.streakGoal.textContent = `A ${remaining} ${remaining === 1 ? 'día' : 'días'} del ${next.name}`;
    }

    el.levelTrack.style.setProperty('--level-progress', `${(info.level / LEVELS.length) * 100}%`);
    el.levelTrack.setAttribute('aria-valuenow', String(info.level));
    el.levelTrack.setAttribute(
      'aria-valuetext',
      info.level > 0
        ? `Nivel ${info.level} de ${LEVELS.length}: ${info.name}`
        : `Nivel 0 de ${LEVELS.length}`
    );

    const showBest = state.bestLevel > info.level && state.bestLevel > 0;
    el.bestLevelChip.hidden = !showBest;
    el.bestLevelChip.textContent = showBest ? `🏅 Mejor ${state.bestLevel}/${LEVELS.length}` : '';
  }

  function getLevelInfo(days) {
    let level = 0;
    for (let index = 0; index < LEVELS.length; index += 1) {
      if (days >= LEVELS[index].days) {
        level = index + 1;
      } else {
        break;
      }
    }

    return {
      level,
      name: level > 0 ? LEVELS[level - 1].name : 'Calentando motores',
    };
  }

  function getStreakMessage(days, today) {
    const group = STREAK_MESSAGES.find((item) => days <= item.max) || STREAK_MESSAGES[STREAK_MESSAGES.length - 1];
    const seed = Number(today.replaceAll('-', '')) + days;
    const message = group.messages[seed % group.messages.length];
    return message.replaceAll('{days}', String(days));
  }

  async function runStartupFlow({ firstRun = false } = {}) {
    if (!state || startupFlowRunning) return;
    startupFlowRunning = true;

    try {
      renderDashboard();

      if (firstRun) {
        await maybePromptInstall({ initial: true });
        await maybeAskNotificationPermission();
      } else {
        if (getNotificationPermission() === 'granted') {
          await maybeSendDailyNotification();
        }
      }

      await askDailyIfNeeded();
      await askSincerityIfNeeded();

      if (!firstRun) {
        await maybePromptInstall({ initial: false });
        await maybeAskNotificationPermission();
      }

      await prepareNotifications();
      scheduleReminder();
    } finally {
      startupFlowRunning = false;
    }
  }

  function needsDailyCheckIn() {
    return Boolean(state && state.lastCheckInDate !== getTodayISO());
  }

  function needsSincerityCheck() {
    return Boolean(
      state &&
      isValidISODate(state.sincerityCheckDate) &&
      state.sincerityCheckDate <= getTodayISO()
    );
  }

  async function askDailyIfNeeded() {
    if (!state || !needsDailyCheckIn()) return false;
    if (needsSincerityCheck()) return false;

    const isGap = isLongGapPending();
    const gapReference = isGap ? getGapReferenceDate() : null;

    const result = await showModal({
      icon: isGap ? '😬' : '🍺',
      title: isGap ? '¿Ha bebido algún refrigerio?' : '¿Ha caído una fresquita?',
      text: isGap
        ? `Hace varios días que no me cuentas nada y yo empiezo a ponerme con cuidado. 💭 ¿Ha bebido algún refrigerio desde el ${formatFriendlyDate(gapReference)}? Si no, todo ok: la racha sigue.`
        : 'Sé sincero, que aquí no juzgamos. Si hoy ha caído, lo apuntamos y mañana se vuelve a empezar.',
      tone: 'gold',
      context: isGap ? 'daily-gap' : 'daily',
      buttons: [
        {
          label: 'No, aguanto 💪',
          value: 'no',
          style: 'mint',
          onClick: async ({ finish }) => finish('no'),
        },
        {
          label: 'Sí, he bebido 🍺',
          value: 'yes',
          style: 'secondary',
        },
      ],
    });

    if (result === 'no') {
      await recordDailyAnswer('no');
      return true;
    }

    if (result === 'yes') {
      const relapseDay = isGap ? await askRelapseDay() : getTodayISO();
      await applyRelapse(isValidISODate(relapseDay) ? relapseDay : getTodayISO());
      return true;
    }

    return false;
  }

  function askRelapseDay() {
    return showModal({
      icon: '🍺',
      title: '¿Cuál fue tu último día de refresco?',
      text: 'Sin dramas: anótalo y la nueva racha arranca desde esa fecha. 🥴',
      tone: 'coral',
      context: 'relapse-day',
      field: 'date',
      dismissible: false,
      buttons: [
        {
          label: 'Anotarlo 💀',
          value: 'ok',
          style: 'primary',
          onClick: async ({ button, finish }) => {
            const day = el.modalDate ? el.modalDate.value : getTodayISO();
            if (isValidISODate(day)) finish(day);
            else finish(getTodayISO());
          },
        },
      ],
    });
  }

  async function applyRelapse(relapseDay) {
    const today = getTodayISO();
    const safeRelapseDay =
      isValidISODate(relapseDay) && relapseDay <= today ? relapseDay : today;
    state.lastDrinkDate = safeRelapseDay;
    state.lastCheckInDate = today;
    state.lastCheckInAnswer = 'yes';
    state.sincerityCheckDate = addDaysISO(today, SINCERITY_DELAY_DAYS);
    state.notifiedLevel = 0;
    saveProfile();
    await closeDailyNotification();
    renderDashboard();
    await showAnswerResult('yes');
  }

  async function handleDashboardAnswer(answer) {
    if (!state || needsDailyCheckIn() === false) return;
    if (answer === 'yes') {
      const relapseDay = isLongGapPending() ? await askRelapseDay() : getTodayISO();
      await applyRelapse(isValidISODate(relapseDay) ? relapseDay : getTodayISO());
      return;
    }
    await recordDailyAnswer(answer);
  }

  async function handleConfession() {
    if (!state) return;

    const today = getTodayISO();

    if (state.lastCheckInDate === today && state.lastCheckInAnswer === 'yes') {
      showToast('Ya está apuntado hoy. Descansa, campeón. 😌');
      return;
    }

    const confirmed = await showModal({
      icon: '🤫',
      title: '¿Confesión instantánea?',
      text:
        'Aquí no juzgamos, pero apuntamos. Si confirmas, la racha se reinicia y mañana se vuelve a empezar. ' +
        '¿Seguro que ha caído una fresquita? 🍺',
      tone: 'coral',
      context: 'confession',
      buttons: [
        { label: 'Sí, he caído 🍺', value: 'yes', style: 'secondary' },
        { label: 'No, era broma 💪', value: 'no', style: 'mint' },
      ],
    });

    if (confirmed !== 'yes') return;

    const relapseDay = isLongGapPending() ? await askRelapseDay() : today;
    await applyRelapse(isValidISODate(relapseDay) ? relapseDay : today);
  }

  async function recordDailyAnswer(answer, { showResult = true, fromNotification = false } = {}) {
    if (!state || (answer !== 'yes' && answer !== 'no')) return false;

    const today = getTodayISO();
    if (state.lastCheckInDate === today) {
      if (fromNotification) {
        showToast('Ya me lo has contado hoy. Mañana te pregunto otra vez. 😉');
      }
      return false;
    }

    if (answer === 'yes') {
      state.lastDrinkDate = today;
      state.sincerityCheckDate = addDaysISO(today, SINCERITY_DELAY_DAYS);
      state.notifiedLevel = 0;
    }

    state.lastCheckInDate = today;
    state.lastCheckInAnswer = answer;
    saveProfile();
    await closeDailyNotification();
    renderDashboard();

    if (showResult) {
      await showAnswerResult(answer);
    } else {
      const streak = daysBetween(state.lastDrinkDate, today);
      showToast(
        answer === 'yes'
          ? 'Apuntado. Racha a 0, pero mañana es otro día. 🍺'
          : `¡Bien! Racha de ${streak} ${streak === 1 ? 'día' : 'días'}. 💪`
      );
    }

    return true;
  }

  async function showAnswerResult(answer) {
    if (!state) return;
    const today = getTodayISO();
    const streak = daysBetween(state.lastDrinkDate, today);
    const unit = streak === 1 ? 'día' : 'días';

    if (answer === 'yes') {
      await showModal({
        icon: '🙈',
        title: '¡Racha al carajo!',
        text: `Ha caído una fresquita. No pasa nada, ${state.name}: el marcador se pone a 0 y mañana se vuelve a empezar. En un par de días te preguntaré si de verdad de la buena no ha caído otra. 😏`,
        tone: 'coral',
        context: 'result',
        buttons: [{ label: 'Vale, mañana más 🌅', value: 'ok', style: 'primary' }],
      });
      return;
    }

    launchConfetti();
    await showModal({
      icon: '🥳',
      title: `¡Enhorabuena, ${state.name}!`,
      text: `Llevas ${streak} ${unit} sin una fresquita. Tu hígado te manda un ramo de flores y tu cartera te da las gracias. Sigue así, que lo estás petando. 💐`,
      tone: 'mint',
      context: 'result',
      buttons: [{ label: 'Seguir así 🚀', value: 'ok', style: 'mint' }],
    });
  }

  function askSincerityIfNeeded() {
    if (!state || !needsSincerityCheck()) return Promise.resolve(false);

    return showModal({
      icon: '🧐',
      title: '¿De verdad de la buena?',
      text: 'Hace un par de días confesaste una fresquita. ¿Seguro que no ha caído ninguna otra desde entonces? Que aquí no juzgamos, pero apuntamos. 😏',
      tone: 'plum',
      context: 'sincerity',
      buttons: [
        { label: 'Sí, ni una gota 🍀', value: 'clear', style: 'mint' },
        { label: 'No, he vuelto a caer 🍺', value: 'relapse', style: 'secondary' },
      ],
    }).then(async (result) => {
      if (result === 'clear') {
        state.sincerityCheckDate = null;
        saveProfile();
        showToast('Palabra de honor. Te creo... por ahora. 😏');
        return true;
      }

      if (result === 'relapse') {
        const today = getTodayISO();
        state.lastDrinkDate = today;
        state.lastCheckInDate = today;
        state.lastCheckInAnswer = 'yes';
        state.sincerityCheckDate = addDaysISO(today, SINCERITY_DELAY_DAYS);
        state.notifiedLevel = 0;
        saveProfile();
        await closeDailyNotification();
        renderDashboard();
        await showAnswerResult('yes');
        return true;
      }

      return false;
    });
  }

  function showModal(config) {
    const presentation = modalQueue.then(() => presentModal(config));
    modalQueue = presentation.catch(() => null);
    return presentation;
  }

  function presentModal({ icon = '🍻', title, text = '', buttons = [], tone = 'gold', context = 'general', dismissible = true, field }) {
    return new Promise((resolve) => {
      if (!el.modal) {
        resolve(null);
        return;
      }

      modalContext = context;
      el.modalIcon.textContent = icon;
      el.modalTitle.textContent = title;
      el.modalText.textContent = text;
      el.modal.dataset.tone = tone;
      el.modalActions.replaceChildren();

      const shouldShowField = field === 'date';
      if (el.modalField) {
        el.modalField.hidden = !shouldShowField;
        if (shouldShowField) {
          const dateInput = el.modalDate;
          if (dateInput) {
            dateInput.max = getTodayISO();
            if (!isValidISODate(dateInput.value)) {
              dateInput.value = getTodayISO();
            }
          }
        }
      }

      const controller = new AbortController();
      let settled = false;
      let closeValue = null;

      const removeCloseListener = () => {
        el.modal.removeEventListener('close', handleClose);
      };

      const finish = (value) => {
        if (settled) return;
        settled = true;
        closeValue = value;
        controller.abort();

        if (el.modal.open) {
          el.modal.close();
        } else {
          removeCloseListener();
          resolve(value);
        }
      };

      const handleClose = () => {
        removeCloseListener();
        controller.abort();
        if (settled) {
          resolve(closeValue);
        } else {
          settled = true;
          resolve(null);
        }
      };

      const safeButtons = buttons.length
        ? buttons
        : [{ label: 'Vale', value: 'ok', style: 'primary' }];

      for (const config of safeButtons) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `btn btn-modal btn-modal-${config.style || 'primary'}`;
        button.textContent = config.label;
        button.addEventListener(
          'click',
          async () => {
            if (config.onClick) {
              const keepOpen = await config.onClick({ button, finish });
              if (keepOpen === false) return;
            }
            finish(config.value ?? config.label);
          },
          { signal: controller.signal }
        );
        el.modalActions.append(button);
      }

      el.modal.addEventListener(
        'cancel',
        (event) => {
          if (!dismissible) event.preventDefault();
        },
        { signal: controller.signal }
      );

      el.modal.addEventListener('close', handleClose);

      el.modal.addEventListener(
        'click',
        (event) => {
          if (!dismissible || event.target !== el.modal) return;
          const bounds = el.modal.getBoundingClientRect();
          const inside =
            event.clientX >= bounds.left &&
            event.clientX <= bounds.right &&
            event.clientY >= bounds.top &&
            event.clientY <= bounds.bottom;
          if (!inside) finish(null);
        },
        { signal: controller.signal }
      );

      el.modal.showModal();

      const focusTarget = shouldShowField && el.modalDate ? el.modalDate : el.modalActions.querySelector('button');
      if (focusTarget) {
        requestAnimationFrame(() => focusTarget.focus({ preventScroll: true }));
      }
    });
  }

  function closeActiveModal() {
    if (el.modal && el.modal.open) el.modal.close();
  }

  function launchConfetti() {
    if (!el.confetti) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    el.confetti.replaceChildren();
    for (let i = 0; i < 34; i++) {
      const piece = document.createElement('span');
      piece.textContent = CONFETTI[Math.floor(Math.random() * CONFETTI.length)];
      piece.style.setProperty('--left', `${Math.random() * 100}%`);
      piece.style.setProperty('--size', `${0.9 + Math.random() * 1.15}rem`);
      piece.style.setProperty('--drift', `${Math.round((Math.random() - 0.5) * 180)}px`);
      piece.style.setProperty('--rotation', `${Math.round((Math.random() - 0.5) * 760)}deg`);
      piece.style.setProperty('--duration', `${2.2 + Math.random() * 1.7}s`);
      piece.style.setProperty('--delay', `${Math.random() * 0.45}s`);
      el.confetti.append(piece);
      window.setTimeout(() => piece.remove(), 4600);
    }
  }

  function showToast(message, duration = 3600) {
    if (!el.toast || !message) return;
    window.clearTimeout(toastTimer);
    el.toast.textContent = message;
    el.toast.hidden = false;
    toastTimer = window.setTimeout(() => {
      el.toast.hidden = true;
    }, duration);
  }

  function detectStandalone() {
    return Boolean(
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true
    );
  }

  function getNotificationPermission() {
    return 'Notification' in window ? Notification.permission : 'unsupported';
  }

  function canUseSystemNotifications() {
    return (
      'Notification' in window &&
      Notification.permission === 'granted' &&
      window.isSecureContext &&
      location.protocol !== 'file:' &&
      'serviceWorker' in navigator
    );
  }

  async function getServiceWorkerRegistration() {
    if (!serviceWorkerReady) return null;
    try {
      return await serviceWorkerReady;
    } catch {
      return null;
    }
  }

  async function maybeSendDailyNotification() {
    if (!state || !canUseSystemNotifications()) return false;

    const today = getTodayISO();
    const dailyPending = state.lastCheckInDate !== today;
    const sincerityPending = needsSincerityCheck();

    if (!dailyPending && !sincerityPending) return false;
    if (state.lastNotifiedDate === today) return false;

    const registration = await getServiceWorkerRegistration();
    if (!registration) return false;

    const followUp = sincerityPending;
    const title = followUp ? '¿De verdad de la buena? 🤨' : 'Remindoholic te reclama 🍻';
    const body = followUp
      ? 'Dijiste que no habías vuelto a caer... ¿Seguro? Entra y confiesa. 😏'
      : '¿Ha caído hoy una fresquita? Confiesa, que no muerde. 🍺';

    try {
      await registration.showNotification(title, {
        body,
        tag: NOTIFICATION_TAG,
        renotify: false,
        requireInteraction: false,
        data: { date: today },
        actions: [
          { action: 'no', title: 'No, aguanto' },
          { action: 'yes', title: 'Sí, he caído' },
        ],
      });
      state.lastNotifiedDate = today;
      saveProfile();
      return true;
    } catch (error) {
      console.warn('Remindoholic: no se pudo mostrar la notificación.', error);
      return false;
    }
  }

  async function closeDailyNotification() {
    try {
      const registration = await getServiceWorkerRegistration();
      if (!registration || !registration.getNotifications) return;
      const notifications = await registration.getNotifications({ tag: NOTIFICATION_TAG });
      notifications.forEach((notification) => notification.close());
    } catch {
      /* Sin problema: la notificación se cerrará sola. */
    }
  }

  async function registerPeriodicSync() {
    if (!state || !canUseSystemNotifications()) return;
    const registration = await getServiceWorkerRegistration();
    if (!registration || !('periodicSync' in registration)) return;

    try {
      if ('permissions' in navigator) {
        const status = await navigator.permissions.query({ name: 'periodic-background-sync' });
        if (status.state === 'denied') return;
      }
    } catch {
      /* Algunos navegadores no exponen este permiso; probamos igualmente. */
    }

    try {
      await registration.periodicSync.register(NOTIFICATION_TAG, {
        minInterval: 12 * 60 * 60 * 1000,
      });
    } catch {
      /* El navegador decidirá si concede o no el trabajo en segundo plano. */
    }
  }

  async function prepareNotifications() {
    if (getNotificationPermission() !== 'granted') return;
    await registerPeriodicSync();
    scheduleReminder();
  }

  async function maybeAskNotificationPermission() {
    if (!state) return;

    const permission = getNotificationPermission();
    if (permission === 'granted') {
      state.notificationPromptSeen = true;
      saveProfile();
      await prepareNotifications();
      return;
    }

    if (state.notificationPromptSeen || permission === 'denied' || permission === 'unsupported') {
      if (permission === 'denied' || permission === 'unsupported') {
        state.notificationPromptSeen = true;
        saveProfile();
      }
      return;
    }

    if (!window.isSecureContext || location.protocol === 'file:') {
      state.notificationPromptSeen = true;
      saveProfile();
      return;
    }

    state.notificationPromptSeen = true;
    saveProfile();

    const result = await showModal({
      icon: '🔔',
      title: '¿Te doy un toque al día?',
      text: 'Puedo avisarte cuando toque confesar. Si no me das permiso, seguiré preguntando al abrir la app. Sin dramas. 😉',
      tone: 'gold',
      context: 'notifications',
      buttons: [
        {
          label: 'Activar avisos',
          style: 'primary',
          onClick: async ({ finish }) => {
            let answer = 'default';
            try {
              answer = await Notification.requestPermission();
            } catch {
              answer = 'denied';
            }
            finish(answer);
            return false;
          },
        },
        { label: 'Ahora no', value: 'later', style: 'secondary' },
      ],
    });

    if (result === 'granted') {
      showToast('Avisos activados. Te daré la lata con cariño. 🔔');
      await prepareNotifications();
    } else if (result === 'denied') {
      showToast('Sin avisos. Te preguntaré cuando abras la app. 😉');
    }
  }

  function scheduleReminder() {
    window.clearTimeout(reminderTimer);
    if (!state || getNotificationPermission() !== 'granted') return;

    const now = new Date();
    const target = new Date(now);
    target.setHours(REMINDER_HOUR, REMINDER_MINUTE, 0, 0);
    if (target <= now) {
      target.setDate(target.getDate() + 1);
    }

    const delay = Math.min(target.getTime() - now.getTime(), 2147483647);
    reminderTimer = window.setTimeout(async () => {
      await maybeSendDailyNotification();
      scheduleReminder();
    }, delay);
  }

  function isIOS() {
    return (
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    );
  }

  function waitForInstallPrompt(timeout = 900) {
    if (deferredInstallPrompt || detectStandalone()) return Promise.resolve();
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        window.removeEventListener('beforeinstallprompt', finish);
        resolve();
      };
      const timer = window.setTimeout(finish, timeout);
      window.addEventListener('beforeinstallprompt', finish);
    });
  }

  async function maybePromptInstall({ initial = false } = {}) {
    if (!state || detectStandalone()) {
      if (state) markInstalled('', { silent: true });
      return;
    }
    if (state.install.installed || state.install.finished) return;

    if (state.install.shownCount >= MAX_INSTALL_PROMPTS) {
      state.install.finished = true;
      state.install.nextDate = null;
      saveProfile();
      return;
    }

    if (!window.isSecureContext || location.protocol === 'file:') return;

    if (!initial) {
      if (!state.install.nextDate || state.install.nextDate > getTodayISO()) return;
    }

    if (initial && !deferredInstallPrompt) {
      await waitForInstallPrompt();
    }

    state.install.shownCount += 1;
    if (!state.install.nextDate) {
      const delay =
        INSTALL_DELAYS_DAYS[
          Math.min(state.install.shownCount - 1, INSTALL_DELAYS_DAYS.length - 1)
        ] || 7;
      state.install.nextDate = addDaysISO(getTodayISO(), delay);
    }
    saveProfile();

    if (deferredInstallPrompt) {
      const result = await showModal({
        icon: '📲',
        title: 'Llévate Remindoholic en el bolsillo',
        text: 'Instálala como app para tenerla a mano y recibir los avisos con más facilidad. Es gratis y no ocupa casi nada.',
        tone: 'plum',
        context: 'install',
        buttons: [
          {
            label: 'Instalar ahora',
            style: 'primary',
            onClick: async ({ button, finish }) => {
              const promptEvent = deferredInstallPrompt;
              deferredInstallPrompt = null;
              if (!promptEvent) {
                finish('unavailable');
                return false;
              }
              button.disabled = true;
              try {
                promptEvent.prompt();
                const choice = await promptEvent.userChoice;
                finish(choice.outcome);
              } catch {
                finish('dismissed');
              }
              return false;
            },
          },
          { label: 'Ahora no', value: 'later', style: 'secondary' },
        ],
      });

      if (result === 'accepted') {
        markInstalled('¡Instalada! Ya no te pregunto más. 📲');
      } else if (result === 'dismissed' || result === 'unavailable' || result === 'later' || result === null) {
        scheduleInstallRetry();
      }
      return;
    }

    const instructionText = isIOS()
      ? '1. Abre esta página en Safari.\n2. Toca el botón Compartir (el cuadrado con la flecha).\n3. Elige “Añadir a pantalla de inicio”.\n\nAsí tendrás el icono y podré avisarte. 📲'
      : 'Abre el menú del navegador (⋮) y elige “Instalar aplicación” o “Añadir a pantalla de inicio”.\n\nSi no aparece, prueba a abrir esta web en Chrome desde el móvil y con conexión segura. 📲';

    const result = await showModal({
      icon: '📲',
      title: 'Llévate Remindoholic en el bolsillo',
      text: instructionText,
      tone: 'plum',
      context: 'install',
      buttons: [
        { label: 'Ya la tengo instalada ✅', value: 'installed', style: 'primary' },
        { label: 'Ahora no', value: 'later', style: 'secondary' },
      ],
    });

    if (result === 'installed') {
      markInstalled('¡Perfecto! Ya no te doy más la lata con la instalación. 📲');
    } else {
      scheduleInstallRetry();
    }
  }

  function scheduleInstallRetry() {
    if (!state || state.install.installed) return;
    const shown = state.install.shownCount;
    if (shown >= MAX_INSTALL_PROMPTS) {
      state.install.finished = true;
      state.install.nextDate = null;
      saveProfile();
      return;
    }
    const delay = INSTALL_DELAYS_DAYS[Math.min(shown - 1, INSTALL_DELAYS_DAYS.length - 1)] || 7;
    state.install.nextDate = addDaysISO(getTodayISO(), delay);
    saveProfile();
  }

  function markInstalled(message = '', { silent = false } = {}) {
    if (!state) return;
    const wasInstalled = state.install.installed;
    state.install.installed = true;
    state.install.finished = true;
    state.install.nextDate = null;
    saveProfile();
    if (el.modal.open && modalContext === 'install') el.modal.close();
    if (!silent && (!wasInstalled || message)) {
      showToast(message || 'Remindoholic instalada. 📲');
    }
  }

  function handleServiceWorkerMessage(event) {
    const data = event.data;
    if (!data || typeof data !== 'object') return;

    if (data.type === 'notification-answer') {
      if (data.date && data.date !== getTodayISO()) {
        showToast('Ese aviso era de otro día. Te preguntaré de nuevo. 😉');
        return;
      }
      if (!state) return;
      if (state.lastCheckInDate === getTodayISO()) {
        showToast('Ya me lo has contado hoy. Mañana más. 😉');
        void closeDailyNotification();
        return;
      }
      closeActiveModal();
      void recordDailyAnswer(data.answer, { showResult: false, fromNotification: true });
      return;
    }

    if (data.type === 'notification-open') {
      if (!startupFlowRunning && !el.modal.open) {
        void runStartupFlow();
      }
    }
  }

  function handleUrlQuestionAnswer() {
    if (!state) return;
    const params = new URLSearchParams(location.search);
    const answer = params.get('answer');
    if (answer !== 'yes' && answer !== 'no') {
      if (params.has('from')) cleanUrlParameters();
      return;
    }

    const date = params.get('date');
    cleanUrlParameters();

    if (date && date !== getTodayISO()) {
      showToast('Ese aviso era de otro día. Te pregunto otra vez. 😉');
      return;
    }

    if (state.lastCheckInDate === getTodayISO()) {
      showToast('Ya me lo has contado hoy. Mañana más. 😉');
      return;
    }

    void recordDailyAnswer(answer, { showResult: false, fromNotification: true });
  }

  function cleanUrlParameters() {
    try {
      const url = new URL(location.href);
      url.searchParams.delete('answer');
      url.searchParams.delete('date');
      url.searchParams.delete('from');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    } catch {
      /* Si falla, no pasa nada. */
    }
  }
})();
