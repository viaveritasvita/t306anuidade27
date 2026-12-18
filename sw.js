/* ============================================================
   sw.js — SERVICE WORKER (PWA)
   Estratégia (do molde do ágape):
   - Arquivos do site: rede primeiro (correções valem na hora),
     cópia em cache só sem sinal.
   - Fontes do Google: cache dinâmico.
   - Apps Script (dados do membro, Pix, comprovante): nunca em cache.
   Depois de mudar código (.js, .css, .html), suba o CACHE abaixo.
   ============================================================ */

/* Prefixo próprio do T306: o CGG03 usa outro, e os dois sites dividem a
   origem viaveritasvita.github.io (um não apaga o cache do outro). */
const PREFIXO = 't306-anuidade27-';
const CACHE = PREFIXO + 'v10';

const APP_SHELL = [
  './',
  './index.html',
  './anuidades.js',
  './anuidades.css',
  './anuidades-config.js',
  './comum.js',
  './mock.js',
  './styles.css',
  './assets/qrcode.min.js',
  './manifest.json',
  './assets/brasao-t306.png',
  './assets/icone-192.png',
  './assets/icone-512.png',
  './assets/icone-maskable-512.png',
  './assets/icone-apple.png',
  './assets/icone-48.png',
  'https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700&family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,500;0,8..60,600;1,8..60,500&display=swap',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      /* addAll individual para não abortar tudo se um item falhar */
      /* cache: 'reload' pula o cache HTTP do navegador: guarda sempre a versão nova */
      Promise.allSettled(APP_SHELL.map((url) => cache.add(new Request(url, { cache: 'reload' }))))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith(PREFIXO) && k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  /* Fontes do Google: cache dinâmico (os .woff2 chegam de fonts.gstatic.com) */
  if (url.hostname === 'fonts.gstatic.com' || url.hostname === 'fonts.googleapis.com') {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
        return res;
      }))
    );
    return;
  }

  /* Qualquer outro endereço externo (Apps Script): nunca interceptar
     nem guardar em cache — sempre ao vivo. */
  if (url.origin !== self.location.origin) return;

  /* Arquivos do próprio site: rede primeiro, para que toda correção valha
     na hora (valor, Pix, código da página); a cópia guardada só entra sem sinal. */
  if (url.origin === self.location.origin && !/\/assets\/.*\.(png|jpg)$/.test(url.pathname)) {
    // no-cache: confere com o servidor (resposta 304 rápida se nada mudou)
    const fresco = req.mode === 'navigate' ? req : new Request(req, { cache: 'no-cache' });
    event.respondWith(
      fetch(fresco).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() =>
        caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html'))
      )
    );
    return;
  }

  /* App shell: cache primeiro, rede como reserva */
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) =>
      hit || fetch(req).then((res) => {
        if (res.ok && url.origin === self.location.origin) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => caches.match('./index.html'))
    )
  );
});
