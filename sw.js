/* ============================================================
   학급관리 v3.3.44 — 오프라인 서비스워커 (sw.js)
   ------------------------------------------------------------
   · HTML(페이지 열기): 네트워크 우선 → 온라인이면 늘 최신 화면,
     연결이 안 되면(오프라인) 캐시에 저장해 둔 index.html 로 연다.
   · 정적 자산(manifest · 아이콘 · paps-guide/*.webp): 캐시 우선 →
     한 번 받은 파일은 오프라인에서도 열리고, 처음 쓸 때 받아 캐시한다.
   · 같은 주소(GET)만 다룬다. 구글 시트(Apps Script) 요청은 가로채지 않는다.
   ============================================================ */
'use strict';

var VERSION = 'v3.3.44';
var CACHE = 'class-manager-' + VERSION;
var CORE = [
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', function (ev) {
  ev.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(CORE.map(function (url) {
        return fetch(url, { cache: 'reload' }).then(function (res) {
          if (res && res.ok) return cache.put(url, res);
        }).catch(function () {});
      }));
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (ev) {
  ev.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k.indexOf('class-manager-') === 0 && k !== CACHE) return caches.delete(k);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

function isStaticAsset(url) {
  return url.pathname.indexOf('/paps-guide/') !== -1 ||
    /(?:manifest\.webmanifest|icon(?:-\d+)?\.(?:svg|png)|apple-touch-icon\.png)$/i.test(url.pathname);
}

self.addEventListener('fetch', function (ev) {
  var req = ev.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  var scopePath = '';
  try { scopePath = new URL(self.registration.scope).pathname; } catch (e) { scopePath = ''; }
  if (scopePath && url.pathname.indexOf(scopePath) !== 0) return;

  var isHtml = req.mode === 'navigate' || /\/$/.test(url.pathname) || /\.html?$/i.test(url.pathname);

  if (isHtml) {
    /* 네트워크 우선 → 실패하면 캐시 */
    ev.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          try {
            ev.waitUntil(caches.open(CACHE).then(function (c) {
              return c.put('./index.html', copy);
            }).catch(function () {}));
          } catch (e) {}
        }
        return res;
      }).catch(function () {
        return caches.match('./index.html').then(function (hit) {
          if (hit) return hit;
          return caches.match(req, { ignoreSearch: true });
        }).then(function (hit) {
          if (hit) return hit;
          return new Response(
            '<!doctype html><html lang="ko"><meta charset="utf-8"><title>학급관리</title>' +
            '<p style="font-family:sans-serif;padding:20px">오프라인 상태이고 저장된 사본이 없습니다. 인터넷에 연결한 뒤 다시 열어 주세요.</p></html>',
            { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          );
        });
      })
    );
    return;
  }

  if (isStaticAsset(url)) {
    /* 캐시 우선 → 없으면 받아서 캐시 */
    ev.respondWith(
      caches.match(req).then(function (hit) {
        if (hit) return hit;
        return fetch(req).then(function (res) {
          if (res && res.ok) {
            var copy = res.clone();
            try {
              ev.waitUntil(caches.open(CACHE).then(function (c) {
                return c.put(req, copy);
              }).catch(function () {}));
            } catch (e) {}
          }
          return res;
        });
      })
    );
  }
  /* 그 밖의 같은 주소 GET 은 가로채지 않는다 */
});
