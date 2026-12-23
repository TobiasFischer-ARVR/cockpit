// Demo der App: dieselbe app.js, aber mit erfundenen Daten.
// Trennt VOR app.js alles ab, was das Original beruehren koennte: Geraetespeicher,
// Service Worker, Netz und OneDrive. index.html laedt diese Datei nicht.
(() => {
  // Eigene Datenbank und eigene Schluessel: unter derselben Adresse teilen
  // sich sonst Demo und Original den Speicher.
  const dbOeffnen = IDBFactory.prototype.open;
  IDBFactory.prototype.open = function (name, version) {
    return dbOeffnen.call(this, "demo-" + name, version);
  };
  for (const art of ["getItem", "setItem", "removeItem"]) {
    const alt = Storage.prototype[art];
    Storage.prototype[art] = function (k, ...rest) { return alt.call(this, "demo-" + k, ...rest); };
  }
  // Der Service Worker des Originals raeumt fremde Zwischenspeicher weg.
  delete Navigator.prototype.serviceWorker;
  window.fetch = () => Promise.reject(new Error("Demo: kein Netzzugriff"));
  window.OD = {
    bereit: () => false, fehler: () => "Demo ohne OneDrive", konto: () => null,
    anmelden: () => {}, abmelden: () => {}, token: async () => null,
    graphLeise: async () => null,
    // Tut so, als haette OneDrive gespeichert, sonst warnt die App bei jedem Tippen.
    graphPutLeise: async () => true, graphRoh: async () => null,
    graph: async () => { throw new Error("Demo ohne OneDrive"); },
  };

  const vor = (tage) => {
    const d = new Date(); d.setDate(d.getDate() - tage);
    return String(d.getDate()).padStart(2, "0") + "." +
      String(d.getMonth() + 1).padStart(2, "0") + "." + d.getFullYear();
  };
  const iso = (tage) => vor(-tage).split(".").reverse().join("-");
  const kontakt = (typ, tage, aktion) =>
    ({ typ, datum: vor(tage), aktion, positiv: "", negativ: "", bemerkung: "" });
  const pitch = (tage) => kontakt("Pitch", tage, "Pitch");

  // [Name, Rating, Kategorie, Ereignisse, Pitchzeile, Zusatz fuers Brand Rating]
  // Alte Schreibweisen und eine abweichende Pitch-Kategorie mit Absicht:
  // daran laesst sich "Kategorien zusammenfassen" ausprobieren.
  const LISTE = [
    ["Beispiel Teemanufaktur", "A", "Food / Tech", [pitch(6)], { in: 4 }],
    ["Muster Kerzen", "A", "Home / Duftkerzen", [pitch(20), kontakt("FollowUp", 12, "Follow up 1")], { in: -2, kat: "Selfcare" }],
    ["Probe Naturseife", "B", "Selfcare", [pitch(3)], { in: 9 }],
    ["Demo Zimmergrün", "B", "Pflanzen / Tech", [], { in: 0 }],
    ["Fantasie Schmuck", "A", "Schmuck & Accessoires (Premium)", [pitch(30)], { in: 15 }],
    ["Erfundene Notizbücher", "B", "Papeterie", [], null],
    ["Testküche Messer", "C", "Home / Küche", [], null],
    ["Beispiel Yogamatte", "C", "Yoga", [], null],
    ["Muster Strick", "", "Kleidung", [], null],
    ["Probe Bastelbox", "", "DIY", [], null],
    ["Demo Kopfhörer", "D", "Tech", [pitch(200), pitch(90)], null],
    ["Fantasie Rucksack", "D", "Outdoor", [], null, { dgrund: "D2" }],
    ["Erfundene Limonade", "D", "Food", [], null, { dgrund: "D3" }],
    ["Testmarke Putzstein", "D", "Wasch / Putzmittel", [], null],
  ];
  const daten = () => ({
    format: 1, geaendert: new Date().toISOString(), geaendert_von: "demo",
    marken: LISTE.map(([name, rating, kategorie, events, p, mehr]) => ({
      name, quelle: "", gruppe: rating && rating + " Brands", kerninfos: {}, events,
      pitchliste: p && { rating, kategorie: p.kat || kategorie, status: "",
        letzter_kontakt: events.length ? events[events.length - 1].datum : "",
        naechste_aktion: events.length ? "Follow up" : "Pitch",
        datum_naechste_aktion: iso(p.in), zaehler: String(events.filter((e) => e.typ === "FollowUp").length), kooperation: "" },
      brandrating: { status: events.length ? "Kontaktiert" : "Neu", kategorie,
        brandfit: "⭐⭐⭐", begeisterung: "❤️❤️❤️", erfolgschance: "⭐⭐⭐",
        rating, brandbook: p ? "✔️" : "", notizen: "", ...mehr },
    })).concat({ name: "Beispiel Kaffeerösterei", quelle: "", gruppe: "A Brands", kerninfos: {}, events: [pitch(40)],
      pitchliste: { rating: "A", kategorie: "Food", status: "", letzter_kontakt: vor(40), naechste_aktion: "",
        datum_naechste_aktion: "", zaehler: "0", kooperation: "" },
      brandrating: { status: "Kontaktiert", kategorie: "Food", brandfit: "⭐⭐⭐⭐", begeisterung: "❤️❤️❤️❤️",
        erfolgschance: "⭐⭐⭐⭐", rating: "A", brandbook: "✔️", notizen: "" },
      kundenauftrag: { kennung: 1, seit: vor(8), prio: 1, checkliste: [], status: "bestaetigt" } }),
    wochenplan: { wochen: { [montag(0)]: woche(true), [montag(7)]: woche(false) } },
  });
  const montag = (plus) => { const d = new Date(); return iso(plus - (d.getDay() + 6) % 7); };
  const punkt = (id, text, unter) => ({ id, text, zustand: "offen",
    unter: (unter || []).map((t, i) => ({ id: id + "u" + i, text: t, zustand: "offen" })) });
  const woche = (voll) => ({ ziele: [], prio: [], notizen: "",
    liegen: voll ? [punkt("l1", "UGC: Rechnung vorbereiten")] : [],
    tage: [0, 1, 2, 3, 4, 5, 6].map((i) => ({ frei: i === 5, aufgaben: !voll ? []
      : i === 0 ? [punkt("a1", "UGC: Follow Ups versenden")]
      : i === 2 ? [punkt("a2", "ARK: Instagram planen", ["Bilder aussuchen", "Texte schreiben"])] : [] })) });
  const todo = (text, fertig, tage) => ({ id: text, text, fertig, termin: tage ? iso(tage) : "" });
  const autorinDaten = () => ({ kategorien: [],
    buecher: [
      { id: "b1", titel: "Buchtitel A", phase: "Lektorat", termin: iso(80), archiv: false, todos: [
        todo("Manuskript fertig", true), todo("Testleser einladen", true),
        todo("Lektorat durchgehen", false, 20), todo("Cover freigeben", false, 40)] },
      { id: "b2", titel: "Buchtitel B", phase: "Schreiben", termin: "", archiv: false, todos: [todo("Kapitel 5 schreiben", false)] },
      { id: "b3", titel: "Buchtitel C", phase: "Veröffentlicht", termin: "", archiv: true, todos: [todo("E-Book hochladen", true)] }],
    marketing: [
      { id: "m1", titel: "Cover-Enthüllung", kategorie: "Buchtitel A", termin: iso(45), archiv: false, todos: [todo("Reel drehen", false), todo("Text schreiben", false)] },
      { id: "m2", titel: "Newsletter aufsetzen", kategorie: "Allgemein", termin: "", archiv: false, todos: [todo("Anbieter wählen", false)] }],
    blogger: [
      { id: "g1", name: "Beispiel Leseecke", kanal: "@beispiel_leseecke", genre: "Fantasy", follower: "4.200", sterne: "5", rating: "A", notizen: "" },
      { id: "g2", name: "Muster Buchregal", kanal: "@muster_buchregal", genre: "Romance", follower: "1.100", sterne: "3", rating: "B", notizen: "" },
      { id: "g3", name: "Probe Seitenweise", kanal: "@probe_seitenweise", genre: "Fantasy", follower: "800", sterne: "", rating: "", notizen: "" }],
    koops: [
      { id: "k1", blogger: "g1", buch: "b1", schritt: 1, termin: iso(-1), archiv: false, verlauf: [{ schritt: 0, datum: vor(8) }] }],
  });

  const speicher = (tun) => new Promise((ok, nein) => {
    const r = indexedDB.open("cockpit", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onerror = () => nein(r.error);
    r.onsuccess = () => {
      const tx = r.result.transaction("kv", "readwrite");
      tun(tx.objectStore("kv"));
      tx.oncomplete = () => { r.result.close(); ok(); };
      tx.onerror = () => nein(tx.error);
    };
  });

  const band = document.createElement("div");
  band.id = "demoband";
  band.style.cssText = "display:flex;gap:12px;align-items:center;justify-content:center;" +
    "padding:6px 12px;background:#f2b84b;color:#1b1300;font-weight:600;font-size:13px";
  const neu = document.createElement("button");
  neu.textContent = "Neu starten";
  neu.style.cssText = "min-height:32px;padding:0 12px;border:1px solid #1b1300;" +
    "border-radius:8px;background:none;color:inherit;font:inherit;cursor:pointer";
  neu.onclick = async () => {
    if (!confirm("Alle Demo-Änderungen verwerfen?")) return;
    await speicher((kv) => { kv.clear(); kv.put(daten(), "datenstand"); kv.put(autorinDaten(), "autorin"); });
    location.reload();
  };
  band.append("DEMO 2 · nur erfundene Daten" + (window.DEMO_HINWEIS || ""), neu);
  document.body.prepend(band);

  speicher((kv) => {
    const r = kv.get("datenstand");
    r.onsuccess = () => { if (r.result) return; kv.put(daten(), "datenstand"); kv.put(autorinDaten(), "autorin"); };
  }).then(() => {
    const s = document.createElement("script");
    s.src = "app.js";
    document.body.append(s);
  }, (f) => { band.textContent = "Demo startet nicht: " + (f && f.message); });
})();
