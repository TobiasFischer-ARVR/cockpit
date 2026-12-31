// ponytail: einfacher Cache-First fuer die App-Huelle, kein Update-Handling
// ueber Versions-Diffing. Upgrade wenn's stoert: Cache-Namen bei jedem Release
// hochzaehlen (cache-v2, ...) statt CACHE hart zu pflegen.
const CACHE = "cockpit-v241"; // bei jedem Release hochzaehlen, sonst kriegt das Handy die alte Version
const DATEIEN = ["index.html", "style.css", "hilfe.js", "app.js", "manifest.json",
                 "msal-browser.min.js", "jszip.min.js", "onedrive.js",
                 "icons/icon-192.png", "icons/icon-512.png",
                 "angebot/logo.png", "angebot/satisfy.woff2", "angebot/montserrat.woff2"];

// Kein skipWaiting: der neue Worker installiert seinen Cache und bleibt
// dann im WARTESTAND stehen, bis die App ihn per Nachricht weckt (v98).
// Ohne das laedt sich die App neu, sobald Andrea zurueckwechselt - mitten
// in einem halb ausgefuellten Formular waere die Eingabe weg.
// cache: "reload" (v207): am Browser-Zwischenspeicher VORBEI laden. GitHub
// Pages erlaubt 10 Minuten Zwischenspeichern (max-age=600) - kamen zwei
// Releases kurz hintereinander, packte der neue Worker die ALTE app.js in
// seinen Cache. Danach hielt sich das Handy fuer aktuell und "Nach Update
// suchen" fand nichts mehr (Tobias 04.10.: Worker v206, App zeigte v205).
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) =>
    c.addAll(DATEIEN.map((d) => new Request(d, { cache: "reload" })))));
});

// "Jetzt laden" in der App -> jetzt uebernehmen. Danach feuert in der App
// controllerchange und sie laedt sich einmal neu.
self.addEventListener("message", (e) => {
  if (e.data === "uebernehmen") self.skipWaiting();
});

// Beim Uebernehmen alle fremden Caches wegraeumen. Das erwischt auch die
// Caches von Versionen, die nur im Wartestand standen und nie drankamen
// (zwei Releases hintereinander, ohne dass dazwischen geladen wurde).
// Nur eigene "cockpit-"-Caches: die Vorrats-App liegt auf derselben Domain (v225, 09.11.).
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith("cockpit-") && k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  // Nur GET cachen; POST /update geht immer ans Netz.
  if (e.request.method !== "GET") return;
  if (e.request.url.includes("daten/snapshot.json")) {
    // Snapshot: Netz zuerst (immer frisch, wenn der Server laeuft),
    // sonst letzter bekannter Stand - die App zeigt ohne Server dann
    // die Daten vom letzten Laden. Wie alt sie sind, steht sichtbar
    // in der Stand-Zeile ("Stand ...").
    e.respondWith(
      fetch(e.request).then((antwort) => {
        if (antwort.ok) {
          const kopie = antwort.clone();
          caches.open(CACHE).then((c) => c.put(e.request, kopie));
        }
        return antwort;
      }).catch(() => caches.match(e.request).then(
        (hit) => hit || new Response("", { status: 503 })))
    );
    return;
  }
  e.respondWith(
    caches.match(e.request).then((hit) => hit || fetch(e.request))
  );
});
