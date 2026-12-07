/* Remindoholic — service worker */
'use strict';

const CACHE_NAME = 'remindoholic-v9';
const CORE_ASSETS = ['./', './index.html', './styles.css', './app.js', './manifest.json'];
const DB_NAME = 'remindoholic';
const DB_VERSION = 1;
const DB_STORE = 'state';
const DB_KEY = 'profile';
const NOTIFICATION_TAG = 'remindoholic-daily';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        await cache.addAll(CORE_ASSETS);
      } catch (error) {
        console.warn('Remindoholic SW: no se pudieron cachear todos los archivos.', error);
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    (async () => {
      try {
        const network = await fetch(request);
        if (network.ok) {
          const cache = await caches.open(CACHE_NAME);
          const cacheKey = request.mode === 'navigate' ? './index.html' : request;
          await cache.put(cacheKey, network.clone());
        }
        return network;
      } catch {
        const cached = await caches.match(request);
        if (cached) return cached;

        if (request.mode === 'navigate') {
          const fallback = await caches.match('./index.html');
          if (fallback) return fallback;
          return new Response('Remindoholic no está disponible sin conexión.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        }

        return new Response('', { status: 503 });
      }
    })()
  );
});

self.addEventListener('periodicsync', (event) => {
  if (event.tag === NOTIFICATION_TAG) {
    event.waitUntil(runBackgroundCheck());
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const action = event.action === 'yes' || event.action === 'no' ? event.action : '';
  const date =
    event.notification.data && typeof event.notification.data.date === 'string'
      ? event.notification.data.date
      : todayISO();

  const target = new URL('./index.html', self.registration.scope);
  if (action) {
    target.searchParams.set('answer', action);
    target.searchParams.set('date', date);
  } else {
    target.searchParams.set('from', 'notification');
  }

  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      if (clients.length > 0) {
        const client = clients[0];
        if (action) {
          client.postMessage({ type: 'notification-answer', answer: action, date });
        } else {
          client.postMessage({ type: 'notification-open' });
        }
        await client.focus();
        return;
      }

      await self.clients.openWindow(target.href);
    })()
  );
});

async function runBackgroundCheck() {
  try {
    const state = await getSharedState();
    if (!state) return;

    const today = todayISO();
    const dailyPending = state.lastCheckInDate !== today;
    const sincerityPending =
      typeof state.sincerityCheckDate === 'string' &&
      state.sincerityCheckDate <= today;

    if (!dailyPending && !sincerityPending) return;
    if (state.lastNotifiedDate === today) return;

    const title = sincerityPending
      ? '¿De verdad de la buena? 🤨'
      : 'Remindoholic te reclama 🍻';
    const body = sincerityPending
      ? 'Dijiste que no habías vuelto a caer... ¿Seguro? Entra y confiesa. 😏'
      : '¿Ha caído hoy una fresquita? Confiesa, que no muerde. 🍺';

    await self.registration.showNotification(title, {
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
    await setSharedState(state);
  } catch (error) {
    console.warn('Remindoholic SW: no se pudo completar el aviso en segundo plano.', error);
  }
}

function todayISO() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in self)) {
      reject(new Error('IndexedDB no disponible en el service worker'));
      return;
    }
    const request = self.indexedDB.open(DB_NAME, DB_VERSION);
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

async function getSharedState() {
  let database = null;
  try {
    database = await openDatabase();
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(DB_STORE, 'readonly');
      const request = transaction.objectStore(DB_STORE).get(DB_KEY);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  } catch {
    return null;
  } finally {
    if (database) database.close();
  }
}

async function setSharedState(value) {
  let database = null;
  try {
    database = await openDatabase();
    await new Promise((resolve, reject) => {
      const transaction = database.transaction(DB_STORE, 'readwrite');
      transaction.objectStore(DB_STORE).put(value, DB_KEY);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  } catch {
    /* La notificación ya se mostró; el estado se sincronizará al abrir la app. */
  } finally {
    if (database) database.close();
  }
}
