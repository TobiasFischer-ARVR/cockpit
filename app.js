// Cockpit-PWA: Hash-Routing ueber vier Ansichten + Detail-Sheets.
//   #/            Start: Kennzahlen, Heute, Marken
//   #/ugc         UGC KPI-Dashboard: Monats-Chips, Kacheln mit Sparkline, Brand-Container
//   #/ugc/<name>  Firmen-Karten einer Brand-Gruppe
//   #/buecher     Autorin (Buchprojekte, Marketing, Blogger), eigene Datenbank
// KPI-Kachel antippen -> Sheet mit Verlaufs-Diagramm (Monatswerte).
// Firmen-Karte antippen -> Sheet mit kompletter Pitch-/Antwort-Historie.
// Daten: daten/snapshot.json (export_snapshot.py / Update-Button via server.py).

const KACHEL_TITEL = {
  marken: "Kontaktierte Marken",
  pitches: "Pitches",
  followups: "Follow-ups",
  antworten: "Antworten",
  // v234 (Bauplan Antwortarten 4, D6): aus "Davon positiv" werden drei
  // Kacheln. NEUE Schluessel - `gespraeche` steht im Altsnapshot fuer die
  // Kennenlerngespraeche, kpiWert() wuerde ihn sonst lesen.
  ant_gespraech: "Davon Gespräche",
  ant_interesse: "Davon Interesse",
  ant_absage: "Davon Absagen",
  nach_erstkontakt: "Nach Erstkontakt",
  // Seite 2 - die restlichen Zeilen aus Andreas Kennzahlen-Blatt
  nach_followup: "Nach Follow-up",
  kooperationen: "Kooperationen",
  // v234 (Codex R1 Fund 18): eigener Schluessel, ein Altsnapshot mit
  // `abschlussquote` (alte Formel ÷ Pitchliste) zeigt hier "—".
  abschlussquote_gespraeche: "Abschlussquote aus Gesprächen",
  auftragswert: "Auftragswert",     // v214: Summe brutto, Ø klein darunter
  // Ohne eigene Kachel: nur als Prozentwert oben rechts in ihrer Kachel
  // und als zweites Diagramm im Verlaufs-Sheet.
  quote_antworten: "Antwortquote",
  quote_gespraech: "Gesprächsquote",   // v234: ersetzt die Positivquote
  auftrag_schnitt: "Ø Auftragswert",   // v215: oben rechts in "Auftragswert"
};

// Zwei Seiten zu je sechs Kacheln, horizontal wischbar (Tobias 05.09.).
// v234 (D6): Kennenlerngespraeche und Kooperationsquote (dauerhaft "—")
// sind weg, dafuer Gespraeche / Interesse / Absagen.
const KACHEL_SEITEN = [
  ["marken", "pitches", "followups", "antworten", "ant_gespraech",
   "ant_interesse"],
  ["ant_absage", "nach_erstkontakt", "nach_followup", "kooperationen",
   "abschlussquote_gespraeche", "auftragswert"],
];

// Welche Kachel traegt oben rechts eine Quote.
const KACHEL_QUOTE = { antworten: "quote_antworten", ant_gespraech: "quote_gespraech",
                       auftragswert: "auftrag_schnitt" };
// Ecke und Monatstabelle: "Ø 750 €" statt nur "750 €" neben "Auftragswert".
function quoteText(k, g) {
  return (k === "auftrag_schnitt" ? "Ø " : "") + kpiText(k, kpiWert(g, k));
}

// Kleine Zeilen unter dem Wert (C7, Tobias 31.10./01.11.), in der Kachel
// untereinander, in der Monatstabelle des Verlaufs mit " · " verbunden.
// Netto erst beim Zeichnen: gesamt traegt nur brutto, der Satz steht in den
// Einstellungen (ustSatz). Leere Liste = keine Zeile.
const KACHEL_UNTER = {
  // v233 (F2): netto aus der Summe samt behaltener Betraege, sobald sie > 0 ist
  auftragswert: (g) => {
    const u = ustSatz(), summe = (g.umsatz || 0) + (g.umsatzBehalten || 0);
    return summe > 0 && u
      ? ["netto " + kpiText("umsatz", summe / (1 + u / 100))] : [];
  },
  // v234 (D5): Kohorte - von den Gespraechen des Zeitraums abgeschlossen
  abschlussquote_gespraeche: (g) => !("gespr_kohorte" in g) ? [] :
    [g.gespr_abgeschlossen + " von " + g.gespr_kohorte +
     (g.gespr_kohorte === 1 ? " Gespräch" : " Gesprächen") + " abgeschlossen"],
};

// Quoten in PROZENTPUNKTEN (0-100), nicht als Bruch: das Verlaufs-Diagramm
// rechnet seine Gitterlinien in ganzen Schritten, bei Werten unter 1 haette
// es nur die Linien 0 und 1 gezogen.
function quote(a, b) {
  return b > 0 ? Math.round((a / b) * 1000) / 10 : null;
}

// Kennzahlen, die nicht im Snapshot stehen, sich aber vollstaendig aus ihm
// rechnen. Die beiden Quotenformeln sind aus Andreas echten Monatswerten
// zurueckgerechnet und ueber alle vier Monate gegengeprueft (05.09.):
// 3/28 · 3/23 · 5/46 · 5/20 bzw. 2/3 · 1/3 · 1/5 · 2/5.
// ACHTUNG: Ablaufplan.md nennt fuer die Antwortquote noch "=B7/B4"
// (Antworten je Marke). Das galt vor dem Einfuegen der Zeile
// "Anzahl Pitches" am 30.08. - seither sind es die Kontakte im Nenner.
// "nach_followup" stand hier bis v76 als (antworten - nach_erstkontakt).
// Das war falsch: eine Antwort, deren Pitch im Vormonat lag, faellt aus
// BEIDEN Kategorien (siehe kpis_pro_marke in ugc_core.py) - die Differenz
// hat sie dann stillschweigend den Follow-ups zugeschlagen. Der Snapshot
// liefert den Wert seit dem Fix selbst; fehlt er in einem alten Snapshot,
// zeigt die Kachel ehrlich "—" statt einer geratenen Zahl.
const KPI_ABGELEITET = {
  quote_antworten: (g) => quote(g.antworten, g.pitches + g.followups),
  // v234: keine Kachel mehr (die Ecke zeigt quote_gespraech). Bleibt als
  // Rechnung stehen: positiv = Gespraech + Interesse, test_kpi haelt damit
  // den Port gegen Andreas alte Monatswerte fest.
  quote_positiv:   (g) => quote(g.positiv, g.antworten),
  // v234: Gespraeche ÷ Antworten (ersetzt die Positivquote in der Kachel)
  quote_gespraech: (g) => "ant_gespraech" in g ? quote(g.ant_gespraech, g.antworten) : null,
  // C7 (Tobias 31.10.): die Zaehler setzt kpiZeitraum (abschluesse, umsatz).
  // Fehlen sie (alter Snapshot ohne Datenstand), bleibt es bei "—" - der
  // `in`-Test verhindert quote(undefined, n) = NaN. Quote darf ueber 100 %
  // liegen: Auftraege ohne Pitch zaehlen mit. Auftragswert = Summe brutto
  // (v214, Tobias 01.11.: die Summe gross, Ø klein darunter); ohne Abschluss
  // ehrlich 0 €, ohne Zaehler (alter Snapshot) "—".
  // v234 (D5, vorlaeufig): Abschlussquote aus Gespraechen = abgeschlossene
  // Gespraeche der Kohorte ÷ Gespraeche im Zeitraum (abschlussquoteGespraeche).
  // Ersetzt v215 (Abschluesse ÷ Pitchliste von heute).
  abschlussquote_gespraeche: (g) => "gespr_kohorte" in g
    ? quote(g.gespr_abgeschlossen, g.gespr_kohorte) : null,
  // v233 (E6/F2): + behaltene Betraege abgebrochener, bestaetigter Auftraege.
  // Ø (auftrag_schnitt) bleibt nur aus Abschluessen.
  auftragswert:    (g) => "abschluesse" in g ? g.umsatz + (g.umsatzBehalten || 0) : null,
  auftrag_schnitt: (g) => g.abschluesse ? g.umsatz / g.abschluesse : null,
};

const KPI_EINHEIT = { quote_antworten: " %", quote_positiv: " %", quote_gespraech: " %",
                      abschlussquote_gespraeche: " %",
                      auftragswert: " €", umsatz: " €", auftrag_schnitt: " €" };

// Ohne Datenquelle: Kennzahlen, die nicht im Datenstand stehen, zeigen
// einen Platzhalter - eine 0 waere eine Behauptung. (Bis v233 betraf das
// Kennenlerngespraeche und die Kooperationsquote; die Kacheln sind seit
// v234 weg.) Auftragswert und
// Abschlussquote kommen seit C7 (v213) aus den abgeschlossenen Auftraegen.
function kpiWert(gesamt, schluessel) {
  if (schluessel in gesamt) return gesamt[schluessel];
  const f = KPI_ABGELEITET[schluessel];
  return f ? f(gesamt) : null;
}

// Umsatzsteuersatz in Prozentpunkten (C7). Erste Einstellung im DATENSTAND
// statt im Geraet: alle Geraete sollen dieselbe Netto-Zahl zeigen. Die
// Vorgabe bleibt im Code und wird beim Lesen NICHT angelegt (wie
// scanZielbild). ponytail: EIN Satz fuer alle Auftraege, rueckwirkend
// (Tobias 31.10.) - Satz je Auftrag erst, wenn ein Wechsel Kleinunternehmer
// <-> Regelbesteuerung ansteht.
const UST_SAETZE = [19, 7, 0];
function ustSatz() {
  const u = datenstand && datenstand.einstellungen && datenstand.einstellungen.ust;
  return Number.isFinite(u) && u >= 0 ? u : 19;
}

function kpiText(schluessel, wert) {
  if (wert === null || wert === undefined) return "—";
  const einheit = KPI_EINHEIT[schluessel] || "";
  // Euro ganzzahlig mit Tausenderpunkt (C7): "1.251 €" statt "1250.5 €".
  return (einheit === " €"
    ? wert.toLocaleString("de-DE", { maximumFractionDigits: 0 })
    : String(wert)) + einheit;
}

// ------------------------------------------- KPI aus dem Datenstand (v87)
// Bis v86 zeigten die Kacheln stur `snap.zeitraeume[].gesamt` - also den
// Stand des letzten PC-Exports. Ein "✓ erledigt" in der App landete im
// Datenstand und im Word-Book, aber an keiner Kachel (Tobias 06.09.:
// "der Follow-up zählt nicht hoch"). Betroffen waren alle sechs Zähler;
// Follow-up war nur die Aktion, die er gemacht hatte.
//
// Exakt derselbe Fehler wie am 02.09. eine Ebene höher. Damals für die
// Historie gelöst (historieAktuell), die Kacheln blieben außen vor.
//
// Gezählt wird auf `m.events` ROH - bewusst NICHT über historieAktuell().
// Das war der erste Versuch und der Rundlauf-Test hat ihn widerlegt: die
// Entdopplung dort wirft Ereignisse weg, die der PC zählt, und die App
// kam auf 60 statt 62 Follow-ups. Die Entdopplung ist für die ANZEIGE
// richtig (dieselbe Zeile nicht zweimal zeigen), für die ZÄHLUNG wäre sie
// eine zweite, abweichende Semantik - und die erzeugte Excel würde am PC
// und am Handy verschiedene Zahlen tragen.
// `m.events` ist ohnehin die vollständige Liste: der Import füllt sie aus
// dem Word-Book, "✓ erledigt" hängt direkt an. Genau deshalb zählt die
// Kachel jetzt hoch.
//
// (Die 60/62-Differenz war KEIN Rechenfehler, sondern echte Dubletten in
// zwei Brand-Books - siehe Projektnotiz, eigener Befund.)
//
// Portiert aus ugc_core.kpis_pro_marke - Zähl-Definitionen dort, sie sind
// mit Andrea abgestimmt und über vier Monate gegengerechnet. test_kpi.js
// prüft den Port gegen die echten Snapshot-Zahlen.

// Unlesbare Daten zählen nirgends mit (wie `dt is None` auf der PC-Seite).
// datumWert() liefert für Unlesbares 1e12 - das fiele sonst als "ganz spät"
// in die Rückblick-Schleife und könnte letzterKontakt verfälschen.
function eventDatum(e) {
  const d = datumWert(e && e.datum);
  return d < 1e12 ? d : null;
}

// Ereignistypen, die als KONTAKT mit der Marke gelten (Tobias/Andrea
// 14.09., bestätigt 16.09.): "Kontakt = Pitch, Follow-up oder
// Creatorpool-Prüfung". "Rückantworten prüfen" gehört NICHT dazu und
// erzeugt gar kein Ereignis.
const KONTAKT_TYPEN = ["Pitch", "FollowUp", "Creatorpool"];

// Zählt dieses Ereignis als Kontakt? EINE Stelle statt vier.
// Vor dem 16.09. stand ("Pitch", "FollowUp") an sechs Stellen verstreut
// (vier in ugc_core.py, zwei hier) - ein neuer Typ wäre aus jeder
// Zählung gefallen, ohne dass irgendwo etwas rot wird. Das Gegenstück
// in ugc_core.py heißt ist_kontakt() und muss mitwandern.
//
// Die "einmal je Monat"-Regel steckt NICHT hier, sondern im
// Zeitraum-Filter davor: "kontaktiert" ist ein Ja/Nein je Zeitraum.
function istKontakt(e) {
  return KONTAKT_TYPEN.indexOf(e.typ) !== -1;
}

// Kennzahlen EINER Marke für einen Zeitraum. Gibt null zurück, wenn die
// Marke im Zeitraum gar nichts hatte - dann taucht sie auch nicht auf.
// v234: `m` (die Marke) fuer die Antwortart - ein altes X liest seine
// Einordnung aus m.antwortEinordnung.
function kpiMarke(ereignisse, von, bis, m) {
  const gueltig = ereignisse.filter((e) => eventDatum(e) !== null);
  const drin = (e) => {
    const d = eventDatum(e);
    return d >= von && d <= bis;
  };
  const imZeitraum = gueltig.filter(drin);
  if (!imZeitraum.length) return null;
  const vomTyp = (t) => imZeitraum.filter((e) => e.typ === t);
  const antworten = vomTyp("Antwort");

  // Der Rückblick geht bewusst über die GANZE Historie, nicht nur über den
  // Zeitraum (PC-Fix vom 05.09., gefunden an Woodwatch: Pitch 29.06.,
  // Antwort 01.07.). Sonst stünde eine Antwort ohne Vorgeschichte da und
  // fiele aus BEIDEN Kategorien heraus.
  // Bei gleichem Datum kommt der Kontakt vor der Antwort - man kann nicht
  // antworten, bevor gepitcht wurde (_chronologisch auf der PC-Seite).
  const sortiert = [...gueltig].sort((a, b) =>
    (eventDatum(a) - eventDatum(b)) ||
    ((a.typ === "Antwort" ? 1 : 0) - (b.typ === "Antwort" ? 1 : 0)));
  let nachErst = 0, nachFu = 0, letzterKontakt = null;
  for (const e of sortiert) {
    if (istKontakt(e)) {
      letzterKontakt = e.typ;
    } else if (e.typ === "Antwort" && drin(e)) {
      // Eine Antwort ohne jeden vorherigen Kontakt bleibt bewusst in
      // keiner der beiden Kategorien - sie zu erfinden wäre schlimmer.
      // Creatorpool zählt wie ein Erstkontakt (Tobias, 16.09.): eine
      // Antwort danach ist "nach Erstkontakt", nicht "nach Follow-up".
      // Eine dritte Kategorie wurde ausdrücklich verworfen.
      if (letzterKontakt === "Pitch" || letzterKontakt === "Creatorpool") {
        nachErst++;
      } else if (letzterKontakt === "FollowUp") nachFu++;
    }
  }
  return {
    // Eine Antwort ist KEIN Kontakt - die kommt von der Marke (Andrea 24.08.)
    kontaktiert: imZeitraum.some(istKontakt),
    pitches: vomTyp("Pitch").length,
    followups: vomTyp("FollowUp").length,
    antworten: antworten.length,
    // v234: drei Arten. `positiv` = Gespraech + Interesse bleibt NUR fuer
    // den Excel-Export (KENNZAHL_LABELS.positiv) und den Markenfilter.
    ant_gespraech: antworten.filter((e) => antwortArt(e, m) === "gespraech").length,
    ant_interesse: antworten.filter((e) => antwortArt(e, m) === "interesse").length,
    ant_absage: antworten.filter((e) => antwortArt(e, m) === "absage").length,
    positiv: antworten.filter((e) => istZusage(e, m)).length,
    nach_erstkontakt: nachErst,
    nach_followup: nachFu,
  };
}

const KPI_SUMMEN = ["pitches", "followups", "antworten", "positiv",
                    "ant_gespraech", "ant_interesse", "ant_absage",
                    "nach_erstkontakt", "nach_followup"];

// Ein Zeitraum, frisch gerechnet: {gesamt, marken}. `historien` ist die
// vorbereitete Liste [{marke, ereignisse}], damit historieAktuell() nicht
// je Zeitraum erneut läuft.
// Abschluesse einer Marke (C7, Tobias 31.10.): abgeschlossener Auftrag MIT
// Umsatz > 0, gezaehlt am Enddatum a.ende. Ohne Betrag kein Abschluss - seit
// v197 landet auch ein geplatzter Auftrag in m.auftraege. Der Altwert
// "kundenpflege" (bis v196) kann keinen Umsatz tragen und bleibt draussen.
// Form wie ein Ereignis ({datum}), damit eventDatum() und die Datums-
// Schleifen ihn lesen; unlesbares Ende zaehlt nirgends. EINE Regel fuer
// kpiZeitraum, kpiNachrechnen und zeitraeumeAusDatenstand.
function abschluesse(marke) {
  return ((marke && marke.auftraege) || [])
    .filter((a) => a && a.ausgang === "abgeschlossen" && Number(a.umsatz) > 0)
    .map((a) => ({ datum: a.ende, umsatz: Number(a.umsatz) }))
    .filter((a) => eventDatum(a) !== null);
}
// Behaltene Betraege (v233, E6): abgebrochener Auftrag mit Merker
// umsatzZaehlt (Status "bestaetigt" + Betrag beim Abbruch). Zaehlt im
// Auftragswert am Abbruchtag, NIE als Abschluss. Altbestand ohne Merker
// zaehlt nicht. Form wie abschluesse(), dieselben drei Leser.
function behalteneBetraege(marke) {
  return ((marke && marke.auftraege) || [])
    .filter((a) => a && a.ausgang !== "abgeschlossen" && a.umsatzZaehlt === true &&
                   Number(a.umsatz) > 0)
    .map((a) => ({ datum: a.ende, umsatz: Number(a.umsatz) }))
    .filter((a) => eventDatum(a) !== null);
}

// Abschlussquote aus Gespraechen (v234, D5 vorlaeufig, Codex R1 Fund 16/17).
// DIE EINZIGE Stelle der Formel. Nenner: Gespraech-Antworten mit Datum im
// Zeitraum (gezaehlt im Monat des GESPRAECHS). Zaehler: davon die, bei denen
// der ERSTE "hinein" ab dem Gespraechsdatum (gleicher Tag zaehlt) und vor dem
// naechsten Gespraech derselben Marke eine Kennung K hat und in m.auftraege
// ein Auftrag K abgeschlossen mit Umsatz > 0 steht - egal wann bis heute.
// Ueber die Kennung, nicht ueber abschluesse(): Folgeauftraege aus der
// Kundenpflege zaehlen so nicht fuer das alte Gespraech. Ein Interesse
// dazwischen unterbricht NICHT: Gespraech 01.10. -> Interesse 20.10. ->
// Auftrag 25.10. abgeschlossen = Gespraech abgeschlossen (Tobias 25.11.).
// Grenze ist nur das naechste Gespraech. Auftraege ohne Gespraech zaehlen
// nie (N2).
// Kennung fehlt (vor v191) = 1, wie auftragsverlaufGruppen().
function abschlussquoteGespraeche(marken, von, bis) {
  let gespraeche = 0, abgeschlossen = 0;
  for (const m of marken || []) {
    const gs = ((m && m.events) || [])
      .filter((e) => e && e.typ === "Antwort" && eventDatum(e) !== null &&
                     antwortArt(e, m) === "gespraech")
      .sort((a, b) => eventDatum(a) - eventDatum(b));
    gs.forEach((g, i) => {
      const d = eventDatum(g);
      if (d < von || d > bis) return;
      gespraeche++;
      const bis2 = i + 1 < gs.length ? eventDatum(gs[i + 1]) : Infinity;
      const hin = ((m.kundenauftragHistorie) || [])
        .filter((h) => h && h.richtung === "hinein" && datumWert(h.datum) < 1e12 &&
                       datumWert(h.datum) >= d && datumWert(h.datum) < bis2)
        .sort((a, b) => datumWert(a.datum) - datumWert(b.datum))[0];
      if (!hin) return;
      const k = Number(hin.kennung) || 1;
      if ((m.auftraege || []).some((a) => a && (Number(a.kennung) || 1) === k &&
            a.ausgang === "abgeschlossen" && Number(a.umsatz) > 0)) abgeschlossen++;
    });
  }
  return { gespraeche, abgeschlossen };
}

function kpiZeitraum(historien, von, bis) {
  const gesamt = { marken: 0, abschluesse: 0, umsatz: 0, umsatzBehalten: 0 };
  const kohorte = abschlussquoteGespraeche(historien.map((h) => h.marke), von, bis);
  gesamt.gespr_kohorte = kohorte.gespraeche;
  gesamt.gespr_abgeschlossen = kohorte.abgeschlossen;
  for (const k of KPI_SUMMEN) gesamt[k] = 0;
  // ruhig = ohne Aktivitaet im Zeitraum. Zaehlt nirgends mit, steht aber in der
  // Markenliste der Startseite (Tobias 23.12.: immer alle Marken zeigen).
  const marken = [], ruhig = [];
  const leer = { kontaktiert: false };
  for (const k of KPI_SUMMEN) leer[k] = 0;
  for (const { marke, ereignisse } of historien) {
    // C7: VOR der Pruefung auf Aktivitaet - ein Auftrag ohne Pitch zaehlt auch in einem
    // Monat, in dem die Marke sonst nichts hatte (Tobias 31.10.).
    for (const a of abschluesse(marke)) {
      const d = eventDatum(a);
      if (d < von || d > bis) continue;
      gesamt.abschluesse++;
      gesamt.umsatz += a.umsatz;
    }
    for (const a of behalteneBetraege(marke)) {
      const d = eventDatum(a);
      if (d >= von && d <= bis) gesamt.umsatzBehalten += a.umsatz;
    }
    const aktiv = kpiMarke(ereignisse, von, bis, marke);
    const k = aktiv || leer;
    if (k.kontaktiert) gesamt.marken++;
    for (const feld of KPI_SUMMEN) gesamt[feld] += k[feld];
    // `gruppe` ist der ORDNERNAME der Word-Datei, und die Gruppenliste auf
    // dem Dashboard gruppiert danach. Bis v121 kam der Wert ausschliesslich
    // vom PC-Import (export_snapshot.py rechnet ihn aus dem Dateipfad) - die
    // App selbst hat ihn NIE geschrieben. Folge: Rating gewechselt, Datei
    // verschoben, Kerninfos im Word nachgezogen - und die Liste zeigte
    // trotzdem den alten Buchstaben, bis am PC importiert wurde.
    // Gefunden von Tobias am 13.09. beim ersten echten Rating-Wechsel.
    //
    // `bookordner` weiss es besser, sobald die App die Datei selbst angelegt
    // oder verschoben hat - dieselbe Quelle, aus der bookPfad() den Pfad
    // baut. Ist er nicht gesetzt (Andreas gewachsene Books, die die App nie
    // angefasst hat), bleibt der importierte Wert stehen.
    //
    // BEWUSST NICHT auf m.brandrating.rating zurueckgefallen wie bookPfad():
    // das waere eine Behauptung ueber den Ablageort, die niemand geprueft
    // hat. Weichen Rating und Ordner auseinander (Landpark, urbanjngl am
    // 11.09.), soll genau das sichtbar bleiben.
    // `rating` ist die BEWERTUNG, nicht der Ordner (v125). Bis hierher las
    // der Rating-Filter aus snap.kerninfos - einem Wert, den nur der
    // PC-Import schreibt. Stellte Andrea eine Marke in der App von A auf C,
    // wanderte sie in der Gruppenliste sofort nach "C Brands", war ueber
    // "Rating = C" aber erst nach dem naechsten Import zu finden.
    //
    // BEWUSST NICHT bookordner wie bei `gruppe`: der sagt, WO die Datei
    // liegt. Rating und Ordner duerfen auseinanderlaufen (Landpark,
    // urbanjngl am 11.09.) - ein Filter namens "Rating" muss die Bewertung
    // nehmen, sonst versteckt er genau diese Faelle.
    (aktiv ? marken : ruhig).push({ name: marke.name, quelle: marke.quelle || "",
                  rating: marke.brandrating
                    ? String(marke.brandrating.rating || "").trim() : "",
                  // D1-D3 bleiben in der Uebersicht EINE Gruppe "D Brands"
                  gruppe: (marke.bookordner
                    ? bookOrdnerName(marke.bookordner)
                    : (marke.gruppe || "")).replace(/^(D Brands)\/D[1-3]$/, "$1"), ...k });
  }
  return { gesamt, marken, ruhig };
}

// Schreibt die frisch gerechneten Werte IN den geladenen Snapshot.
// Absicht: jeder Leser von `z.gesamt` bekommt sie automatisch - die
// Kacheln, das Verlaufs-Diagramm UND der Excel-Export (xlsxKennzahlen).
// Hätte ich nur die Anzeige korrigiert, zeigte die App andere Zahlen als
// die erzeugte Excel - genau die Sorte Divergenz, die heute schon zweimal
// aufgefallen ist (v84 Rating-Felder, v86 Vorlage-Ordner).
// Der Snapshot wird nie zurückgeschrieben, die Änderung bleibt im Speicher.
// Idempotent: rechnet immer aus den Quellen, nicht aus dem Vorstand.
function kpiNachrechnen() {
  if (!snap || !Array.isArray(snap.zeitraeume)) return;
  if (!datenstand || !Array.isArray(datenstand.marken)) return;  // Rückfall
  const historien = datenstand.marken.map((marke) => ({
    marke, ereignisse: marke.events || [],
  }));
  // Jüngstes Ereignis überhaupt - der "Gesamt"-Zeitraum endet im Snapshot
  // am letzten Ereignis ZUM EXPORTZEITPUNKT. Ohne das Nachziehen fiele ein
  // heute erledigter Follow-up aus der Gesamtspalte heraus, während die
  // Monatskachel ihn zeigt.
  // C7: auch Auftragsenden - sonst fiele ein heute abgeschlossener Auftrag
  // ohne spaeteres Ereignis aus "Gesamt".
  let juengste = 0;
  for (const { marke, ereignisse } of historien)
    for (const e of [...ereignisse, ...abschluesse(marke), ...behalteneBetraege(marke)])
      juengste = Math.max(juengste, eventDatum(e) || 0);

  // v234: der Nenner "Pitchliste von heute" (v215) ist mit der
  // Abschlussquote aus Gespraechen entfallen (Kohorte in kpiZeitraum).
  snap.zeitraeume.forEach((z, i) => {
    if (i === 0 && juengste > datumWert(z.ende)) z.ende = isoZuDe(juengste);
    const { gesamt, marken, ruhig } = kpiZeitraum(historien, datumWert(z.start),
                                                      datumWert(z.ende));
    z.gesamt = gesamt;
    z.marken = marken;
    z.ruhig = ruhig;
  });
  // Neue Monate legt diese Rechnung nicht an - das macht seit S1
  // zeitraeumeAusDatenstand(), aufgerufen in laden(). Bis dahin galt:
  // läuft der Monat um, ohne dass am PC exportiert wurde, fehlt die
  // Monatskachel.
}

// Sortierzahl (JJJJMMTT) zurück ins deutsche Datum - Gegenstück zu
// datumWert(), nur für die Gesamt-Zeitraumgrenze gebraucht.
function isoZuDe(wert) {
  const t = String(wert);
  return t.slice(6, 8) + "." + t.slice(4, 6) + "." + t.slice(0, 4);
}

// ---------------------------------------------------------------- S1
// Die Monatsliste aus dem DATENSTAND ableiten statt aus snapshot.json.
//
// Spiegel von export_snapshot.monats_zeitraeume(): "Gesamt" plus ein
// Zeitraum je Kalendermonat vom fruehesten bis zum spaetesten Ereignis.
// Die Zahlen bleiben leer - die traegt kpiNachrechnen() gleich danach ein,
// fuer abgeleitete wie fuer importierte Zeitraeume derselbe Weg.
//
// Damit faellt die letzte Sonderrolle des Snapshots weg: alles andere, was
// er enthielt (Historie, Kerninfos), liegt laengst im Datenstand und wird
// dort ohnehin als Overlay darueber gelegt.
//
// Ungueltige Daten bleiben draussen: eventDatum() gibt bei unlesbarem Text
// null zurueck statt der 1e12 aus datumWert(). Ohne das erzeugte ein
// vertipptes Jahr Chips bis ins Jahr 33658 (Codex, 19.09.).
const MONATE = ["Jan", "Feb", "Mrz", "Apr", "Mai", "Jun",
                "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];

function zeitraeumeAusDatenstand(marken) {
  let min = 0, max = 0;
  for (const m of marken || []) {
    // C7: ein Monat nur mit Abschluss bekommt seinen Chip. Abweichung vom
    // PC-Spiegel monats_zeitraeume (kennt keine Auftraege) - test_s1 Abschnitt 6.
    for (const e of [...((m && m.events) || []), ...abschluesse(m), ...behalteneBetraege(m)]) {
      const d = eventDatum(e);
      if (!d) continue;
      if (!min || d < min) min = d;
      if (d > max) max = d;
    }
  }
  if (!min) return [];   // kein einziges lesbares Datum -> nichts ableitbar
  const leer = () => ({ gesamt: {}, marken: [] });
  const liste = [{ label: "Gesamt", start: isoZuDe(min), ende: isoZuDe(max),
                   ...leer() }];
  let jahr = Math.floor(min / 10000), monat = Math.floor(min / 100) % 100;
  const endJahr = Math.floor(max / 10000), endMonat = Math.floor(max / 100) % 100;
  // Kappung bei 36 Monaten, wie am PC: ein Jahres-Tippfehler (2028 statt
  // 2026) soll keine hunderte leeren Chips erzeugen.
  for (let n = 0; n < 36; n++) {
    const mm = String(monat).padStart(2, "0");
    // Tag 0 des Folgemonats = letzter Tag dieses Monats. Kennt Schaltjahre.
    const letzter = String(new Date(jahr, monat, 0).getDate()).padStart(2, "0");
    liste.push({
      label: MONATE[monat - 1] + " " + jahr,
      start: "01." + mm + "." + jahr,
      ende: letzter + "." + mm + "." + jahr,
      ...leer(),
    });
    if (jahr > endJahr || (jahr === endJahr && monat >= endMonat)) break;
    monat++;
    if (monat > 12) { jahr++; monat = 1; }
  }
  return liste;
}

const SVG_NS = "http://www.w3.org/2000/svg";

let snap = null;
let ladefehler = null;
// Gesetzt von laden(), wenn der eingestellte Ordner nicht erreichbar war.
// null = in Ordnung oder gar nicht angemeldet.
let datenPfadFehler = null;
let zi = 0; // gewaehlter Zeitraum-Index (0 = Gesamt), bleibt beim Navigieren erhalten

function el(tag, klasse, text) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text !== undefined) e.textContent = text;
  return e;
}

// Warnkarte fuer einen ins Leere zeigenden Ordner (v90). Gibt null
// zurueck, wenn alles in Ordnung ist - der Aufrufer haengt sie einfach an.
// Sie ist ANTIPPBAR und fuehrt direkt in die Einstellungen: eine Warnung,
// die nicht sagt was zu tun ist, ist nur halb so viel wert.
function pfadWarnung() {
  if (!datenPfadFehler) return null;
  const k = el("div", "karte block warnung tippbar");
  const kopf = el("div", "kopf");
  kopf.append(el("span", "pill", "⚠ Achtung"));
  k.append(kopf, el("div", "titel", "Daten-Ordner nicht erreichbar"),
    el("div", "kontext", datenPfadFehler + " Zum Ändern hier tippen."));
  k.onclick = () => sheetEinstellungen("OneDrive");
  return k;
}

// Hinweiszeile "in Word geaendert" (v123). Gibt null zurueck, wenn nichts
// anliegt - der Aufrufer haengt sie einfach an.
//
// WEGKLICKBAR, und das ist keine Bequemlichkeit: Andrea kann den PC-Import
// nicht selbst ausloesen, das kann nur Tobias. Ein Hinweis, der bis zum
// Import stehen bleibt, ist fuer sie also einer, den sie NIE wegbekommt -
// nach drei Tagen Tapete, nach einer Woche unsichtbar. Genau so ist das
// 4-Sekunden-Sicherungsbanner am 04.09. gestorben, nur andersherum.
//
// Weggeklickt wird auf den cTag gemerkt: dieselbe Aenderung bleibt weg,
// eine NEUE holt die Zeile von selbst zurueck. Dadurch kann sie nicht zur
// Tapete werden, und es braucht keine Ruecksetz-Logik.
//
// Die Meldung nannte bis v153 nur die Tatsache, keine Handlung (Tobias
// 14.09.): "bitte am PC einlesen" waere eine Aufforderung an jemanden
// gewesen, der sie nicht ausfuehren kann. Seit v142 KANN Andrea sie
// ausfuehren - deshalb nennt die Meldung jetzt den Knopf.
function bookAenderungZeile() {
  const weg = einst.bookHinweisWeg || {};
  const namen = [...bookGeaendert].filter(([n, c]) => weg[n] !== c)
    .map(([n]) => n);
  if (!namen.length) return null;
  const k = el("div", "karte block warnung");
  const kopf = el("div", "kopf");
  kopf.append(el("span", "pill", "ℹ Hinweis"));
  const zu = el("button", "chip", "✕");
  zu.onclick = (e) => {
    e.stopPropagation();
    const w = einst.bookHinweisWeg || {};
    for (const [n, c] of bookGeaendert) w[n] = c;
    einst.bookHinweisWeg = w;
    localStorage.setItem(EINST_KEY, JSON.stringify(einst));
    k.remove();
  };
  kopf.append(zu);
  k.append(kopf, el("div", "titel", namen.length === 1
      ? "1 Brand-Book ist noch nicht gelesen"
      : `${namen.length} Brand-Books sind noch nicht gelesen`),
    el("div", "kontext",
      namen.join(", ") + " — „⭳ Aus Brand-Books aktualisieren“ in den " +
      "Einstellungen holt den Stand."));
  return k;
}

// "Nur auf diesem Geraet" als BLEIBENDE Karte (v124, Backlog 8).
//
// Vorher war das ein Banner: vier Sekunden, dann weg. Am 04.09. genau so
// uebersehen - Andrea arbeitete danach WOCHENLANG ohne Cloud-Kopie, ohne es
// zu merken. Ein Warnhinweis, der von selbst verschwindet, warnt nur den,
// der zufaellig gerade hinsieht.
//
// Der Merker liegt in einst (Geraet), nicht im Datenstand: "meine Kopie ist
// nicht in der Cloud" ist eine Aussage ueber DIESES Geraet. Und er ueberlebt
// den Neustart - der Fehler tat es schliesslich auch.
//
// ABSICHTLICH NICHT WEGKLICKBAR - anders als bookAenderungZeile(). Der
// Unterschied ist nicht Geschmack, sondern die Regel dahinter: Einen
// Hinweis, dessen Ursache man selbst beseitigen kann, darf man nicht
// wegwischen koennen. Hier kann Andrea etwas tun (anmelden, Ordner
// pruefen).
//
// NACHGEZOGEN 23.09. (v154): Hier stand ", beim Word-Hinweis nicht (nur
// Tobias kann importieren)". Das gilt seit v142 nicht mehr - Andrea hat
// den Knopf selbst. Der Word-Hinweis bleibt trotzdem wegklickbar: er
// meldet keinen Fehler, sondern einen Rueckstand, und ein neuer cTag
// holt ihn ohnehin von selbst zurueck.
// Befund 9 (Großtest 04.10.): Dieses Geraet zeigt einen AELTEREN Stand als
// OneDrive (Geraetespeicher hatte abgelehnt, Start ohne OneDrive). Dann darf
// KEIN Weg nach datenstand.json schreiben - weder das normale Speichern noch
// "Jetzt sichern" (Codex, Diff-Review 04.10.: der Knopf umging die Sperre).
// Kurzschluss: ohne Merker wird datenstandQuelle gar nicht angefasst.
function geraetStandGesperrt() {
  return Boolean(einst && einst.geraetVeraltet) && datenstandQuelle === "Gerät" &&
    String((datenstand && datenstand.geaendert) || "") < String(einst.geraetVeraltet);
}

function wolkenWarnung() {
  // Befund 9 (Großtest 04.10.): aelterer Geraetestand, OneDrive nicht da.
  if (geraetStandGesperrt()) {
    const v = el("div", "karte block warnung tippbar");
    const vk = el("div", "kopf");
    vk.append(el("span", "pill", "⚠ Achtung"));
    v.append(vk, el("div", "titel", "Älterer Stand — Eintragen gesperrt"),
      el("div", "kontext",
        "Auf diesem Gerät liegt ein älterer Stand als in OneDrive. Bitte mit "
        + "Internet die App neu öffnen, dann ist alles wieder da."));
    v.onclick = () => sheetEinstellungen("Sicherung");
    return v;
  }
  if (!einst.cloudFehlt) return null;
  const k = el("div", "karte block warnung tippbar");
  const kopf = el("div", "kopf");
  kopf.append(el("span", "pill", "⚠ Achtung"));
  k.append(kopf, el("div", "titel", "Nur auf diesem Gerät gesichert"),
    el("div", "kontext",
      "Die letzte Änderung ist nicht in OneDrive angekommen. Geht das "
      + "Gerät verloren, sind die Einträge weg. Zum Prüfen hier tippen."));
  k.onclick = () => sheetEinstellungen("Sicherung");
  return k;
}

// Unlesbarer Brand-Book-Ordner als BLEIBENDE Karte (v181, Backlog 42).
// Voraussetzung dafuer, dass das Import-Banner derselben Stoerung nur noch
// einmal kommt: ohne Karte waere nach dem ersten Banner das einzige Signal
// weg - und Word-Aenderungen in diesem Ordner blieben still ungelesen.
// Ephemer wie bestandFehler: der naechste Importlauf setzt es neu.
let importOrdnerFehlt = [];
function ordnerWarnung() {
  if (!importOrdnerFehlt.length) return null;
  const k = el("div", "karte block warnung tippbar");
  const kopf = el("div", "kopf");
  kopf.append(el("span", "pill", "⚠ Achtung"));
  k.append(kopf, el("div", "titel",
      "Brand-Book-Ordner nicht lesbar: " + importOrdnerFehlt.join(", ")),
    el("div", "kontext",
      "Änderungen in diesen Books werden nicht eingelesen. "
      + "Zum Prüfen hier tippen."));
  k.onclick = () => sheetEinstellungen("OneDrive");
  return k;
}

// Offene Standwahl als BLEIBENDE Karte (v136) - gleiche Regel wie bei der
// Wolken-Warnung: nicht wegklickbar, weil Andrea die Ursache selbst
// beseitigen kann (naemlich durch Entscheiden). Antippen holt die Frage
// zurueck, statt sie nur zu beschreiben.
function standWahlWarnung() {
  if (!standWahlOffen) return null;
  const k = el("div", "karte block warnung tippbar");
  const kopf = el("div", "kopf");
  kopf.append(el("span", "pill", "⚠ Achtung"));
  k.append(kopf, el("div", "titel", "Datenstand noch nicht entschieden"),
    el("div", "kontext",
      "Zwei Stände unterscheiden sich. Es wurde nichts "
      + "übernommen und nichts gespeichert. Zum Entscheiden hier tippen."));
  k.onclick = () => abgleichBeiRueckkehr();
  return k;
}

// Hat der letzte Bestandslauf FEHLER gefunden? Traegt die Warnkarte.
//
// Modulweit und ephemer, mit Absicht weder in einst noch im Datenstand:
// der Wert wird bei jedem Start neu berechnet, und er haengt am
// geraetespezifischen Book-Pfad. Ihn zu speichern hiesse, eine Aussage ueber
// DIESES Geraet zu konservieren, die beim naechsten Start ohnehin neu
// entsteht - und die Andreas Handy nach ihrer eigenen Korrektur noch als
// alte Warnung zeigen wuerde.
// v178 (Backlog 46): die LISTE statt nur ja/nein - die Karte nennt Marke
// und Unterschied. Verglichen wird der Inhalt, nicht nur "ob": wechselt
// der Befund von Marke A zu Marke B, bliebe ein ja/nein-Vergleich auf
// "ja" stehen und die alte Karte haengen (Codex 27.09.).
let bestandFehler = [];

// EINE Stelle fuer beide Schreiber (stiller Lauf, Daten pruefen im Sheet).
// true = anders als vorher, dann muss die Ansicht neu gezeichnet werden.
function bestandFehlerSetzen(liste) {
  const neu = liste.map((f) => ({ name: f.name, text: f.text || f.art || "" }));
  const anders = JSON.stringify(neu) !== JSON.stringify(bestandFehler);
  bestandFehler = neu;
  return anders;
}

// Laeuft gerade ein Bestandslauf? Sperre nach dem Muster von abgleichLaeuft
// / abgleichNachholen (v95).
//
// Noetig geworden durch die Reparatur-Knoepfe (Review 18.09.): Der Knopf am
// Befund ruft den Pruefknopf PROGRAMMATISCH auf - und `disabled` blockiert
// nur einen echten Fingertipp, keinen Funktionsaufruf. Tippt sie einen
// zweiten Befund an, waehrend der erste noch speichert, laufen zwei
// Durchgaenge gleichzeitig: beide leeren dieselbe Statuszeile und befuellen
// sie neu, beide schreiben bookDateien und den Befund-Merker. Die DATEN
// bleiben heil (die Schreibkette aus v128 serialisiert sie), die ANZEIGE
// nicht.
//
// Vertagt statt verworfen: ein abgewiesener Lauf holt sich hinterher nach.
// Wer einen Knopf drueckt, muss das Ergebnis sehen - ein still
// verschluckter zweiter Lauf hiesse "nichts passiert", obwohl repariert
// wurde.
let bestandLaeuft = false;

// Stiller Bestandslauf (v137, Backlog 28). Tobias am 18.09.: "auf User
// Anfrage (manuell) pruefen oder beim Start der App" - also beides.
//
// Beim Start aber STILL, ausser es gibt einen Befund. Eine Meldung, die bei
// jedem Start erscheint, wird nach drei Tagen weggeklickt und greift dann
// nicht mehr, wenn sie zaehlt. Genau daran ist das Sicherungsbanner am
// 04.09. gestorben.
//
// Nur FEHLER ziehen die Karte hoch, keine Hinweise: eine verwaiste Datei
// darf gewollt sein und steht deshalb in "Daten pruefen" und sonst nirgends.
//
// Rueckgabe: ob sich der Zustand geaendert hat - nur dann muss neu
// gezeichnet werden.
async function bestandStillPruefen() {
  if (!datenstand || !datenstand.marken) return false;
  // Einem laufenden Durchgang aus dem Weg gehen: der Hintergrundlauf wuerde
  // ihm sonst bookDateien unter den Fuessen austauschen.
  if (bestandLaeuft) return false;
  bestandLaeuft = true;
  try {
  await bookAenderungenPruefen();          // fuellt bookDateien
  const daten = bestandBefunde(datenstand.marken);
  const dateien = bestandDateiBefunde(datenstand.marken, bookDateien);
  return bestandFehlerSetzen(daten.fehler.concat(dateien.fehler));
  } finally { bestandLaeuft = false; }
}

// Befund-Karte (v137). Bleibend und nicht wegklickbar - nach derselben
// Regel wie die Wolken-Warnung: was die Nutzerin selbst beheben kann, darf
// sie nicht wegwischen koennen. Und beheben kann sie es jetzt wirklich, der
// Knopf sitzt seit v137 am Befund.
function bestandWarnung() {
  if (!bestandFehler.length) return null;
  const k = el("div", "karte block warnung tippbar");
  const kopf = el("div", "kopf");
  kopf.append(el("span", "pill", "\u26a0 Achtung"));
  k.append(kopf, el("div", "titel", "Daten pr\u00fcfen hat etwas gefunden"));
  for (const z of bestandZeilen(bestandFehler)) k.append(el("div", "kontext", z));
  k.append(el("div", "kontext", "Zum Ansehen und Entscheiden hier tippen."));
  k.onclick = () => sheetEinstellungen("OneDrive");
  return k;
}

// Kundenauftrag an einer Marke, die NUR im Brand Rating steht (v188, Tobias
// 30.09.). "+ Kunde" ist fuer neue Namen gedacht; hat Andrea doch eine
// Brand-Rating-Marke erwischt, bleibt diese Karte stehen, bis sie den
// Auftrag abschliesst (-> Archiv) - ohne Pitchzeile gibt es keinen Rueckweg. Abgeleitet,
// kein Merker: ueber "in Kundenauftraege verschieben" kommt nur, wer eine
// Pitchzeile hat, der Fall entsteht also nur ueber "+ Kunde".
// Folgeauftraege an Pitchlisten-Marken sind gewollt und warnen NICHT.
function auftraegeOhnePitch() {
  return (datenstand ? datenstand.marken || [] : [])
    .filter((m) => m.kundenauftrag && m.brandrating && !m.pitchliste);
}
function auftragWarnung() {
  return auftragKarte(auftraegeOhnePitch(), "Kundenauftrag an einer Brand-Rating-Marke",
    " \u2014 steht auch im Brand Rating. Zum Abschließen oder Abbrechen des Auftrags hier tippen.");
}
// Laufende Auftraege ohne gueltigen Status (v233, E11): Andrea traegt nach,
// die App raet nichts. Archivierte zaehlen nicht.
function auftraegeOhneStatus() {
  return (datenstand ? datenstand.marken || [] : [])
    .filter((m) => m.kundenauftrag && !statusGueltig(m.kundenauftrag));
}
// v234 (N1): Achtung-Karte "Alte Antworten einordnen", solange ein altes X
// nur vorlaeufig als Gespraech gilt. Tippen oeffnet das Sheet.
function altXWarnung() {
  const offen = altXOffeneListe(datenstand && datenstand.marken);
  if (!offen.length) return null;
  const marken = new Set(offen.map((x) => x.marke.name)).size;
  const k = el("div", "karte block warnung tippbar");
  const kopf = el("div", "kopf");
  kopf.append(el("span", "pill", "\u26a0 Achtung"));
  k.append(kopf, el("div", "titel", "Alte Antworten einordnen"),
    el("div", "kontext", marken + (marken === 1 ? " Marke hat" : " Marken haben") +
      " eine alte Antwort „positiv“. Bitte je Marke wählen: Gespräch oder " +
      "Interesse. Zum Öffnen hier tippen."));
  k.onclick = sheetAltXEinordnen;
  return k;
}
function sheetAltXEinordnen() {
  const wrap = el("div");
  const fuellen = () => {
    wrap.textContent = "";
    wrap.append(el("div", "stand", "Gespräch = konkrete Buchungsabsicht oder " +
      "Angebot angefragt. Interesse = gerade keine Kapazität oder Budget. Bei " +
      "Interesse laufen die Erinnerungen wieder an."));
    const offen = altXOffeneListe(datenstand && datenstand.marken);
    if (!offen.length) {
      wrap.append(el("div", "leerzustand kompakt", "Alles eingeordnet."));
      return;
    }
    for (const { marke, antwort } of offen) {
      const b = el("div", "block altx-zeile");
      b.append(el("div", "abschnitt", marke.name),
        el("div", "stand", "Antwort vom " + antwort.datum +
          (antwort.bemerkung ? " · " + antwort.bemerkung : "")));
      const chips = el("div", "chips");
      for (const [wert, text] of ANTWORT_ARTEN.slice(0, 2)) {
        const c = el("button", "chip", text);
        c.onclick = () => {
          antwortEinordnungWaehlen(marke, antwort.datum, wert, lokalIso());
          fuellen();
        };
        chips.append(c);
      }
      b.append(chips);
      wrap.append(b);
    }
  };
  fuellen();
  sheetOeffnen("Alte Antworten einordnen", wrap);
}

function statusWarnung() {
  return auftragKarte(auftraegeOhneStatus(), "Kundenauftrag ohne Status",
    " \u2014 bitte „in Verhandlung“ oder „bestätigt“ wählen. Zum Öffnen hier tippen.",
    () => { kf.status = "offen"; kf.archiv = false; });   // Filter "ohne Status"
}
// Achtung-Karte zu Kundenauftraegen. Mehrere Marken: in die Kundenauftraege
// statt nur die erste zu oeffnen (Großtest, Qwen Q-D1-F8 - die Karte nannte
// beide, oeffnete eine); `filter` stellt die Liste vorher passend ein.
function auftragKarte(liste, titel, text, filter) {
  if (!liste.length) return null;
  const k = el("div", "karte block warnung tippbar");
  const kopf = el("div", "kopf");
  kopf.append(el("span", "pill", "\u26a0 Achtung"));
  k.append(kopf, el("div", "titel", titel),
    el("div", "kontext", liste.map((m) => m.name).join(", ") + text));
  k.onclick = () => {
    if (liste.length === 1) return auftragOeffnen(liste[0].name);
    if (filter) filter();
    location.hash = "#/kundenauftraege";
  };
  return k;
}

// Welche Marke, was genau (v178, Backlog 46, Tobias 27.09.). Nach MARKEN
// gruppiert, hoechstens drei - "+ N weitere" zaehlt Marken, nicht
// Befunde (Codex 27.09.).
function bestandZeilen(liste, max = 3) {
  const jeMarke = new Map();
  for (const f of liste) {
    if (!jeMarke.has(f.name)) jeMarke.set(f.name, []);
    jeMarke.get(f.name).push(f.text);
  }
  const namen = [...jeMarke.keys()];
  const zeilen = namen.slice(0, max)
    .map((n) => n + " \u00b7 " + jeMarke.get(n).join(" \u00b7 "));
  const rest = namen.length - max;
  if (rest > 0) zeilen.push("+ " + rest + " weitere Marke" + (rest === 1 ? "" : "n"));
  return zeilen;
}

// Merker setzen/loeschen. Schreibt nur bei WECHSEL in den Geraetespeicher,
// nicht bei jedem Speichern.
function wolkeMerken(ok) {
  if (Boolean(einst.cloudFehlt) === !ok) return;
  einst.cloudFehlt = !ok;
  localStorage.setItem(EINST_KEY, JSON.stringify(einst));
  listeVeraltet = true;
}

function kopfzeile(titel, zurueckSichtbar) {
  document.getElementById("titel").textContent = titel;
  document.getElementById("zurueck").style.visibility =
    zurueckSichtbar ? "visible" : "hidden";
  // v182: Update-Knopf (↻) entfernt (Tobias 27.09.). Er holte nur den
  // Datenstand - dasselbe passiert seit v69 bei jeder Rueckkehr in die App,
  // seit v177/v178 samt Einlesen der Books. Seine Meldung "Aktueller Stand
  // aus OneDrive" zeigte zudem das Datum des Snapshots, nicht des Datenstands.
}

// ------------------------------------------------------------ Einstellungen
// Persoenlicher Stil (Andrea), pro Geraet in localStorage. Kein Sync -
// Geschmackssache gehoert aufs Geraet, nicht in die Daten.

const APP_VERSION = "v237"; // im Gleichschritt mit CACHE in service-worker.js pflegen

const EINST_KEY = "cockpit-einst";
let einst = {};
try { einst = JSON.parse(localStorage.getItem(EINST_KEY) || "{}"); } catch (_) {}

// Designs (v148). Erster Eintrag = Voreinstellung, wie bei LOG_STUFEN.
// Ein Design setzt nur CSS-Variablen; die Liste hier ist die einzige
// Stelle, die von einem neuen Design wissen muss.
const DESIGNS = [["", "Dunkel"], ["hell", "Hell"],
                 ["kontrast", "Hoher Kontrast"], ["warm", "Warm"],
                 ["eckig", "Dunkel eckig"], ["kupfer", "Kupfer"]];

// Uebergang beim Reiterwechsel. Aus ist die Voreinstellung: erst am Geraet
// ansehen, dann entscheiden, ob Andrea es bekommt.
const UEBERGAENGE = [["", "aus"], ["an", "an"]];

// Begruendungstexte ("warum funktioniert das so") ausblenden. Bedienhinweise
// und Zustandsmeldungen bleiben, die sind nicht gemeint (Tobias, 20.09.).
const HILFETEXTE = [["", "alle Texte"], ["knapp", "ohne Begründungen"]];
// Archiv an/aus (v197): nur Anzeige - Archiv-Umschalter in den
// Kundenauftraegen und Archiv-Zahl auf dem Dashboard. Sperren
// (imKundenbereich) und Book-Ordner bleiben unberuehrt. Standard: an.
const ARCHIV_ANZEIGE = [["", "an"], ["aus", "aus"]];
function archivSichtbar() {
  return einst.archiv !== "aus";
}

const EINST_GROESSEN = [["0.9", "Klein"], ["", "Normal"],
                        ["1.1", "Groß"], ["1.2", "Sehr groß"]];

// Abschnitt im Detail-Sheet. Nur noch ein beschrifteter Block - das
// Zeigen/Verstecken macht zuReitern() nach dem Bauen.
function abschnitt(titel, ...inhalt) {
  const d = el("div", "block");
  d.dataset.titel = titel;
  d.append(el("div", "abschnitt", titel), ...inhalt.filter(Boolean));
  return erklaerungenAnsEnde(d);
}

// ------------------------------------ Erklaertexte ans Formularende (L1)
//
// Tobias, 20.09.: die Begruendungen sollen nicht mehr ZWISCHEN den Feldern
// stehen, sondern gesammelt am Fuss - als Tabelle "Feld -> Erklaerung".
// Ausblenden allein reichte nicht: der Schalter machte sie unsichtbar, im
// Formular standen sie trotzdem noch mittendrin.
//
// Ein Erklaertext begruendet, WARUM etwas so ist. Feldbeschriftungen,
// Bedienhinweise und Zustandsmeldungen bleiben, wo sie sind - beim
// Durchsortieren aller 80 Infotexte (21.09.) blieben davon genau 14 uebrig.
function erklaerung(feld, text) {
  const d = el("div", "stand begruendung", text);
  d.dataset.feld = feld;
  return d;
}

// Sammelt alle Erklaertexte eines Blocks ein und haengt sie als
// Zwei-Spalten-Tabelle hinten an. Benutzt das Tabellenmuster, das es in
// dieser Datei schon dreimal gibt (div.tabelle > div.zeile > span.leise) -
// kein neuer Baustein.
//
// Dass hier NACHTRAEGLICH umgehaengt wird statt an den 14 Aufrufstellen
// sauber einzusortieren, ist Absicht: so bleibt jeder Text im Quelltext
// dort stehen, wo er hingehoert, und liest sich im Zusammenhang. Nur die
// Anzeige wandert.
//
// Nebenwirkung, die wir WOLLEN: Texte, die erst zur Laufzeit entstehen
// (die Statuszeile von "Daten pruefen" baut sich bei jedem Lauf neu auf),
// gibt es zu diesem Zeitpunkt noch nicht und bleiben deshalb von allein
// an Ort und Stelle. Genau dort gehoeren sie auch hin - sie erklaeren ein
// Ergebnis, kein Feld.
function erklaerungenAnsEnde(wurzel) {
  const texte = wurzel.querySelectorAll(".stand.begruendung");
  if (!texte.length) return wurzel;
  // Zugeklappt (Backlog 61, Tobias 04.10.: "zu viel Infotext dauerhaft
  // sichtbar") - am Fuss steht nur noch "ⓘ Erklärungen (n)". <details>
  // klappt von selbst auf und zu, kein eigener Zustand noetig.
  const tab = el("details", "tabelle erklaerungen");
  tab.append(el("summary", "leise", `ⓘ Erklärungen (${texte.length})`));
  for (const t of texte) {
    const z = el("div", "zeile");
    z.append(el("span", "leise", t.dataset.feld || ""),
             el("span", "", t.textContent));
    tab.append(z);
    t.remove();
  }
  wurzel.append(tab);
  return wurzel;
}

// Welcher Abschnitt in welchen Reiter gehoert (Tobias 03.09. abends,
// nach dem Handy-Test: Aufklappen war ihm zu unruhig). Was hier fehlt,
// bekommt einen eigenen Reiter unter seinem eigenen Namen.
// Reihenfolge der Reiter in den Marken-Sheets (v196): Brand Rating, Pitchliste
// und Kundenbereich zeigen davon jeweils nur, was sie haben - aber immer so.
// "Nutzungsrechte" (v199) direkt nach "Aktion" - gibt es nur im Kundenbereich.
const REITER_REIHENFOLGE = ["Aktion", "Nutzungsrechte", "Rating", "Kontakt",
                            "Historie", "Sonstiges", "Verwaltung"];
const REITER = {
  "Nutzungsrechte": "Nutzungsrechte",   // v199, eigener Reiter
  "Wiedervorlage": "Aktion",
  "Startdatum": "Aktion",
  "Antwort eintragen": "Aktion",
  // Eigener Abschnitt seit v147 (vorher am Ende von "Antwort
  // eintragen"): erst getrennt lassen sich die Bloecke einzeln
  // anordnen, und genau das wollte Andrea am 20.09.
  "In Kundenaufträge": "Aktion",
  "Kundenauftrag": "Aktion",
  "Archiv": "Aktion",          // v193: Marke im Archiv der Kundenauftraege
  "Kundenpflege": "Aktion",    // v194
  // Bereichswechsel, keine Kontaktereignisse - steht trotzdem bei der
  // Historie, weil es dort gesucht wird.
  "Verlauf des Auftrags": "Historie",
  "Nächster Schritt": "Aktion",
  "Brand Rating (Excel-Blatt)": "Rating",
  // Eigener Reiter seit v158 (Tobias, 24.09.): in der Pitchliste ist
  // "Verwaltung" der EINZIGE Abschnitt seines Reiters - der hiess dann
  // "Rating", enthielt aber nur "Brand loeschen".
  "Verwaltung": "Verwaltung",
  "Kontakt & Infos": "Kontakt",
  "Historie": "Historie",
  // Eigener, vierter Reiter (v83) - die Excel-Spalten ohne eigenes
  // Formular. Bewusst nicht unter "Rating" einsortiert: dort steht die
  // Anzeige-Tabelle, hier stehen Eingabefelder.
  "Sonstiges": "Sonstiges",
  // Einstellungs-Sheet (v61)
  "Darstellung": "Darstellung",
  "Menüleiste": "Menü",
  "Kategorien": "Kategorien",
  "Umsatzsteuer": "Steuer",       // C7/v213, gilt fuer alle Geraete (v214 umbenannt)
  "Datenstand-Sicherung": "Sicherung",
  "Excel erzeugen": "Sicherung",
  "Automatisches Backup": "Sicherung",
  // v105: der Sicherungs-Ordner wohnt beim Sichern, nicht bei den anderen
  // Pfaden - dort sucht man ihn, wenn eine Sicherung fehlt.
  "Pfad Sicherungen": "Sicherung",
  // Die beiden Excel-Ordner stehen beim Erzeugen, nicht bei den anderen
  // Pfaden - dieselbe Ueberlegung wie bei "Pfad Sicherungen" (v158).
  "Pfad Excel-Vorlage": "Sicherung",
  "Pfad Excel-Export": "Sicherung",
  // Die Pruefung vergleicht Book gegen Excel, also Daten gegen Daten -
  // sie gehoert zu den Pfaden, nicht zur Sicherung (v92).
  "Daten prüfen": "OneDrive",
  // S5b: liest die Brand-Books und uebernimmt sie. Steht neben "Daten
  // pruefen", weil beides dasselbe Bild betrifft - die eine Seite meldet
  // Unterschiede, die andere holt den Word-Stand.
  "Aus Brand-Books aktualisieren": "OneDrive",
  // v168: im Sicherungs-Reiter, direkt unter "Datenstand-Sicherung".
  // Stand bis v167 unter "OneDrive" neben dem Import-Knopf - zwei aehnlich
  // klingende Knoepfe nebeneinander, die prompt verwechselt wurden. Hier
  // steht er bei "Backup laden", und das ist die richtige Nachbarschaft:
  // beide ERSETZEN den Stand und sichern vorher.
  "Andreas Stand holen": "Sicherung",
  "Pfad Brand-Books": "OneDrive",
  "Grundpfad": "OneDrive",           // v179, Backlog 49
  "Pfad Datenbank": "OneDrive",
  // Warteliste (v103). Im Einstellungs-Sheet ein eigener Reiter; das
  // Warteliste-Sheet selbst wird NICHT geteilt - eine Liste braucht keine
  // Reiter. Seine drei Abschnitte stehen hier trotzdem, weil der
  // Invariantentest in test_bookpfad.js statisch JEDEN abschnitt()-Aufruf
  // in app.js prueft und einen fehlenden Eintrag als vergessen wertet.
  // v178 (Backlog 47/48, Tobias 27.09.): eigener Reiter "Logfiles" -
  // Schalter, Pfad und die letzten Meldungen an EINER Stelle.
  "Datenlogging": "Logfiles",
  "Pfad Logfiles": "Logfiles",
  "ACHTUNG Logfile": "Logfiles",
  "KI-Suche": "KI-Suche",            // v210, Schluessel + Monatssumme
  "Warteliste": "Warteliste",
  "Nichts offen": "Warteliste",
  "Braucht dich": "Warteliste",
  "Wartet aufs Brand-Book": "Warteliste",
  // Laufende Uebertragungen, kein Rueckstand (A5-Fix, 22.09.)
  "Wird gerade übertragen": "Warteliste",
};

// Fertig gebautes Sheet in Reiter aufteilen. Bewusst HINTERHER statt in
// jeder der neun Bau-Funktionen: die bleiben alle unveraendert, sie
// haengen ihre Abschnitte weiter einfach untereinander.
//   - Alles VOR dem ersten Abschnitt (Ampel, "Brand-Book öffnen") bleibt
//     oben stehen; das gehoert zu keinem Reiter.
//   - Loses NACH einem Abschnitt (die Book-Knoepfe im Brand Rating)
//     wandert in dessen Reiter mit - sonst stuende es zusammenhanglos
//     ueber der Leiste.
// merker: Schluessel in den Geraete-Einstellungen, damit nach einem
// Neuzeichnen (z.B. "✓ erledigt") derselbe Reiter offen bleibt statt
// zurueck auf den ersten zu springen.
function zuReitern(wrap, merker) {
  const kopf = [];
  const gruppen = new Map();          // Reiter-Name -> Knoten
  let aktuell = null;
  for (const k of [...wrap.childNodes]) {
    if (k.classList && k.classList.contains("block")) {
      aktuell = REITER[k.dataset.titel] || k.dataset.titel;
      if (!gruppen.has(aktuell)) gruppen.set(aktuell, []);
    }
    (aktuell === null ? kopf : gruppen.get(aktuell)).push(k);
  }
  if (gruppen.size < 2) return;       // ein Reiter ist kein Reiter
  wrap.innerHTML = "";               // loest die Knoten nur aus dem DOM,
  wrap.append(...kopf);              // die Referenzen oben bleiben gueltig
  // Einstellungen haben seit v213 sieben Reiter - gleich breit in EINER
  // Reihe passt die Schrift nicht mehr hinein (Tobias 01.11.). Dort vier je
  // Reihe; die Marken-Sheets bleiben bewusst einzeilig.
  const leiste = el("div", "chips reiter" + (merker === "reiterEinst" ? " zweizeilig" : ""));
  const buehne = el("div", "buehne");
  // Feste Reihenfolge in ALLEN Marken-Sheets (v196, Tobias: "ich mag's
  // ordentlich"). Bis dahin galt die Reihenfolge der Abschnitte im Sheet -
  // im Pitch-Sheet rutschte "Historie" vor "Kontakt", sobald die Marke einen
  // Auftragsverlauf hatte. Namen ausserhalb der Liste (Einstellungen) behalten
  // ihre Reihenfolge und kommen danach.
  const rang = (n) => { const i = REITER_REIHENFOLGE.indexOf(n); return i < 0 ? 99 : i; };
  const namen = [...gruppen.keys()].sort((a, b) => rang(a) - rang(b));
  let aktiv = null;
  const einsetzen = (name) => {
    aktiv = name;
    buehne.innerHTML = "";
    buehne.append(...gruppen.get(name));
    [...leiste.children].forEach((c, i) =>
      c.classList.toggle("aktiv", namen[i] === name));
  };
  // animieren=true kommt AUSSCHLIESSLICH vom Fingertipp auf einen Reiter.
  // Nicht von einsetzen(): das laeuft auch beim Hoehenmessen (drei Durchgaenge
  // pro Sheet-Aufbau) und beim ersten zeigen() nach jedem bau(). Waere die
  // Animation daran gebunden, floege das Sheet nach JEDEM Knopfdruck neu ein.
  const zeigen = (name, animieren) => {
    einsetzen(name);
    if (animieren && einst.anim === "an") {
      buehne.classList.remove("wechsel");
      void buehne.offsetWidth;        // erzwingt den Neustart der Animation
      buehne.classList.add("wechsel");
    }
    einst[merker] = name;
    localStorage.setItem(EINST_KEY, JSON.stringify(einst));
  };
  for (const name of namen) {
    const c = el("button", "chip", name);
    c.onclick = () => zeigen(name, true);
    leiste.append(c);
  }
  wrap.append(leiste, buehne);
  zeigen(namen.includes(einst[merker]) ? einst[merker] : namen[0]);

  // Sheet-Hoehe festnageln (Tobias 03.09.): sonst springt das Fenster bei
  // jedem Reiterwechsel auf die Hoehe des jeweiligen Inhalts. Jeden Reiter
  // einmal einsetzen, hoechsten Wert merken, als Mindesthoehe setzen.
  // Messen geht erst, wenn das Sheet im DOM haengt - beim ersten Bauen
  // kommt sheetOeffnen() erst NACH zuReitern(), deshalb ueber
  // requestAnimationFrame und mit isConnected-Wache.
  // ponytail: misst bei jedem Neuzeichnen neu (3 Layouts, einmal pro
  // Sheet-Aufbau). Zwischenspeichern erst, falls das je auffaellt.
  // Hoechstens ein paar Bilder auf das Einhaengen warten (Großtest, Codex
  // F1-F1): wurde das Sheet vorher verworfen (z.B. geschlossen, waehrend
  // ein Book erstellt wurde), lief diese Schleife sonst endlos weiter und
  // hielt den alten DOM-Baum fest - jede Wiederholung startete eine neue.
  let warten = 0;
  const messen = () => {
    if (!wrap.isConnected) { if (++warten < 10) requestAnimationFrame(messen); return; }
    // Bildlaufposition ueber die Messung retten (v162, Tobias 24.09.).
    //
    // Das Messen setzt JEDEN Reiter einmal ein. Dabei schrumpft der Inhalt
    // kurz auf die Hoehe des kleinsten - und der Browser klemmt scrollTop
    // still auf einen Wert, der noch hineinpasst, meist 0. Wer unten am
    // Erledigt-Knopf stand, sitzt danach oben.
    //
    // v161 hat das in bau() zu retten versucht und lief ins Leere: messen()
    // haengt an requestAnimationFrame und laeuft damit NACH jeder
    // synchronen Zeile in bau(). Die Rettung muss hier stehen, wo der
    // Schaden entsteht - und hier gilt sie fuer alle Sheets, nicht nur
    // fuer die Pitchliste.
    const box = wrap.closest(".sheet-inhalt");
    const stand = box ? box.scrollTop : 0;
    const vorher = aktiv;
    let hoch = 0;
    for (const name of namen) {
      einsetzen(name);
      hoch = Math.max(hoch, buehne.scrollHeight);
    }
    buehne.style.minHeight = hoch + "px";
    einsetzen(vorher);   // einsetzen statt zeigen: kein Schreiben in die
                         // Einstellungen, der Reiter hat sich nicht geaendert
    // NACH dem Setzen der Mindesthoehe: erst jetzt ist der Bereich wieder
    // hoch genug, dass der Wert ueberhaupt stehen bleibt.
    if (box && stand) box.scrollTop = stand;
  };
  requestAnimationFrame(messen);
}

// Reste der Aufklapp-Variante (v56/v57) einmal aus den Einstellungen
// werfen - sie werden von keiner Zeile mehr gelesen.
if (einst.zu || einst.zuStand !== undefined || einst.intro !== undefined) {
  delete einst.zu;        // Aufklapp-Variante (v56/v57)
  delete einst.zuStand;
  delete einst.intro;     // "Logo beim Start" - Intro gibt es nicht mehr (v64)
  localStorage.setItem(EINST_KEY, JSON.stringify(einst));
}

// "Serifen" heisst seit v150 "Kupfer" und hat eigene Farben. Ohne diese
// Zeile faende ein Geraet mit der alten Einstellung sein Design nicht mehr
// und saesse wieder auf Dunkel.
if (einst.design === "serif") {
  einst.design = "kupfer";
  localStorage.setItem(EINST_KEY, JSON.stringify(einst));
}

function einstAnwenden() {
  // ponytail: zoom statt rem-Umbau - das ganze Layout ist in px; zoom
  // skaliert alles zusammen (wie Androids "Anzeigegroesse") und Chrome/
  // Android kann es. Upgrade auf rem-Basis nur, falls je ein Zielbrowser
  // ohne zoom dazukommt.
  document.body.style.zoom = einst.groesse || "";
  // Design und Textumfang als Klassen am body (v148). classList.toggle je
  // Eintrag statt className=, damit die Klassen sich nicht gegenseitig
  // ausloeschen - es koennen Design UND "ohne Begruendungen" gelten.
  for (const [wert] of DESIGNS) {
    if (wert) {
      document.body.classList.toggle("design-" + wert, einst.design === wert);
    }
  }
  document.body.classList.toggle("ohne-begruendung", einst.hilfe === "knapp");
}

function einstZeile(titel, paare, feld) {
  const wrap = el("div");
  wrap.append(el("div", "stand", titel));
  const zeile = el("div", "chips");
  paare.forEach(([wert, label]) => {
    const chip = el("button",
      "chip" + ((einst[feld] || "") === wert ? " aktiv" : ""), label);
    chip.onclick = () => {
      einst[feld] = wert;
      localStorage.setItem(EINST_KEY, JSON.stringify(einst));
      einstAnwenden(); // sofort sichtbar, Sheet bleibt offen
      [...zeile.children].forEach(
        (c, i) => c.classList.toggle("aktiv", paare[i][0] === wert));
    };
    zeile.append(chip);
  });
  wrap.append(zeile);
  return wrap;
}

// --------------------------------------------------- Ordner-Browser (v86)
// Tobias 06.09.: der OneDrive-Pfad wird nicht mehr getippt, sondern
// durchgeklickt. Ein Tippfehler im Book-Pfad hat bei Andrea schon einmal
// eine halbe Stunde Suche gekostet (v56), und ein falscher Datenbank-Ordner
// sichert still gar nichts (v71) - Graph legt fehlende Ordner beim PUT
// nicht an.
//
// Bewusst KEIN eigenes Sheet: der Browser zeichnet in den Abschnitt, aus
// dem er aufgerufen wurde. Ein zweites Sheet ueber dem Einstellungs-Sheet
// haette einen zweiten History-Eintrag gebraucht, und die Android-
// Zurueck-Geste haette dann zwei Ebenen abzuraeumen gehabt.
//
// Abwaegung (Tobias 06.09.): ohne Tippfeld gibt es keinen Weg mehr, einen
// Pfad ohne OneDrive-Anmeldung zu setzen. Verschmerzbar - ohne Anmeldung
// nuetzt der Pfad ohnehin nichts, und "Pruefen" braucht sie auch heute.
// Wer trotzdem zurueck muss: "Standard" setzt ohne Verbindung zurueck.

// Graph-Adresse fuer die Kinder eines Pfades. Die Wurzel hat KEIN ":" -
// "/me/drive/root:/:/children" waere ein 400er.
function graphKinder(teile) {
  return teile.length
    ? "/me/drive/root:/" + teile.join("/") + ":/children"
    : "/me/drive/root/children";
}

// Ein Graph-Fehlerstatus als Klartext. Frueher dreimal fast gleich im
// Einstellungs-Sheet; 404 heisst je nach Ordner etwas anderes, deshalb
// als Parameter.
function graphFehlerText(status, text404) {
  return status === 404 ? text404
    : status === 403
      ? "✗ Keine Berechtigung (403) — beim Anmelden dem Datei-Zugriff zustimmen."
      : "✗ OneDrive-Fehler " + status + " — Screenshot an Tobias.";
}

// Zeichnet den Browser in "ziel". fertig(pfad) bekommt den gewaehlten
// Pfad ohne fuehrenden Slash ("" = OneDrive-Wurzel), abbruch() nichts.
function ordnerBrowser(ziel, startTeile, fertig, abbruch) {
  const teile = startTeile.slice();
  zeichnen();

  async function zeichnen() {
    ziel.innerHTML = "";
    // Brotkrumen: jedes Segment springt auf seine Ebene zurueck. Ersetzt
    // einen "eine Ebene hoch"-Knopf - aus fuenf Ebenen ist das ein Tipp
    // statt vier.
    const krumen = el("div", "chips");
    const wurzel = el("button", "chip" + (teile.length ? "" : " aktiv"), "OneDrive");
    wurzel.onclick = () => { teile.length = 0; zeichnen(); };
    krumen.append(wurzel);
    teile.forEach((name, i) => {
      const b = el("button", "chip" + (i === teile.length - 1 ? " aktiv" : ""), name);
      b.onclick = () => { teile.length = i + 1; zeichnen(); };
      krumen.append(b);
    });
    ziel.append(krumen);

    const liste = el("div", "ordnerliste");
    liste.append(el("div", "stand", "Lade …"));
    const knoepfe = el("div", "chips");
    const nehmen = el("button", "chip haupt", "✓ Diesen Ordner nehmen");
    nehmen.onclick = () => fertig(teile.join("/"));
    const ab = el("button", "chip", "Abbrechen");
    ab.onclick = abbruch;
    knoepfe.append(nehmen, ab);
    ziel.append(liste, knoepfe);

    const r = await OD.graphRoh(graphKinder(teile) +
      "?$select=name,folder,remoteItem&$top=400");
    liste.innerHTML = "";
    if (!r) {
      liste.append(el("div", "stand",
        "✗ Kein Zugriff aufs Konto — ab- und neu anmelden."));
      return;
    }
    if (!r.ok) {
      liste.append(el("div", "stand", graphFehlerText(r.status,
        "✗ Ordner nicht mehr da — eine Ebene zurück.")));
      return;
    }
    // Nur Ordner. Verknuepfungen (remoteItem) tragen ihren folder-Facet
    // eine Ebene tiefer - ohne die zweite Bedingung fehlten sie in der
    // Liste, und man haette sich gewundert, wo der Ordner hin ist.
    const alle = ((await r.json()).value || [])
      .filter((x) => x.folder || (x.remoteItem && x.remoteItem.folder))
      .sort((a, b) => String(a.name).localeCompare(String(b.name), "de"));
    if (!alle.length) {
      liste.append(el("div", "stand", "Keine Unterordner — " +
        "„Diesen Ordner nehmen“ oder eine Ebene zurück."));
      return;
    }
    for (const x of alle) {
      // Verknuepfung auf ein fremdes OneDrive: taucht in /children auf,
      // laesst sich aber nicht oeffnen (HTTP 422, siehe Projektnotiz
      // "Ordner & Konten"). Anzeigen und erklaeren statt in den Fehler
      // laufen lassen.
      const verknuepft = !x.folder && !!x.remoteItem;
      const b = el("button", "ordner" + (verknuepft ? " gesperrt" : ""),
        (verknuepft ? "🔗 " : "📁 ") + x.name);
      b.onclick = verknuepft
        ? () => banner("„" + x.name + "“ ist eine Verknüpfung " +
            "auf ein anderes OneDrive — da kann die App nicht hinein.")
        : () => { teile.push(x.name); zeichnen(); };
      liste.append(b);
    }
  }
}

// Ein Pfad-Abschnitt fuer die Einstellungen: Anzeige, Ordner-Browser,
// Pruefen, Standard. basis() liefert die Graph-Adresse, pruefer() den
// Ergebnistext.
function pfadAbschnitt(titel, schluessel, standard, basis, pruefer, hilfe) {
  const koerper = el("div");
  const stand = el("div", "stand");
  const ergebnis = el("div", "stand");   // Pruefergebnis, eigene Zeile: der
                                         // Pfad soll dabei sichtbar bleiben
  const zeigeStand = () => {
    stand.textContent = "Aktuell: " + basis().split("root:")[1];
  };
  const setzen = async (pfad) => {
    // v179: Datenbank und Brand-Books ueber pfadeUebernehmen() - dieselbe
    // Sperre wie beim Grundpfad (Warteliste, "Nur auf diesem Geraet",
    // Geraetekopie leeren + neu laden). Bis v178 stellte dieser Knopf den
    // Datenbank-Ordner einfach um, und der Stand des ALTEN Ordners landete
    // beim naechsten Speichern im neuen (Codex 27.09., nachgewiesen).
    if (schluessel === "datenPfad" || schluessel === "bookPfad") {
      const erg = await pfadeUebernehmen({ [schluessel]: pfad });
      ergebnis.textContent = erg === "ok" ? "" : pfadWechselText(erg);
      zeigeStand();
      return erg === "ok";
    }
    einst[schluessel] = pfad;
    localStorage.setItem(EINST_KEY, JSON.stringify(einst));
    ergebnis.textContent = "";
    zeigeStand();
    return true;
  };
  const angemeldet = () => typeof OD !== "undefined" && OD.konto();

  const pruefen = async () => {
    if (!angemeldet()) {
      ergebnis.textContent = "Zum Prüfen erst bei OneDrive anmelden."; return;
    }
    ergebnis.textContent = "Prüfe …";
    ergebnis.textContent = await pruefer();
  };

  function normal() {
    koerper.innerHTML = "";
    const zeile = el("div", "chips");
    const waehlen = el("button", "chip haupt", "📁 Ordner wählen");
    waehlen.onclick = () => {
      if (!angemeldet()) {
        ergebnis.textContent =
          "Zum Auswählen erst bei OneDrive anmelden."; return;
      }
      koerper.innerHTML = "";
      ordnerBrowser(koerper,
        String(einst[schluessel] || standard).split("/").filter(Boolean),
        async (pfad) => { normal(); if (await setzen(pfad)) pruefen(); },
        normal);
    };
    const pKnopf = el("button", "chip", "Prüfen");
    pKnopf.onclick = pruefen;
    const std = el("button", "chip", "Standard");
    std.onclick = () => setzen("");
    zeile.append(waehlen, pKnopf, std);
    koerper.append(zeile);
    zeigeStand();
  }
  normal();
  return abschnitt(titel, koerper, stand, ergebnis, erklaerung(titel, hilfe));
}

// Der Ordner allein reicht nicht: ohne snapshot.json bleibt das
// UGC-Dashboard leer, und genau das war Andreas Symptom (v71).
async function pruefeCockpit() {
  const r = await OD.graphRoh(datenBasis() + ":/children?$select=name");
  if (!r) return "✗ Kein Zugriff aufs Konto — ab- und neu anmelden.";
  if (!r.ok) return graphFehlerText(r.status,
    "✗ Ordner nicht gefunden — hier wird NICHTS gesichert.");
  const da = new Set((((await r.json()).value) || []).map((x) => x.name));
  return "✓ Ordner erreichbar · "
    + (da.has("snapshot.json") ? "snapshot.json da"
       : "⚠ snapshot.json fehlt — Dashboard bleibt leer")
    + (da.has("datenstand.json") ? " · Arbeitsstand gesichert"
       : " · noch kein Arbeitsstand");
}

// Sicherungs-Ordner pruefen (v105). Der einzige Weg, einen falschen Pfad zu
// finden, BEVOR eine Sicherung gebraucht wird - alle anderen Meldungen
// kommen erst, wenn ein Schreibversuch scheitert.
async function pruefeSicherungen() {
  const r = await OD.graphRoh(sicherungBasis() +
    ":/children?$select=name,lastModifiedDateTime&$top=200");
  if (!r) return "✗ Kein Zugriff aufs Konto — ab- und neu anmelden.";
  if (!r.ok) return graphFehlerText(r.status,
    "✗ Ordner nicht gefunden — hier wird NICHTS gesichert.");
  const alle = ((await r.json()).value) || [];
  const unsere = alle.filter((d) =>
    /^cockpit-(datenstand-|vor-v)/.test(String(d.name || "")));
  if (!unsere.length) {
    return "✓ Ordner erreichbar · noch keine Sicherung darin";
  }
  const neuste = unsere.map((d) => String(d.lastModifiedDateTime || ""))
    .sort().pop();
  const version = unsere.some((d) =>
    String(d.name).startsWith("cockpit-vor-" + APP_VERSION + "-"));
  return `✓ Ordner erreichbar · ${unsere.length} Sicherung(en) · ` +
    `neuste ${utcAlsOrtszeit(neuste)}` +
    (version ? ` · Rückfahrkarte für ${APP_VERSION} da`
             : ` · ⚠ keine Rückfahrkarte für ${APP_VERSION}`);
}

// Genau das pruefen, was die App dort braucht (Plan 01.09.): die vier
// Rating-Unterordner und die zwei Templates. "D Brands" gehoert dazu
// (Tobias 04.09.) - fehlt er, scheitert erst das Anlegen des ersten
// D-Books, weil Graph fehlende Elternordner beim PUT nicht anlegt.
async function pruefeBooks() {
  const r = await OD.graphRoh(bookBasis() + ":/children?$select=name");
  if (!r) return "✗ Kein Zugriff aufs Konto — ab- und neu anmelden.";
  if (!r.ok) return graphFehlerText(r.status,
    "✗ Ordner nicht gefunden — neu auswählen.");
  const da = new Set((((await r.json()).value) || []).map((x) => x.name));
  // "Kundenaufträge" seit v191; den Unterordner "Archiv" sieht dieses Listing
  // nicht - fehlt er, meldet ihn bookListe() als nicht lesbar.
  const fehlt = ["A Brands", "B Brands", "C Brands", "D Brands", "Kundenaufträge",
    "Template Brand-Book A Brand.docx", "Template Brand-Book B-C Brand.docx"]
    .filter((n) => !da.has(n));
  return fehlt.length
    ? "⚠ Ordner gefunden, aber es fehlt: " + fehlt.join(", ")
    : "✓ Ordner gefunden — Unterordner und Templates sind da.";
}

// reiter (v186): Warnkarten oeffnen den Reiter, in dem die Loesung steht.
// Bis v185 ging das Sheet auf dem zuletzt benutzten Reiter auf - Tobias
// landete bei der Befund-Karte z.B. in "Darstellung" und musste suchen.
// typeof-Pruefung, weil das Zahnrad die Funktion direkt als onclick
// bekommt und dann ein Klick-Ereignis hereinreicht.
let importBerichtNachBau = "";   // Import-Bericht ueber den Neuaufbau tragen
let standBerichtNachBau = "";    // dito fuer "Andreas Stand holen"
function sheetEinstellungen(reiter) {
  if (typeof reiter === "string") einst.reiterEinst = reiter;
  const wrap = el("div");
  wrap.append(abschnitt("Darstellung",
    einstZeile("Schriftgröße", EINST_GROESSEN, "groesse"),
    einstZeile("Design", DESIGNS, "design"),
    einstZeile("Übergang beim Reiterwechsel", UEBERGAENGE, "anim"),
    einstZeile("Infotexte", HILFETEXTE, "hilfe"),
    einstZeile("Archiv", ARCHIV_ANZEIGE, "archiv"),
    erklaerung("Infotexte",
      "„ohne Begründungen“ blendet die Erklärtexte aus, die nur sagen " +
      "WARUM etwas so funktioniert. Bedienhinweise und Zustandsmeldungen " +
      "bleiben stehen."),
    // v219 (Tobias 01.11.): wozu der Schalter gut ist
    erklaerung("Archiv",
      "„aus“ blendet die beendeten Kundenaufträge aus: kein Archiv-Umschalter " +
      "in den Kundenaufträgen, keine Archiv-Zahl auf dem Dashboard. Gelöscht " +
      "wird nichts, mit „an“ ist alles wieder da."),
    erklaerung("Darstellung", "Gilt nur für dieses Gerät.")));
  wrap.append(menueEinstellung());
  // Umsatzsteuer (C7, Tobias 31.10.): die erste Einstellung, die im
  // DATENSTAND steht statt im Geraet - alle Geraete rechnen dasselbe netto.
  // Nur mit Datenstand; ohne ihn gaebe es nichts, wohin sie schreiben koennte.
  if (datenstand) {
    const ustZeile = el("div", "chips");
    for (const satz of UST_SAETZE) {
      const c = el("button", "chip" + (ustSatz() === satz ? " aktiv" : ""), satz + " %");
      c.onclick = () => {
        (datenstand.einstellungen = datenstand.einstellungen || {}).ust = satz;
        listeVeraltet = true;          // Kachel rechnet beim Schliessen neu
        datenstandPersistieren();
        [...ustZeile.children].forEach((k, i) =>
          k.classList.toggle("aktiv", UST_SAETZE[i] === satz));
      };
      ustZeile.append(c);
    }
    wrap.append(abschnitt("Umsatzsteuer",
      el("div", "stand", "Satz für netto in der Kachel Auftragswert:"), ustZeile,
      erklaerung("Umsatzsteuer",
        "Gilt für alle Geräte (steht im Datenstand) und rückwirkend für alle " +
        "Aufträge. 0 % = Kleinunternehmerin, dann keine Netto-Angabe.")));
  }
  if (datenstand) {
    const kStatus = el("div", "stand");
    const kZeile = el("div", "chips");
    const umstellen = el("button", "chip", "Kategorien zusammenfassen");
    const kListe = el("div", "kontext");
    const zeigen = () => {
      const n = kategorienPlan(datenstand.marken).length;
      kStatus.textContent = n ? `${n} Marken haben eine alte oder abweichende Kategorie.`
                              : "Alle Kategorien sind einheitlich.";
      umstellen.disabled = !n;
    };
    umstellen.onclick = () => {
      const plan = kategorienPlan(datenstand.marken);
      if (!plan.length) { zeigen(); return; }
      if (!confirm(`${plan.length} Marken auf die neuen Kategorien umstellen?\n` +
          "Der jetzige Stand wird vorher in den Download-Ordner gesichert.")) return;
      datenstandBackup("cockpit-vor-kategorien-");
      kategorienUmstellen(plan);
      bf.kategorie = [];      // alte Namen gibt es als Filter nicht mehr
      pf.kategorie = "";
      listeVeraltet = true;
      datenstandPersistieren();
      kListe.innerHTML = "";
      for (const x of plan) kListe.append(el("div", null,
        `${x.m.name}: ${x.alt === x.neu ? x.kopie || "leer" : x.alt} → ${x.neu || "leer"}`));
      zeigen();
    };
    zeigen();
    kZeile.append(umstellen);
    wrap.append(abschnitt("Kategorien", kStatus, kZeile, kListe,
      erklaerung("Kategorien",
        "Fasst die alten Schreibweisen zu zehn Kategorien zusammen. " +
        "Eigene Kategorien bleiben stehen, „(Premium)“ wandert in die Notizen.")));
  }
  // Datenstand-Sicherung (Tobias 30.08.): hier statt im OneDrive-Sheet -
  // das Zahnrad ist auch im UGC Dashboard immer erreichbar
  const sStatus = el("div", "stand", sicherungsText());
  const sZeile = el("div", "chips");
  const sichern = el("button", "chip", "Jetzt sichern");
  sichern.onclick = () => datenstandSichern(sStatus);
  const backup = el("button", "chip", "Backup herunterladen");
  backup.onclick = datenstandBackup;
  const laden = el("button", "chip", "Backup laden");
  laden.onclick = backupLaden;
  sZeile.append(sichern, backup, laden);
  wrap.append(abschnitt("Datenstand-Sicherung", sStatus, sZeile,
    // Punkt 34 (Tobias, 18.09.): *"Egal, packt den Hinweis halt unter den
    // Button in die Settings."* Stand bisher nur in der Sammelmappe fuer
    // Andrea - also an einer Stelle, die sie im Ernstfall nicht offen hat.
    // Hier steht er da, wo der Knopf ist. Seit v205 EINE Erklaerung statt
    // Beschreibung oben + Grenze unten (Tobias 04.10.: "zwei Erklaerungen");
    // die Rueckfrage beim Laden warnt weiterhin vor dem Ersetzen.
    erklaerung("Backup laden",
      "Eine cockpit-datenstand-….json auswählen (Download-Ordner oder " +
      "OneDrive) — ersetzt den aktuellen Stand. Der jetzige Stand wird " +
      "vorher automatisch in den Download-Ordner gesichert " +
      "(cockpit-vor-rueckspielung-….json). " +
      "⚠ Grenze: „Backup laden“ stellt nur die Daten der App wieder her — " +
      "NICHT die Word-Dokumente. Wurde zwischenzeitlich z. B. ein Rating " +
      "geändert, steht danach in der App wieder der alte Wert, im " +
      "Brand-Book aber der neue.")));

  // --------------------------- Andreas Stand holen (v166/v168/v169)
  //
  // VERSTECKT seit v169 (Tobias, 25.09.). Bis v168 stand er offen da - mit
  // der Begruendung, Andrea habe ohnehin keinen zweiten Stand, den sie
  // holen koennte. Das stimmt, aber seit v168 wohnt er im Reiter
  // "Sicherung" neben "Backup laden", also dort, wo sie im Ernstfall
  // wirklich sucht. Ein Knopf, der ihren Tag ueberschreibt, hat da nichts
  // zu suchen.
  //
  // Freischalten: im Info-Sheet SIEBEN MAL auf die Versionszeile tippen.
  // Dasselbe nochmal versteckt ihn wieder. Der Merker haengt am Geraet
  // (localStorage), nicht im Datenstand - sonst waere er nach dem naechsten
  // "Andreas Stand holen" bei ihr mit drin, und das waere genau verkehrt.
  if (einst.abendKnopf) {
    // v168 (Tobias, 25.09.): umbenannt und in den Sicherungs-Reiter
    // verschoben. Vorher hiess er "Stand aus OneDrive uebernehmen" und stand
    // neben "Aus Brand-Books aktualisieren" - zwei aehnlich klingende Knoepfe
    // nebeneinander, und Tobias musste fragen, was der Unterschied ist. Er
    // gehoert hierher: er ERSETZT den Stand und sichert vorher, genau wie
    // "Backup laden" - nur mit der Cloud als Quelle statt einer Datei.
    const aStatus = el("div", "stand", standBerichtNachBau ||
      "Für den Abend, nachdem du Andreas Dateien heruntergeladen hast: holt " +
      "ihren Stand aus OneDrive — auch wenn er ÄLTER ist als der " +
      "auf diesem Gerät — und liest danach alle Brand-Books neu ein. " +
      "Der jetzige Stand wird vorher gesichert.");
    standBerichtNachBau = "";   // nach Neuaufbau stand dort der Bericht (Großtest)
    const aZeile = el("div", "chips");
    const aKnopf = el("button", "chip",
      "⇩ Andreas Stand holen (Abend)");
    aKnopf.onclick = async () => {
      if (!confirm(
        "Der Stand aus OneDrive wird übernommen — AUCH WENN ER " +
        "ÄLTER IST als der auf diesem Gerät.\n\n" +
        "Alles, was seitdem nur auf diesem Gerät eingetragen wurde, ist " +
        "danach weg.\n\n" +
        "Der jetzige Stand wird vorher nach OneDrive gesichert. Danach " +
        "werden ALLE Brand-Books neu gelesen — über 60 Dateien, " +
        "also besser über WLAN.\n\n" +
        "Wirklich übernehmen?")) return;
      aKnopf.disabled = true;
      try {
        const r = await andreasStandUebernehmen((t) => {
          aStatus.textContent = t;
        });
        if (r.fehler) { aStatus.textContent = "✗ " + r.fehler; return; }
        aStatus.textContent =
          (r.standGetauscht
            ? "✓ Stand aus OneDrive übernommen. "
            : "Kein Stand in OneDrive gefunden — nur neu eingelesen. ") +
          r.merkerWeg + " Marken neu zu lesen. " + importBericht(r.bericht);
        // Seit dem Großtest DOCH neu aufbauen (Qwen Q-F2-F1): ohne Neuaufbau
        // zeigte der Reiter Warteliste die Zahl des ALTEN Stands. Der Bericht
        // wandert ueber importBerichtNachBau ins neue Sheet.
        listeVeraltet = true;
        standBerichtNachBau = aStatus.textContent;
        sheetEinstellungen();
      } catch (fehler) {
        aStatus.textContent = "✗ Abgebrochen: " + (fehler && fehler.message);
      } finally {
        aKnopf.disabled = false;
      }
    };
    aZeile.append(aKnopf);
    wrap.append(abschnitt("Andreas Stand holen", aStatus, aZeile,
      erklaerung("Andreas Stand holen",
        "Normalerweise gewinnt der NEUERE Stand. Das ist richtig, solange " +
        "nur ein Gerät arbeitet — beim Zusammenführen ist es " +
        "falsch: jedes Öffnen der App stempelt den eigenen Stand auf " +
        "jetzt, und damit gewinnt er gegen eine Datei, die nachmittags " +
        "gespeichert wurde. Dieser Knopf fragt nicht nach dem Alter.\n\n" +
        "Unterschied zu „Aus Brand-Books aktualisieren“: das liest nur " +
        "die Word-Dokumente und holt daraus Ereignisse und Kerninfos. " +
        "Rating, Rating-Historie und die Pitchlisten-Felder gibt es im " +
        "Word gar nicht — die stehen nur in ihrem Datenstand. Dieser " +
        "Knopf holt beides und macht das Aktualisieren als letzten " +
        "Schritt gleich mit; danach ist es nicht nochmal nötig.")));
  }

  // Datenlogging (v103). Werkzeug auf Zeit: einschalten, Fehler einfangen,
  // wieder ausschalten. Der Pfad wird MIT angezeigt - steht der Datenbank-
  // Ordner falsch, liefe auch das Log ins Leere (Vorfall 04.09.).
  const lStatus = el("div", "stand", logStufe()
    ? "Schreibt nach " + logBasis().split("root:").pop() +
      " — heutige Datei: " + logDatei().split("/").pop()
    : "Aus.");
  wrap.append(abschnitt("Datenlogging",
    einstZeile("Umfang", LOG_STUFEN, "logStufe"),
    lStatus,
    erklaerung("Umfang",
      "Einschalten, wenn ein Fehler nachvollzogen werden soll. " +
      "einfach: jeder OneDrive-Zugriff mit Status und Graph-Fehlercode. " +
      "erweitert: zusätzlich SOLL/IST und welche Schutzregel gegriffen hat. " +
      "Eine Datei je Tag und Gerät.")));

  // Pfad Logfiles (v178, Backlog 48) - direkt beim Schalter. Leer =
  // Nachbar "Logfiles" des Datenbank-Ordners wie seit v103.
  wrap.append(pfadAbschnitt("Pfad Logfiles",
    "logPfad", EXCEL_BASIS_STD.Logfiles, logBasis,
    () => pruefeExcelOrdner("Logfiles"),
    "Hier landen die Tageslogs und das ACHTUNG Logfile. Den Ordner am "
    + "besten vorher anlegen und mit „Prüfen“ testen. „Standard“ nimmt wieder den Ordner „Logfiles“ neben der Datenbank. "
    + "Gilt nur für dieses Gerät."));

  // ACHTUNG Logfile (v178, Backlog 47): die letzten Meldungen, die oben
  // nach 4 s verschwinden. Neueste oben, mit Download.
  const mListe = meldungenLesen().slice().reverse();
  const wann = (z) => { const s = String(z || "");
    return s.slice(8, 10) + "." + s.slice(5, 7) + ". " + s.slice(11, 16); };
  const mZeile = el("div", "chips");
  const mKnopf = el("button", "chip", "⭳ Herunterladen");
  mKnopf.disabled = !mListe.length;
  mKnopf.onclick = meldungenHerunterladen;
  mZeile.append(mKnopf);
  wrap.append(abschnitt("ACHTUNG Logfile",
    el("div", "stand", mListe.length
      ? "Die letzten " + mListe.length + " Meldungen, neueste oben."
      : "Noch keine Meldungen."),
    ...mListe.map((m) => el("div", "kontext", wann(m.zeit) + " · " + m.text)),
    mZeile,
    el("div", "stand", logStufe()
      ? "Liegt auch in OneDrive: " + achtungDatei().split("/").pop()
      : "In OneDrive nur bei eingeschaltetem Datenlogging.")));

  // KI-Suche (v210): Schluessel NUR hier, im Geraet (einst/localStorage).
  // Nie im Datenstand, nie in Backups, nie in Meldungen. Angezeigt wird er
  // nur gekuerzt.
  // v226: ein alter Claude-Schluessel bleibt stehen, wird aber nie benutzt.
  const kiMaske = (s) => !s ? "kein Schlüssel"
    : !kiSchluesselOk(s) ? "alter Claude-Schlüssel — bitte durch einen OpenAI-Schlüssel ersetzen"
    : s.slice(0, 7) + "…" + s.slice(-3);
  const kiStatus = el("div", "stand", "Schlüssel: " + kiMaske(einst.kiSchluessel));
  const kiFeld = el("input", "suche");
  kiFeld.type = "password";
  kiFeld.autocomplete = "off";
  kiFeld.placeholder = "sk-…";
  const kiZeile = el("div", "chips");
  const kiSetzen = (v) => {
    if (!einstSpeichern({ kiSchluessel: v })) {
      banner("Gerätespeicher hat abgelehnt — Schlüssel nicht geändert.");
      return;
    }
    kiFeld.value = "";
    kiStatus.textContent = "Schlüssel: " + kiMaske(v);
    listeVeraltet = true;   // Scanner zeigt danach den passenden KI-Knopf
  };
  const kiOk = el("button", "chip", "Speichern");
  kiOk.onclick = () => {
    const v = kiFeld.value.trim();
    if (!kiSchluesselOk(v)) { banner("Das sieht nicht wie ein OpenAI-Schlüssel aus (beginnt mit sk-, nicht sk-ant-)."); return; }
    kiSetzen(v);
  };
  const kiWeg = el("button", "chip", "Entfernen");
  kiWeg.onclick = () => kiSetzen(undefined);
  kiZeile.append(kiOk, kiWeg);
  wrap.append(abschnitt("KI-Suche", kiStatus, kiFeld, kiZeile,
    el("div", "stand", "KI gesamt diesen Monat (Suche + Kontakte) auf diesem Gerät: " +
      scanKiDollar(scanKiMonatSumme())),
    erklaerung("KI-Suche",
      "Derselbe Schlüssel gilt für die KI-Suche im Scanner und für " +
      "„✨ Kontakt suchen“ in den Kontaktdaten. " +
      "Der Schlüssel bleibt auf diesem Gerät und wird nicht mit OneDrive " +
      "abgeglichen. Die Summe ist eine Schätzung nur für dieses Gerät — " +
      "was alle Geräte zusammen verbraucht haben, steht bei OpenAI unter " +
      "platform.openai.com → Usage.")));

  // Warteliste (v103): fest erreichbar. Das Fenster geht von allein nur
  // auf, wenn ein Eintrag Andreas Zutun braucht - alles andere traegt sich
  // selbst nach. Trotzdem muss sie jederzeit nachsehen koennen, was noch
  // unterwegs ist, ohne auf einen Banner zu warten.
  const wOffen = ((datenstand && datenstand.ausstehend) || []);
  const wDringend = wOffen.filter((e) => e.grund === "braucht-dich").length;
  // Laufende Uebertragungen zaehlen nicht als Rueckstand (A5-Fix, 22.09.):
  // sonst stuende bei jedem Klick kurz eine Zahl am Knopf, die nichts
  // bedeutet.
  const wRueckstand = wOffen.filter((e) => e.grund !== "laeuft").length;
  const wZeile = el("div", "chips");
  const wKnopf = el("button", "chip",
    "Warteliste öffnen" + (wRueckstand ? " (" + wRueckstand + ")" : ""));
  wKnopf.onclick = sheetWarteliste;
  wZeile.append(wKnopf);
  wrap.append(abschnitt("Warteliste",
    el("div", "stand", !wOffen.length
      ? "Alles ist im Brand-Book angekommen."
      : (wOffen.length === 1 ? "1 Eintrag wartet" : wOffen.length + " Einträge warten")
        + " aufs Brand-Book"
        + (wDringend ? " — davon " + wDringend + " mit deinem Zutun." : ".")),
    wZeile));

  // Excel erzeugen (v80): frische Datei aus der Vorlage, direkt vom Geraet.
  // Bis dahin ging das nur am PC ueber excel_generator.py - Andrea hat
  // weder Python noch Excel-COM. Gebaut wird im Browser mit JSZip, genau
  // wie das Brand-Book: die .xlsm ist ein ZIP mit XML.
  // Den WIRKLICHEN Zielpfad zeigen, nicht nur "Ordner Export" (Tobias
  // 06.09.: Excel erzeugt, Datei nirgends gefunden). Der Pfad haengt am
  // Datenbank-Ordner - steht der falsch, sieht man es hier sofort.
  const xStatus = el("div", "stand",
    "Vorlage → fertige Excel nach " + excelNachbar("Export").split("root:")[1]);
  const xZeile = el("div", "chips");
  const xKnopf = el("button", "chip", "📊 Excel erzeugen");
  xKnopf.onclick = async () => {
    xKnopf.disabled = true;
    xStatus.textContent = "Erzeuge Excel …";
    try {
      xStatus.textContent = await excelErzeugen();
    } catch (fehler) {
      // Nichts still schlucken (v70/v71/v75): der echte Fehler gehoert in
      // die Anzeige, sonst sucht Andrea im Dunkeln.
      xStatus.textContent = "Fehlgeschlagen: " + fehler.message;
    }
    xKnopf.disabled = false;
  };
  xZeile.append(xKnopf);
  wrap.append(abschnitt("Excel erzeugen", xStatus, xZeile,
    erklaerung("Excel erzeugen",
      "Brand Rating und Pitchliste werden neu geschrieben; Kriterien, " +
      "Formeln und Formatierung bleiben aus der Vorlage. Vorlage und " +
      "Export liegen neben dem Datenbank-Ordner. Gleicher Tag = gleiche " +
      "Datei, sie wird ersetzt.")));

  // Eine Befundzeile, bei zwei Befundarten mit Reparatur-Knopf (v137,
  // Backlog 13). Bis hierher war jeder Befund reiner Text: die App fand die
  // Sache, konnte sie aber nicht abstellen - fuer eine Altlast blieb nur
  // Handarbeit an der JSON (werkzeuge/haken_entfernen.py, am 11.09. fuer
  // Kena gebaut).
  //
  // Einen Knopf gibt es NUR, wo die App sicher weiss, was richtig ist:
  //   haken-ohne-book       es gibt keine Datei, also ist der Haken falsch
  //   book-falscher-ordner  bookordner IST das Feld "wo die Datei liegt"
  //
  // Rating-Konflikte bekommen bewusst keinen (Tobias, 18.09.): dort muesste
  // die App entscheiden, welche Seite gewinnt, und beim Word-Vergleich auch
  // noch ins Dokument schreiben. Die Anweisung dazu steht seit dem 07.09.
  // unter dem Befund und bleibt stehen.
  //
  // Liefert eine LISTE (v171, Tobias 25.09.): bei "Haken ohne Datei" gibt es
  // zwei sinnvolle Antworten - der Haken ist falsch, ODER die Datei fehlt
  // noch. Beide anzubieten ist ehrlicher, als eine davon zu raten.
  // `mach` darf async sein; "Brand-Book erstellen" schreibt nach OneDrive.
  const befundReparatur = (f) => {
    const m = markeZuName(f.name);
    if (!m) return [];
    if (f.art === "haken-ohne-book" && m.brandrating) {
      return [
        { text: "Haken entfernen",
          mach: () => { m.brandrating.brandbook = ""; } },
        // Die Gegenrichtung: das Book fehlt wirklich und wird jetzt angelegt.
        // bookErzeugen() legt die Datei an, bookErstelltDaten() setzt Haken,
        // quelle und bookordner - dieselbe Funktion wie beim Knopf im
        // Brand-Sheet, damit es nur EINEN Weg gibt, ein Book zu erstellen.
        { text: "Brand-Book erstellen",
          mach: async () => {
            const erg = await bookErzeugen(m);
            if (erg === "fehler") {
              banner("Book-Anlage fehlgeschlagen \u2014 Internet/OneDrive "
                     + "pr\u00fcfen.");
              return false;
            }
            bookErstelltDaten(m, erg !== "existiert", lokalIso());
            return true;
          } },
      ];
    }
    // Z2 (v171): Das Dokument liegt da, nur der Haken fehlt. Hier WEISS die
    // App, was richtig ist - deshalb ein Knopf. Gesetzt wird ueber
    // bookErstelltDaten(), damit quelle und bookordner mitkommen; ohne die
    // beiden meldete der naechste Lauf denselben Befund erneut.
    if (f.art === "book-ohne-haken" && m.brandrating) {
      // Der Befund kennt den echten Ort - der gewinnt ueber den Rating-Ordner
      // (v191, z.B. ein Book in "Kundenaufträge"; Code-Review 01.10.).
      return [{ text: "Haken setzen",
                mach: () => { bookErstelltDaten(m, false, lokalIso(), f.ordner); } }];
    }
    // v193: rechnet frisch in der Schreib-Kette (bookUmziehen), nicht mit dem
    // Ort von der Anzeige - der kann inzwischen ueberholt sein (Codex).
    if (f.art === "book-zustand") {
      return [{ text: "Book verschieben",
                mach: async () => {
                  const r = await bookUmziehen(m);
                  umzugMeldung(r);
                  return r.erg === "verschoben" || r.erg === "gleich";
                } }];
    }
    if (f.art === "book-falscher-ordner" && f.ordner) {
      return [{ text: "Ordner nachtragen",
                mach: () => { m.bookordner = f.ordner; } }];
    }
    return [];
  };
  // Word|App-Auswahl je Feld (v178, Backlog 44, Variante B). Erst alle
  // abweichenden Felder waehlen, dann EIN "Übernehmen" - warum, steht bei
  // abgleichAnwenden(). Kein Eintrag in befundReparatur(): das ist eine
  // Entscheidung, keine Reparatur, und gehoert nie in "Alles nachtragen".
  // haken (v186): der Hinweis "Haken fehlt" derselben Marke, falls es ihn
  // gibt. Dann sitzt sein Knopf direkt in der gesperrten Zeile - bis v185
  // stand dort nur "(Hinweis unten)", und Tobias fand keinen Knopf.
  const abgleichZeile = (f, nochmal, haken) => {
    const zeile = el("div", null, "• " + f.name + ":");
    const m = markeZuName(f.name);
    const gesperrt = abgleichGesperrt(m,
      (datenstand && datenstand.ausstehend) || [], bookImFlug);
    if (gesperrt) {
      zeile.append(" " + f.text, el("div", "kontext", gesperrt));
      if (haken) zeile.append(befundZeile(haken, nochmal));
      return zeile;
    }
    // Ohne diese Zeile standen nur zwei Knoepfe da - Andrea wuesste nicht,
    // dass sie entscheiden soll (Tobias, 30.09.).
    zeile.append(el("div", "kontext",
      "Bitte wählen: Welcher Wert stimmt? Dann „Übernehmen“ tippen."));
    const wahl = {};
    const los = el("button", "chip haupt", "Übernehmen");
    los.disabled = true;
    const bereit = () => { los.disabled = !f.abw.every((a) => wahl[a.feld]); };
    for (const a of f.abw) {
      const paar = RATING_PAARE.find(([label]) => label === a.feld);
      const wordOk = !!paar && wordWertInApp(paar[1], a.book) !== null;
      const reihe = el("div", "chips");
      const wKnopf = el("button", "chip", "Word: " + a.book);
      const aKnopf = el("button", "chip", "App: " + a.excel);
      reihe.append(el("span", null, a.feld + " "), wKnopf, aKnopf);
      if (!wordOk || imKundenbereich(m)) {
        wKnopf.disabled = true;
        reihe.append(el("span", "kontext", imKundenbereich(m)
          ? " Im Kundenbereich bleibt der App-Wert" : " Wert im Word unklar"));
      }
      const setze = (w) => {
        wahl[a.feld] = w;
        wKnopf.classList.toggle("aktiv", w === "word");
        aKnopf.classList.toggle("aktiv", w === "app");
        bereit();
      };
      wKnopf.onclick = () => setze("word");
      aKnopf.onclick = () => setze("app");
      zeile.append(reihe);
    }
    los.onclick = async () => {
      los.disabled = true;
      // Beim Tippen die Marke FRISCH aufloesen, nicht das `m` von der
      // Anzeige nehmen: wurde der Datenstand inzwischen ersetzt (z. B.
      // "Andreas Stand holen" im selben Sheet), gehoerte es zum alten
      // Objekt - die Entscheidung verschoebe das Book, gespeichert wuerde
      // der neue Stand ohne sie (Codex 27.09., Diff-Review).
      const mJetzt = markeZuName(f.name);
      // Und die Sperre NOCHMAL: seit dem Anzeigen kann ein Word-Auftrag
      // entstanden sein (Codex 27.09.).
      const jetztGesperrt = abgleichGesperrt(mJetzt,
        (datenstand && datenstand.ausstehend) || [], bookImFlug);
      if (jetztGesperrt) { banner(jetztGesperrt); nochmal(); return; }
      let erg;
      try {
        erg = await abgleichAnwenden(mJetzt, wahl, f.abw);
      } catch (fehler) {
        // Kam die Ausnahme nach dem Aendern, steht die Entscheidung schon
        // im Datenstand - also trotzdem speichern und ins Word nachtragen,
        // statt sie still im Speicher liegen zu lassen.
        banner("„" + f.name + "“: Fehler beim Übernehmen — " + String(fehler));
        erg = "ok";
      }
      if (erg === "abgebrochen" || erg === "laeuft") { bereit(); return; }
      if (erg !== "ok") {
        banner(erg === "veraltet"
          ? "„" + f.name + "“: Stand hat sich inzwischen geändert — neu geprüft."
          : erg === "gesperrt"
          ? "„" + f.name + "“ steht im Kundenauftrag — dort ändert sich das Rating nicht."
          : "„" + f.name + "“: nicht übernommen (" + erg + ").");
        nochmal();
        return;
      }
      listeVeraltet = true;
      await datenstandPersistieren();
      // App-Stand = vollstaendige Entscheidung: jetzt ALLE Werte ins Word.
      // Auch jede Wiederholung aus der Warteliste schreibt ab hier richtig.
      bookKerninfosMelden(mJetzt);
      banner("„" + f.name + "“ übernommen: " + f.abw.map((a) =>
        a.feld + (wahl[a.feld] === "word" ? " aus Word" : " aus der App"))
        .join(", ") + ".");
      nochmal();
    };
    const fuss = el("div", "chips");
    fuss.append(los);
    zeile.append(fuss);
    return zeile;
  };

  const befundZeile = (f, nochmal, haken) => {
    if (f.art === "word-app" && f.abw) return abgleichZeile(f, nochmal, haken);
    const zeile = el("div", null, "• " + f.name + ": " + f.text);
    const knoepfe = befundReparatur(f);
    if (!knoepfe.length) return zeile;
    const alle = [];
    for (const tu of knoepfe) {
      const k = el("button", "chip", tu.text);
      alle.push(k);
      k.onclick = async () => {
        // ALLE Knoepfe der Zeile sperren, nicht nur den geklickten: sonst
        // liesse sich "Haken entfernen" und "Brand-Book erstellen"
        // nacheinander druecken, und der zweite Lauf arbeitete auf einem
        // Stand, den der erste schon geaendert hat.
        for (const x of alle) x.disabled = true;
        const ok = await tu.mach();
        if (ok === false) {          // Aktion hat selbst gemeldet
          for (const x of alle) x.disabled = false;
          return;
        }
        listeVeraltet = true;
        await datenstandPersistieren();
        nochmal();    // frisch nachrechnen statt die Zeile nur wegzunehmen
      };
      zeile.append(" ", k);
    }
    return zeile;
  };

  // Datenpruefung (v92): Brand-Book gegen den Stand der App. Findet
  // Marken, bei denen das Book ein anderes Rating traegt als die App -
  // ein stiller Widerspruch, den vorher niemand sehen konnte (3 von 45
  // am 06.09.).
  //
  // "Excel" stand hier bis v163 als Vergleichspartner. Sie ist seit dem
  // 17.09. obsolet (Tobias) - der Satz hat Andrea einen Partner genannt,
  // den es nicht mehr gibt.
  // "Brand-Book gegen App" taugt NICHT als Unterscheidung (Tobias,
  // 24.09.): das Brand-Book ist in der App ja auch zu sehen, und
  // "Brand-Book" heisst dort ausserdem ein Knopf. Die zwei Seiten sind
  // das Word-DOKUMENT und der EIGENE Eintrag - so heissen sie jetzt auch.
  // Statuszeile startet leer (v205): die Beschreibung steht in der
  // Erklaerung, sonst stand sie doppelt da (Tobias 04.10.).
  const pStatus = el("div", "stand");
  const pZeile = el("div", "chips");
  const pKnopf = el("button", "chip", "🔍 Daten prüfen");
  let bestandNachholen = false;
  // Zwei Funktionen statt einer: der Durchgang selbst darf frueh
  // zurueckspringen ("keine Abweichungen"), ohne dass dabei das Nachholen
  // verlorengeht. In EINER Funktion haette genau dieser frueher return das
  // Nachholen uebersprungen - und eine Reparatur waere ohne sichtbare
  // Wirkung geblieben.
  // Laeuft schon eine Pruefung, wartet dieser Aufruf und prueft DANACH
  // selbst - mit seiner eigenen Anzeige. Vorher merkte er sich das Nachholen
  // nur in SEINEM Sheet; lief die Pruefung in einem inzwischen geschlossenen
  // Sheet (oder im stillen Waechter), holte niemand nach und die Anzeige
  // blieb leer (Großtest, Codex F2-F2). Eine wartende Anforderung je Sheet
  // reicht: sie prueft ohnehin den Stand NACH allem, was davor lief.
  const pruefen = async () => {
    if (bestandNachholen) return;
    if (bestandLaeuft) {
      bestandNachholen = true;
      while (bestandLaeuft) await new Promise((r) => setTimeout(r, 100));
      bestandNachholen = false;
    }
    bestandLaeuft = true;
    try { await pruefenEinmal(); } finally { bestandLaeuft = false; }
  };
  const pruefenEinmal = async () => {
    if (!datenstand || !datenstand.marken) {
      pStatus.textContent = "Kein Datenstand geladen.";
      return;
    }
    pStatus.textContent = "";
    // Word -> App (v123): die einzige Stelle, an der die App ueberhaupt
    // merkt, dass ein Book inzwischen anders aussieht.
    //
    // Gesperrt wird nur um den await herum, wie beim Nachbarknopf
    // "Excel erzeugen". Das genuegt: alles davor und danach laeuft
    // synchron, ein zweiter Klick kann sich also nur HIER dazwischen
    // schieben. Ohne die Sperre haengen zwei Durchlaeufe ihre Ergebnisse
    // nacheinander in dasselbe pStatus - zweimal derselbe Befund.
    pKnopf.disabled = true;
    const wordNeu = await bookAenderungenPruefen();
    pKnopf.disabled = false;
    // ERST JETZT rechnen (v137). Die Bestandspruefung lief bis v136 VOR dem
    // await - bestandDateiBefunde() saehe dann die Dateiliste des vorigen
    // Laufs oder gar keine. Reihenfolge-Regel vom 10.09.: wer liest, muss
    // hinter dem stehen, der holt.
    const daten = bestandBefunde(datenstand.marken);
    const dateien = bestandDateiBefunde(datenstand.marken, bookDateien);
    const fehler = daten.fehler.concat(dateien.fehler);
    const hinweise = daten.hinweise.concat(dateien.hinweise);
    // Wechselt der Befundstand, muss die Ansicht DAHINTER neu gezeichnet
    // werden - sonst haengt die Warnkarte hinterher (Review 18.09.). Beide
    // Richtungen zaehlen: ein frisch gefundener Fehler muss die Karte
    // hochziehen, ein behobener sie wegnehmen. Ohne das zeigte die App
    // entweder einen Befund nicht an, den sie gerade gefunden hat, oder
    // warnte weiter vor etwas, das erledigt ist - beides genau der Fehler,
    // den dieses Paket abstellen soll.
    if (bestandFehlerSetzen(fehler)) listeVeraltet = true;
    if (wordNeu.length) {
      listeVeraltet = true;
      pStatus.append(el("div", null, "⭳ Noch nicht gelesen: "
        + wordNeu.join(", ") + " — „Aus Brand-Books aktualisieren“ holt den "
        + "Stand."));
    }
    if (bookOrdnerFehlt.length) {
      pStatus.append(el("div", null,
        `⚠ Ordner nicht lesbar: ${bookOrdnerFehlt.join(", ")} — ` +
        "ueber deren Marken sagt diese Pruefung nichts."));
    }
    if (!fehler.length && !hinweise.length) {
      pStatus.append(el("div", null, bookOrdnerFehlt.length
        ? "✓ In den lesbaren Ordnern keine Abweichungen."
        : "✓ Keine Abweichungen — Book, Brand Rating und Pitchliste sind sich einig."));
      pStatus.append(el("div", "stand", spiegelHinweis()));
      return;
    }
    // "Alles nachtragen" (v157, Tobias 23.09.): genau dieselben Reparaturen,
    // die jede Zeile einzeln anbietet - nur in einem Zug. Anlass war der
    // Alltag: nach einem Abend mit mehreren Rating-Wechseln stehen etliche
    // "Ordner nachtragen" untereinander, und jedes einzeln anzutippen ist
    // Arbeit ohne Entscheidung.
    //
    // KEINE zweite Reparaturlogik: der Knopf ruft befundReparatur() wie die
    // Einzelzeile. Zwei Stellen, die dasselbe reparieren, waeren genau das
    // Muster, an dem dieses Projekt schon dreimal haengengeblieben ist.
    //
    // Die Rueckfrage nennt die Arten mit Anzahl ("3x Ordner nachtragen,
    // 1x Haken entfernen"), nicht nur eine Summe: "Haken entfernen" nimmt
    // einer Marke ihren Book-Haken, das soll niemand blind bestaetigen.
    //
    // Erst ab ZWEI Reparaturen - bei einer einzigen steht der Knopf schon
    // in der Zeile, ein zweiter daneben waere Ballast.
    //
    // v178 (Backlog 50): befundReparatur() liefert seit v171 eine LISTE.
    // Bis v177 stand hier .filter(Boolean) - das behielt auch leere Listen,
    // zaehlte jede Zeile (Andrea sah 11 bei 4+7), fragte "11x undefined"
    // und brach beim ersten tu.mach() ab. Eingesammelt wird nur, was GENAU
    // eine Moeglichkeit hat: zwei Moeglichkeiten sind eine Entscheidung
    // (haken-ohne-book), und die trifft kein Sammelknopf.
    const reparierbar = fehler.concat(hinweise)
      .map((f) => befundReparatur(f)).filter((l) => l.length === 1)
      .map((l) => l[0]);
    if (reparierbar.length > 1) {
      const zaehl = {};
      for (const tu of reparierbar) zaehl[tu.text] = (zaehl[tu.text] || 0) + 1;
      const aufstellung = Object.keys(zaehl)
        .map((txt) => `${zaehl[txt]}× ${txt}`).join(", ");
      const aZeile = el("div", "chips");
      const aKnopf = el("button", "chip haupt",
        `✓ Alles nachtragen (${reparierbar.length})`);
      aKnopf.onclick = async () => {
        if (!confirm(`${aufstellung}.\n\nAlles auf einmal übernehmen?`)) return;
        aKnopf.disabled = true;
        // EINMAL speichern statt je Reparatur: datenstandPersistieren()
        // schreibt die ganze Datei, und der Weg geht ueber OneDrive.
        // Mit await und einzeln abgesichert (Codex 27.09.): eine kuenftige
        // async-Reparatur liefe sonst unbeobachtet, und eine Ausnahme
        // braeche die restlichen ab.
        for (const tu of reparierbar) {
          try { await tu.mach(); }
          catch (fehler) { banner("✗ " + tu.text + ": " + String(fehler)); }
        }
        listeVeraltet = true;
        await datenstandPersistieren();
        pruefen();      // frisch nachrechnen, wie bei der Einzelzeile
      };
      aZeile.append(aKnopf);
      pStatus.append(aZeile);
    }
    if (fehler.length) {
      pStatus.append(el("div", null, `⚠ ${fehler.length} Abweichung(en):`));
      for (const f of fehler) {
        pStatus.append(befundZeile(f, pruefen, hinweise.find((h) =>
          h.art === "book-ohne-haken" && h.name === f.name)));
      }
    }
    if (hinweise.length) {
      pStatus.append(el("div", null, `ℹ ${hinweise.length} Hinweis(e):`));
      for (const h of hinweise) {
        pStatus.append(befundZeile(h, pruefen));
      }
      pStatus.append(el("div", "stand",
        "Kein Fehler — nur Marken, die liegengeblieben sein könnten."));
    }
    pStatus.append(el("div", "stand", spiegelHinweis()));
  };
  pKnopf.onclick = pruefen;
  pZeile.append(pKnopf);
  wrap.append(abschnitt("Daten prüfen", pStatus, pZeile,
    erklaerung("Daten prüfen",
      "Vergleicht Rating, Brand Fit, Begeisterung und Erfolgschance: "
      + "was im Word-Dokument steht gegen das, was du in der App eingetragen "
      + "hast. Dazu: liegt jedes Dokument im Ordner seines Ratings? "
      + "Öffnet KEINE Word-Datei. Die Prüfung holt nur das Verzeichnis der "
      + "vier Ordner — Dateinamen und je eine Änderungs-Kennung — und "
      + "vergleicht danach zwei Werte, die beide schon im Gerät liegen: "
      + "den Wert aus dem Word-Dokument, so wie er beim letzten Einlesen "
      + "dort stand, gegen den Wert, den du selbst über „✎ Rating“ "
      + "gesetzt hast. Beide sind in der App zu sehen — verglichen wird "
      + "also nicht App gegen Word, sondern dein Eintrag gegen den "
      + "Dokument-Eintrag. Hat sich eine Datei seither geändert, meldet "
      + "die Prüfung „⭳ noch nicht gelesen“; WAS darin steht, weiß sie "
      + "erst nach dem Einlesen.")));

  // ------------------------------------------------ S5b: Books einlesen
  //
  // Der Weg Word -> App, ohne PC. Bewusst ein KNOPF und kein Automatismus:
  // der erste Lauf soll unter Aufsicht passieren. Von selbst macht es
  // spaeter S6.
  // Startet leer wie pStatus (v205) - ausser direkt nach einem Import, der
  // das Sheet neu gebaut hat: dann steht sein Bericht hier (Großtest,
  // Codex F2-F3; vorher verschwand er mit dem alten Sheet).
  const iStatus = el("div", "stand", importBerichtNachBau);
  importBerichtNachBau = "";
  const iZeile = el("div", "chips");
  const iKnopf = el("button", "chip", "⭳ Aus Brand-Books aktualisieren");
  iKnopf.onclick = async () => {
    // disabled reicht nicht gegen einen zweiten Aufruf aus dem Code -
    // die eigentliche Sperre sitzt in importLauf() (importLaeuft).
    iKnopf.disabled = true;
    iStatus.textContent = "Ordner werden gelesen …";
    try {
      const b = await importLauf((wieviel, von, name) => {
        iStatus.textContent = `Lese ${wieviel} von ${von}: ${name}`;
      });
      iStatus.textContent = importBericht(b);
      // `!b.fehler` zuerst: ein Fehlerbericht hat gar kein befunde[]
      // (Review 23.09.). Ohne das warf der Knopf beim Druck ohne
      // Anmeldung „Cannot read properties of undefined“ statt der
      // Meldung, die importBericht() schon fertig danebenstehen hatte.
      if (b && !b.fehler && (b.uebernommen || b.befunde.length)) {
        render();                      // Kacheln und Listen neu zeichnen
        importBerichtNachBau = iStatus.textContent;
        sheetEinstellungen();          // Sheet mit frischem Stand neu aufbauen
      }
    } catch (fehler) {
      iStatus.textContent = "✗ Abgebrochen: " + (fehler && fehler.message);
    } finally {
      iKnopf.disabled = false;
    }
  };
  iZeile.append(iKnopf);
  wrap.append(abschnitt("Aus Brand-Books aktualisieren", iStatus, iZeile,
    erklaerung("Aus Brand-Books aktualisieren",
      "Liest die Brand-Books und übernimmt, was Andrea in Word geändert hat. " +
      "Geladen wird nur, was sich seit dem letzten Mal geändert hat. " +
      "Word hat Vorrang bei Ereignissen und Kerninfos. Marken mit einem " +
      "wartenden Eintrag in der Warteliste werden übersprungen, bis der " +
      "durch ist — dort ist die App weiter als das Word.")));

  // Datenbank- und Brand-Books-Pfad: seit v86 wird der Pfad NICHT mehr
  // getippt, sondern durchgeklickt (Tobias 06.09.). Beide Abschnitte
  // kommen aus derselben Funktion - zwei Bedienungen fuer dieselbe Sache
  // waeren Unsinn, und der halbe Abschnitt war ohnehin schon doppelt.
  // v179 (Backlog 49): Grundpfad VOR den Einzelpfaden - erst grob, dann fein.
  wrap.append(grundpfadAbschnitt());
  wrap.append(pfadAbschnitt("Pfad Datenbank",
    "datenPfad", DATEN_BASIS_STD, datenBasis, pruefeCockpit,
    "Hier liegen die Daten fürs Dashboard (snapshot.json) und der " +
    "Arbeitsstand. Die Sicherungen wohnen seit v105 im eigenen Ordner " +
    "darunter. Der Ordner muss existieren — die App legt ihn nicht an. " +
    "„Standard“ setzt zurück auf " +
    DATEN_BASIS_STD + ". Gilt nur für dieses Gerät."));
  wrap.append(pfadAbschnitt("Pfad Brand-Books",
    "bookPfad", BOOK_BASIS_STD, bookBasis, pruefeBooks,
    "Der Ordner ÜBER den „A Brands“/„B Brands“-" +
    "Unterordnern — die hängt die App selbst an. In diesem Ordner " +
    "müssen auch die beiden Template-Dateien liegen. Gilt nur für " +
    "dieses Gerät."));

  // Sicherungs-Ordner (v105, Tobias 11.09.). Dritter Aufruf derselben
  // Funktion - Ordner wählen, Prüfen und Standard gibt es damit umsonst.
  wrap.append(pfadAbschnitt("Pfad Sicherungen",
    "sicherungsPfad", SICHERUNG_BASIS_STD, sicherungBasis, pruefeSicherungen,
    "Hier landen die automatischen Backups und die Kopie vor jedem " +
    "Versionswechsel. Es bleiben die " + SICHERUNGEN_MAX + " neuesten " +
    "stehen, dazu die Rückfahrkarte der laufenden Version — ältere " +
    "wandern in den OneDrive-Papierkorb. Angefasst wird dabei nur, was " +
    "die App selbst geschrieben hat. Der Ordner muss existieren — die " +
    "App legt ihn nicht an. Gilt nur für dieses Gerät."));

  // Excel-Ordner (v158, Tobias 24.09.: "Da braeuchte man auch eine manuelle
  // Auswahl wie bei Datenbank und Brand Books"). Vierter und fuenfter Aufruf
  // derselben Funktion.
  wrap.append(pfadAbschnitt("Pfad Excel-Vorlage",
    "vorlagePfad", EXCEL_BASIS_STD.Vorlage,
    () => excelNachbar("Vorlage"), () => pruefeExcelOrdner("Vorlage"),
    "Hier liegt die .xlsm-Vorlage, aus der „Excel erzeugen“ die "
    + "Datei baut. „Standard“ nimmt wieder den Nachbarordner des "
    + "Datenbank-Ordners. Gilt nur für dieses Gerät."));
  wrap.append(pfadAbschnitt("Pfad Excel-Export",
    "exportPfad", EXCEL_BASIS_STD.Export,
    () => excelNachbar("Export"), () => pruefeExcelOrdner("Export"),
    "Hier landet die fertige Excel. Der Ordner muss existieren — die "
    + "App legt ihn nicht an. „Standard“ nimmt wieder den "
    + "Nachbarordner des Datenbank-Ordners. Gilt nur für dieses "
    + "Gerät."));

  // Automatisches Backup (Tobias 01.09.): datierte Kopie nach OneDrive
  const aStand = el("div", "stand", autoBackupText());
  const aFeld = el("input", "tage");
  aFeld.type = "number";
  aFeld.min = "0";
  aFeld.inputMode = "numeric";
  aFeld.value = einst.autoTage || "";
  aFeld.onchange = () => {
    const n = Math.max(0, Math.floor(Number(aFeld.value) || 0));
    einst.autoTage = n || "";
    aFeld.value = einst.autoTage;
    localStorage.setItem(EINST_KEY, JSON.stringify(einst));
    aStand.textContent = autoBackupText();
    autoBackupPruefen().then(() => { aStand.textContent = autoBackupText(); });
  };
  wrap.append(abschnitt("Automatisches Backup",
    el("div", "stand", "Alle wie viel Tage sichern? (0 = aus)"),
    aFeld, aStand, erklaerung("Automatisches Backup",
      "Legt beim Öffnen der App eine datierte Kopie im Sicherungs-Ordner " +
      "an (cockpit-datenstand-JJJJ-MM-TT.json), die du oben mit „Backup " +
      "laden“ zurückholst. Anders als „Jetzt sichern“, das immer " +
      "dieselbe Datei überschreibt. Gilt nur für dieses Gerät."),
    // Zweite, unabhaengige Sicherung (v97): eine je App-Version, egal ob
    // das taegliche Backup an ist. Sichtbar, damit ein dauerhaft
    // fehlschlagender Upload nicht still bleibt.
    el("div", "stand", versionsSicherungText()),
    erklaerung("Sicherung je App-Version",
      "Zusätzlich legt die App beim ersten Start jeder neuen Version " +
      "eine Kopie an (cockpit-vor-VERSION-JJJJ-MM-TT.json) — die " +
      "Rückfahrkarte, falls ein Update schiefgeht. Läuft unabhängig " +
      "vom Wert oben.")));
  zuReitern(wrap, "reiterEinst");
  sheetOeffnen("Einstellungen", wrap);
}

// Backup zurückspielen (Tobias 31.08.): Dateiauswahl statt Handarbeit am
// PC. Der Android-Dateidialog erreicht Download-Ordner UND OneDrive-App.
// Nach dem Laden gilt das Backup als neueste Änderung (geaendert = jetzt),
// damit es den Stand auf Gerät + OneDrive wirklich ersetzt.
function backupLaden() {
  const inp = document.createElement("input");
  inp.type = "file";
  inp.accept = ".json,application/json";
  inp.onchange = async () => {
    const datei = inp.files[0];
    if (!datei) return;
    // v210 (Codex Runde 2, Fund 2): ein Tausch waehrend der KI-Suche liesse
    // deren Speichern den neuen Stand ohne ihre Funde schreiben.
    if (scanKiLauf) { banner(SCAN_KI_SPERRE); return; }
    let d = null;
    try { d = JSON.parse(await datei.text()); } catch (_) {}
    if (!d || !Array.isArray(d.marken)) {
      banner("Das ist kein Datenstand-Backup (marken fehlt)."); return;
    }
    // v228: Wochenplan mit nennen - ein Backup von vor v228 hat keinen,
    // das Laden ersetzt den Stand KOMPLETT und naehme ihn mit weg.
    const wpBackup = wpWochenZahl(d), wpJetzt = wpWochenZahl(datenstand);
    if (!confirm(`Backup „${datei.name}“ laden?\n` +
        `Stand: ${String(d.geaendert || "?").slice(0, 19).replace("T", " ")} · ` +
        `${d.marken.length} Marken.\n` +
        `Aktuell: ${((datenstand && datenstand.marken) || []).length} Marken.\n` +
        `Wochenplan: ${wpBackup} Wochen (aktuell ${wpJetzt}).\n` +
        (wpJetzt && !wpBackup ? "⚠ Das Backup hat KEINEN Wochenplan — der " +
          "jetzige wäre danach weg (er steckt in der Sicherheitskopie).\n" : "") +
        (datenstand && datenstand.preise && !d.preise ? "⚠ Das Backup hat KEINE Preisliste — " +
          "deine Preise wären danach weg (sie stecken in der Sicherheitskopie).\n" : "") +
        "Ersetzt den aktuellen Datenstand auf Gerät + OneDrive.\n" +
        "Der jetzige Stand wird vorher gesichert — nach OneDrive und in " +
        "den Download-Ordner.")) return;
    // Backlog 33 (gefunden 14.09. beim Durchspielen von Backlog 9): bis hier
    // war das Zurueckspielen eine Einbahnstrasse. Die einzige Pruefung war
    // Array.isArray(d.marken) - eine Datei mit LEEREM Marken-Array kam
    // anstandslos durch, auf Geraet UND OneDrive, ohne Weg zurueck.
    // Greift jemand unter Druck zur falschen von mehreren aehnlich
    // benannten Dateien, ist die Kopie hier die einzige Rueckfahrkarte.
    // BEWUSST vor dem Ersetzen und NACH dem confirm: kein Download bei
    // jedem Abbruch, aber einer bei jedem echten Zurueckspielen.
    // Gehoert die Datei ueberhaupt zu diesem Konto? (Backlog 33b)
    // Geprueft wird NUR, wenn beide Seiten es wissen:
    //   - nicht angemeldet    -> keine Vergleichsbasis, durchlassen
    //   - Datei ohne Stempel  -> vom PC-Werkzeug oder aelter als v135,
    //                            durchlassen. Ein Abbruch wuerde hier jedes
    //                            bestehende Backup entwerten.
    // Beide bekannt und verschieden: das ist der Fall, um den es geht -
    // Tobias' Testdaten in Andreas Bestand. Strukturell sieht die Datei
    // identisch aus, nur der Inhalt gehoert jemand anderem.
    const dessen = kontoFremd(d);
    if (dessen) {
      const meins = kontoKennung();
      if (!confirm("⚠ ACHTUNG — dieses Backup gehört zu einem ANDEREN " +
          "OneDrive-Konto.\n\n" +
          "Backup von:  " + (dessen.name || "unbekannt") + "\n" +
          "Angemeldet:  " + (meins.name || "unbekannt") + "\n\n" +
          "Wird es geladen, ersetzt es den kompletten Bestand dieses Kontos " +
          "durch fremde Daten — auf Gerät UND OneDrive.\n\n" +
          "Wirklich fremde Daten laden?")) {
        banner("Abgebrochen — das Backup gehört zu " +
               (dessen.name || "einem anderen Konto") + ".");
        return;
      }
      logZeile("backup-fremdes-konto",
        { von: dessen.name || dessen.id, nach: meins.name || meins.id });
    }
    // Sicherheitskopie - aber nur, wenn es etwas zu sichern GIBT.
    //
    // Zweiter Review 18.09., zwei Funde in einem Absatz:
    //
    //  1. Ohne geladenen Datenstand hat die erste Fassung ABGEBROCHEN -
    //     datenstandBackup() liefert dann false. Das ist genau der Notfall,
    //     fuer den dieser Weg existiert: frische Installation, Browserdaten
    //     geloescht. Ein Sicherheitsnetz, das die Rettung verhindert, ist
    //     keines. Ohne Bestand gibt es nichts zu verlieren - durchlassen.
    //
    //  2. Der Download-Ordner ist NICHT nachweisbar. datenstandBackup()
    //     meldete true, sobald a.click() zurueckkam - ob Android den
    //     Download wirklich angenommen hat, weiss die App nicht. Ein Gate
    //     auf einen unbeweisbaren Erfolg ist Theater. Der PUT nach OneDrive
    //     liefert dagegen ein echtes true/false.
    //
    // Deshalb: die CLOUD-Kopie ist die Bedingung, der Download laeuft
    // zusaetzlich mit. Scheitert die Cloud-Kopie, wird nicht ersetzt - ohne
    // OneDrive liefe das Zurueckspielen ohnehin nur aufs Geraet, und dann
    // steht der wiederhergestellte Stand an genau einer Stelle.
    if (datenstand) {
      // MIT Sekunden (Großtest, Codex A1-F4): zwei Rueckspielungen in einer
      // Minute schrieben sonst in dieselbe Datei - die erste Rueckfahrkarte war weg.
      const kopie = "cockpit-vor-rueckspielung-" +
        lokalIso().slice(0, 19).replace("T", "-").replace(/:/g, "") + ".json";
      const gesichert = typeof OD !== "undefined" && await OD.graphPutLeise(
        datenBasis() + "/" + kopie + ":/content", datenstand);
      datenstandBackup("cockpit-vor-rueckspielung-"); // zusaetzlich, ungeprueft
      if (!gesichert) {
        banner("Sicherheitskopie konnte nicht in OneDrive abgelegt werden — " +
               "es wurde NICHTS ersetzt. Erst wieder verbinden.");
        return;
      }
    }
    // Nochmal direkt vor dem Tausch: die Sicherung oben hat gewartet, in der
    // Zeit kann eine KI-Suche gestartet sein (Codex Runde 3, Fund 1).
    if (scanKiLauf) { banner(SCAN_KI_SPERRE); return; }
    datenstand = d;
    await datenstandPersistieren();
    listeVeraltet = true;
    history.back(); // Sheet zu, popstate zeichnet die Ansicht frisch
  };
  inp.click();
}

// Info-Button (Tobias 30.08.): kontextabhaengig - ohne UGC-Ansicht Infos zur
// App allgemein, im UGC-Bereich Infos zum Dashboard (was zaehlen die
// Kacheln? Genau die Fragen, die sonst per Chat geklaert werden muessen).
// Versteckter Schalter fuer "Andreas Stand holen" (v169).
//
// Sieben Tipps auf die Versionszeile schalten den Abschnitt in den
// Einstellungen ein oder aus. Das Muster ist von Android geborgt (siebenmal
// auf die Build-Nummer), aus zwei Gruenden: Tobias muss sich EINE Sache
// merken, und Andrea findet es nicht durch Herumprobieren.
//
// Ab dem vierten Tipp wird mitgezaehlt - ohne Rueckmeldung tippt man sieben
// Mal ins Leere und haelt es fuer kaputt.
//
// Der Zaehler lebt nur so lange wie das offene Sheet. Wer es zumacht,
// faengt von vorne an; ein versehentliches Freischalten ueber mehrere
// Besuche hinweg gibt es damit nicht.
function abendSchalter(el_) {
  let tipps = 0;
  el_.onclick = () => {
    tipps++;
    if (tipps < 4) return;
    if (tipps < 7) { banner("Noch " + (7 - tipps) + " …"); return; }
    tipps = 0;
    einst.abendKnopf = !einst.abendKnopf;
    localStorage.setItem(EINST_KEY, JSON.stringify(einst));
    banner(einst.abendKnopf
      ? "„Andreas Stand holen“ ist jetzt sichtbar — Einstellungen, "
        + "Reiter „Sicherung“."
      : "„Andreas Stand holen“ ist wieder versteckt.");
  };
  return el_;
}

// Hilfe mit Suche. Die Texte stehen in hilfe.js.
function sheetHilfe() {
  const wrap = el("div");
  const suche = el("input", "suche");
  suche.type = "search";
  suche.placeholder = "Wonach suchst du?";
  suche.setAttribute("aria-label", "Hilfe durchsuchen");
  const leer = el("div", "stand", "Dazu gibt es noch keine Antwort. Versuch ein anderes Wort.");
  leer.hidden = true;
  // Beides auf jeder Seite: die Startseite ist jetzt Dashboard und Einstieg zugleich.
  const info = [["Was bedeuten die Zahlen?", true], ["Version, Update und Datenstand", false]].map(([t, zahlen]) => {
    const d = el("details", "hilfe-frage");
    d.append(el("summary", null, "ⓘ " + t), infoInhalt(zahlen));
    return d;
  });
  wrap.append(suche, leer, ...info);
  const gruppen = [...new Set(HILFE.map((h) => h.bereich))].map((bereich) => {
    const g = el("div");
    g.append(el("div", "info-titel", bereich));
    const fragen = HILFE.filter((h) => h.bereich === bereich).map((h) => {
      const d = el("details", "hilfe-frage");
      d.append(el("summary", null, h.frage), el("div", null, h.antwort));
      g.append(d);
      return { d, text: (bereich + " " + h.frage + " " + h.antwort).toLowerCase() };
    });
    wrap.append(g);
    return { g, fragen };
  });
  suche.oninput = () => {
    const worte = suche.value.toLowerCase().split(/\s+/).filter(Boolean);
    let treffer = 0;
    for (const { g, fragen } of gruppen) {
      for (const f of fragen) f.d.hidden = !worte.every((w) => f.text.includes(w));
      const da = fragen.filter((f) => !f.d.hidden).length;
      g.hidden = !da;
      treffer += da;
    }
    for (const { fragen } of gruppen)     // wenige Treffer gleich aufklappen
      for (const f of fragen) f.d.open = worte.length > 0 && treffer <= 3;
    leer.hidden = treffer > 0;
    for (const d of info) d.hidden = worte.length > 0;
  };
  sheetOeffnen("Hilfe", wrap);
}

// Steckt seit Demo 2 (23.12.) in der Hilfe: der zweite Knopf oben schnitt Titel ab.
function infoInhalt(zahlen) {
  const wrap = el("div");
  const titel = (t) => el("div", "info-titel", t);
  const zeile = (t) => el("div", "stand", t);
  if (zahlen) {
    wrap.append(
      titel("Was zählen die Kacheln?"),
      zeile("Kontaktierte Marken: Marken mit mindestens einem Pitch oder " +
            "Follow-up im Zeitraum. „Gesamt“ zählt jede Marke nur einmal — " +
            "deshalb ist Gesamt kleiner als die Summe der Monate."),
      zeile("Pitches / Follow-ups / Antworten: alle Einträge im Zeitraum."),
      zeile("Davon Gespräche / Interesse / Absagen: nach der Spalte im " +
            "Brand-Book. Ein altes X bei „Positiv“ zählt als Gespräch, wenn " +
            "danach ein Kundenauftrag kam oder die Marke noch darauf wartet, " +
            "sonst als Interesse."),
      zeile("Nach Erstkontakt: Antworten direkt auf einen Pitch, " +
            "ohne Follow-up dazwischen."),
      zeile("Antwortquote = Antworten ÷ (Pitches + Follow-ups). " +
            "Gesprächsquote = Gespräche ÷ alle Antworten. Beide stehen als " +
            "Prozentwert oben rechts in ihrer Kachel."),
      zeile("Auftragswert (Summe brutto, oben rechts Ø, darunter netto) " +
            "kommt aus dem Umsatz im Kundenauftrag: ein abgeschlossener " +
            "Auftrag mit Umsatz zählt im Monat seines Abschlusses."),
      zeile("Abschlussquote aus Gesprächen = Gespräche im Zeitraum, aus " +
            "denen inzwischen ein Abschluss wurde ÷ alle Gespräche im " +
            "Zeitraum. Aufträge ohne Gespräch (eigene Kunden, Folgeaufträge, " +
            "Aufträge direkt nach „Interesse“) zählen nicht."),
      zeile("Bricht ein bestätigter Auftrag ab, zählt sein Betrag (z. B. eine " +
            "Anzahlung) im Auftragswert, aber nicht als Abschluss."),
      zeile("Kooperationen stehen in keinem Brand-Book — die Kachel zeigt " +
            "„—“, bis es eine Quelle gibt."),
      titel("Bedienung"),
      zeile("Kachelblock nach links wischen → die restlichen sechs " +
            "Kennzahlen. Die Punkte darunter zeigen, wo man ist."),
      zeile("Kachel antippen → Verlauf über die Monate. Diagrammtyp " +
            "(Linie / Punkte / Balken / Fläche) je Kachel wählbar."),
      zeile("Brand-Block: Zahl rechts oben = Marken in der Gruppe, " +
            "ab 5 coral (nur Optik, keine Warnung)."),
      zeile("Wiedervorlage-Ampel: coral = überfällig oder ≤ 7 Tage · " +
            "gelb ≤ 14 · grün ≤ 21 · blau später · grau ohne Termin."));
    if (snap) {
      wrap.append(titel("Datenbasis"),
        zeile(`${snap.quelldateien} Dateien · Stand ` +
              String(snap.erzeugt).replace("T", " ")));
    }
  } else {
    wrap.append(
      titel("Cockpit"),
      zeile("Installierbare Web-App (PWA). Daten liegen auf dem Gerät und " +
            "in OneDrive — nichts auf GitHub."),
      abendSchalter(zeile("App-Version " + APP_VERSION + " · Updates holt " +
            "die App beim Öffnen selbst und meldet sich mit einem Banner.")),
      updateSuchKnopf(),
      zeile(datenstand
        ? `Datenstand: ${datenstand.marken.length} Marken · Stand ` +
          `${String(datenstand.geaendert).slice(0, 19).replace("T", " ")} · ` +
          `Quelle: ${datenstandQuelle}`
        : "Datenstand: noch nicht geladen"),
      zeile("Ohne Internet zeigt die App den zuletzt geladenen Stand — " +
            "wie alt er ist, steht in der Stand-Zeile."));
  }
  return wrap;
}

// Meldungen sammeln sich seit v119 in EINEM Container (Tobias 12.09.):
// vorher hing jedes Banner einzeln an body und trug seine Position selbst -
// zwei gleichzeitige Meldungen lagen damit exakt uebereinander, die untere
// war unlesbar. Der Stapel ist eine Flex-Spalte in der Bildschirmmitte.
// Der Container wird einmal angelegt und bleibt; leer ist er unsichtbar
// (kein Rahmen, kein Hintergrund, pointer-events: none).
function bannerStapel() {
  let s = document.getElementById("banner-stapel");
  if (!s) {
    s = el("div", "banner-stapel");
    s.id = "banner-stapel";
    document.body.append(s);
  }
  return s;
}

function banner(text) {
  meldungMerken(text);
  const b = el("div", "banner", text);
  bannerStapel().append(b);
  setTimeout(() => b.remove(), 4000);
}

// ---------------------------------------- ACHTUNG Logfile (v178, Backlog 47)
// Banner verschwinden nach 4 s - "1 geändert · 1 übernommen" war am 27.09.
// am Geraet nicht zu Ende lesbar (Tobias). Deshalb bleiben die letzten 20
// hier stehen: Einstellungen -> Reiter "Logfiles", mit Download, und bei
// eingeschaltetem Datenlogging als eigene Datei neben den Tageslogs.
//
// Alles hier darf die Meldung selbst NIE verhindern: kaputtes JSON,
// voller oder gesperrter Speicher -> still weiter (Codex 27.09.). Und
// nichts hier ruft banner() - sonst Kreis.
const MELDUNGEN_KEY = "cockpit-meldungen";
const MELDUNGEN_MAX = 20;

function meldungenLesen() {
  try {
    const l = JSON.parse(localStorage.getItem(MELDUNGEN_KEY) || "[]");
    return Array.isArray(l) ? l : [];
  } catch (_) { return []; }
}

function meldungMerken(text) {
  try {
    const liste = meldungenLesen()
      .concat([{ zeit: lokalIso(), text: String(text) }]).slice(-MELDUNGEN_MAX);
    localStorage.setItem(MELDUNGEN_KEY, JSON.stringify(liste));
    achtungSichernBald();
  } catch (_) { /* Meldung trotzdem zeigen */ }
}

// Als Text, neueste zuerst - so liest man es im Zweifel.
// Zeit eigene Zeile, Leerzeile zwischen den Meldungen (Tobias 27.09.): am
// Handy brechen lange Meldungen um, eine Zeile je Meldung liess nicht
// erkennen, wo die naechste anfaengt.
function meldungenText() {
  return meldungenLesen().slice().reverse()
    .map((m) => String(m.zeit || "").replace("T", " ") + "\n" + m.text)
    .join("\n\n");
}

function achtungDatei() {
  return logBasis() + "/" + lokalIso().slice(0, 10) + " ACHTUNG Logfile " +
    logGeraet() + ".txt";
}

// Nach OneDrive nur bei eingeschaltetem Datenlogging - dasselbe Schalter-
// Prinzip wie die Tageslogs. Gesammelt statt je Banner (mehrere Meldungen
// kommen oft im selben Moment), und immer nur EIN Upload gleichzeitig:
// jeder liest den Ring erst beim Senden, der letzte traegt also den
// neuesten Stand - ein langsamer alter kann keinen neueren ueberschreiben,
// weil er nie parallel laeuft (Codex 27.09.).
let achtungTimer = null, achtungLaeuft = false, achtungNochmal = false;
function achtungSichernBald() {
  if (!logStufe() || achtungTimer) return;
  achtungTimer = setTimeout(() => { achtungTimer = null; achtungSichern(); }, 3000);
}

async function achtungSichern() {
  // Schalter JEDES Mal pruefen, auch im Nachlauf: wurde das Logging
  // zwischen Meldung und Upload ausgeschaltet, geht nichts mehr raus
  // (Codex 27.09., Diff-Review).
  if (!logStufe()) { achtungNochmal = false; return; }
  if (typeof OD === "undefined" || !OD.konto()) return;
  if (achtungLaeuft) { achtungNochmal = true; return; }
  achtungLaeuft = true;
  try {
    const ziel = achtungDatei() + ":/content?@microsoft.graph.conflictBehavior=replace";
    const senden = () => OD.graphRoh(ziel, { method: "PUT",
      body: meldungenText() + "\n", headers: { "Content-Type": "text/plain" } });
    const put = await senden();
    if (put && put.status === 404 && await logOrdnerAnlegen()) await senden();
  } catch (_) {
    // wie logSichern(): Logging darf die App nie stoeren
  } finally {
    achtungLaeuft = false;
    if (achtungNochmal) { achtungNochmal = false; achtungSichern(); }
  }
}

// Download aufs Geraet: Textdatei, neueste Meldung oben.
function meldungenHerunterladen() {
  const blob = new Blob([meldungenText() + "\n"], { type: "text/plain" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = lokalIso().slice(0, 10) + " ACHTUNG Logfile.txt";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function zeitraum() {
  return snap.zeitraeume[zi] || snap.zeitraeume[0];
}

// Monats-Zeitraeume ohne den "Gesamt"-Eintrag (Index 0)
function monate() {
  return snap.zeitraeume.slice(1);
}

// Ohne Kundenbereich (v195, Tobias 02.10.): Marken in Auftrag, Archiv oder
// Kundenpflege haben oben eigene Kacheln - hier waeren sie doppelt. Und seit
// die Books mitwandern (v193) entstuenden sonst eigene Gruppen
// "Kundenaufträge" und "Kundenaufträge/Archiv". Beides wird ausgeblendet,
// die Kennzahlen-Kacheln zaehlen weiter ueber alle Marken.
// Die Liste wird HIER gerechnet, nicht als Konstante oben: BOOK_ORDNER steht
// weiter unten in der Datei und waere beim Laden noch nicht da (Absturz).
// Alle Marken der Startseite: aktive zuerst, dann die ruhigen nach Name.
function markenAlle(z) {
  return z.marken.concat((z.ruhig || []).slice().sort((a, b) => nameVgl(a.name, b.name)));
}
function gruppenMap(z) {
  const map = new Map();
  const kundenGruppen = BOOK_ORDNER.filter((o) => !istRatingOrdner(o)).map(bookOrdnerName);
  for (const m of z.marken) {
    // Ohne Word-Datei gibt es keinen Ordner, dann ordnet das Rating ein.
    const g = m.gruppe || (m.rating ? bookOrdnerName(m.rating) : "Ohne Rating");
    if (kundenGruppen.includes(g) ||
        imKundenbereich(datenstand && markeZuName(m.name))) continue;
    if (!map.has(g)) map.set(g, []);
    map.get(g).push(m);
  }
  return map;
}

// ---------------------------------------------------------------- Bausteine

// Filter-Chips fuer die Monatswahl (Briefing Abschnitt 5: waagerecht scrollend)
// Jahres-Chips: gewaehltes Jahr ("" = neuestes). Die Jahres-Reihe erscheint
// erst, wenn Monate aus mehr als einem Jahr im Snapshot sind - bis dahin
// sieht die Zeitraum-Wahl aus wie immer. "Gesamt" rechnet immer ueber alles.
let jahrWahl = "";

function chipZeile() {
  const wrap = el("div");
  const jahre = [...new Set(monate().map((z) => z.label.slice(-4)))];
  const jahr = jahre.includes(jahrWahl) ? jahrWahl : jahre[jahre.length - 1];
  if (jahre.length > 1) {
    const jz = el("div", "chips");
    for (const j of [...jahre].reverse()) {   // neuestes Jahr vorn, wie die Monate
      const chip = el("button", "chip" + (j === jahr ? " aktiv" : ""), j);
      chip.onclick = () => {
        jahrWahl = j;
        // gewaehlter Monat liegt nicht im neuen Jahr -> zurueck auf Gesamt
        if (zi > 0 && snap.zeitraeume[zi].label.slice(-4) !== j) zi = 0;
        render();
      };
      jz.append(chip);
    }
    wrap.append(jz);
  }
  const zeile = el("div", "chips");
  let aktivChip = null;
  // Neuester Monat direkt neben "Gesamt" (v209, Tobias 25.10.: sonst immer
  // erst nach rechts scrollen). Nur die ANZEIGE dreht sich - `i` bleibt der
  // Index in snap.zeitraeume, zi und alles dahinter merken nichts davon.
  const reihe = snap.zeitraeume.map((z, i) => [z, i]);
  for (const [z, i] of [reihe[0], ...reihe.slice(1).reverse()]) {
    if (i > 0 && jahre.length > 1 && z.label.slice(-4) !== jahr) continue;
    // bei sichtbarer Jahres-Reihe reicht der Monatsname ("Jun" statt "Jun 2026")
    const text = i > 0 && jahre.length > 1 ? z.label.slice(0, -5) : z.label;
    const chip = el("button", "chip" + (i === zi ? " aktiv" : ""), text);
    chip.onclick = () => { zi = i; render(); };
    if (i === zi) aktivChip = chip;
    zeile.append(chip);
  }
  wrap.append(zeile);
  // Nach dem Neuaufbau (render nach Monatswahl) den aktiven Chip ins Bild
  // holen - sonst steht die Leiste wieder links, obwohl z.B. "Dez" gewaehlt ist
  if (aktivChip) requestAnimationFrame(() =>
    aktivChip.scrollIntoView({ inline: "center", block: "nearest" }));
  return wrap;
}

// Diagrammtyp je KPI (Tobias 30.08.): eine Wahl pro Kennzahl, gilt fuer
// Sparkline UND Verlaufs-Sheet. Gewaehlt wird im Sheet, gespeichert in
// den Geraete-Einstellungen (localStorage, wie die Schriftgroesse).
const CHART_TYPEN = [["linie", "Linie"], ["punkte", "Punkte"],
                     ["balken", "Balken"], ["flaeche", "Fläche"]];

function chartTyp(schluessel) {
  return (einst.charts || {})[schluessel] || "linie";
}

// Sparkline in der KPI-Kachel (dataviz-Skill): Monatswerte als gedaempfte
// 2px-Linie, der gewaehlte Monat als Punkt mit 2px Flaechen-Ring.
// Balken-Typ: der gewaehlte Monat ist der volle, die anderen gedaempft.
// Indizes der Monate MIT Wert (C7) - Sparkline und Verlaufsdiagramm lassen
// null-Monate aus, statt sie als 0 zu zeichnen.
function mitWert(werte) {
  return [...werte.keys()].filter((i) => werte[i] !== null);
}

function sparkline(schluessel) {
  const werte = monate().map((z) => kpiWert(z.gesamt, schluessel));
  // C7: Luecken (null = Monat ohne Wert, z.B. Ø ohne Abschluss) sind erlaubt,
  // gezeichnet wird nur, wo ein Wert ist. Ganz leere Platzhalter-Kacheln
  // (Kennenlerngespraeche ...) haben keine 2 Werte und bleiben ohne Linie.
  // ponytail: Linie ueberbrueckt Luecken; getrennte Teilstuecke erst bei Bedarf.
  const da = mitWert(werte);
  if (da.length < 2) return null;
  const typ = chartTyp(schluessel);
  const B = 120, H = 30, R = 4, P = R + 2;
  const max = Math.max(...werte, 1);
  const x = (i) => P + (i * (B - 2 * P)) / (werte.length - 1);
  const y = (w) => H - P - (w / max) * (H - 2 * P);
  const akt = zi > 0 ? zi - 1 : werte.length - 1; // Gesamt -> letzter Monat
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${B} ${H}`);
  svg.setAttribute("class", "spark");
  svg.setAttribute("aria-hidden", "true");
  let s = "";
  if (typ === "balken") {
    const bw = Math.min(8, ((B - 2 * P) / werte.length) * 0.6);
    s = da.map((i) =>
      `<rect x="${x(i) - bw / 2}" y="${y(werte[i])}" width="${bw}"` +
      ` height="${Math.max(1, H - P - y(werte[i]))}" rx="1"` +
      ` fill="var(--blau)" opacity="${i === akt ? "1" : ".4"}"/>`).join("");
  } else {
    const punkte = da.map((i) => `${x(i)},${y(werte[i])}`).join(" ");
    if (typ === "flaeche") {
      s += `<polygon points="${x(da[0])},${H - P} ${punkte}` +
           ` ${x(da[da.length - 1])},${H - P}" fill="var(--blau)" opacity=".15"/>`;
    }
    s += `<polyline points="${punkte}"` +
         ` fill="none" stroke="var(--blau)" stroke-width="2"` +
         ` stroke-linecap="round" stroke-linejoin="round" opacity=".55"/>`;
    if (typ === "punkte") {
      s += da.map((i) => `<circle cx="${x(i)}" cy="${y(werte[i])}" r="2"` +
                         ` fill="var(--blau)" opacity=".55"/>`).join("");
    }
    if (werte[akt] !== null)
      s += `<circle cx="${x(akt)}" cy="${y(werte[akt])}" r="${R}"` +
           ` fill="var(--blau)" stroke="var(--panel)" stroke-width="2"/>`;
  }
  svg.innerHTML = s;
  return svg;
}

function kpiKachel(gesamt, schluessel) {
  const wert = kpiWert(gesamt, schluessel);
  const kachel = el("div", "kachel" + (wert === null ? " leer" : ""));
  kachel.dataset.k = schluessel; // Anker fuer gezielten Sparkline-Tausch
  const kopf = el("div", "kachel-kopf");
  kopf.append(el("div", "titel", KACHEL_TITEL[schluessel]));
  const quoteK = KACHEL_QUOTE[schluessel];
  if (quoteK) {
    kopf.append(el("div", "quote", quoteText(quoteK, gesamt)));
  }
  kachel.append(kopf, el("div", "wert", kpiText(schluessel, wert)));
  for (const zeile of KACHEL_UNTER[schluessel] ? KACHEL_UNTER[schluessel](gesamt) : [])
    kachel.append(el("div", "unter", zeile));
  const sp = sparkline(schluessel);
  if (sp) {
    kachel.append(sp);
    kachel.classList.add("tippbar");
    kachel.onclick = () => sheetVerlauf(schluessel);
  }
  return kachel;
}

// Seiten-Punkte spiegeln nur, wo der Browser gerade steht. Bewusst KEIN
// Gesten-Handler: das Wischen macht CSS scroll-snap: mandatory, ein
// eigener Touch-Handler wuerde mit dem vertikalen Scrollen der Seite
// kollidieren (dieselbe Falle wie beim Wisch-zum-Schliessen).
function seitenPunkte(seiten) {
  const leiste = el("div", "punkte");
  // Pfeile links und rechts der Punkte (v100). Am PC laesst sich die Reihe
  // sonst gar nicht bedienen: die Scrollleiste ist ausgeblendet
  // (scrollbar-width: none), und ohne Leiste scrollt eine Maus nicht
  // waagerecht. Auf dem Handy bleibt das Wischen der Hauptweg, die Pfeile
  // stoeren dort nicht (Tobias 09.09.).
  const pfeil = (richtung, zeichen, beschriftung) => {
    const b = el("button", "seitenpfeil", zeichen);
    b.setAttribute("aria-label", beschriftung);
    b.onclick = () => seiten.scrollBy(
      { left: richtung * seiten.clientWidth, behavior: "smooth" });
    return b;
  };
  const zurueck = pfeil(-1, "‹", "Vorherige Kacheln");
  const vor = pfeil(1, "›", "Nächste Kacheln");
  // Eigene Liste statt leiste.children: dort stehen jetzt auch die Pfeile.
  const punkte = KACHEL_SEITEN.map(() => el("span", "punkt"));
  leiste.append(zurueck, ...punkte, vor);
  const setzen = () => {
    const i = Math.round(seiten.scrollLeft / Math.max(1, seiten.clientWidth));
    punkte.forEach((p, j) => p.classList.toggle("aktiv", j === i));
    zurueck.disabled = i <= 0;
    vor.disabled = i >= KACHEL_SEITEN.length - 1;
  };
  seiten.onscroll = setzen;
  setzen();
  return leiste;
}

function kpiKacheln(gesamt) {
  const seiten = el("div", "kachel-seiten");
  for (const keys of KACHEL_SEITEN) {
    const reihe = el("div", "kacheln");
    for (const schluessel of keys) reihe.append(kpiKachel(gesamt, schluessel));
    seiten.append(reihe);
  }
  const block = el("div");
  block.append(seiten, seitenPunkte(seiten));
  return block;
}

function quelleText(m) {
  return m.quelle ? `Quelle: ${m.quelle}.docx` : "Nicht aus Word eingelesen";
}
function markenKarte(m) {
  const karte = el("div", "karte" + (m.kontaktiert ? "" : " leer"));
  const kopf = el("div", "kopf");
  kopf.append(el("span", null, m.gruppe || "Ohne Ordner"),
              el("span", null, m.kontaktiert ? "Kontaktiert" : m.antworten ? "Nur Antwort" : "Ohne Aktivität"));
  karte.append(kopf, el("div", "titel", m.name),
    el("div", "kontext",
      `Follow-ups: ${m.followups} · Antworten: ${m.antworten} (${m.ant_gespraech || 0} Gespräch, ${m.ant_interesse || 0} Interesse) · Nach Erstkontakt: ${m.nach_erstkontakt}`),
    el("div", "fuss", quelleText(m)
      + (bookGeaendert.has(m.name) ? " · ⭳ noch nicht gelesen" : "")));
  karte.classList.add("tippbar");
  karte.onclick = () => markeFrischOeffnen(m, sheetHistorie);
  return karte;
}

// Brand-Container: Baustein "Block" aus dem Design-Briefing
// (gestrichelter Rahmen = Behaelter, Zaehler-Badge, ab 5 Eintraegen coral)
function gruppenBlock(name, marken) {
  const block = el("div", "karte block");
  const kopf = el("div", "kopf");
  kopf.append(el("span", "pill", "Brand"),
              el("span", "badge" + (marken.length >= 5 ? " voll" : ""),
                 String(marken.length)));
  block.append(kopf, el("div", "titel", name),
    el("div", "kontext namen", marken.map((m) => m.name).join(", ")));
  block.onclick = () => { location.hash = "#/ugc/" + encodeURIComponent(name); };
  return block;
}

// ------------------------------------------------------------------ Sheets

// Sheet von unten (Briefing Abschnitt 5): volle Breite, max. ~90% Hoehe,
// Kopf und Knopfleiste angeheftet, Inhalt scrollt dazwischen.
// Schliessen: Knopf oder Tipp auf den Schleier (Wisch-Geste bewusst gespart -
// kollidiert auf Touch mit dem Scrollen des Inhalts).
// Sheets sind bewusst keine Routen - aber die Android-Zurueck-Geste soll
// ein offenes Sheet SCHLIESSEN statt die Ansicht dahinter zu wechseln.
// Deshalb: beim Oeffnen ein History-Eintrag (pushState, URL unveraendert);
// Zurueck-Geste, Schliessen-Knopf und Schleier-Tipp nehmen ihn per
// history.back() zurueck, und der popstate-Handler raeumt das Sheet weg.
function sheetOeffnen(titel, inhalt, aktion) {
  sheetEntfernen();
  const schleier = el("div", "schleier");
  schleier.id = "schleier";
  const sheet = el("div", "sheet");
  const kopf = el("div", "sheet-kopf");
  kopf.append(el("div", "titel", titel));
  if (aktion) kopf.append(aktion); // Knopf rechts neben dem Titel (v43)
  const koerper = el("div", "sheet-inhalt");
  koerper.append(inhalt);
  const fuss = el("div", "sheet-fuss");
  const zu = el("button", null, "Schließen");
  zu.onclick = () => history.back();
  fuss.append(zu);
  sheet.append(kopf, koerper, fuss);
  schleier.append(sheet);
  schleier.onclick = (e) => { if (e.target === schleier) history.back(); };
  document.body.append(schleier);
  history.pushState({ sheet: true }, "");
}

function sheetEntfernen() {
  sheetEbene = null;
  const s = document.getElementById("schleier");
  if (s) s.remove();
}

// Sheet zu + falls der Erledigt-Knopf etwas geändert hat, die Liste
// dahinter frisch zeichnen (sonst zeigt sie noch den alten Status)
let listeVeraltet = false;
// Ebene IM Sheet (Rating-Formular, v44): eigener History-Eintrag, damit
// Zurueck-Geste und Schliessen-Knopf erst das Formular verlassen und die
// Brand-Ansicht wieder zeigen - statt das ganze Sheet zu schliessen.
let sheetEbene = null;
window.addEventListener("popstate", () => {
  if (sheetEbene) { const zurueck = sheetEbene; sheetEbene = null; zurueck(); return; }
  sheetEntfernen();
  if (listeVeraltet) { listeVeraltet = false; render(); }
  // Aufgeschobenen Abgleich jetzt nachholen (v95): waehrend das Sheet
  // offen war, durfte der Datenstand nicht ausgetauscht werden.
  // ERST nach der Speicherkette (Großtest 04.10., Befund 10): schloss eine
  // Aktion das Sheet (z.B. "Brand löschen"), lief der Abgleich PARALLEL zu
  // ihrem Speichern, las OneDrive noch ohne die Änderung und hielt die eben
  // gelöschte Marke für einen Markenverlust ("Datenstände unterscheiden
  // sich ... OK = den älteren nehmen"). OK holte sie ohne Book zurück.
  // v210: laeuft noch eine KI-Suche, holt deren Ende nach.
  abgleichNachholenFalls();
});

// Verlaufs-Diagramm (Inline-SVG, Specs aus der dataviz-Skill): Hairline-
// Gitter in Randfarbe, saubere Y-Ticks, Wert-Label nur am Endpunkt.
// Serie je nach gewaehltem Typ (Linie/Punkte/Balken/Flaeche, siehe
// CHART_TYPEN). Antippen zeigt den naechstgelegenen Monat.
// typK: Diagrammtyp eines ANDEREN Schluessels benutzen. Das Quoten-
// Diagramm haengt bewusst am Typ seiner Kachel - eine Wahl, nicht zwei.
function verlaufsDiagramm(schluessel, readout, typK) {
  const ms = monate();
  const werte = ms.map((z) => kpiWert(z.gesamt, schluessel));
  // C7: Euro-Achse ("2.000 €") braucht mehr Rand links als "20 %".
  const euro = KPI_EINHEIT[schluessel] === " €";
  const L = euro ? 48 : 34;
  const B = 340, H = 190, R = 14, O = 16, U = 26;
  const max = Math.max(...werte, 1);
  // C7: Euro-Achsen in runden Schritten (500 €, nicht 313 €) - 1/2/5 x 10^n.
  const roh = Math.max(1, Math.ceil(max / 4));
  const zehner = 10 ** Math.floor(Math.log10(roh));
  const schritt = euro
    ? [1, 2, 5, 10].map((f) => f * zehner).find((v) => v >= roh) : roh;
  const oben = Math.ceil(max / schritt) * schritt;
  const x = (i) => werte.length < 2
    ? (L + B - R) / 2
    : L + (i * (B - L - R)) / (werte.length - 1);
  const y = (w) => H - U - (w / oben) * (H - O - U);

  let s = "";
  // Gitter + Y-Ticks (Text in Text-Token, nie in Serienfarbe)
  for (let w = 0; w <= oben; w += schritt) {
    s += `<line x1="${L}" y1="${y(w)}" x2="${B - R}" y2="${y(w)}"` +
         ` stroke="var(--rand)" stroke-width="1"/>` +
         `<text x="${L - 6}" y="${y(w) + 3}" text-anchor="end"` +
         ` font-size="9" fill="var(--text-leise)">${kpiText(schluessel, w)}</text>`;
  }
  // X-Labels: nur Monatskuerzel, bei vielen Monaten jeden n-ten
  const nter = Math.ceil(ms.length / 6);
  ms.forEach((z, i) => {
    if (i % nter !== 0 && i !== ms.length - 1) return;
    s += `<text x="${x(i)}" y="${H - U + 14}" text-anchor="middle"` +
         ` font-size="9" fill="var(--text-leise)">${z.label.split(" ")[0]}</text>`;
  });
  // Serie je nach gewaehltem Diagrammtyp (chartTyp), danach fuer alle:
  // Endwert-Label + unsichtbarer Tipp-Punkt
  const typ = chartTyp(typK || schluessel);
  // C7: Monate ohne Wert (null) werden ausgelassen statt als 0 gezeichnet -
  // gilt seitdem auch fuer Antwort-/Positivquote ohne Nenner (Codex R1).
  const da = mitWert(werte);
  const punkte = da.map((i) => `${x(i)},${y(werte[i])}`).join(" ");
  const letzte = da.length ? da[da.length - 1] : werte.length - 1;
  const endWert = werte[letzte] !== null;
  if (typ === "balken") {
    const bw = Math.min(28, ((B - L - R) / werte.length) * 0.6);
    werte.forEach((w, i) => {
      if (w === null) return;
      s += `<rect x="${x(i) - bw / 2}" y="${y(w)}" width="${bw}"` +
           ` height="${Math.max(1, y(0) - y(w))}" rx="2"` +
           ` fill="var(--blau)" opacity=".85"/>`;
    });
  } else {
    if (typ === "flaeche") {
      s += `<polygon points="${x(da[0] || 0)},${y(0)} ${punkte} ${x(letzte)},${y(0)}"` +
           ` fill="var(--blau)" opacity=".1"/>`;
    }
    s += `<polyline points="${punkte}" fill="none" stroke="var(--blau)"` +
         ` stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (typ === "punkte") {
      for (const i of da) {
        s += `<circle cx="${x(i)}" cy="${y(werte[i])}" r="3" fill="var(--blau)"` +
             ` stroke="var(--panel)" stroke-width="1.5"/>`;
      }
    }
    if (endWert)
      s += `<circle cx="${x(letzte)}" cy="${y(werte[letzte])}" r="4"` +
           ` fill="var(--blau)" stroke="var(--panel)" stroke-width="2"/>`;
  }
  if (endWert)
    s += `<text x="${x(letzte)}" y="${y(werte[letzte]) - 9}" text-anchor="end"` +
         ` font-size="10" font-weight="600" fill="var(--text)">` +
         `${kpiText(schluessel, werte[letzte])}</text>`;
  s += `<circle id="tipp-punkt" r="4" fill="var(--blau)"` +
       ` stroke="var(--panel)" stroke-width="2" visibility="hidden"/>`;

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${B} ${H}`);
  svg.setAttribute("class", "verlauf");
  svg.innerHTML = s;

  // Tipp-Rueckmeldung statt Hover (Briefing Abschnitt 5)
  svg.onclick = (e) => {
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * B;
    const i = Math.min(werte.length - 1, Math.max(0,
      Math.round(((px - L) / (B - L - R)) * (werte.length - 1))));
    const p = svg.querySelector("#tipp-punkt");
    p.setAttribute("cx", x(i));
    p.setAttribute("cy", y(werte[i] || 0));
    p.setAttribute("visibility", werte[i] === null ? "hidden" : "visible");
    readout.textContent =
      `${ms[i].label}: ${kpiText(schluessel, werte[i])}`;
  };
  return svg;
}

function sheetVerlauf(schluessel) {
  const wrap = el("div");
  const readout = el("div", "readout", "Diagramm antippen für Monatswerte");
  const quoteK = KACHEL_QUOTE[schluessel];
  let svg = verlaufsDiagramm(schluessel, readout);
  let qsvg = quoteK ? verlaufsDiagramm(quoteK, readout, schluessel) : null;
  // Diagrammtyp-Chips: Wahl gilt sofort hier UND fuer die Sparkline der
  // Kachel dahinter. Bewusst KEIN render() - das raeumt jedes offene Sheet
  // weg (Router-Regel). Stattdessen nur die eine Sparkline austauschen.
  const typZeile = el("div", "chips");
  CHART_TYPEN.forEach(([wert, label]) => {
    const chip = el("button",
      "chip" + (chartTyp(schluessel) === wert ? " aktiv" : ""), label);
    chip.onclick = () => {
      einst.charts = Object.assign(einst.charts || {}, { [schluessel]: wert });
      localStorage.setItem(EINST_KEY, JSON.stringify(einst));
      [...typZeile.children].forEach(
        (c, i) => c.classList.toggle("aktiv", CHART_TYPEN[i][0] === wert));
      const neu = verlaufsDiagramm(schluessel, readout);
      svg.replaceWith(neu);
      svg = neu;
      if (qsvg) {
        const qneu = verlaufsDiagramm(quoteK, readout, schluessel);
        qsvg.replaceWith(qneu);
        qsvg = qneu;
      }
      const spark = document.querySelector(
        `.kachel[data-k="${schluessel}"] svg.spark`);
      if (spark) spark.replaceWith(sparkline(schluessel));
    };
    typZeile.append(chip);
  });
  wrap.append(readout, svg);
  if (qsvg) wrap.append(el("div", "abschnitt", KACHEL_TITEL[quoteK]), qsvg);
  wrap.append(typZeile);
  // Monatswerte zusaetzlich als Tabelle (dataviz-Skill: Tabellen-Ansicht
  // als verlaesslicher Kanal neben dem Diagramm)
  const tab = el("div", "tabelle");
  monate().forEach((z) => {
    const zeile = el("div", "zeile");
    zeile.append(el("span", "leise", z.label),
                 el("span", "num",
                    kpiText(schluessel, kpiWert(z.gesamt, schluessel))));
    if (quoteK) {
      zeile.append(el("span", "num", quoteText(quoteK, z.gesamt)));
    }
    const unterK = KACHEL_UNTER[schluessel];   // C7: Summe/netto bzw. Anzahl
    if (unterK) zeile.append(el("span", "leise", unterK(z.gesamt).join(" · ")));
    tab.append(zeile);
  });
  wrap.append(tab);
  sheetOeffnen(KACHEL_TITEL[schluessel], wrap);
}

// Kerninfo-Wert anklickbar machen: Web-Adressen oeffnen die Seite,
// E-Mail-Adressen den Mail-Entwurf, Telefonnummern den Anruf (tel:).
// Erkennung ueber Wert UND Label, damit z.B. eine spaeter ergaenzte
// "Telefon:"-Zeile automatisch funktioniert.
// Dieselbe Bewertung, zwei Schreibweisen (Tobias 03.09.): das Brand Rating
// in Excel/App speichert Sterne und Herzen ("⭐⭐⭐⭐"), das Word-Book eine
// blanke Zahl ("4"). Im Pitch-Sheet kamen die Book-Werte an und zeigten
// Zahlen, wo im Brand Rating Symbole standen. Umgerechnet wird NUR fuer
// die Anzeige - gespeichert und ins Word exportiert bleibt, was da war.
const SKALA_SYM = { "brand fit": "⭐", "begeisterung": "❤️",
                    "erfolgschance": "⭐" };

function skalaWert(label, wert) {
  const sym = SKALA_SYM[String(label).trim().toLowerCase()];
  const n = Number(String(wert).trim());
  return sym && Number.isInteger(n) && n >= 1 && n <= 5
    ? sym.repeat(n) : wert;
}

function kontaktWert(label, wert) {
  const l = label.toLowerCase();
  let href = null;
  if (/^https?:\/\//i.test(wert)) href = wert;
  else if (/^www\./i.test(wert)) href = "https://" + wert;
  else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(wert)) href = "mailto:" + wert;
  else if (l.includes("telefon") || l.includes("tel.") ||
           /^[+0][\d\s\/\-()]{5,}$/.test(wert)) {
    href = "tel:" + wert.replace(/[^+\d]/g, "");
  }
  if (!href) return el("span", null, wert);
  const a = el("a", "link", wert);
  a.href = href;
  if (href.startsWith("http")) { a.target = "_blank"; a.rel = "noopener"; }
  return a;
}

// Kerninfos + Historie einer Marke - gemeinsamer Baustein fuer das
// Firmen-Sheet (UGC-Gruppe) und das Wiedervorlage-Sheet (Pitchliste).
// ohneRating: die 4 Bewertungsfelder stehen im Sheet schon weiter oben -
// das Book kopiert sie nur (Tobias 31.08.: Rating entsteht im Brand
// Rating, nicht im Book -> nur einmal zeigen). Seit v84 in BEIDEN
// Brand-Sheets gesetzt; davor zeigte das Pitch-Sheet sie unter "Kontakt",
// weil das Word sie mit den Kontaktdaten in einer Tabelle fuehrt.
// Bleibt false fuer das Firmen-Sheet der UGC-Gruppe, das keinen eigenen
// Rating-Block hat.
const RATING_FELDER = ["rating (a-d)", "brand fit", "begeisterung",
                       "erfolgschance"];

// Kontaktfelder der Book-Kerninfos, die in der App pflegbar sind (Phase 6).
// Labels EXAKT wie im Book-Template - dann deckt sich der App-Wert mit dem
// geparsten Book-Wert, und ein spaeterer Word-Export mappt 1:1.
const KONTAKT_FELDER = ["Website", "Ansprechpartner", "E-Mail", "Social Media"];

// Kerninfos = geparster Book-Stand aus dem Snapshot, ueberschrieben von in
// der App gepflegten Werten (m.kerninfos). Gleiches Overlay-Prinzip wie bei
// der Pitchliste: die App gewinnt, bis der naechste PC-Export beide angleicht.
// Ueberschrieben wird bei VORHANDENEM Schluessel (nicht nur bei Inhalt) -
// sonst kaeme ein in der App geleertes Feld aus dem Snapshot zurueck.
function kerninfosAktuell(m, quelle) {
  const aus = Object.assign({}, (snap.kerninfos && snap.kerninfos[quelle]) || {});
  for (const [k, w] of Object.entries((m && m.kerninfos) || {})) aus[k] = w;
  // Rating-Felder aus dem Brand Rating NACHTRAGEN, wenn der Book-Stand sie
  // nicht kennt (Tobias 01.09.): eine App-angelegte Brand hat noch kein
  // geparstes Book, die Werte stehen aber laengst im Datenstand - ohne das
  // fehlten sie im Pitch-Sheet, waehrend Excel-Brands sie zeigen.
  // Bewusst nur FUELLEN, nie ueberschreiben: weicht ein vorhandener
  // Book-Wert vom Brand Rating ab, soll genau das sichtbar bleiben.
  const br = (m && m.brandrating) || {};
  const nachtrag = { "Rating (A-D)": br.rating, "Brand Fit": br.brandfit,
    "Begeisterung": br.begeisterung, "Erfolgschance": br.erfolgschance };
  for (const [k, w] of Object.entries(nachtrag)) {
    if (!String(aus[k] || "").trim() && String(w || "").trim()) aus[k] = w;
  }
  return aus;
}

// "Kontakt & Infos"-Tabelle - eigener Baustein, weil sie auch OHNE Book
// gebraucht wird (App-angelegte Brand: Kontaktdaten stehen dann nur im
// Datenstand, das Book kennt sie erst nach dem naechsten PC-Export).
// knopf (optional): "✎ Kontaktdaten" fuer das Pitch-Sheet. Ist er dabei,
// wird der Abschnitt AUCH ohne Daten gezeichnet - sonst gaebe es bei einer
// frisch angelegten Brand keinen Weg, die ersten Kontaktdaten einzutragen.
function bereichKontakt(m, quelle, ohneRating, knopf) {
  const frag = document.createDocumentFragment();
  const infos = Object.entries(kerninfosAktuell(m, quelle))
    .filter(([label, wert]) => String(wert).trim() &&
      label.toLowerCase() !== "name" &&
      !(ohneRating && RATING_FELDER.includes(label.trim().toLowerCase())));
  // Zweite E-Mail (v202) direkt unter der ersten, als Mail-Link wie diese.
  if (m && String(m.email2 || "").trim()) {
    const i = infos.findIndex(([label]) => label === "E-Mail");
    infos.splice(i < 0 ? infos.length : i + 1, 0, ["E-Mail 2", m.email2]);
  }
  if (!infos.length && !knopf) return frag;
  // v217: Knopf bei jeder Marke, deren Kontakt-Abschnitt gezeichnet wird -
  // nicht der Grund FUER den Abschnitt (sonst leerer Kontakt-Reiter in der Historie).
  const werbung = m && String(m.name || "").trim();
  let inhalt;
  if (infos.length) {
    inhalt = el("div", "tabelle");
    for (const [label, wert] of infos) {
      const zeile = el("div", "zeile");
      const art = label === "E-Mail 2" ? "E-Mail" : label;   // Mail-Link
      zeile.append(el("span", "leise", label),
                   kontaktWert(art, skalaWert(art, wert)));
      inhalt.append(zeile);
    }
  } else {
    inhalt = el("div", "leerzustand kompakt",
      "Noch keine Kontaktdaten eingetragen.");
  }
  let kz = null;
  if (knopf || werbung) {
    kz = el("div", "chips");
    if (knopf) kz.append(knopf);
    if (werbung) kz.append(scanKnopf("📚 Werbebibliothek", werbeLink(m.name)));
  }
  frag.append(abschnitt("Kontakt & Infos", inhalt, kz));
  return frag;
}

// Book-Datei direkt oeffnen (Task 4, 31.08.): Graph-Suche nach dem
// Dateinamen - funktioniert unabhaengig davon, wo der Book-Ordner liegt
// (Testdaten-Kopie heute, Andreas Ordner spaeter). webUrl uebergibt auf
// Android an die Word/OneDrive-App. Gibt null zurueck, wenn kein Book
// erreichbar ist (nicht angemeldet / keine Quelle) - ein Knopf, der
// garantiert "nicht gefunden" meldet, gehoert nicht auf den Schirm.
// Eine Stelle fuer alle drei Sheets (Firma, Pitch, Brand Rating).
// Book-Dateiname: geparste Quelle (aus Word eingelesen) oder - bei einer
// in der App angelegten Brand - der Name des selbst erzeugten Books.
// Damit sehen beide Herkuenfte gleich aus (Tobias 03.09.).
function bookName(quelle, m) {
  if (quelle) return quelle;
  return m && m.brandrating && m.brandrating.brandbook
    ? "Brand-Book " + m.name : null;
}

function bookOeffnenZeile(quelle, m) {
  if (!quelle || typeof OD === "undefined" || !OD.konto()) return null;
  const z = el("div", "chips");
  const b = el("button", "chip", "📄 Brand-Book öffnen");
  b.onclick = () => bookOeffnen(quelle, b, m);
  z.append(b);
  return z;
}

// "02.09.2026" -> sortierbare Zahl. Unbekanntes Format ans Ende, damit
// ein kaputtes Datum die Reihenfolge nicht durcheinanderwirft.
function datumWert(d) {
  // Sucht das Datum IM Text, statt den ganzen Text als Datum zu verlangen
  // (v88, Tobias 06.09.). Der PC-Parser (ugc_core.parse_datum) kann das
  // laengst - die App war strenger, und ein Leerzeichen hinter dem Datum
  // machte das Ereignis unlesbar und damit fuer die KPI-Rechnung
  // unsichtbar. Zwei Parser mit verschiedener Toleranz sind eine stille
  // Falle: der PC liest die Zeile, die App nicht.
  // Vertraegt jetzt dasselbe wie der PC:
  //   "06.09.2026 "   Leerzeichen dahinter
  //   "06.09.2026\u00a0" geschuetztes Leerzeichen aus Word
  //   "06. 09. 2026"  Leerzeichen zwischen den Teilen
  //   "06-09-2026"    Bindestriche
  //   "06.09.26"      zweistelliges Jahr
  //   "am 06.09.2026" Text drumherum
  //   "2026-10-25"    ISO (Checkliste, Termine) - ZUERST erkannt (Großtest
  //                   04.10.): das deutsche Muster fand darin "26-10-25" und
  //                   machte den 26.10.2025 daraus. Folge: falscher naechster
  //                   Checklisten-Termin, sobald zwei Termine in
  //                   verschiedenen Monaten lagen.
  const s = String(d == null ? "" : d);
  const iso = s.match(/(^|[^\d])(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/);
  const t = iso ? [null, iso[4], iso[3], iso[2]]
    : s.match(/(\d{1,2})\s*[.\-/]\s*(\d{1,2})\s*[.\-/]\s*(\d{2,4})/);
  if (!t) return 1e12;
  const jahr = Number(t[3]) < 100 ? Number(t[3]) + 2000 : Number(t[3]);
  const monat = Number(t[2]), tag = Number(t[1]);
  // Unmoegliche Daten (31.02.) sind KEIN Datum - wie am PC, wo
  // datetime(...) dafuer ValueError wirft. Ueber ein echtes Date-Objekt
  // geprueft statt ueber tag <= 31: der Februar hat nun mal keinen 31.
  const probe = new Date(jahr, monat - 1, tag);
  if (probe.getFullYear() !== jahr || probe.getMonth() !== monat - 1
      || probe.getDate() !== tag) return 1e12;
  return jahr * 10000 + monat * 100 + tag;
}

// Ereignisse aus BEIDEN Quellen zusammenfuehren (Tobias 02.09.):
//   m.events            - Datenstand, enthaelt auch was die App gerade
//                         erst per "erledigt" eingetragen hat
//   snap.historie[q]    - aus dem Word-Book geparst, letzter PC-Export
// Vorher las die Historie NUR den Snapshot. Zwei Folgen, eine Ursache:
// eine App-angelegte Brand hat keine `quelle` und bekam deshalb gar keine
// Historie zu sehen; und ein frisch erledigter Pitch blieb selbst bei
// Book-Marken unsichtbar, bis am PC neu exportiert wurde.
// Nach einem Export steht dasselbe Ereignis in beiden Quellen - Doppelte
// fallen ueber Datum+Typ+Aktion raus, Schreibweise normalisiert, weil das
// Book "Follow-up 1" schreibt und die App "Follow up 1".
// Ein Historien-Eintrag auf seinen Kern reduziert: Kleinschreibung, alles
// ausser Buchstaben und Ziffern weg. Damit sind "Follow Up 2", "Follow up 2"
// und "Follow-up 2" derselbe Eintrag.
// EINE Regel, zwei Verwender (v88): die Entdopplung der Anzeige
// (historieAktuell) und die Dublettensperre beim Schreiben ins Brand-Book
// (historieXml). Vorher gab es die Regel nur beim Anzeigen - deshalb stand
// derselbe Follow-up bei "Coffeecycle Hamburg" und "Nuts and Golden"
// zweimal im Book: Andrea schreibt "Follow Up", die App "Follow up".
function historieSchluessel(...teile) {
  return teile.map((x) => String(x || "").toLowerCase()
    .replace(/[^a-z0-9]/g, "")).join("|");
}

function historieAktuell(m, quelle) {
  const alle = [...((m && m.events) || []),
                ...((snap && snap.historie && snap.historie[quelle]) || [])];
  const gesehen = new Set();
  const raus = [];
  for (const e of alle) {
    // v234: Antworten nur ueber (Datum, "Antwort") - der Datenstand steht
    // vorn und gewinnt (Codex-Fund aus dem Plan vom 20.11.): ein Snapshot-X
    // und ein App-Wort am selben Tag sind EINE Antwort.
    const id = e.typ === "Antwort"
      ? historieSchluessel(e.datum, "Antwort")
      : historieSchluessel(e.datum, e.typ, e.aktion, e.positiv);
    if (gesehen.has(id)) continue;
    gesehen.add(id);
    raus.push(e);
  }
  return raus.sort((a, b) => datumWert(a.datum) - datumWert(b.datum));
}

// Eigener Baustein, weil die Historie an drei Stellen gebraucht wird:
// Firmen-Sheet, Pitch-Sheet und Brand-Rating-Sheet - die letzten beiden
// auch dann, wenn es (noch) kein Book gibt.
function bereichHistorie(m, quelle) {
  const frag = document.createDocumentFragment();
  const eintraege = historieAktuell(m, quelle);
  const leer = [];
  if (!eintraege.length) {
    // Am BOOK unterscheiden, nicht am Marken-Objekt: gibt es eine Quelle,
    // ist das geparste Word die Herkunft und ein Update kann wirklich
    // etwas nachliefern. Ohne Book waere derselbe Rat schlicht falsch.
    leer.push(el("div", "leerzustand kompakt", quelle
      ? "Keine Historie im Snapshot — App einmal schließen und neu öffnen."
      : "Noch keine Ereignisse — der erste Pitch erscheint hier, sobald " +
        "du ihn in der Pitchliste erledigst."));
  }
  const tab = el("div", "tabelle");
  for (const e of eintraege) {
    const zeile = el("div", "zeile historie");
    // v234: Punkt und Text nach der Antwortart (Gespraech/Interesse gruen,
    // Absage und ohne Bewertung grau). `m` ist hier die Marke des Sheets.
    const art = e.typ === "Antwort" ? antwortArt(e, m) : "";
    const punktKlasse = e.typ === "Antwort"
      ? (art === "gespraech" || art === "interesse" ? "punkt-positiv" : "punkt-antwort")
      : "punkt-" + e.typ.toLowerCase();
    const text = e.typ === "Antwort"
      ? "Antwort — " + ({ gespraech: "Gespräch", interesse: "Interesse",
                          absage: "Absage" }[art] || "ohne Bewertung")
      : (e.aktion || e.typ);
    const label = el("span");
    label.append(el("span", "punkt " + punktKlasse), document.createTextNode(text));
    zeile.append(el("span", "num leise datum", e.datum), label);
    tab.append(zeile);
  }
  // Rating-Wechsel (v92): eigener Block, NICHT zwischen den Ereignissen.
  // Ein Rating-Wechsel ist kein Kontakt - stuende er in derselben Liste,
  // laese man ihn als Teil des Pitch-Verlaufs.
  const rTab = [];
  if ((m.ratingHistorie || []).length) {
    const t2 = el("div", "tabelle");
    for (const r of m.ratingHistorie) {
      const z = el("div", "zeile historie");
      const label = el("span");
      label.append(el("span", "punkt punkt-rating"),
        document.createTextNode(`Rating ${r.von} → ${r.nach}`));
      z.append(el("span", "num leise datum", r.datum), label);
      t2.append(z);
    }
    rTab.push(el("div", "stand", "Rating-Wechsel"), t2);
  }
  // Titel zeigt die Anzahl - so sieht man zugeklappt, ob es was zu sehen gibt
  frag.append(abschnitt("Historie", ...leer, tab, ...rTab));
  return frag;
}

// ohneBook (v147): Der Book-Knopf hier haengt in KEINEM abschnitt() -
// zuReitern() schlaegt ihn deshalb dem zuletzt gesehenen Abschnitt zu,
// im Pitch-Sheet also der Historie. Dort gehoert er nicht hin; genau
// darum steht seit 16.09. ein zweiter in "Antwort eintragen". Statt den
// gemeinsamen Helfer zu aendern (er bedient DREI Sheets, zwei davon
// haben keinen zweiten Knopf) wird er nur dort unterdrueckt, wo er
// doppelt ist.
function markenDetails(quelle, ohneRating, m, kontaktKnopf, ohneBook) {
  const frag = document.createDocumentFragment();
  const oeffnen = ohneBook ? null : bookOeffnenZeile(bookName(quelle, m), m);
  if (oeffnen) frag.append(oeffnen);
  // Kerninfos aus dem Brand-Book (Name weggelassen - steht im Sheet-Titel)
  frag.append(bereichKontakt(m, quelle, ohneRating, kontaktKnopf),
              bereichHistorie(m, quelle));
  return frag;
}

// Fenster SYNCHRON oeffnen (vor dem await), sonst blockt der Popup-
// Blocker das window.open nach der Graph-Antwort. Bei mehreren Treffern
// gewinnt der erste - auf /me/drive gibt es den Namen normal nur einmal.
async function bookOeffnen(quelle, btn, m) {
  btn.disabled = true;
  const fenster = window.open("", "_blank");
  const zu = () => { if (fenster) fenster.close(); };
  const hin = (url) => {
    if (fenster) fenster.location = url;
    else window.open(url, "_blank");
  };
  // Protokoll (Backlog 2): v108 deckt die Datenstand- und Book-SCHREIBwege ab,
  // das Oeffnen in Word fehlte. Genau dort ist aber "nicht gefunden" schon
  // zweimal aufgeschlagen - v93 (Suchindex hinkt) und v95 (eigener Pfad).
  // Festgehalten wird, WELCHER der beiden Wege getragen hat: nur daran sieht
  // man spaeter, ob die Suche wieder hinterherhinkt oder der Pfad falsch ist.
  const t0 = Date.now();
  const notiz = (weg, gefunden) => logZeile("book-oeffnen",
    { marke: (m && m.name) || String(quelle), quelle: String(quelle),
      weg, gefunden, ms: Date.now() - t0 });
  try {
    // 1. Der Pfad, den die App SELBST kennt (v95). Bis v93 lief das nur
    // ueber die OneDrive-Suche - die ist indexbasiert und liefert eine
    // eben ueberschriebene Datei zeitweise nicht zurueck. Nach
    // "↻ Book aktualisieren" meldete das Oeffnen deshalb "nicht
    // gefunden", obwohl die Datei da war. Dazu: graphLeise() schluckt
    // jeden Fehler zu null, eine Drosselung sah genauso aus. Und bei
    // zwei gleichnamigen Dateien nahm die Suche einfach die erste.
    if (m && m.brandrating) {
      const t = await OD.graphLeise(bookPfad(m) + "?$select=webUrl");
      if (t && t.webUrl) {
        notiz("eigener-pfad", true);
        hin(t.webUrl); btn.disabled = false; return;
      }
    }
    // 2. Rueckfall Suche: Andreas gewachsene Books hat die App nie
    // angelegt - dort kann der Dateiname vom berechneten Pfad abweichen.
    const q = encodeURIComponent(String(quelle).replace(/'/g, "''"));
    const d = await OD.graphLeise(
      `/me/drive/root/search(q='${q}')?$select=name,webUrl,file`);
    const soll = (quelle + ".docx").toLowerCase();
    const treffer = ((d && d.value) || []).find(
      (e) => e.file && String(e.name).toLowerCase() === soll);
    if (treffer && treffer.webUrl) {
      notiz("suche", true);
      hin(treffer.webUrl);
    } else {
      notiz("suche", false);
      zu();
      banner(`„${quelle}.docx“ nicht in OneDrive gefunden.`);
    }
  } catch (_) {
    notiz("fehler", false);
    zu();
    banner("OneDrive-Suche fehlgeschlagen.");
  }
  btn.disabled = false;
}

function sheetHistorie(m) {
  const wrap = el("div");
  wrap.append(el("div", "kontext",
    `${m.gruppe || "Ohne Ordner"} · ${quelleText(m)}`));
  wrap.append(markenDetails(m.quelle, false, m));
  zuReitern(wrap, "reiterFirma");
  sheetOeffnen(m.name, wrap);
}

// Pitchlisten-Name -> Book-Quelle ("Balolo" -> "Brand-Book Balolo").
// Ueber den Anzeigenamen verglichen, Gross/klein und Randleerzeichen egal.
function quelleZuName(name) {
  const n = String(name).trim().toLowerCase();
  for (const q of Object.keys(snap.historie || {})) {
    if (q.replace(/^brand-book\s*/i, "").trim().toLowerCase() === n) return q;
  }
  return null;
}

// Detail-Sheet einer Wiedervorlage: alle Excel-Felder, plus Kontakt &
// Historie aus dem Brand-Book, wenn eines im Datenordner liegt.
// Phase 5: Erledigt-Knopf (Ablauf 6+8) — trägt die fällige Aktion als
// Event + fortgeschriebene Pitchlisten-Felder in den Datenstand ein;
// Rückgängig stellt exakt den Stand davor wieder her.
// ---------------------------------------- Blockreihenfolge (v147)
// Die Bausteine des Reiters "Aktion" im Marken-Sheet. Bis v146 war ihre
// Reihenfolge die Reihenfolge der append()-Aufrufe; wer sie aendern wollte,
// musste Codebloecke verschieben - samt ihrer Formulare und Bedingungen.
// Jetzt ist sie eine LISTE VON NAMEN, und das Zeichnen laeuft darueber.
//
// Die Voreinstellung ist ANDREAS Reihenfolge (20.09.): "Naechster Schritt"
// steht vor "Antwort eintragen". Sie muss dafuer nichts einstellen - eine
// Abweichung in einst wuerde nur auf DIESEM Geraet gelten.
// Seit 23.12. (Tobias) steht der naechste Schritt ganz oben, die Angaben darunter.
const SHEET_BLOCK_STD = ["startdatum", "erledigen", "wiedervorlage",
                         "kundenauftrag", "antwort", "auftragwechsel"];

// Eigene Reihenfolge NUR in den Geraete-Einstellungen (localStorage), nie im
// datenstand.json: sonst wandert sie ueber ein Backup zu Andrea. Dieselbe
// Lehre wie beim Book-Ordner (v56) und beim cTag-Merker (v130).
//
// Zwei Absicherungen, beide aus Schaden gelernt:
//   1. Array.isArray statt "|| []" - Vorbild einst.standVerworfen. Ein
//      String im Feld wuerde sonst zeichenweise durchlaufen.
//   2. Unbekannte Namen fliegen raus, FEHLENDE kommen hinten dazu. Ein in
//      einer spaeteren Version ergaenzter Block darf nicht unsichtbar
//      bleiben, nur weil eine alte gespeicherte Liste ihn nicht kennt.
function sheetBlockReihenfolge() {
  const eigen = Array.isArray(einst.blockReihenfolge)
    ? einst.blockReihenfolge.filter((id) => SHEET_BLOCK_STD.includes(id))
    : [];
  return [...eigen, ...SHEET_BLOCK_STD.filter((id) => !eigen.includes(id))];
}

function sheetPitch(p) {
  const wrap = el("div");
  const mv = datenstand ? markeZuName(p.name) : null;
  // z.nr: offenes Nutzungsrecht-Formular (v199). z.nrMarkiert: aus der
  // Gesamtliste angetipptes Recht (v203) - einmal beim Oeffnen uebernommen,
  // ein Hinweis, kein Datenwert (Invariante: Abschnitte lesen nur p.name).
  // z.status: gewaehlter Status beim Anlegen eines Auftrags (v233, statusChips).
  const z = { modus: null, nr: null, nrMarkiert: p.nrMarkiert, status: null };
  const stift = mv && mv.brandrating
    ? formularKnopf(z, bau, "rating", "✎ Rating") : null;
  // Kontaktdaten auch hier bearbeitbar (Tobias 01.09.): faellt im Pitch-
  // Alltag eine falsche E-Mail auf, korrigiert man sie dort, wo man ist.
  const kontaktKnopf = mv
    ? formularKnopf(z, bau, "kontakt", "✎ Kontaktdaten") : null;
  bau();
  sheetOeffnen(p.name, wrap, stift);

  function bau() {
    // Bildlaufposition merken (Tobias, 24.09.). Jedes bau() leert den
    // Inhalt und baut ihn neu - .sheet-inhalt faellt dabei auf null zurueck,
    // und wer unten am Erledigt-Knopf stand, sitzt wieder ganz oben. Bei
    // einem Formular ist der Sprung nach oben richtig: da steht das Feld,
    // das ausgefuellt werden soll.
    // Beim ERSTEN Aufruf haengt wrap noch gar nicht im Sheet (sheetOeffnen
    // kommt danach) - closest() liefert dann null, und es gibt nichts
    // wiederherzustellen.
    const box = wrap.closest(".sheet-inhalt");
    const stand = box ? box.scrollTop : 0;
    wrap.innerHTML = "";
    const formular = formularAnsicht(z, mv);
    if (formular) { wrap.append(formular); return; }
    // Frisch aus dem Bestand lesen, nicht aus dem p von der Liste: nach
    // einem "Erledigt" steht der neue Termin am Datenstand, waehrend p
    // noch den Stand von vor dem Klick traegt (bis v103 tat das
    // pitchMitDatenstand).
    // ...mv.pitchliste wuerde den ueberlagerten Status wieder mit dem
    // GESPEICHERTEN ueberschreiben - deshalb danach noch einmal (v167).
    const q = mv && mv.pitchliste
      ? { ...p, ...mv.pitchliste, status: statusAnzeige(mv) } : p;
    // NACH zuReitern: das haengt die Knoten noch einmal um, und vorher
    // gesetztes scrollTop waere danach wieder weg.
    const abschluss = () => {
      zuReitern(wrap, "reiterPitch");
      if (box && stand) box.scrollTop = stand;
    };
    // Schlankes Formular im Kundenauftrag (v192, Andreas Liste in Backlog 58)
    // als POSITIVLISTE: was bleibt, steht hier - ein neuer Pitch-Baustein
    // taucht so nicht versehentlich im Auftrag auf. Alles andere wird nur
    // NICHT GEZEIGT, die Daten bleiben; beim Rueckweg ist alles wieder da.
    // Auch KEIN "Naechster Schritt" (Tobias, 17.09.): die Checkliste ist im
    // Auftrag der Terminplan.
    // Der Kopfzeilen-Knopf entsteht einmal beim Oeffnen; wechselt die Marke
    // bei offenem Sheet in den Auftrag, muss er hier verschwinden.
    const kunde = imKundenbereich(mv);
    if (stift) stift.style.display = kunde ? "none" : "";
    // EIN Zweig fuer den ganzen Kundenbereich (v193): Auftrag, Archiv und
    // Kundenpflege zeichnen sich selbst, die anderen liefern ein leeres Fragment.
    if (kunde) {
      wrap.append(bereichKundenauftrag(), bereichArchiv(), bereichKundenpflege(),
                  bereichNutzungsrechte(), bereichAuftragsverlauf(),
                  bereichVerwaltung(mv));
      return abschluss();
    }
    wrap.append(el("div", "kontext",
      ampel(q.datum_naechste_aktion, heuteNull()).text));

    // Die vier Bewertungsfelder stehen hier, nicht unter "Kontakt"
    // (Tobias 06.09.). Sie kamen dort nur an, weil das Word sie in
    // DERSELBEN Kerninfos-Tabelle fuehrt wie Website und E-Mail - eine
    // Eigenheit der Vorlage, kein Ordnungsprinzip. Jetzt liegen sie in
    // beiden Brand-Sheets im ersten Reiter, an derselben Stelle.
    // Quelle ist das Brand Rating (mv.brandrating), genau wie im Brand-
    // Rating-Sheet - nicht der Book-Stand. Sonst zeigten die zwei Sheets
    // bei abweichendem Book verschiedene Werte fuer dieselbe Marke.
    const br = (mv && mv.brandrating) || {};
    const felder = [
      ["Status", q.status],
      ["Rating", q.rating],
      ["Brand Fit", br.brandfit],
      ["Begeisterung", br.begeisterung],
      ["Erfolgschance", br.erfolgschance],
      ["Kategorie", (mv && kategorieVon(mv)) || q.kategorie],
      ["Letzter Kontakt", q.letzter_kontakt],
      ["Nächster Schritt", schrittAnzeige(q.naechste_aktion, mv)],
      ["Termin", q.datum_naechste_aktion ? deDatum(q.datum_naechste_aktion) : ""],
      ["Follow-ups", q.zaehler],
      ["Kooperation", q.kooperation],
    ].filter(([, wert]) => wert);
    const tab = el("div", "tabelle");
    for (const [label, wert] of felder) {
      const zeile = el("div", "zeile");
      zeile.append(el("span", "leise", label), el("span", null, wert));
      tab.append(zeile);
    }
    // Ein Name je Baustein, die Reihenfolge steht in sheetBlockReihenfolge().
    // Jeder Eintrag bringt seine eigene Bedingung mit und gibt sonst nichts
    // oder ein leeres Fragment zurueck. Der Kundenauftrag hat oben seinen
    // eigenen Zweig.
    const bausteine = {
      // Der Book-Knopf steht seit v157 HIER (Tobias, 23.09.), seit 23.12. UEBER
      // der Kennzahlen-Tabelle und damit direkt unter "Nächster Schritt".
      // Vorher sass er unten im Block "Antwort eintragen" - erreichbar
      // nur nach dem Scrollen, obwohl er der meistgebrauchte Knopf des
      // Sheets ist. Er wandert MIT diesem Block, wenn die Reihenfolge
      // umgestellt wird; ein eigener Block waere eine Einstellung mehr
      // fuer einen Knopf.
      wiedervorlage:  () => abschnitt("Wiedervorlage",
                        bookOeffnenZeile(bookName(quelleZuName(p.name), mv), mv), tab),
      kundenauftrag:  () => bereichKundenauftrag(),
      startdatum:     () => bereichStartdatum(q),
      erledigen:      () => bereichErledigen(q),
      antwort:        () => bereichAntwort(q),
      auftragwechsel: () => bereichAuftragWechsel(q),
    };
    for (const id of sheetBlockReihenfolge()) {
      const block = bausteine[id] && bausteine[id]();
      if (block) wrap.append(block);
    }
    wrap.append(bereichAuftragsverlauf());
    // v233 (E7 Ja): nach einem Abbruch in die Pitchliste laufen die Rechte
    // weiter - Reiter zum Ansehen/Verlaengern, sonst fuehrte der Tipp in der
    // Gesamtliste (nutzungsrechtOeffnen) ins Leere.
    wrap.append(bereichNutzungsrechte(true));

    // EIN Bauplan fuer beide Herkuenfte (Tobias 03.09.): ob die Brand aus
    // Andreas Word kam oder in der App entstand, sieht man am Inhalt - das
    // Sheet muss deshalb nicht anders aufgebaut sein. markenDetails deckt
    // beides ab; fehlt ein Book, sagen das die Leerzustaende.
    // ohneRating=true wie im Brand-Rating-Sheet: die vier Werte stehen
    // oben in der Wiedervorlage-Tabelle, unter "Kontakt" gehoeren nur
    // Website, Ansprechpartner, E-Mail und Social Media.
    // ohneBook=true: der Book-Knopf steht in diesem Sheet schon bei
    // "Antwort eintragen" (16.09.) - zweimal derselbe Knopf war ein
    // Versehen, nicht Absicht (Tobias, 20.09.).
    wrap.append(markenDetails(quelleZuName(p.name), true, mv,
                              kontaktKnopf, true));
    wrap.append(bereichSonstiges(mv, bau));

    if (mv) wrap.append(bereichVerwaltung(mv));
    abschluss();
  }

  // Startdatum (Andreas Workflow Schritt 7): frisch aus dem Brand Rating
  // kommt die Brand OHNE Termin in die Pitchliste - erst das manuell
  // gesetzte Startdatum startet die 5/5/10/90-Kadenz. Sichtbar bis zum
  // ersten Kontakt, damit sich ein vertipptes Datum korrigieren laesst.
  function bereichStartdatum(q) {
    const frag = document.createDocumentFragment();
    const m = datenstand ? markeZuName(p.name) : null;
    if (!m || !m.pitchliste || q.letzter_kontakt) return frag;
    const d = el("input", "datum");
    d.type = "date"; // nativer Android-Datumsdialog statt eigener Picker
    d.min = "2000-01-01"; d.max = "2099-12-31";   // kein Jahr 0001 (Großtest)
    d.value = q.datum_naechste_aktion || isoInTagen(0);
    const z = el("div", "chips");
    const ok = el("button", "chip haupt",
      q.datum_naechste_aktion ? "Startdatum ändern" : "Startdatum setzen");
    ok.onclick = () => {
      if (!d.value) return;
      Object.assign(m.pitchliste,
        { datum_naechste_aktion: d.value, geaendert: lokalIso() });
      listeVeraltet = true;
      datenstandPersistieren();
      bau();
    };
    z.append(d, ok);
    // Erledigt-Zeichen (Tobias, 24.09.): der Knopf sagt "ändern", das Datum
    // steht in der Tabelle — aber nichts sagte "du hast das gesetzt".
    // Bewusst als Zeile IM Abschnitt, nicht im Titel: REITER schluesselt
    // ueber den Abschnittstitel, ein Haken darin machte einen eigenen Reiter.
    const fertig = q.datum_naechste_aktion
      ? el("div", "stand", "✓ Startdatum steht: " +
           deDatum(q.datum_naechste_aktion))
      : el("div", "stand", "Noch kein Startdatum — die Kadenz läuft nicht.");
    frag.append(abschnitt("Startdatum", fertig, z, erklaerung("Startdatum",
      "Ab diesem Datum ist der Pitch fällig — erst damit beginnt die " +
      "5/5/10/90-Kadenz.")));
    return frag;
  }

  // Der Verlauf der Bereichswechsel - ein EIGENER Abschnitt, nicht Teil des
  // Kundenauftrags (Codex-Befund, 17.09.). Lag er darin, verschwand er beim
  // Zurueckschieben aus der Anzeige, obwohl die Daten erhalten blieben: die
  // einzige Spur, dass die Marke je im Auftrag war, war nicht mehr zu sehen.
  //
  // Absichtlich nicht in bereichHistorie() gemischt: das sind
  // Bereichswechsel, keine Kontaktereignisse. In einer gemeinsamen Liste
  // saehen sie aus wie etwas, das die KPI zaehlt.
  function bereichAuftragsverlauf() {
    const frag = document.createDocumentFragment();
    const m = datenstand ? markeZuName(p.name) : null;
    const hist = (m && m.kundenauftragHistorie) || [];
    if (!hist.length) return frag;
    // Je Auftrag gruppiert (v192). Die Kennung bleibt intern (Entscheidung
    // 6), sichtbar ist nur "Auftrag 1", "Auftrag 2" ...
    // Aussehen wie die Historie in Brand Rating und Pitchliste (Tobias,
    // 02.10.): Tabelle mit Datum links, farbigem Punkt und Text rechts,
    // Unterueberschrift wie dort "Rating-Wechsel". Kein eigenes CSS.
    for (const [kennung, eintraege] of auftragsverlaufGruppen(hist)) {
      const tab = el("div", "tabelle");
      for (const h of eintraege) eintrag(tab, h);
      frag.append(el("div", "stand", "Auftrag " + kennung), tab);
    }
    return abschnitt("Verlauf des Auftrags", frag);

    function eintrag(tab, h) {
      const zeile = el("div", "zeile historie");
      const label = el("span");
      label.append(el("span", "punkt " + verlaufPunkt(h)),
                   document.createTextNode(verlaufText(h)));
      zeile.append(el("span", "num leise datum", h.datum || "—"), label);
      tab.append(zeile);
      const a = auftragZuEintrag(m, h);
      // Umsatz nachtragen (v216, Tobias 01.11.): unter jedem abgeschlossenen
      // Auftrag, der in m.auftraege liegt (Alt-Eintraege mit h.archiv zaehlen
      // nicht und bekommen kein Feld). Der Auftrag wird beim Speichern FRISCH
      // aufgeloest - ein OneDrive-Abgleich bei offenem Sheet tauscht den
      // Datenstand aus, ein festgehaltenes Objekt waere dann verwaist.
      if (h.richtung === "abgeschlossen" && a && !h.archiv) {
        tab.append(umsatzFeld(() => {
          const mm = datenstand && markeZuName(p.name);
          return mm && auftragZuEintrag(mm, h);
        }, () => { listeVeraltet = true; datenstandPersistieren(); }));
      }
      // v233: abgebrochener Auftrag - Umsatz und Rechte nur als Text, ob sie
      // zaehlen bzw. weiterlaufen, entschied sich beim Abbruch (E6, E7).
      // Ohne Merker umsatzZaehlt (Altbestand v193-v196) neutral "zaehlt nicht".
      if (["zurueck", "abgebrochen"].includes(h.richtung) && a && !h.archiv) {
        if (Number(a.umsatz) > 0) tab.append(el("div", "leise",
          `   Umsatz ${kpiText("umsatz", Number(a.umsatz))}: ` + (a.umsatzZaehlt
            ? "zählt im Auftragswert, kein Abschluss"
            : a.status === "verhandlung" ? "zählt nicht (in Verhandlung)" : "zählt nicht")));
        for (const nr of nrListe(a)) tab.append(el("div", "leise",
          `   Nutzungsrecht ${nutzungsrechtName(m, nr)}: ${deDatum(nr.beginn)} – ` +
          `${deDatum(nr.ende)}, ` + (a.rechteRuhen ? "ruht (keine Erinnerung)" : "läuft weiter")));
      }
      // Archivierte Checkliste: offene Punkte bleiben offen (Codex, 17.09.).
      // Sie stehen hier, damit nachvollziehbar ist, was beim Rueckweg
      // liegengeblieben ist.
      if (!a || !(a.checkliste || []).length) return;
      const offen = a.checkliste.filter((z) => !z.erledigt);
      tab.append(el("div", "leise",
        `   archiviert: ${a.checkliste.length} Punkt(e), ` +
        `${offen.length} davon offen` +
        (a.prio ? ` · war Prio ${a.prio}` : "")));
      for (const z of offen) {
        tab.append(el("div", "leise",
          `   ☐ ${z.text}${z.datum ? " — " + deDatum(z.datum) : ""}`));
      }
    }
  }

  // Checkliste eines Auftrags ODER der Kundenpflege (v194: aus
  // bereichKundenauftrag herausgeloest - gleiches Feld `checkliste`, damit
  // checklisteBereinigen und naechsterCheckpunkt fuer beide gelten).
  // fest (v197): Kundenpflege hat genau ihre zwei Punkte - kein "+ Zeile",
  // kein "✕", Text schreibgeschuetzt (ein geleerter Text liesse
  // checklisteBereinigen die Zeile verwerfen). Haken und Datum bleiben.
  function checklisteBlock(obj, sichern, fest) {
    const teil = document.createDocumentFragment();
    // --- Checkliste. Gespeichert wird bei onchange, NICHT bei oninput:
    // sonst schriebe jeder Tastendruck den ganzen Datenstand.
    obj.checkliste = obj.checkliste || [];
    // z && ... wie in checklisteBereinigen: ein null aus einem von Hand
    // bearbeiteten Datenstand wuerde hier werfen, bevor die Bereinigung
    // ueberhaupt laufen kann.
    teil.append(el("div", "abschnitt",
      `Checkliste (${obj.checkliste.filter((z) => z && z.erledigt).length}/` +
      `${obj.checkliste.length})`));
    obj.checkliste.forEach((z) => {
      const zeile = el("div", "fgruppe checkpunkt");
      const haken = el("input");
      haken.type = "checkbox";
      haken.checked = !!z.erledigt;
      haken.onchange = () => { z.erledigt = haken.checked; sichern(false); bau(); };
      const txt = el("input", "feld");
      txt.type = "text";
      txt.value = z.text || "";
      txt.placeholder = "z. B. Vertrag unterschrieben";
      txt.readOnly = !!fest;
      // Text leeren = Zeile weg (checklisteBereinigen). Bei einer Zeile, die
      // schon Text hatte, vorher fragen wie beim ✕ (Tobias 04.10., Großtest):
      // sonst verschwand sie samt Datum und Haken still. Nein = Text zurück.
      txt.onchange = () => {
        const neu = txt.value.trim();
        if (!neu && z.text && !confirm(`Zeile „${z.text}“ entfernen?`)) {
          txt.value = z.text;
          return;
        }
        z.text = neu;
        sichern();
      };
      const dat = el("input", "datum");
      dat.type = "date";
      dat.min = "2000-01-01"; dat.max = "2099-12-31";   // kein Jahr 0001 (Großtest)
      dat.value = z.datum || "";
      dat.onchange = () => { z.datum = dat.value; sichern(); };
      // Keine Anlege-Funktion ohne Loesch-Funktion (Regel aus v96): eine
      // vertippte Zeile bliebe sonst fuer immer stehen.
      const weg = el("button", "chip", "✕");
      weg.onclick = () => {
        if (z.text && !confirm(`Zeile „${z.text}“ entfernen?`)) return;
        // Ueber die IDENTITAET loeschen, nicht ueber den Index aus dem
        // forEach: zwischen Zeichnen und Klick kann checklisteBereinigen()
        // das Array verkuerzt haben.
        const stelle = obj.checkliste.indexOf(z);
        if (stelle >= 0) obj.checkliste.splice(stelle, 1);
        sichern(false);
        bau();
      };
      // Haken · Datum · ✕ in EINER Zeile, Text darunter (Tobias 04.10.
      // nach v204: "zu gequetscht", ein neuer Punkt klebte am Datum des
      // vorigen). ✕ ganz rechts, weit weg vom Haken.
      const kopf = el("div", "chips");
      kopf.append(haken, dat);
      if (!fest) kopf.append(weg);
      zeile.append(kopf, txt);
      teil.append(zeile);
    });
    if (fest) return teil;
    const plusZeile = el("div", "chips");
    const plus = el("button", "chip", "+ Zeile");
    plus.onclick = () => {
      // Bewusst ohne sichern(): checklisteBereinigen() wuerde die leere
      // Zeile im selben Atemzug wieder wegwerfen. Sie wird gespeichert,
      // sobald Text drinsteht (txt.onchange).
      obj.checkliste.push({ text: "", datum: "", erledigt: false });
      bau();
    };
    plusZeile.append(plus);
    teil.append(plusZeile);
    return teil;
  }

  // "＋ Neuer Auftrag" aus Kundenpflege und Archiv (ruhende Marke). v197:
  // Fortsetzen entfaellt - ein Auftrag wird nie wieder geoeffnet. Der neue
  // startet leer mit neuer Kennung; nur die Infofelder der Marke (E-Mail,
  // Homepage ...) bleiben, weil sie an m haengen, nicht am Auftrag.
  // v233 (E10): Status-Chips davor, Knopf gesperrt bis gewaehlt.
  function neuerAuftragKnopf(m) {
    const f = document.createDocumentFragment();
    const zeile = el("div", "chips");
    const neu = el("button", "chip", "＋ Neuer Auftrag");
    neu.disabled = !z.status;
    neu.onclick = () => {
      if (!confirm(`Neuen Auftrag für „${m.name}“ anlegen?\n\n` +
          "Er bekommt eine eigene Nummer und startet leer. Nur die Infofelder " +
          "der Marke (E-Mail, Homepage …) bleiben.\n\n" +
          `Status: ${auftragStatusText(z.status)}.`)) return;
      const r = kundeAnlegen(m.name, lokalIso(), z.status);
      if (typeof r === "string") { banner(r); return; }
      z.status = null;
      banner("Neuer Auftrag angelegt.");
      bookNachziehen(r);
      bau();
    };
    zeile.append(neu);
    f.append(statusChips(z, bau), zeile);
    if (!z.status) f.append(el("div", "stand", "Bitte erst den Status wählen."));
    return f;
  }
  // Marke in der Kundenpflege (v194, R3): dauerhafte Geschaeftsbeziehung.
  // Zeigt das Ende des letzten Auftrags, die Aufgaben (Checkliste mit Ampel
  // in der Liste), „＋ Neuer Auftrag" und „■ Pflege beenden" (v197).
  function bereichKundenpflege() {
    const frag = document.createDocumentFragment();
    const m = datenstand ? markeZuName(p.name) : null;
    if (!m || !m.kundenpflege) return frag;
    const kp = m.kundenpflege;
    const sichern = (neuZeichnen) => {
      const weg = checklisteBereinigen(kp);
      kp.geaendert = lokalIso();
      listeVeraltet = true;
      datenstandPersistieren();
      if (weg && neuZeichnen !== false) bau();
    };
    const la = letzterAuftrag(m);
    frag.append(el("div", "stand",
      `In der Kundenpflege seit ${kp.seit || "—"} · Ende letzter Auftrag: ` +
      ((la || {}).ende || "—")));
    // v216: sonst weiss Andrea nicht, dass ein Betrag fehlt und wo er hingehoert
    // v233: nur fuer einen echten Abschluss (nach Abbruch zeigt kennung ohnehin
    // auf den letzten Abschluss, F1)
    if (la && la.ausgang === "abgeschlossen") frag.append(el("div", "stand", Number(la.umsatz) > 0
      ? "Umsatz letzter Auftrag: " + kpiText("umsatz", la.umsatz)
      : "Umsatz letzter Auftrag: fehlt — im Reiter „Historie“ nachtragen."));
    frag.append(checklisteBlock(kp, sichern, true), neuerAuftragKnopf(m));

    // --- Pflege beenden (v197): Notiz freiwillig, steht im Verlauf.
    const notiz = el("input", "feld");
    notiz.type = "text";
    notiz.placeholder = "Notiz (freiwillig)";
    const ende = el("button", "chip", "■ Pflege beenden");
    ende.onclick = () => {
      if (!confirm(`Kundenpflege für „${m.name}“ beenden?\n\n` +
          "Die Marke ruht danach im Archiv. „＋ Neuer Auftrag“ holt sie " +
          "jederzeit zurück.")) return;
      if (!pflegeBeenden(m, notiz.value, lokalIso())) {
        banner("Das ging nicht — bitte die Liste einmal neu laden.");
        return;
      }
      banner("Kundenpflege beendet — die Marke ruht.");
      bau();
    };
    const eZeile = el("div", "chips");
    eZeile.append(ende);
    frag.append(el("div", "stand", "Kundenpflege beenden:"), notiz, eZeile);
    return abschnitt("Kundenpflege", frag);
  }

  // Ruhende Marke (v197: Pflege beendet, m.kundenarchiv). Einziger Weg
  // heraus ist ein neuer Auftrag - kein Rueckweg in die Pitchliste mehr.
  function bereichArchiv() {
    const frag = document.createDocumentFragment();
    const m = datenstand ? markeZuName(p.name) : null;
    if (!m || !m.kundenarchiv) return frag;
    const la = letzterAuftrag(m) || {};
    frag.append(el("div", "stand",
      `Ruht im Archiv seit ${m.kundenarchiv.seit || "—"} · letzter Auftrag: ` +
      (["zurueck", "abgebrochen"].includes(la.ausgang) ? "abgebrochen"
        : auftragStatusText(la.status))));
    frag.append(neuerAuftragKnopf(m));
    return abschnitt("Archiv", frag);
  }

  // Nutzungsrechte (v199, Backlog 59): eigener Reiter im Kundenbereich, in
  // jedem Zustand (Auftrag, Pflege, ruhend). Oben alle Rechte der Marke,
  // darunter "＋ Nutzungsrecht erstellen" je Kandidat. Ein Tipp auf ein Recht
  // klappt das Formular darunter auf. z.nr merkt sich nur eine Kennung, nie
  // ein Objekt (Codex 03.10.): { n } fuer ein bestehendes Recht (v203,
  // aufgeloest ueber nrZuNummer), { kennung, neu: true } fuer ein neues am
  // Auftrag (aufgeloest ueber nrAuftragZu).
  // v233 (E7): Rechte eines abgebrochenen Auftrags mit "Nein" (rechteRuhen)
  // stehen nur noch im Verlauf. nurAnsehen = Pitch-Zweig nach einem Abbruch:
  // kein "＋ Nutzungsrecht erstellen", der Abschnitt nur, wenn es Rechte gibt.
  function bereichNutzungsrechte(nurAnsehen) {
    const frag = document.createDocumentFragment();
    const m = datenstand ? markeZuName(p.name) : null;
    if (!m) return frag;
    const offenNr = (n) => z.nr && z.nr.n === n;
    const offenNeu = (k) => z.nr && z.nr.neu && z.nr.kennung === k;
    // Alle Rechte der Marke, nach Nummer (v203). "Auftrag vom ..." nur, wenn
    // sie an mehr als einem Auftrag haengen - sonst ist es Rauschen.
    const rechte = nrAuftraege(m).filter((a) => !a.rechteRuhen)
      .flatMap((a) => nrListe(a).map((nr) => ({ a, nr })))
      .sort((x, y) => (Number(x.nr.n) || 0) - (Number(y.nr.n) || 0));
    if (nurAnsehen && !rechte.length) return frag;
    const mehrere = new Set(rechte.map((x) => x.a)).size > 1;
    const tab = el("div", "tabelle");
    for (const { a, nr } of rechte) {
      const n = Number(nr.n), zst = nutzungsrechtZustand(nr);
      const zeile = el("div", "zeile historie" + (z.nrMarkiert === n ? " markiert" : ""));
      const label = el("span");
      label.append(el("span", "punkt " + NR_PUNKT[zst.klasse]), nutzungsrechtName(m, nr));
      zeile.append(label,
        el("span", "num leise", deDatum(nr.beginn) + " – " + deDatum(nr.ende)));
      const umschalten = () => { z.nr = offenNr(n) ? null : { n }; bau(); };
      zeile.onclick = umschalten;
      // Sichtbarer Knopf (Tobias, 03.10. spaet): dass die Zeile antippbar
      // ist, sah man nicht - "da kann ich gar nichts aendern".
      const bearbeiten = el("button", "chip" + (offenNr(n) ? " aktiv" : ""),
        offenNr(n) ? "Schließen" : "✎ Ändern / verlängern");
      bearbeiten.onclick = umschalten;
      const bZeile = el("div", "chips");
      bZeile.append(bearbeiten);
      const auftrag = !mehrere ? ""
        : a === m.kundenauftrag ? " · laufender Auftrag" : ` · Auftrag vom ${a.ende || "—"}`;
      tab.append(zeile, el("div", "leise", nrArtText(nr) + " · " + zst.text + auftrag), bZeile);
      if (offenNr(n)) tab.append(nrFormular({ n }, nr));
    }
    frag.append(rechte.length ? tab : el("div", "stand", "Noch kein Nutzungsrecht."));
    const kandidaten = nurAnsehen ? [] : nutzungsrechtKandidaten(m);
    for (const a of kandidaten) {
      const k = a.kennung || 1;
      const zusatz = a !== m.kundenauftrag ? ` (Auftrag vom ${a.ende || "—"})`
        : kandidaten.length > 1 ? " (laufender Auftrag)" : "";
      const b = el("button", "chip" + (offenNeu(k) ? " aktiv" : ""),
                   "＋ Nutzungsrecht erstellen" + zusatz);
      b.onclick = () => { z.nr = offenNeu(k) ? null : { kennung: k, neu: true }; bau(); };
      const zeile = el("div", "chips");
      zeile.append(b);
      frag.append(zeile);
      if (offenNeu(k)) frag.append(nrFormular({ kennung: k }, null));
    }
    return abschnitt("Nutzungsrechte", frag);
  }

  // Formular fuer ein Recht: neu (nr = null, ziel = { kennung }) oder
  // bearbeiten (ziel = { n }). Die Marke wird bei jedem Klick FRISCH geholt,
  // nicht beim Zeichnen.
  function nrFormular(ziel, nr) {
    const f = el("div");
    const marke = () => markeZuName(p.name);
    const art = new Set(nr ? nr.art : []);
    // Name vorbelegt mit dem aktuellen (bzw. beim Anlegen dem kuenftigen)
    // Standardnamen; leeren = zurueck zum Standard.
    const m0 = marke() || { name: p.name };
    const nameFeld = el("input", "feld");
    nameFeld.type = "text";
    nameFeld.value = nutzungsrechtName(m0, nr || { n: nutzungsrechtNummerNeu(m0) });
    const chips = el("div", "chips");
    for (const [k, text] of NR_ARTEN) {
      const c = el("button", "chip" + (art.has(k) ? " aktiv" : ""), text);
      c.onclick = () => {
        if (art.has(k)) art.delete(k); else art.add(k);
        c.classList.toggle("aktiv", art.has(k));
      };
      chips.append(c);
    }
    const beginn = el("input", "datum");
    beginn.type = "date";
    beginn.min = "2000-01-01"; beginn.max = "2099-12-31";   // kein Jahr 0001 (Großtest)
    beginn.value = nr ? nr.beginn : isoInTagen(0);
    const ende = el("input", "datum");
    ende.type = "date";
    ende.min = "2000-01-01"; ende.max = "2099-12-31";   // kein Jahr 0001 (Großtest)
    ende.value = nr ? nr.ende : "";
    // "+ x Tage" wie beim Termin, aber AB BEGINN (Entscheidung L) und nur
    // als Rechenhilfe: gespeichert wird allein das Datumsfeld.
    const plus = tageFeld("z. B. 90");
    plus.oninput = () => {
      const e = isoPlusTage(beginn.value, parseInt(plus.value, 10));
      if (e && parseInt(plus.value, 10) > 0) ende.value = e;
    };
    const erinnerung = tageFeld("");
    erinnerung.min = "0";
    erinnerung.value = String(nr ? nr.erinnerung : NR_ERINNERUNG_STD);
    const speichern = el("button", "chip haupt", nr ? "✓ Speichern" : "✓ Anlegen");
    speichern.onclick = () => {
      // Leeres Feld ist NICHT 0 (Number("") === 0) - sonst wuerde aus
      // "vergessen" still "am Tag selbst".
      const r = nutzungsrechtSpeichern(marke(), ziel, { art: [...art],
        name: nameFeld.value, beginn: beginn.value, ende: ende.value,
        erinnerung: erinnerung.value === "" ? NaN : Number(erinnerung.value) },
        lokalIso());
      if (r !== true) { banner(r); return; }
      banner(nr ? "Nutzungsrecht gespeichert." : "Nutzungsrecht angelegt.");
      z.nr = null;
      bau();
    };
    const abbrechen = el("button", "chip", "Abbrechen");
    abbrechen.onclick = () => { z.nr = null; bau(); };
    const knoepfe = el("div", "chips");
    knoepfe.append(speichern, abbrechen);
    f.append(el("div", "stand", "Name"), nameFeld, el("div", "stand", "Art"), chips,
      el("div", "stand", "Beginn"), beginn,
      el("div", "stand", "Ende — Datum wählen oder Tage ab Beginn"), ende, plus,
      el("div", "stand", "Erinnerung: Tage vor Ablauf"), erinnerung, knoepfe);
    if (!nr) return f;

    const tage = tageFeld("z. B. 30");
    const verlaengern = el("button", "chip", "Verlängern um x Tage");
    verlaengern.onclick = () => {
      const r = nutzungsrechtVerlaengern(marke(), ziel.n, Number(tage.value), lokalIso());
      if (r !== true) { banner(r); return; }
      banner("Nutzungsrecht verlängert.");
      bau();
    };
    const loeschen = el("button", "chip", "✕ Löschen");
    loeschen.onclick = () => {
      if (!confirm(`„${nutzungsrechtName(marke() || { name: p.name }, nr)}“ löschen?`)) return;
      if (!nutzungsrechtLoeschen(marke(), ziel.n)) {
        banner("Das ging nicht — bitte das Sheet neu öffnen.");
        return;
      }
      banner("Nutzungsrecht gelöscht.");
      z.nr = null;
      bau();
    };
    const vZeile = el("div", "chips");
    vZeile.append(verlaengern);
    const lZeile = el("div", "chips");
    lZeile.append(loeschen);
    f.append(el("div", "stand", "Verlängern ab bisherigem Ende"), tage, vZeile);
    for (const v of nr.verlaengerungen || [])
      f.append(el("div", "leise", `verlängert am ${deDatum(v.am)} um ${v.tage} Tage`));
    f.append(lZeile);
    return f;
  }

  // Der Auftrag selbst (Release 6, Schritt 20). Nur sichtbar, wenn die Marke
  // wirklich im Bereich steht - das Objekt IST der Zustand.
  //
  // Erreichbar ueber dasselbe sheetPitch() wie aus der Pitchliste: weil
  // m.pitchliste beim Verschieben stehen bleibt, braucht ein Kundenauftrag
  // kein eigenes Sheet. Alles darunter (Kontakt, Historie, Sonstiges) gilt
  // unveraendert weiter.
  function bereichKundenauftrag() {
    const frag = document.createDocumentFragment();
    const m = datenstand ? markeZuName(p.name) : null;
    if (!m || !m.kundenauftrag) return frag;
    const ka = m.kundenauftrag;
    // Verwirft die Bereinigung Zeilen, MUSS neu gezeichnet werden: sonst
    // zeigt der Bildschirm eine Zeile, die im Array nicht mehr existiert,
    // und der eingefrorene Index des Loeschknopfs trifft die falsche.
    // Reproduziert (Audit 17.09.): Text von A leeren, dann auf das X von B
    // tippen -> geloescht wurde C, ohne Rueckfrage, ohne Rueckgaengig.
    const sichern = (neuZeichnen) => {
      const weg = checklisteBereinigen(ka);
      listeVeraltet = true;
      datenstandPersistieren();
      if (weg && neuZeichnen !== false) bau();
    };

    frag.append(el("div", "stand", `Im Auftrag seit ${ka.seit || "—"}`));

    // --- Status (v192). Seit v233 Pflicht (E10): das zweite Tippen gibt ""
    // -> null, auftragStatusSetzen() lehnt das ab, bau() zeigt den Status
    // wieder an. Fehlt er (Altauftrag, E11), steht der Hinweis in Warnfarbe.
    const mitStatus = statusGueltig(ka);
    frag.append(mitStatus ? el("div", "stand", "Status: " + auftragStatusText(ka.status))
      : el("div", "stand warn", "Status fehlt, bitte wählen"),
      chipFilter(AUFTRAG_STATUS, ka.status, (w) => {
        if (auftragStatusSetzen(m, w || null, lokalIso())) sichern(false);
      }, bau));

    // --- Prioritaet. Nochmal auf dieselbe Stufe tippen hebt sie auf: ohne
    // das gaebe es keinen Weg zurueck nach "noch nicht eingeordnet".
    const prioZeile = el("div", "chips");
    for (const stufe of [1, 2, 3]) {
      const k = el("button",
        Number(ka.prio) === stufe ? "chip aktiv" : "chip", "Prio " + stufe);
      k.onclick = () => {
        ka.prio = Number(ka.prio) === stufe ? null : stufe;
        sichern();
        bau();
      };
      prioZeile.append(k);
    }
    frag.append(el("div", "stand", "Priorität:"), prioZeile);

    // --- Umsatz brutto (C7, Tobias 31.10.), am AUFTRAG: auftragAblegen()
    // kopiert {...ka}, der Betrag wandert beim Abschliessen von selbst nach
    // m.auftraege. sichern(false): kein Neuzeichnen beim Verlassen des Feldes,
    // sonst verschwaende der Knopf, auf den gerade getippt wird
    // (blur -> change -> click).
    frag.append(umsatzFeld(() => ka, () => sichern(false)));

    frag.append(checklisteBlock(ka, sichern));

    // --- Ausgang "✓ Abgeschlossen" (v197): Auftrag ins Archiv, Marke
    // gleichzeitig in die Kundenpflege. Den Weg zurueck in die Pitchliste
    // gibt es seit v233 wieder, ueber "✕ Abbrechen" darunter.
    const aKnopf = el("button", "chip", "✓ Abgeschlossen");
    aKnopf.onclick = () => {
      const o = (ka.checkliste || []).filter((z) => z && !z.erledigt);
      if (!confirm(`Auftrag für „${m.name}“ abschließen?\n\n` +
          (o.length ? `${o.length} Punkt(e) der Checkliste sind noch offen — ` +
            "sie werden archiviert, nicht erledigt.\n\n" : "") +
          // C7: ohne Betrag kein Abschluss in den Kennzahlen (geplatzt = ok)
          (Number(ka.umsatz) > 0 ? "" : "Kein Umsatz eingetragen — dieser " +
            "Auftrag zählt nicht als Abschluss.\n\n") +
          "Der Auftrag wandert ins Archiv, die Marke in die Kundenpflege mit " +
          "zwei Aufgaben: nach Performance und nach einer neuen Kooperation " +
          "fragen.")) return;
      if (!auftragAbschliessen(m)) {
        banner("Das ging nicht — bitte die Liste einmal neu laden.");
        return;
      }
      banner("Abgeschlossen — steht jetzt in der Kundenpflege.");
      bookNachziehen(m);      // bleibt in "Kundenaufträge"; repariert nur Drift
      bau();
    };
    // --- Zweiter Ausgang (v233, E3/E5): "✕ Abbrechen" oeffnet das Formular,
    // dort waehlt Andrea das Ziel. Ohne Status gesperrt (E11): davon haengt
    // ab, ob ein Betrag zaehlt. "✓ Abgeschlossen" geht immer (F8).
    const xKnopf = formularKnopf(z, bau, "abbrechen", "✕ Abbrechen");
    xKnopf.disabled = !mitStatus;
    const aZeile = el("div", "chips");
    aZeile.append(aKnopf, xKnopf);
    frag.append(aZeile);
    if (!mitStatus) frag.append(el("div", "stand", "Erst den Status wählen (in " +
      "Verhandlung / bestätigt), davon hängt ab, ob ein Betrag zählt."));

    return abschnitt("Kundenauftrag", frag);
  }

  // Antwort eintragen (Release 4, Baustein 1). Erscheint erst, wenn die
  // Marke ueberhaupt kontaktiert wurde - vorher gibt es nichts zu
  // beantworten, und ein Knopf ohne Anlass ist eine Einladung zum Fehlklick
  // (dieselbe Ueberlegung wie beim Startdatum-Abschnitt darueber).
  function bereichAntwort(q) {
    const frag = document.createDocumentFragment();
    const m = datenstand ? markeZuName(p.name) : null;
    // Im Kundenauftrag wird nicht geantwortet (Tobias, 17.09.): sheetPitch
    // ruft diesen Baustein dort gar nicht auf (v192, schlankes Formular).
    if (!m || !m.pitchliste || !q.letzter_kontakt) return frag;

    // v234 (Bauplan Antwortarten 2/6): drei Chips Gespraech · Interesse ·
    // Absage, KEINER vorgewaehlt - "Antwort eintragen" bleibt gesperrt, bis
    // gewaehlt ist. Chips statt <input type="radio"> wie bisher. Auswahl
    // ohne bau(): sie ist keine Datenaenderung (wie die Chips im Erledigen).
    let art = null;
    const wahl = el("div", "chips");
    const chips = ANTWORT_ARTEN.map(([wert, text]) => {
      const k = el("button", "chip", text);
      k.onclick = () => {
        art = wert;
        for (const [kk, w] of chips) kk.className = w === art ? "chip aktiv" : "chip";
        ok.disabled = false;
        ok.className = "chip haupt";
      };
      wahl.append(k);
      return [k, wert];
    });

    // Das Datum ist der LETZTE KONTAKT, nicht der naechste Termin (Andrea,
    // 16.09., rot auf dem Blatt). Die Antwort IST ein Kontaktereignis; die
    // Wiedervorlage setzt sie danach getrennt ueber "Termin aendern".
    const d = el("input", "datum");
    d.type = "date";
    d.min = "2000-01-01"; d.max = "2099-12-31";   // kein Jahr 0001 (Großtest)
    d.value = isoInTagen(0);

    const bem = el("input", "feld");
    bem.type = "text";
    bem.placeholder = "kurzer Satz — der ausführliche Text gehört ins Book";

    const ok = el("button", "chip", "Antwort eintragen");
    ok.disabled = true;
    ok.onclick = () => {
      if (!art) return;
      if (!d.value) { banner("Bitte ein Datum wählen."); return; }
      const datumDe = deDatum(d.value);
      // Steht fuer diesen Tag schon eine Antwort, ist das eine KORREKTUR -
      // Ereignis und Book-Zeile werden ersetzt, nicht verdoppelt
      // (Tobias, 17.09.). Andrea soll das vorher wissen.
      const alt = (m.events || []).find(
        (e) => e && e.typ === "Antwort" && e.datum === datumDe);
      if (!confirm(antwortRueckfrage(m, art, datumDe, alt))) return;
      antwortEintragen(m, d.value, art, bem.value.trim(), lokalIso());
      bau();
    };
    const zeile = el("div", "chips");
    zeile.append(ok);

    frag.append(
      el("div", "stand", "Antwort:"), wahl,
      el("div", "stand", "Datum der Antwort (= letzter Kontakt):"), d,
      el("div", "stand", "Bemerkung (optional):"), bem,
      zeile);
    // Der Book-Knopf stand hier bis v153 - die ausfuehrliche Notiz gehoert
    // weiter ins Word, und er ersetzt das Bemerkungsfeld nicht (Tobias,
    // 16.09.). Seit v157 steht er OBEN unter den Kennzahlen (Tobias,
    // 23.09.); zweimal im selben Sheet waere er Klutter, nicht Komfort.

    return abschnitt("Antwort eintragen", frag);
  }

  // "in Kundenauftraege verschieben" (Release 6, Schritt 17), seit v147
  // ein EIGENER Abschnitt. Vorher stand der Knopf am Ende von "Antwort
  // eintragen" - dadurch liessen sich die drei Bloecke nicht getrennt
  // anordnen, und genau das wollte Andrea (20.09.).
  //
  // Der Rumpf ist unveraendert uebernommen: der Knopf bleibt AUCH ohne
  // Zusage sichtbar, nur ausgegraut und mit Begruendung daneben - ein
  // Knopf, der einfach fehlt, sieht aus wie eine fehlende Funktion. Die
  // eigentliche Sperre sitzt in kundenauftragVerschieben().
  function bereichAuftragWechsel(q) {
    const m = datenstand ? markeZuName(p.name) : null;
    // Dieselben Tore wie bei der Antwort, plus: wer schon im Auftrag
    // steht, wechselt nicht noch einmal hinein - der Weg zurueck steht
    // im Abschnitt "Kundenauftrag". Vor v147 kam dieser Fall hier nicht
    // an, weil der Knopf hinter dem Kundenauftrag-Zweig der Antwort lag;
    // jetzt entscheidet der Block selbst.
    if (!m || !m.pitchliste || !q.letzter_kontakt || imKundenbereich(m)) {
      return null;
    }
    const frag = document.createDocumentFragment();
    const kaZeile = el("div", "chips");
    // Dieselbe Funktion, die auch das Verschieben selbst absichert -
    // nicht eine zweite Abfrage von q.positivBeantwortet (Fall 27/29).
    const erlaubt = verschiebenErlaubt(m);
    // v234 (D1/N2): nach "Gespräch" steht der Status automatisch auf "in
    // Verhandlung" - keine Status-Chips. Nach "Interesse" waehlt Andrea den
    // Status (v233, E10), Knopf bis dahin gesperrt.
    const autoStatus = erlaubt && kadenzStill(m) ? "verhandlung" : null;
    const status = autoStatus || z.status;
    const kaKnopf = el("button", erlaubt && status ? "chip haupt" : "chip",
      "→ in Kundenaufträge verschieben");
    if (!erlaubt || !status) {
      kaKnopf.disabled = true;
    } else {
      kaKnopf.onclick = () => {
        if (!confirm(`„${m.name}“ in die Kundenaufträge verschieben? ` +
            `Status: ${auftragStatusText(status)}. Die Marke verschwindet ` +
            "aus der Pitchliste, „✕ Abbrechen“ im Auftrag holt sie zurück.")) return;
        if (!kundenauftragVerschieben(m, lokalIso(), autoStatus ? undefined : status)) {
          banner("Das ging nicht — bitte die Liste einmal neu laden.");
          return;
        }
        z.status = null;
        banner("In die Kundenaufträge verschoben.");
        bookNachziehen(m);      // v193: Book nach "Kundenaufträge"
        bau();
      };
    }
    kaZeile.append(kaKnopf);
    if (erlaubt && !autoStatus) frag.append(statusChips(z, bau));
    frag.append(kaZeile);
    if (autoStatus) frag.append(el("div", "stand",
      "Nach „Gespräch“ steht der Status gleich auf „in Verhandlung“."));
    if (erlaubt && !status) frag.append(el("div", "stand", "Bitte erst den Status wählen."));
    if (!erlaubt) {
      const alt = zusageAusEreignissen(m.events, m) && juengsteAntwort(m.events);
      frag.append(erklaerung("In Kundenaufträge verschieben", alt
        ? `Die Antwort vom ${alt.datum} gehörte zu einem Auftrag, der ` +
          "abgebrochen wurde. Für einen neuen Auftrag bitte erst die neue " +
          "Antwort hier in der App eintragen."
        : "Erst nach einer Antwort „Gespräch“ oder „Interesse“."));
    }
    return abschnitt("In Kundenaufträge", frag);
  }

  function bereichErledigen(q) {
    // Inhalt sammeln, am Ende in den aufklappbaren Abschnitt haengen -
    // die Funktion hat zwei Ausgaenge, deshalb nicht direkt hineinbauen.
    const frag = document.createDocumentFragment();
    const m = datenstand ? markeZuName(p.name) : null;
    if (!m || !m.pitchliste) {
      frag.append(el("div", "leerzustand kompakt", datenstand
        ? "Marke nicht im Datenstand — am PC datenstand.py laufen lassen."
        : "Erledigt-Funktion braucht den Datenstand — App einmal mit Internet öffnen."));
      return abschnitt("Nächster Schritt", frag);
    }
    // Nach einer Antwort „Gespräch“ (bis v233: positiv) ist die Kadenz still (Tobias, 16.09.; v234: Interesse NICHT):
    // kein Erledigt-Knopf, kein "Danach: ...", kein Herkunftsfeld. OHNE das
    // meldete die App weiter "Follow up 2 fällig", obwohl von allein nichts
    // mehr fällig werden darf - und ein Klick erzeugte ein Ereignis, das dem
    // Flag widerspricht. "Termin ändern" bleibt absichtlich benutzbar: eine
    // Zusage heißt nicht, dass es nichts mehr zu terminieren gibt.
    // A1 (Tobias, 17.09.): Hat Andrea sich nach der Zusage ueber "Termin
    // aendern" eine Wiedervorlage gesetzt (termin_hand), bekommt sie den
    // Erledigt-Knopf zurueck - sonst stuende die Marke rot und ueberfaellig
    // in der Liste, ohne dass sie sie abraeumen koennte.
    // Die automatische Kadenz bleibt trotzdem still: erledigen() leert die
    // Terminfelder bei gesetztem Flag gleich wieder (siehe dort).
    // Etappe C (v167): abgeleitet statt am Flag. `termin_hand` bleibt
    // unangetastet - es traegt Andreas selbst gesetzte Wiedervorlage,
    // und die darf aus einer Tatsache nicht verschwinden.
    // v234: nur nach "Gespräch" gestoppt - Interesse laesst die Kadenz laufen.
    const gestoppt = kadenzStill(m) && !q.termin_hand;
    const pos = fuSeitPitch(m);
    const s = naechsterSchritt(q.naechste_aktion, pos);
    const standard = (m.intervalle || {})[s.key] || KADENZ_STD[s.key];
    const tage = el("input", "tage");
    tage.type = "number";
    tage.min = "1";
    tage.inputMode = "numeric";
    tage.value = String(standard);
    const dTage = () => parseInt(tage.value, 10) || standard;
    const danach = el("div", "stand");
    // Das Datumsfeld "Einmalig auf ein Datum legen" (v95) ist mit v117 weg
    // (Tobias 12.09., Andrea benutzte es nicht). Es war KEIN Datums-Setzer,
    // sondern ein Zusatz zum Erledigt-Klick: allein geaendert passierte
    // nichts, es gab keinen Speichern-Knopf und keine Rueckmeldung. Genau
    // so hat Tobias es missverstanden - ein stiller Nicht-Effekt.
    // Denselben Zweck erfuellt "✎ Termin ändern" (v113) vollstaendig, mit
    // eigenem Speichern-Knopf UND termin_hand-Kennzeichen.
    const dText = () => {
      const w = naechsteWahl();
      danach.textContent = s.typ === "EigenerSchritt" && !z.wahlDanach
        ? "Danach: noch offen — bitte unten wählen."
        : w === SCHRITT_OFFEN
          ? `Danach: eigener Schritt am ${deDatum(isoInTagen(dTage()))}` +
            ` — den Text trägst du gleich unter „✎ Termin ändern“ ein.`
          : `Danach: ${w} am ${deDatum(isoInTagen(dTage()))}`;
    };
    // ---- Was kommt nach einem eigenen Schritt? (T4, Tobias 24.09.) ----
    //
    // Bei Pitch und Follow-up weiss die Kadenz, was folgt. Bei "Kunde
    // anrufen" weiss es nur Andrea - `naechsterSchritt()` gibt deshalb
    // `naechste: ""` zurueck und fragt hier nach.
    //
    // Die Auswahl steht VOR dem Erledigt-Knopf, nicht danach. Tobias hatte
    // sie als Rueckfrage nach dem Bestaetigen beschrieben; davor ist sie
    // billiger und ehrlicher: der Knopf bleibt gesperrt, bis die Wahl
    // steht, und die Zeile "Danach: ..." zeigt schon vor dem Klick, was
    // passieren wird. Ein Dialog nach einem Schreibvorgang kann abgebrochen
    // werden - dann stuende die Marke ohne naechsten Schritt da.
    //
    // "Eigener Schritt" setzt nichts, sondern klappt danach "✎ Termin
    // aendern" auf - dort steht das Formular, das es dafuer schon gibt
    // (Freitext + Datum). Zwei Bedienungen fuer dieselbe Sache waeren
    // Unsinn, dieselbe Ueberlegung wie bei pfadAbschnitt().
    const eigen = s.typ === "EigenerSchritt";
    //
    // KEIN bau() beim Antippen (Tobias, 24.09.): der zeichnet das ganze
    // Sheet neu, und die Anzeige springt dabei an den Anfang zurueck - man
    // muss erst wieder zum Erledigt-Knopf hinunterrollen. Eine Auswahl ist
    // keine Datenaenderung; geaendert wird nur, was sie sichtbar macht:
    // die drei Chips, der gesperrte Knopf und die "Danach:"-Zeile.
    //
    // `ok` und `dText` stehen weiter unten in dieser Funktion. Das ist
    // erlaubt: der Klick faellt lange nach dem Aufbau, die Bindungen sind
    // dann besetzt. Ein Zugriff WAEHREND des Aufbaus waere ein Fehler -
    // den gibt es hier nicht.
    // Drei Follow-ups sind die ganze Kadenz - ist die durch, darf hier kein
    // viertes gewaehlt werden (Tobias, 25.09., nach dem doppelten "Follow up
    // 3" an Faroel Naturseife). naechsterSchritt() faengt die Wahl inzwischen
    // ohnehin ab und macht einen neuen Pitch daraus; der Chip wuerde also
    // etwas anbieten, das die App danach stillschweigend umdeutet.
    //
    // GESPERRT STATT VERSTECKT, dieselbe Entscheidung wie beim Erledigt-Knopf
    // ohne Startdatum (v156): ein verschwundener Chip wirft die Frage auf, ob
    // die App kaputt ist. Der gesperrte sagt, dass es ihn gibt und warum er
    // gerade nicht geht - der Satz dazu steht unter der Zeile.
    const fuDurch = pos >= 3;
    const wahlZeile = el("div", "chips");
    const wahlKnoepfe = [];
    if (eigen && !gestoppt) {
      for (const [beschriftung, wert] of [["Pitch", "Neuer Pitch"],
                                          ["Follow-up", "Follow up"],
                                          ["Eigener Schritt",
                                           "eigener-schritt"]]) {
        const k = el("button",
          z.wahlDanach === wert ? "chip aktiv" : "chip", beschriftung);
        if (wert === "Follow up" && fuDurch) {
          k.disabled = true;
          k.title = "Follow up 3 ist schon eingetragen — es folgt ein " +
            "neuer Pitch.";
          wahlZeile.append(k);
          continue;
        }
        k.onclick = () => {
          z.wahlDanach = wert;
          for (const [kn, w] of wahlKnoepfe) {
            kn.className = w === wert ? "chip aktiv" : "chip";
          }
          ok.disabled = ohneStart;
          dText();
        };
        wahlKnoepfe.push([k, wert]);
        wahlZeile.append(k);
      }
    }
    // Was wirklich als naechster Schritt eingetragen wird. Bei allem ausser
    // dem eigenen Schritt unveraendert das, was naechsterSchritt() sagt.
    const naechsteWahl = () => !eigen ? s.naechste
      : (z.wahlDanach === "eigener-schritt" ? SCHRITT_OFFEN
                                            : (z.wahlDanach || ""));
    tage.oninput = dText;
    dText();
    const abstand = el("div", "stand");
    abstand.append("Abstand: ", tage, " Tage",
      erklaerung("Abstand", "Änderbar, gilt dann künftig für diese Marke."));
    // Herkunft nur beim Pitch (v90): bei einem Follow-up ist die Aktion
    // durchnummeriert, da gibt es nichts zu erklaeren.
    let herkunft = null;
    if (!gestoppt && s.typ === "Pitch") {
      herkunft = el("input", "feld");
      herkunft.type = "text";
      herkunft.placeholder = "z. B. über Bewerberformular auf der Homepage";
      const liste = pitchHerkuenfte();
      if (liste.length) {
        const dl = el("datalist");
        dl.id = "vs-pitchherkunft";
        for (const v of liste) {
          const o = el("option");
          o.value = v;
          dl.append(o);
        }
        herkunft.setAttribute("list", dl.id);
        frag.append(dl);
      }
      frag.append(el("div", "stand", "Woher kam der Pitch? (optional)"), herkunft,
        erklaerung("Woher kam der Pitch?", "Steht so im Brand-Book."));
    }
    // Der Text, der im Book und im Datenstand landet.
    const aktionText = () => {
      const h = herkunft ? herkunft.value.trim() : "";
      return h ? `${s.aktion} — ${h}` : s.aktion;
    };
    // Ohne Startdatum wird NICHT abgehakt (v156, Tobias 23.09.).
    //
    // v119 hat hier nur gewarnt und durchgelassen, mit der Begruendung:
    // Ausblenden wuerde Andrea zwingen, vor einem Pitch am selben Tag erst
    // ein Startdatum "heute" zu setzen - ein Pflichtklick ohne Nutzen.
    //
    // Tobias hat das am 23.09. anders entschieden, nachdem Andrea gesagt
    // hat, dass sie durchaus am Tag des Startdatums pitcht: dann setzt sie
    // eben das Startdatum auf heute, und der Knopf geht auf. Ein Klick mehr
    // im seltenen Fall ist billiger als ein versehentlicher Pitch, der als
    // "versendet" in den Daten UND im Word-Book steht, ohne dass je eine
    // Mail rausging.
    //
    // GESPERRT STATT VERSTECKT: der Knopf bleibt sichtbar und sagt, was
    // fehlt. Ein verschwundener Knopf wirft die Frage auf, ob die App
    // kaputt ist. Der Abschnitt "Startdatum" steht im selben Sheet -
    // bereichStartdatum() zeigt ihn genau dann, wenn es noch keinen
    // letzten Kontakt gibt, also in genau diesem Fall.
    //
    // Gemessen am 23.09.: 0 von 57 Pitchlisten-Marken betroffen. Die
    // Sperre ist Vorsorge, sie nimmt heute niemandem etwas weg.
    const ohneStart = !q.datum_naechste_aktion && !q.letzter_kontakt;
    const zeile = el("div", "chips");
    const ok = el("button", "chip haupt", `✓ ${s.aktion} erledigt`);
    // Zweiter Sperrgrund seit v160: bei einem eigenen Schritt steht noch
    // nicht fest, was danach kommt. Gesperrt statt versteckt - dieselbe
    // Entscheidung wie bei "ohne Startdatum" (v156).
    ok.disabled = ohneStart || (eigen && !z.wahlDanach);
    ok.onclick = () => {
      if (herkunft && herkunftUnzulaessig(herkunft.value)) {
        banner("Das Wort „Follow“ darf nicht in die Herkunft — der Eintrag " +
          "würde beim nächsten Import als Follow-up gezählt statt als Pitch.");
        return;
      }
      const text = aktionText();
      // Die v119-Warnung „kein Startdatum gesetzt“ stand hier und liess den
      // Klick durch. Sie ist mit v156 entfallen: der Knopf ist in dem Fall
      // gesperrt, der Zweig waere tot. Begruendung oben beim Knopf.
      const w = naechsteWahl();
      if (!confirm(`${text} als erledigt eintragen?\n` +
          (w === SCHRITT_OFFEN
            ? "Danach trägst du den nächsten Schritt selbst ein — das " +
              "Formular geht gleich auf."
            : `Nächster Schritt: ${w} am ${deDatum(isoInTagen(dTage()))}`))) return;
      // s bleibt unangetastet - nur die Aktions-Beschriftung wird ersetzt.
      // typ/status/naechste/zaehlt kommen weiter aus naechsterSchritt(),
      // damit die Herkunft NUR Text ist und keine Logik verschiebt.
      erledigen(m, { ...s, aktion: text, naechste: w }, dTage(), standard);
      // Hat sie "Eigener Schritt" gewaehlt, steht jetzt kein naechster
      // Schritt da - also gleich das Formular aufklappen, in dem sie ihn
      // eintraegt. Der Merker lebt in z und ueberlebt damit das bau().
      // Am Platzhalter erkannt, nicht am leeren Feld: die Wahl selbst ist
      // der Ausloeser, und z.wahlDanach wird eine Zeile weiter geloescht.
      z.terminOffen = w === SCHRITT_OFFEN;
      z.wahlDanach = null;
      bau();
    };
    if (gestoppt) {
      frag.append(el("div", "stand", m.kundenauftrag
        ? "Kadenz gestoppt — die Marke steht im Kundenauftrag."
        : "Kadenz gestoppt: Antwort „Gespräch“. Von allein wird nichts " +
          "mehr fällig. Vertippt? Unter „Antwort eintragen“ für denselben " +
          "Tag die richtige Antwort eintragen."));
    } else {
      if (eigen) {
        frag.append(el("div", "stand",
          "Eigener Schritt — was kommt danach?"), wahlZeile);
        if (fuDurch) {
          frag.append(el("div", "stand",
            "Follow-up ist gesperrt: seit dem letzten Pitch stehen schon " +
            "3 Follow-ups in der Historie. Nach Follow up 3 folgt laut " +
            "Kadenz ein neuer Pitch."));
        }
      }
      zeile.append(ok);
      if (ohneStart) {
        frag.append(el("div", "stand",
          "Zum Abhaken fehlt das Startdatum — es steht weiter oben in diesem " +
          "Fenster. Auch HEUTE ist erlaubt: einmal setzen, dann lässt sich " +
          "der Pitch sofort abhaken."));
      }
    }

    // Zweiter Knopf DIREKT darunter (v113): Termin und naechsten Schritt
    // aendern, OHNE etwas abzuhaken. Andrea am 09.09.: "der Kunde meldet
    // sich erst nach seinem Urlaub".
    const tKnopf = el("button", "chip", "✎ Termin ändern");
    const tForm = el("div", "fgruppe");
    // z statt einer lokalen Variable (v160): nach einem eigenen Schritt
    // klappt das Formular von allein auf, und bau() zeichnet den Abschnitt
    // dabei neu - ein lokaler Merker waere in dem Moment schon wieder weg.
    tForm.style.display = z.terminOffen ? "" : "none";
    // Freitext mit Vorschlagsliste statt fester Auswahl (Tobias 12.09.):
    // Andrea soll auch etwas eintragen koennen, das die Kadenz nicht kennt -
    // "Angebot nachfassen", "Muster verschickt". Gleicher Bauplan wie das
    // Herkunftsfeld beim Pitch: datalist schlaegt vor, verbietet aber nichts.
    // q, NICHT p (v129, von Tobias am 16.09. gefunden). `p` ist die
    // Pitchlisten-Zeile, mit der sheetPitch() EINMAL aufgerufen wurde -
    // sie friert den Stand beim Oeffnen des Sheets ein. `q` mischt bei
    // jedem bau() den Datenstand darueber und ist damit der aktuelle Wert.
    //
    // Der Fehler war doppelt sichtbar: das Feld zeigte nach dem Speichern
    // wieder den ALTEN Termin, und der Vergleich weiter unten pruefte
    // gegen denselben alten Wert - wer den urspruenglichen Termin wieder
    // eintrug, bekam "Nichts geändert" und kam nicht mehr zurueck.
    const tAktion = el("input", "feld");
    tAktion.type = "text";
    // Der Platzhalter gehoert ins Feld GELEERT: er ist die Aufforderung,
    // etwas einzutragen, kein Vorschlag zum Stehenlassen.
    tAktion.value = q.naechste_aktion === SCHRITT_OFFEN
      ? "" : (q.naechste_aktion || "");
    tAktion.placeholder = "z. B. Follow up, Neuer Pitch, Angebot nachfassen";
    const tListe = el("datalist");
    tListe.id = "vs-naechsterschritt";
    // Creatorpool und Rueckantworten pruefen dazu (Release 5). Beide sind
    // in naechsterSchritt() bereits eigene Zweige (Release 2) - bis hier
    // waren sie nur nicht eintippbar, ausser als Freitext auf gut Glueck.
    // Schreibweise WORTGLEICH zur Erkennung dort, sonst faellt der Eintrag
    // in den Pitch-Zweig zurueck.
    for (const v of ["Pitch", "Follow up", "Neuer Pitch", "Creatorpool",
                     "Rückantworten prüfen"]) {
      const o = el("option");
      o.value = v;
      tListe.append(o);
    }
    tAktion.setAttribute("list", tListe.id);
    const tDatum = el("input", "datum");
    tDatum.type = "date";
    tDatum.min = "2000-01-01"; tDatum.max = "2099-12-31";   // kein Jahr 0001 (Großtest)
    tDatum.value = q.datum_naechste_aktion || "";
    // "+ X Tage" (Andrea, 16.09.): rechnet AB HEUTE und schreibt das
    // Ergebnis sofort ins Datumsfeld. Damit gibt es keine zwei Wahrheiten
    // und keine Vorrangregel - gespeichert wird weiterhin nur tDatum.
    // Bewusst ohne Vorschauzeile und ohne Rueckrechnung vom Datum auf die
    // Tage (Bauplan Schritt 15: eine Begruendung ist noch kein Beduerfnis).
    const tPlus = el("input", "tage");
    tPlus.type = "number";
    tPlus.min = "1";
    tPlus.inputMode = "numeric";
    tPlus.placeholder = "z. B. 14";
    tPlus.oninput = () => {
      const n = parseInt(tPlus.value, 10);
      if (n > 0) tDatum.value = isoInTagen(n);
    };
    const tSpeichern = el("button", "chip haupt", "Speichern");
    tSpeichern.onclick = () => {
      const a = tAktion.value.trim();
      const d = tDatum.value;
      // Nur weitergeben, was sich wirklich unterscheidet - sonst stempelt
      // jedes Oeffnen des Dialogs den Eintrag neu.
      const aNeu = a && a !== (q.naechste_aktion || "") ? a : "";
      const dNeu = d && d !== (q.datum_naechste_aktion || "") ? d : "";
      if (!aNeu && !dNeu) { banner("Nichts geändert."); return; }
      if (!terminSetzenDaten(m, aNeu, dNeu, lokalIso())) {
        banner("Diese Marke steht nicht in der Pitchliste."); return;
      }
      datenstandPersistieren();
      banner("Termin übernommen — die Kadenz bleibt unverändert.");
      bau();
    };
    tKnopf.onclick = () => {
      z.terminOffen = tForm.style.display === "none";
      tForm.style.display = z.terminOffen ? "" : "none";
    };
    // el(tag, klasse, TEXT) - das dritte Argument wird als textContent
    // gesetzt. Ein Element dort landet als "[object HTMLButtonElement]" in
    // der Anzeige (12.09. genau so passiert). Kinder gehoeren an append().
    const tZeile = el("div", "chips");
    tZeile.append(tSpeichern);
    tForm.append(
      el("div", "stand", "Nächster Schritt:"), tAktion, tListe,
      el("div", "stand", "Termin:"), tDatum,
      el("div", "stand", "… oder ab heute in Tagen:"), tPlus,
      tZeile,
      erklaerung("Termin ändern",
        "Gilt einmalig. Der Abstand für die folgenden Termine bleibt, wie " +
        "er ist — und dieser Termin wird als „von Hand gesetzt“ vermerkt, " +
        "damit ihn keine Nachrechnung überschreibt."));
    zeile.append(tKnopf);
    frag.append(zeile, tForm);
    if (!gestoppt) frag.append(abstand, danach);
    // Rückgängig nur für die letzte Aktion (Regel: keine Erstellen-
    // Funktion ohne Löschen-Funktion) — genau diese eine, sonst nichts
    const la = datenstand.letzteAktion;
    if (la && schluessel(la.name) === schluessel(m.name)) {
      frag.append(el("div", "stand",
        `Zuletzt eingetragen: ${la.aktion} (${la.zeit.replace("T", " ").slice(0, 16)})`));
      const rz = el("div", "chips");
      const rk = el("button", "chip", "↶ Rückgängig");
      rk.onclick = () => { rueckgaengig(m, la); bau(); };
      rz.append(rk);
      frag.append(rz);
    }
    return abschnitt("Nächster Schritt", frag);
  }
}

// -------------------------------------------------------------- Pitchliste

function heuteNull() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

// Zeitstempel in LOKALER Zeit (wie datenstand.py am PC) — toISOString()
// wäre UTC und läge 1-2 h daneben, der "neueste gewinnt"-Vergleich kippt.
// Graph liefert lastModifiedDateTime in UTC ("...Z"). Fuer die Anzeige in
// Ortszeit umrechnen - abgeschnitten stand dort bis zu 2 h und ein Tag
// daneben (Großtest 04.10.). Unlesbares bleibt wie es ist.
function utcAlsOrtszeit(z) {
  const t = Date.parse(String(z || ""));
  if (isNaN(t)) return String(z || "").slice(0, 16).replace("T", " ");
  const d = new Date(t);
  return new Date(t - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16).replace("T", " ");
}

function lokalIso() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString().slice(0, 19);
}

// v180 (Backlog 52): Stempel fuer datenstand.geaendert MIT Millisekunden.
// lokalIso() loest nur Sekunden auf: speichert die App online, verliert das
// Netz und speichert in DERSELBEN Sekunde noch einmal, tragen Cloud (alter
// Inhalt) und Geraet (neuer Inhalt) denselben Stempel - und beim Start
// gewann die Cloud, still. Gefunden vom Lasttest mit Persistenz (Seed 31337).
//
// Nur fuer den Datenstand-Stempel. Alle Vergleiche darauf sind
// Textvergleiche, und "…:05.123" sortiert richtig zwischen "…:05" und
// "…:06" - alte Stempel und die der PC-Werkzeuge (Sekunden) bleiben
// vergleichbar. EIN Date-Objekt fuer beides: aus zwei getrennten
// Aufrufen koennte ein Sekundenwechsel dazwischen "…:05.001" nach
// "…:05.999" erzeugen, also rueckwaerts.
// Immer spaeter als der letzte Stand (23.12.): geht die Uhr zurueck (Winterzeit,
// Reise), verloere ein neuer Eintrag sonst gegen den aelteren in OneDrive.
function stempelJetzt() {
  const d = new Date();
  const jetzt = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString().slice(0, 23);
  const sync = cloudSync();
  const letzter = [String((datenstand && datenstand.geaendert) || ""),
    sync ? sync.stempel : ""].sort().pop();
  const ms = letzter < jetzt ? NaN : Date.parse(letzter + "Z");
  return isNaN(ms) ? jetzt : new Date(ms + 1).toISOString().slice(0, 23);
}

// ISO-Datum (YYYY-MM-DD) heute + t Tage, in Lokalzeit gerechnet
// Tage-Eingaben sind nach oben offen (Feld type=number). Eine vertippte
// Riesenzahl liess toISOString() werfen - in erledigen() NACH dem Eintragen
// des Ereignisses, also mit halbem Zustand (Großtest 04.10.). Deshalb hier
// zentral begrenzt: 10 Jahre (3650 Tage) reichen fuer jeden Termin. Dieselbe
// Grenze steht in isoPlusTage, nutzungsrechtVerlaengern und tageFeld - als
// Zahl, weil die Pruefstaende einzelne Funktionen ausschneiden.
function isoInTagen(t) {
  const n = Number.isFinite(Number(t)) ? Math.trunc(Number(t)) : 0;
  const d = new Date();
  d.setDate(d.getDate() + Math.max(-3650, Math.min(3650, n)));
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString().slice(0, 10);
}

// Gegenstueck zu isoInTagen (v95): wie viele Tage liegen zwischen heute
// und einem ISO-Datum? Fuer das Datumsfeld im Erledigen-Bereich, das die
// Tage-Rechnerei ersetzt. Ueber Mitternacht der LOKALEN Zeit gerechnet -
// mit UTC-Millisekunden kaeme je nach Uhrzeit ein Tag zu viel oder zu
// wenig heraus. Rueckgabe null, wenn nichts Brauchbares dasteht.
// ACHTUNG: new Date(2026, 12, 99) wirft NICHT, sondern rollt still ins
// naechste Jahr weiter. Ohne die Rundlauf-Pruefung unten haette ein
// unsinniges Datum klaglos einen Termin ergeben - ein stiller Fehlschlag,
// der wie Erfolg aussieht. Deshalb: zurueckrechnen und vergleichen.
// Aufrufer seit v209: scanZustand() (Pausen-Ende im Scanner).
function tageBis(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ""))) return null;
  const [j, mo, t] = String(iso).split("-").map(Number);
  const ziel = new Date(j, mo - 1, t);
  if (isNaN(ziel.getTime()) || ziel.getFullYear() !== j ||
      ziel.getMonth() !== mo - 1 || ziel.getDate() !== t) return null;
  return Math.round((ziel - heuteNull()) / 86400000);
}

function deDatum(iso) { return String(iso).split("-").reverse().join("."); }

// Namens-Schlüssel wie _schluessel in Python: nur Buchstaben/Ziffern.
// Umlaute gefaltet - sonst ist "MyMüsli" (Book) eine andere Marke als
// "myMuesli" (Excel). Muss mit _schluessel in datenstand.py identisch bleiben.
function schluessel(name) {
  return String(name).toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]/g, "");
}

// v177: Eine Karte kann ein Markenobjekt zeigen, das der Import inzwischen
// ersetzt hat - die Liste wird erst am Laufende neu gezeichnet. Ein Sheet
// auf diesem alten Objekt schreibt ins Leere (S6-Szenario sheet_download,
// Variante "liste"). Deshalb beim Tippen frisch per Name holen. BEWUSST
// kein Rueckfall auf das alte Objekt (Codex): fehlt die Marke, ist die
// Liste veraltet - neu zeichnen statt ein Sheet ins Leere oeffnen.
// sheetPitch loest selbst frisch auf und braucht das nicht.
function markeFrischOeffnen(m, sheet) {
  const frisch = markeZuName(m.name);
  if (frisch) sheet(frisch); else render();
}

function markeZuName(name) {
  const s = schluessel(name);
  return ((datenstand && datenstand.marken) || []).find((m) => schluessel(m.name) === s) || null;
}

// Gibt es den Namen schon - ausser bei `ausser` selbst? Anlegen und
// Umbenennen (C4) pruefen nach derselben Regel.
function markeExistiert(name, ausser) {
  const s = schluessel(name);
  return ((datenstand && datenstand.marken) || []).some(
    (x) => x !== ausser && schluessel(x.name) === s);
}

// Die Pitchliste kommt seit v104 ausschliesslich aus dem Datenbestand.
//
// Bis v103 war der Snapshot die Grundlage, und der Datenstand legte sich
// nur dort darüber, wo die App selbst etwas geändert hatte. Die
// Snapshot-Zeilen stammen aber aus dem Blatt "Pitchliste" der
// Brand-Übersicht — einer Excel, die Andrea seit Monaten nicht mehr
// pflegt. Am 10.09. setzte ein Snapshot-Neubau `snap.erzeugt` neuer als
// jedes `geaendert` im Datenstand und verdeckte damit auf einen Schlag
// 48 Einträge: zehn Marken standen als "überfällig" da, obwohl ihr
// Word-Dokument stimmte (Calibar 07.09./Pitch statt 13.09./Follow up).
//
// Nachgemessen am echten Bestand vom 11.09., bevor der Schnitt kam:
// 52 Pitchzeilen im Datenstand gegen 47 in der Excel, und **keine
// einzige**, die es nur in der Excel gab. Der Datenstand ist eine echte
// Obermenge — beim Kappen geht keine Marke verloren.
//
// export_snapshot.py liest das Blatt seit v104 nicht mehr; die Excel ist
// damit reine Ausgabe (Tobias 10.09.: "Die Excel soll komplett raus. Das
// einzige was wir machen ist ein Export, aber die Daten kommen aus dem
// Datenbestand.").
// Steht die Marke SICHTBAR in der Pitchliste? EINE Regel fuer die Liste und
// den Nenner der Abschlussquote (v215, Tobias 01.11.: "in meiner Pitchliste
// sind 32 Marken"). Nicht verwechseln mit inPitchliste() (= hat eine
// Pitchzeile, Stufe 2 erledigt).
// D-Brands = inaktiv/Archiv bei Andrea (Tobias 01.09.): erscheinen nie in der
// Pitchliste - egal ob das D in der Pitchzeile oder im Brand Rating steht.
// Marken im Kundenbereich verschwinden ebenfalls (Release 6, seit v193 der
// ganze Kundenbereich - sonst stuende jede abgeschlossene Marke wieder
// drin, wichtigster Test in 2b). Gefiltert wird die ANSICHT, die Daten
// bleiben unangetastet.
// Darf die Marke ueberhaupt in der Pitchliste stehen (K13)? Eine Stelle fuer
// die Sicht und fuer die Ziel-Chips beim Abbrechen (Etappe 2).
function pitchlisteMoeglich(m) {
  const d = (r) => String(r || "").trim().toUpperCase() === "D";
  return Boolean(m && m.pitchliste && !d(m.pitchliste.rating) &&
    !(m.brandrating && d(m.brandrating.rating)));
}

// ------------------------------------------------ Kategorien (Andrea 23.12.)
// Zehn feste Kategorien statt 28 Schreibweisen. Eigene bleiben moeglich.
const KATEGORIEN = ["Selfcare", "Food", "Tech", "Home", "Schmuck & Accessoires",
  "Pflanzen", "Papeterie & Workspace", "DIY & Hobby", "Mode", "Familie & Freizeit"];
// Alte Schreibweise (klein, ohne "(Premium)") -> neue Kategorie.
const KATEGORIE_ALT = {
  "food / tech": "Food", "pflanzen / tech": "Pflanzen",
  "home / duftkerzen": "Home", "home / food": "Home", "home / garden": "Home",
  "home / küche": "Home", "home / möbel": "Home", "home / ordnung": "Home",
  "home / tech": "Home", "wasch / putzmittel": "Home",
  "schmuck": "Schmuck & Accessoires", "accessoires": "Schmuck & Accessoires",
  "accescoires": "Schmuck & Accessoires",
  "papeterie": "Papeterie & Workspace", "workspace": "Papeterie & Workspace",
  "diy": "DIY & Hobby", "diy / hobby": "DIY & Hobby",
  "mode / accessiores": "Mode", "kleidung": "Mode",
  "familie": "Familie & Freizeit", "outdoor": "Familie & Freizeit",
  "yoga": "Familie & Freizeit",
};
// Unbekanntes bleibt, wie es ist.
function kategorieNeu(alt) {
  const t = String(alt || "").trim();
  const k = t.replace(/\s*\(premium\)$/i, "").toLowerCase();
  return KATEGORIEN.find((x) => x.toLowerCase() === k) ||
    (Object.prototype.hasOwnProperty.call(KATEGORIE_ALT, k) ? KATEGORIE_ALT[k] : t);
}
// EINE Quelle fuer alle Ansichten: das Brand Rating. Die Kopie in der
// Pitchzeile zog beim Aendern nie mit (13 von 65 Marken wichen ab).
function kategorieVon(m) {
  return (m.brandrating && m.brandrating.kategorie) ||
    (m.pitchliste && m.pitchliste.kategorie) || "";
}
function kategorieSetzen(m, wert) {
  if (m.brandrating) m.brandrating.kategorie = wert;
  if (m.pitchliste) m.pitchliste.kategorie = wert;
}
// Was die einmalige Umstellung aendern wuerde; schreibt nichts.
function kategorienPlan(marken) {
  return (marken || []).map((m) => {
    const alt = kategorieVon(m), neu = kategorieNeu(alt);
    const kopie = m.pitchliste ? m.pitchliste.kategorie || "" : neu;
    return { m, alt, neu, kopie, premium: [alt, kopie].some((x) => /\(premium\)$/i.test(x.trim())) };
  // Premium ohne Brand Rating hat keinen Platz fuer den Merker: Kategorie bleibt (Codex 27.12., Fund 6)
  }).filter((x) => (x.alt !== x.neu || x.kopie !== x.neu) && !(x.premium && !x.m.brandrating));
}
function kategorienUmstellen(plan) {
  for (const x of plan) {
    kategorieSetzen(x.m, x.neu);
    const br = x.m.brandrating;
    if (x.premium && br && !/premium/i.test(br.notizen || ""))
      br.notizen = (br.notizen ? br.notizen + " · " : "") + "Premium";
  }
}

// Warum D? Eigenes Feld (brandrating.dgrund), das Rating selbst bleibt "D":
// Ordner, Pitchliste und Kennzahlen fragen genau diesen Buchstaben ab.
const D_GRUENDE = [
  ["D1", "D1 · 2× gepitcht, abgelehnt oder ohne Antwort"],
  ["D2", "D2 · passt aktuell nicht (Affiliate / Influencer)"],
  ["D3", "D3 · keine Lust zu pitchen"]];
function istD(rating) { return String(rating || "").trim().toUpperCase() === "D"; }
// In welchen Rating-Ordner gehoert das Book? D mit Grund -> D1/D2/D3, D ohne
// Grund bleibt direkt in "D Brands" (Tobias 23.12.).
function ratingOrdner(m) {
  const br = m.brandrating;
  if (!br) return "";
  return istD(br.rating) && /^D[1-3]$/.test(br.dgrund || "") ? br.dgrund : String(br.rating).trim();
}
// Nur ein Vorschlag, gespeichert wird erst mit "Speichern".
function dGrundVorschlag(m) {
  const ev = m.events || [];
  return ev.filter((e) => e && e.typ === "Pitch").length >= 2 &&
    !ev.some((e) => e && e.positiv) ? "D1" : "";
}

function sichtbarInPitchliste(m) {
  return pitchlisteMoeglich(m) && !imKundenbereich(m);
}

function pitchlisteAktuell() {
  return (datenstand ? datenstand.marken || [] : [])
    .filter(sichtbarInPitchliste)
    // `status` zuletzt: er wird aus den Ereignissen ueberlagert
    // (Etappe C, v167). Hier statt in pitchKarte/pitchPasst/Detail,
    // weil `p` keine Ereignisse traegt - eine Stelle statt vier.
    .map((m) => ({ name: m.name, ...m.pitchliste, kategorie: kategorieVon(m),
                   status: statusAnzeige(m) }));
}

// Ampel der Excel-Pitchliste, live gerechnet (Regeln siehe Projektnotiz):
// ueberfaellig oder <=7 Tage = rot, <=14 gelb, <=21 gruen, sonst neutral.
// Live statt im Export, damit ein alter Snapshot nicht die Ampel von
// gestern zeigt. Deckt bewusst auch ueberfaellig ab (Excel-Bug 2).
function ampel(datumIso, heute) {
  if (!datumIso) return { klasse: "grau", text: "kein Termin eingetragen", tage: null };
  const tage = Math.round((new Date(datumIso) - heute) / 86400000);
  if (tage < 0) {
    return { klasse: "rot",
             text: `überfällig seit ${-tage} ${tage === -1 ? "Tag" : "Tagen"}`, tage };
  }
  const text = tage === 0 ? "heute fällig"
    : tage === 1 ? "morgen fällig" : `fällig in ${tage} Tagen`;
  if (tage <= 7) return { klasse: "rot", text, tage };
  if (tage <= 14) return { klasse: "gelb", text, tage };
  if (tage <= 21) return { klasse: "gruen", text, tage };
  return { klasse: "neutral", text, tage };
}

// `alsAuftrag`: dieselbe Karte, andere Quelle (Tobias, 17.09.).
//
// In der Pitchliste kommen Schritt und Termin aus der Kadenz
// (naechste_aktion / datum_naechste_aktion), im Kundenauftrag aus der
// CHECKLISTE - und statt der Follow-ups steht dort die Prio. Follow-ups
// sagen im Auftrag nichts mehr: die Kadenz liegt still, die Zahl ist nur
// noch Vorgeschichte.
//
// Ein Parameter statt einer zweiten Kartenfunktion: die Karte ist sonst
// identisch, und zwei Fassungen waeren die Stelle, an der in sechs Monaten
// die eine gepflegt wird und die andere nicht.
function pitchKarte(p, alsAuftrag) {
  const karte = el("div", "karte ampel-" + p.klasse);
  const kopf = el("div", "kopf");
  kopf.append(el("span", "pill", p.kategorie || "—"),
              el("span", null, p.rating ? "Rating " + p.rating : ""));
  const quelle = alsAuftrag ? p.naechsterTermin : p.datum_naechste_aktion;
  const datum = quelle ? deDatum(quelle) : null;
  const kontext = alsAuftrag
    ? `${p.status || "—"} · ${p.prio ? "Prio " + p.prio : "ohne Prio"}` +
      (p.naechsterCheckText
        ? ` · Nächster Schritt: ${p.naechsterCheckText}` : "") +
      (p.kooperation ? ` · Kooperation: ${p.kooperation}` : "")
    : `${p.status || "—"} · Follow-ups: ${p.zaehler || "0"}` +
      (p.naechste_aktion ? ` · Nächster Schritt: ${schrittAnzeige(p.naechste_aktion,
        markeZuName(p.name))}` : "") +
      (p.kooperation ? ` · Kooperation: ${p.kooperation}` : "");
  // Ohne offenen Punkt mit Datum ist nichts mehr zu tun - das sagt die Karte
  // ausdruecklich, statt "kein Termin eingetragen" zu behaupten (Tobias).
  const fuss = p.fuss ? p.fuss              // v193: Archivkarte
    : alsAuftrag && !datum
    ? "Alle Punkte erledigt"
    : (datum ? `${datum} — ${p.text}` : p.text);
  karte.append(kopf, el("div", "titel", p.name),
    el("div", "kontext", kontext),
    el("div", "fuss", fuss));
  karte.classList.add("tippbar");
  karte.onclick = () => sheetPitch(p);
  return karte;
}

// Laufende Anzeigen + Werbebudget einer Marke. Steht als EINE Zelle
// ("2 (350)") im Brand Rating, nicht in der Pitchliste - deshalb ueber den
// Namen aus dem Datenstand geholt. Der Spaltenname wird tolerant gesucht,
// wie in extraSpalten(). Was nicht als Zahl lesbar ist ("keine Anzeigen")
// zaehlt als 0.
function adWerte(name) {
  const m = datenstand ? markeZuName(name) : null;
  const br = (m && m.brandrating) || {};
  const key = Object.keys(br).find((k) => k.toLowerCase().includes("paid ad"))
    || PAID_AD;
  const [anzeigen, budget] = paidAdTeile(br[key]);
  return { anzeigen: Number(anzeigen) || 0, budget: Number(budget) || 0 };
}

// Filterzustand der Pitchliste - bleibt beim Navigieren erhalten (wie zi).
// faellig: "" = alle, sonst max. Rest-Tage (ueberfaellig zaehlt immer mit).
const pf = { faellig: "", rating: [], kategorie: "", ad: "", budget: "",
             suche: "", sortierung: "" };

// Passt ein Pitchlisten-Eintrag zu den gerade gesetzten Filtern? `s` ist
// der kleingeschriebene Suchtext. Steht bewusst AUSSERHALB von
// renderPitchliste: eine Bedingung, die in einer Closure eingesperrt ist,
// kann test_v98.js nur nachbauen - und ein Test, der eine Kopie prueft,
// merkt nichts, wenn sich das Original aendert.
function pitchPasst(p, s) {
  return (pf.faellig === "" || (p.tage !== null && p.tage <= pf.faellig)) &&
    (!pf.rating.length || pf.rating.includes(p.rating)) &&
    (!pf.kategorie || p.kategorie === pf.kategorie) &&
    // ZWEI getrennte Fragen (v111, Tobias 11.09.), vorher eine:
    //   pf.ad     - laufen gerade Anzeigen?  (Anzahl > 0)
    //   pf.budget - ist ueberhaupt Budget hinterlegt?
    // Eine Marke kann "0 (830)" haben: Budget da, gerade nichts am Laufen.
    // Bis v110 fielen diese 19 Marken unter "Ohne Anzeigen" und sahen aus
    // wie tot; fuer die Budget-Frage war nur die Sortierung zustaendig.
    (!pf.ad || (pf.ad === "mit") === (p.ad.anzeigen > 0)) &&
    (!pf.budget || (pf.budget === "mit") === (p.ad.budget > 0)) &&
    (!s || [p.name, p.status, p.naechste_aktion, p.kooperation, p.kategorie]
      .join(" ").toLowerCase().includes(s));
}

// Dasselbe fuers Brand Rating.
function brandPasst(m, s) {
  const br = m.brandrating;
  // Suche gewinnt ueber den Book-Filter (Tobias 31.08.): wer gezielt nach
  // einer Marke sucht, soll sie auch finden, wenn "Ohne Brand-Book" die
  // abgehakten gerade ausblendet (wie in der Excel).
  const hat = Boolean(String(br.rating || "").trim());
  return (!bf.rating.length || bf.rating.includes(br.rating)) &&
    (!bf.hatRating || (bf.hatRating === "mit") === hat) &&
    (!bf.book || s || (bf.book === "mit") === Boolean(br.brandbook)) &&
    // Befuellt (v187, Tobias 30.09.): = Stufe 2 gedrueckt. Beide Chips
    // zeigen nur Marken MIT Book - "Nicht befuellt" ist Andreas
    // Arbeitsliste (Book da, noch nicht in der Pitchliste), keine zweite
    // Fassung von "Ohne Brand-Book". Suche gewinnt wie beim Book-Filter.
    (!bf.befuellt || s || (Boolean(br.brandbook) &&
      (bf.befuellt === "mit") === inPitchliste(m))) &&
    (!bf.fit || symAnzahl(br.brandfit) >= bf.fit) &&
    (!bf.geist || symAnzahl(br.begeisterung) >= bf.geist) &&
    (!bf.chance || symAnzahl(br.erfolgschance) >= bf.chance) &&
    (!bf.partner || (bf.partner === "ohne" ? !br.partnerart
                                           : br.partnerart === bf.partner)) &&
    (!bf.kategorie.length || bf.kategorie.includes(br.kategorie)) &&
    (!bf.dgrund || (istD(br.rating) &&
      (br.dgrund || "ohne") === bf.dgrund)) &&
    (!s || [m.name, br.status, br.kategorie, br.notizen]
      .join(" ").toLowerCase().includes(s));
}

// Eine Chip-Reihe fuer einen Filter: aktiven Chip nochmal antippen = aus.
// Zeichnet nur die Ergebnisliste neu (neuzeichnen), nie die ganze Ansicht -
// sonst springt die gescrollte Chip-Leiste zurueck an den Anfang.
function chipFilter(paare, aktiv, setzen, neuzeichnen, mehrfach) {
  const zeile = el("div", "chips");
  // `stand` ist die Wahrheit, solange das Sheet offen ist - der Aufrufer
  // bekommt sie ueber setzen(). Beim Umschalten wird `stand` immer NEU
  // zugewiesen (filter/spread), nie an Ort und Stelle veraendert - deshalb
  // reicht die Referenz und es braucht keine Schutzkopie. Der Mutations-
  // test hat genau das gezeigt: die Kopie war nicht zu Fall zu bringen.
  let stand = mehrfach ? (aktiv || []) : aktiv;
  const an = (w) => (mehrfach ? stand.includes(w) : w === stand);
  paare.forEach(([wert, label]) => {
    const chip = el("button", "chip" + (an(wert) ? " aktiv" : ""), label);
    chip.onclick = () => {
      stand = mehrfach
        ? (stand.includes(wert) ? stand.filter((w) => w !== wert)
                                : [...stand, wert])
        : (chip.classList.contains("aktiv") ? "" : wert);
      setzen(stand);
      [...zeile.children].forEach(
        (c, i) => c.classList.toggle("aktiv", an(paare[i][0])));
      neuzeichnen();
    };
    zeile.append(chip);
  });
  return zeile;
}

// Ist ein Filterwert gesetzt? Ein leeres Array ist truthy - ohne diese
// Funktion zaehlte ein unbenutzter Mehrfachfilter als "1 aktiv".
function gesetzt(w) {
  return Array.isArray(w) ? w.length > 0 : Boolean(w);
}

// Eine Filtergruppe: Titelzeile, die Chips klappen erst beim Antippen auf.
// Das Auf/Zu macht <details> selbst - kein eigener Zustand, kein Rerender.
// Der aktive Wert steht im Titel, damit man ihn auch zugeklappt sieht; eine
// Gruppe mit aktivem Filter startet aufgeklappt. Grund (Tobias 08.09.): das
// Filter-Sheet stapelte bis zu 5 Chip-Reihen OHNE Ueberschrift - mit den
// naechsten Filtern waeren es 7, und man haette raten muessen, welcher Chip
// zu welchem Thema gehoert.
function filterGruppe(titel, paare, holen, setzen, neuzeichnen, mehrfach) {
  const d = el("details", "fgruppe");
  const kopf = el("summary");
  // Titel und aktiver Wert in EIGENEN Spans, nicht als ein Text (v99):
  // sonst laesst sich der Wert nicht anders auszeichnen als die
  // Ueberschrift und die Zeile liest sich als ein einziger langer Titel.
  // Den Mittelpunkt setzt die CSS (.fwert:not(:empty)::before).
  const wertText = el("span", "fwert");
  kopf.append(el("span", null, titel), wertText);
  const label = (w) => (paare.find(([x]) => x === w) || [, w])[1];
  const beschriften = () => {
    const w = holen();
    const text = Array.isArray(w) ? w.map(label).join(", ") : label(w);
    wertText.textContent = gesetzt(w) && text ? text : "";
  };
  beschriften();
  // Alle Gruppen offen (v101, Tobias 09.09.: "immer noch normaler Text
  // in Zeilen"). v98 klappte sie zu, damit 7 Gruppen keine Wand aus
  // Chips ergeben - aber zugeklappt sieht man gar nicht, DASS da Chips
  // sind. Ueberschrift und Trennlinie ordnen sie auch offen zu; wer
  // aufraeumen will, klappt einzeln zu. Das Sheet scrollt ohnehin.
  d.open = true;
  d.append(kopf, chipFilter(paare, holen(),
    (w) => { setzen(w); beschriften(); }, neuzeichnen, mehrfach));
  return d;
}

// ---------------------------------------------------------- Sortierung
// Sortierbar nach denselben Kriterien, nach denen auch gefiltert wird
// (Tobias 01.09.). "" ist immer die Standard-Sortierung der Liste -
// der erste Chip ist damit gleichzeitig der Zuruecksetzen-Knopf.
const SORT_PITCH = [["", "Dringlichkeit"], ["name", "Name A–Z"],
                    ["rating", "Rating"], ["kategorie", "Kategorie"],
                    ["budget", "Werbebudget (hoch → niedrig)"],
                    ["budget_auf", "Werbebudget (niedrig → hoch)"]];
const SORT_BRAND = [["", "Name A–Z"], ["rating", "Rating"],
                    ["kategorie", "Kategorie"],
                    ["book", "Brand-Book"], ["fit", "Brand Fit"],
                    ["geist", "Begeisterung"], ["chance", "Erfolgschance"],
                    ["erstellt", "Erstellt (neueste zuerst)"]];

const nameVgl = (a, b) => String(a).localeCompare(String(b), "de");

// Vergleich nach einem Schluessel. Leere Werte landen IMMER am Ende (auch
// beim Absteigend-Sortieren) - eine Marke ohne Rating soll die Liste nicht
// anfuehren. Gleichstand wird alphabetisch aufgeloest, damit die Reihenfolge
// stabil und nachvollziehbar bleibt.
function nachSchluessel(schl, absteigend) {
  return (a, b) => {
    const x = schl(a), y = schl(b);
    const xLeer = x === "" || x === null || x === undefined;
    const yLeer = y === "" || y === null || y === undefined;
    if (xLeer && yLeer) return nameVgl(a.name, b.name);
    if (xLeer) return 1;
    if (yLeer) return -1;
    let d = (typeof x === "number" && typeof y === "number")
      ? x - y : nameVgl(x, y);
    if (absteigend) d = -d;
    return d || nameVgl(a.name, b.name);
  };
}

function sortierePitch(liste, art) {
  const k = [...liste];
  if (art === "name") return k.sort((a, b) => nameVgl(a.name, b.name));
  if (art === "rating") return k.sort(nachSchluessel((p) => p.rating));
  if (art === "kategorie") return k.sort(nachSchluessel((p) => p.kategorie));
  // Kein Budget bekannt -> "" statt 0, damit diese Marken in BEIDE
  // Richtungen hinten landen (nachSchluessel sortiert Leeres immer ans
  // Ende). Sonst fuehrten die Marken ohne Budget die aufsteigende Liste an.
  if (art === "budget")
    return k.sort(nachSchluessel((p) => p.ad.budget || "", true));
  if (art === "budget_auf")
    return k.sort(nachSchluessel((p) => p.ad.budget || ""));
  // Standard: Dringlichkeit, ohne Termin ans Ende
  return k.sort((a, b) => (a.tage === null ? 1e9 : a.tage) -
                          (b.tage === null ? 1e9 : b.tage));
}

function sortiereBrand(liste, art) {
  const k = [...liste];
  const skala = (feld) => (m) => symAnzahl(m.brandrating[feld]);
  if (art === "rating") return k.sort(nachSchluessel((m) => m.brandrating.rating));
  if (art === "kategorie")
    return k.sort(nachSchluessel((m) => m.brandrating.kategorie));
  if (art === "book")   // ohne Book zuerst - das ist die Arbeitsliste
    return k.sort(nachSchluessel((m) => (m.brandrating.brandbook ? 1 : 0)));
  if (art === "fit") return k.sort(nachSchluessel(skala("brandfit"), true));
  if (art === "geist") return k.sort(nachSchluessel(skala("begeisterung"), true));
  if (art === "chance") return k.sort(nachSchluessel(skala("erfolgschance"), true));
  // Erstell-Datum (Tobias 02.09.): nur App-angelegte Brands haben ein
  // "erstellt" - Andreas gewachsene Excel-Brands landen deshalb am Ende
  // (nachSchluessel sortiert Leerwerte immer nach hinten).
  if (art === "erstellt") return k.sort(nachSchluessel((m) => m.erstellt || "", true));
  return k.sort((a, b) => nameVgl(a.name, b.name));
}

// Knopf + Sheet, gleiche Mechanik wie der Filter-Knopf daneben.
// `liste`: unter diesem Namen merkt sich das Geraet die Wahl (Tobias 23.12.).
function sortierKnopf(liste, optionen, holen, setzen, zeichnen) {
  const btn = el("button", "chip");
  btn.onclick = () => {
    const wrap = el("div");
    const reihe = chipFilter(optionen, holen(), (w) => {
      setzen(w);
      einstSpeichern({ sortierung: { ...einst.sortierung, [liste]: w } });
    }, zeichnen);
    reihe.className += " untereinander";   // Andrea 23.12.
    wrap.append(reihe);
    sheetOeffnen("Sortierung", wrap);
  };
  return btn;
}

// Sortier-Knopf traegt "Sortieren" wie der Filter-Knopf "Filter" (Tobias,
// 03.10.). Die gewaehlte Art steht nur dabei, wenn sie vom Standard abweicht;
// die Zaehlerzeile nennt sie ohnehin.
function sortKnopfText(optionen, art) {
  return "⇅ Sortieren" + (art ? " · " + sortLabel(optionen, art) : "");
}

// Beschriftung des Sortier-Knopfs + Text fuer die Zaehlerzeile
function sortLabel(optionen, art) {
  const treffer = optionen.find(([w]) => w === art);
  return (treffer || optionen[0])[1];
}

function renderPitchliste() {
  kopfzeile("Pitchliste", true);
  const c = document.getElementById("inhalt");
  c.innerHTML = "";
  const heute = heuteNull();
  const alle = pitchlisteAktuell()
    .map((p) => ({ ...p, ...ampel(p.datum_naechste_aktion, heute),
                   ad: adWerte(p.name) }));
  if (!alle.length) {
    c.append(el("div", "leerzustand",
      "Noch keine Pitchlisten-Einträge im Datenbestand — "
      + "App einmal schließen und neu öffnen."));
    return;
  }

  // Suchfeld bleibt direkt erreichbar; die Filter-Chips (Faellig / Rating /
  // Kategorie) wohnen wie im Dashboard in einem Sheet hinter einem Knopf
  // (Tobias 30.08.: "sonst wird alles zu unuebersichtlich").
  const suche = el("input", "suche");
  suche.type = "search";
  suche.placeholder = "Suchen (Name, Status, Kooperation …)";
  suche.value = pf.suche;
  suche.oninput = () => { pf.suche = suche.value; zeichnen(); };
  c.append(suche);

  // "Neue Brand" wohnt seit v32 im Brand Rating (Andreas Workflow:
  // Brands entstehen dort, nicht in der Pitchliste)
  const knopfZeile = el("div", "chips");
  const filterBtn = el("button", "chip");
  filterBtn.onclick = () => {
    const wrap = el("div");
    wrap.append(filterGruppe("Fällig",
      [["", "Alle"], [7, "≤ 7 Tage"], [14, "≤ 14 Tage"]],
      () => pf.faellig, (w) => { pf.faellig = w; }, zeichnen));
    const ratings =
      [...new Set(alle.map((p) => p.rating).filter(Boolean))].sort();
    if (ratings.length > 1) {
      wrap.append(filterGruppe("Rating", ratings.map((r) => [r, r]),
        () => pf.rating, (w) => { pf.rating = w; }, zeichnen, true));
    }
    const kategorien =
      [...new Set(alle.map((p) => p.kategorie).filter(Boolean))].sort();
    if (kategorien.length > 1) {
      wrap.append(filterGruppe("Kategorie", kategorien.map((k) => [k, k]),
        () => pf.kategorie, (w) => { pf.kategorie = w; }, zeichnen));
    }
    // Zwei Gruppen statt einer (v111). "Ad-Aktivität" sagte nicht, worueber
    // gefiltert wird - ausgewertet wird die ANZAHL laufender Anzeigen in der
    // Werbebibliothek. Beschriftung "Werbeanzeigen" (Tobias 12.09.), damit
    // sie mit "Werbebudget" ein Paar bildet. Das Budget ist eine eigene Frage und hat jetzt eine
    // eigene Gruppe; vorher war dafuer nur die Sortierung zustaendig.
    wrap.append(filterGruppe("Werbeanzeigen",
      [["mit", "Mit laufenden Anzeigen"], ["ohne", "Ohne Anzeigen"]],
      () => pf.ad, (w) => { pf.ad = w; }, zeichnen));
    wrap.append(filterGruppe("Werbebudget",
      [["mit", "Mit Budget"], ["ohne", "Ohne Budget"]],
      () => pf.budget, (w) => { pf.budget = w; }, zeichnen));
    sheetOeffnen("Filter", wrap);
  };
  const sortBtn = sortierKnopf("pitch", SORT_PITCH, () => pf.sortierung,
    (w) => { pf.sortierung = w; }, () => zeichnen());
  knopfZeile.append(filterBtn, sortBtn);
  c.append(knopfZeile);

  // Zaehler + Karten werden beim Tippen im Suchfeld neu gezeichnet, ohne
  // die ganze Ansicht zu rendern (sonst verliert das Suchfeld den Fokus)
  const rumpf = el("div");
  c.append(rumpf);
  zeichnen();

  function zeichnen() {
    const n = [pf.faellig, pf.rating, pf.kategorie, pf.ad, pf.budget]
      .filter(gesetzt).length;
    filterBtn.textContent = "⛭ Filter" + (n ? ` · ${n} aktiv` : "");
    filterBtn.classList.toggle("aktiv", n > 0);
    sortBtn.textContent = sortKnopfText(SORT_PITCH, pf.sortierung);
    sortBtn.classList.toggle("aktiv", Boolean(pf.sortierung));
    const s = pf.suche.trim().toLowerCase();
    const gefiltert = alle.filter((p) => pitchPasst(p, s));
    const liste = sortierePitch(gefiltert, pf.sortierung);
    rumpf.innerHTML = "";
    // Zaehler und Liste aus derselben Bedingung (Briefing Abschnitt 4.9)
    const rot = liste.filter((p) => p.klasse === "rot").length;
    rumpf.append(el("div", "stand",
      `${liste.length} von ${alle.length} Marken · ${rot} fällig/überfällig · ` +
      `sortiert nach ${sortLabel(SORT_PITCH, pf.sortierung)}`));
    if (!liste.length) {
      rumpf.append(el("div", "leerzustand", "Nichts passt zu den Filtern."));
      return;
    }
    // Eigene Sektion fuer frisch uebertragene Pitches (Tobias 31.08. spät):
    // ohne Termin UND ohne bisherigen Kontakt = wartet auf sein Startdatum.
    // Ohne die Sektion gingen Neue in der Gesamtliste unter. Excel-Marken
    // ohne Termin, aber MIT Kontakt-Historie bleiben in der Hauptliste.
    const neu = liste.filter((p) => !p.datum_naechste_aktion && !p.letzter_kontakt);
    if (neu.length) {
      rumpf.append(el("div", "abschnitt",
        `🆕 Neu — Startdatum setzen (${neu.length})`));
      const nk = el("div", "karten");
      for (const p of neu) {
        const k = pitchKarte(p);
        k.classList.add("neu");
        nk.append(k);
      }
      rumpf.append(nk, el("div", "abschnitt", "Wiedervorlage"));
    }
    const karten = el("div", "karten");
    for (const p of liste) if (!neu.includes(p)) karten.append(pitchKarte(p));
    rumpf.append(karten);
  }
}

// ------------------------------------------------- Kundenauftraege (v132)
//
// Die Liste zeigt dieselben Karten wie die Pitchliste - pitchKarte() wird
// 1:1 wiederverwendet, und ein Tipp oeffnet dasselbe sheetPitch(). Das geht
// nur, weil m.pitchliste beim Verschieben STEHEN bleibt (Schritt 16); haetten
// wir sie ersetzt, braeuchte es hier eine zweite Kartenart und ein zweites
// Sheet.
//
// Bewusst OHNE Filter-Chips (Rating/Kategorie/Anzeigen/Budget): das sind
// Pitch-Fragen. Ein Kundenauftrag wird nach Name, Zeitpunkt oder Prioritaet
// gesucht, und die Liste ist kurz. Kommt der Bedarf, ist filterGruppe() da.
function kundenauftraegeAktuell() {
  return (datenstand ? datenstand.marken || [] : [])
    .filter((m) => m.kundenauftrag)
    .map((m) => {
      // Termin und Schritt werden ABGELEITET, nicht nach m.pitchliste
      // zurueckgeschrieben. Zwei Quellen fuer denselben Termin synchron zu
      // halten waere ein Zustand mehr, der auseinanderlaufen kann.
      const cp = naechsterCheckpunkt(m.kundenauftrag);
      // status = Auftragsstatus als Text (v192), nicht der Pitch-Status: der
      // sagt im Auftrag nichts mehr. statusFehlt (v233, E11) ist das Merkmal
      // fuer den Filter "ohne Status" - "Status fehlt" steht NUR hier, nicht in
      // auftragStatusText (Archiv und Verlauf bleiben bei "offen", Codex F3 #3).
      const fehlt = !statusGueltig(m.kundenauftrag);
      return { name: m.name, ...m.pitchliste, ...m.kundenauftrag,
               kategorie: kategorieVon(m),
               status: fehlt ? "Status fehlt" : auftragStatusText(m.kundenauftrag.status),
               statusFehlt: fehlt,
               naechsterTermin: cp ? cp.datum : "",
               naechsterCheckText: cp ? cp.text : "" };
    });
}

// Archiv = Liste JE AUFTRAG (v197), nicht je Marke: Landpark Auftrag 1
// steht hier, auch wenn Auftrag 2 gerade laeuft. Quelle ist m.auftraege,
// unabhaengig vom aktuellen Zweig der Marke. Klick oeffnet die Marke in
// ihrem heutigen Zustand (sheetPitch liest m frisch).
// v233: "zurueck" ist wieder in Gebrauch (Abbruch -> Pitchliste); auch die
// Alteintraege v193-v196 lesen sich so - auch damals ein Ende ohne Abschluss.
const AUSGANG_TEXT = { abgeschlossen: "abgeschlossen", kundenpflege: "abgeschlossen",
                       zurueck: "abgebrochen → Pitchliste" };
function ausgangText(a) {
  if (a.ausgang === "abgebrochen") return { kundenpflege: "abgebrochen → Kundenpflege",
    ruhend: "abgebrochen, Marke ruht" }[a.ziel] || "abgebrochen";
  return AUSGANG_TEXT[a.ausgang] || "beendet";
}
function archivAktuell() {
  if (!archivSichtbar()) return [];        // Einstellung "Archiv aus" (v197)
  return (datenstand ? datenstand.marken || [] : []).flatMap((m) =>
    (m.auftraege || []).filter(Boolean).map((a) => ({
      name: m.name, ...m.pitchliste, kategorie: kategorieVon(m), prio: a.prio == null ? null : a.prio,
      seit: a.ende, status: auftragStatusText(a.status),
      naechsterTermin: "", naechsterCheckText: "", ausgang: ausgangText(a),
      fuss: `Auftrag ${a.kennung || 1} · ${ausgangText(a)} am ${a.ende || "—"}` })));
}

// Kundenpflege (v194, R3). Termin und Text kommen aus ihrer Checkliste wie
// beim Auftrag (naechsterCheckpunkt), daraus rechnet die Ampel der Karte.
function kundenpflegeAktuell() {
  return (datenstand ? datenstand.marken || [] : [])
    .filter((m) => m.kundenpflege)
    .map((m) => {
      const cp = naechsterCheckpunkt(m.kundenpflege);
      return { name: m.name, ...m.pitchliste, prio: null, seit: m.kundenpflege.seit,
               status: "seit " + (m.kundenpflege.seit || "—"),
               naechsterTermin: cp ? cp.datum : "", naechsterCheckText: cp ? cp.text : "" };
    });
}

// Bewusst schlicht (ponytail): Liste nach naechstem Termin, keine Filter.
// Die Kundenpflege ist kurz; Filter kommen, wenn sie lang wird.
function renderKundenpflege() {
  kopfzeile("Kundenpflege", true);
  const c = document.getElementById("inhalt");
  c.innerHTML = "";
  const heute = heuteNull();
  const alle = sortiereKunden(kundenpflegeAktuell()
    .map((p) => ({ ...p, ...ampel(p.naechsterTermin || "", heute) })), "");
  if (!alle.length) {
    c.append(el("div", "leerzustand",
      "Noch niemand in der Kundenpflege. Marken kommen hierher über " +
      "„✓ Abgeschlossen“ im Kundenauftrag oder wenn ein Auftrag abgebrochen wird."));
    return;
  }
  const karten = el("div", "karten");
  for (const p of alle) karten.append(pitchKarte(p, true));
  c.append(el("div", "stand", `${alle.length} in der Kundenpflege · sortiert nach nächstem Termin`),
           karten);
}

// EIGENER Filterzustand, nicht der `pf` der Pitchliste. Genau diese
// geteilte Variable hat am 17.09. die Auftragsliste zerlegt: ein dort
// gesetzter Anzeigen-Filter warf hier einen TypeError, ein
// Faelligkeitsfilter leerte die Liste still.
const kf = { suche: "", sortierung: "", prio: "", faellig: "", status: "",
             ausgang: "",       // v233: nur im Archiv
             archiv: false };   // v193: Umschalter Aktiv / Archiv

// EIGENE Suche statt pitchPasst() - gefunden beim Audit 17.09., zweifach
// reproduziert:
//
//   * pitchPasst liest p.ad.anzeigen. renderKundenauftraege haengt kein
//     ad-Feld an (renderPitchliste schon). Hatte Andrea in der Pitchliste
//     "Mit Anzeigen" gesetzt, warf der Filter einen TypeError mitten im
//     Zeichnen: Suchfeld und Sortierknopf blieben stehen, darunter nichts,
//     keine Meldung.
//   * pf ist MODULWEIT und ueberlebt den Ansichtswechsel. Mit "faellig <= 7"
//     verschwanden ALLE Auftraege, weil eine stillgelegte Marke
//     datum_naechste_aktion:"" hat -> ampel liefert tage:null.
//
// In den Kundenauftraegen gibt es bewusst keine Filter-Chips. Damit hatte
// Andrea keinen Bedienweg, den Filter ueberhaupt zu sehen - geschweige denn
// ihn zu loeschen. Diese Ansicht filtert deshalb NUR ueber ihr eigenes
// Suchfeld.
function kundenPasst(p, s) {
  // Prio: "1"/"2"/"3" oder "ohne". Ein Auftrag ohne Einordnung ist eine
  // eigene Gruppe, nicht "alle".
  if (kf.prio) {
    const hat = p.prio == null || p.prio === "" ? "ohne" : String(p.prio);
    if (hat !== kf.prio) return false;
  }
  // v233: "offen" heisst jetzt "ohne Status" - aktive Karten ueber das
  // Merkmal statusFehlt, Archivkarten wie bisher ueber den Text (Codex F3 R2).
  if (kf.status && !(kf.status === "offen" ? p.statusFehlt || p.status === "offen"
                                           : p.status === auftragStatusText(kf.status)))
    return false;
  // Ausgang nur im Archiv; ein im Archiv gesetzter Filter leert "Aktiv" nicht
  if (kf.ausgang && kf.archiv && !String(p.ausgang || "").startsWith(kf.ausgang))
    return false;
  // Faelligkeit rechnet auf dem CHECKLISTEN-Termin (p.tage kommt aus
  // ampel(naechsterTermin)). Ohne offenen Termin faellt der Auftrag aus
  // jedem Faelligkeitsfilter - dort ist nichts zu tun.
  // Im Archiv gibt es keine Termine - ein Faelligkeitsfilter aus "Aktiv"
  // leerte sonst die ganze Archiv-Ansicht (Code-Review 02.10.). Die Gruppe
  // wird dort auch nicht angeboten.
  if (kf.faellig !== "" && !kf.archiv && (p.tage === null || p.tage > kf.faellig)) {
    return false;
  }
  if (!s) return true;
  return [p.name, p.status, p.naechsterCheckText, p.kooperation, p.kategorie, p.fuss]
    .join(" ").toLowerCase().includes(s);
}
const SORT_KUNDEN = [["", "Nächster Termin"], ["verschoben", "Zuletzt verschoben"],
                     ["name", "Name A–Z"], ["prio", "Priorität"]];

// Ohne Prioritaet ans Ende (9 als Ersatzwert), nicht an den Anfang: eine
// noch nicht eingeordnete Marke ist keine wichtige Marke.
function sortiereKunden(liste, art) {
  const l = [...liste];
  if (art === "name") return l.sort((a, b) => nameVgl(a.name, b.name));
  if (art === "prio") {
    return l.sort((a, b) => (Number(a.prio) || 9) - (Number(b.prio) || 9) ||
                            nameVgl(a.name, b.name));
  }
  if (art === "verschoben") {
    const wann = (x) => (x.seit ? datumWert(x.seit) : -1);
    return l.sort((a, b) => wann(b) - wann(a) || nameVgl(a.name, b.name));
  }
  // Voreinstellung: naechster Termin aus der Checkliste, frueheste zuerst.
  // Auftraege ohne offenen Termin ans Ende - dort ist nichts zu tun.
  {
    const wann = (x) => (x.naechsterTermin ? datumWert(x.naechsterTermin) : 1e13);
    return l.sort((a, b) => wann(a) - wann(b) || nameVgl(a.name, b.name));
  }
  // datumWert() schiebt Unlesbares mit 1e12 ans Ende - bei ABSTEIGENDER
  // Sortierung landet es damit ganz vorn. Ein Auftrag ohne `seit` fuehrte
  // die Liste an (Audit 17.09., reproduziert).
  const wann = (x) => (x.seit ? datumWert(x.seit) : -1);
  return l.sort((a, b) => wann(b) - wann(a) || nameVgl(a.name, b.name));
}

function renderKundenauftraege() {
  kopfzeile("Kundenaufträge", true);
  const c = document.getElementById("inhalt");
  c.innerHTML = "";
  const heute = heuteNull();
  // Die Ampel rechnet auf dem Checklisten-Termin, nicht auf der Kadenz -
  // die liegt im Auftrag still.
  // Umschalter Aktiv / Archiv (v193, Entscheidung 9). Nur sichtbar, wenn es
  // ein Archiv gibt; ist es leer geworden, zurueck auf Aktiv.
  // v197: Archiv ausgeschaltet -> auch die Ansicht zurueck auf Aktiv, sonst
  // klemmte sie ohne Umschalter im Archiv fest (Codex).
  const archiv = archivAktuell(), laufend = kundenauftraegeAktuell();
  if (!archiv.length) kf.archiv = false;
  else {
    const u = el("div", "chips");
    for (const [wert, text] of [[false, "Aktiv (" + laufend.length + ")"],
                                [true, "Archiv (" + archiv.length + ")"]]) {
      const k = el("button", kf.archiv === wert ? "chip aktiv" : "chip", text);
      k.onclick = () => { kf.archiv = wert; renderKundenauftraege(); };
      u.append(k);
    }
    c.append(u);
  }
  const alle = (kf.archiv ? archiv : laufend)
    .map((p) => ({ ...p, ...ampel(p.naechsterTermin || "", heute) }));
  // "+ Kunde" (v188, Backlog 54) - auch bei leerer Liste, sonst kaeme man
  // an den ersten von Hand angelegten Auftrag gar nicht heran.
  const neuBtn = el("button", "chip", "＋ Kunde");
  neuBtn.onclick = sheetNeuerKunde;
  if (!alle.length) {
    const z = el("div", "chips");
    z.append(neuBtn);
    c.append(z, el("div", "leerzustand",
      "Noch keine Kundenaufträge. Marken kommen hierher über " +
      "„→ in Kundenaufträge“ nach einer Antwort „Gespräch“ oder " +
      "„Interesse“ oder von Hand über „＋ Kunde“."));
    return;
  }
  const suche = el("input", "suche");
  suche.type = "search";
  suche.placeholder = "Suchen (Name, Status …)";
  suche.value = kf.suche;
  suche.oninput = () => { kf.suche = suche.value; zeichnen(); };
  c.append(suche);

  const knopfZeile = el("div", "chips");
  // Filter mit denselben Groessen wie die Sortierung (Tobias, 17.09.):
  // Prio und naechster Termin. Der Name bleibt dem Suchfeld vorbehalten.
  const filterBtn = el("button", "chip");
  filterBtn.onclick = () => {
    const w = el("div");
    w.append(filterGruppe("Priorität",
      [["1", "Prio 1"], ["2", "Prio 2"], ["3", "Prio 3"], ["ohne", "ohne Prio"]],
      () => kf.prio, (x) => { kf.prio = x; }, zeichnen));
    w.append(filterGruppe("Status", [["offen", "ohne Status"], ...AUFTRAG_STATUS],
      () => kf.status, (x) => { kf.status = x; }, zeichnen));
    if (kf.archiv) w.append(filterGruppe("Ausgang",
      [["abgeschlossen", "abgeschlossen"], ["abgebrochen", "abgebrochen"]],
      () => kf.ausgang, (x) => { kf.ausgang = x; }, zeichnen));
    if (!kf.archiv) w.append(filterGruppe("Nächster Termin",
      [[0, "fällig"], [7, "≤ 7 Tage"], [14, "≤ 14 Tage"]],
      () => kf.faellig, (x) => { kf.faellig = x; }, zeichnen));
    sheetOeffnen("Filter", w);
  };
  const sortBtn = sortierKnopf("kunden", SORT_KUNDEN, () => kf.sortierung,
    (w) => { kf.sortierung = w; }, () => zeichnen());
  knopfZeile.append(neuBtn, filterBtn, sortBtn);
  c.append(knopfZeile);

  const rumpf = el("div");
  c.append(rumpf);
  zeichnen();

  function zeichnen() {
    const aktiv = [kf.prio, kf.status, kf.archiv ? "" : kf.faellig,
                   kf.archiv ? kf.ausgang : ""].filter(gesetzt).length;
    filterBtn.textContent = "⛭ Filter" + (aktiv ? ` · ${aktiv} aktiv` : "");
    filterBtn.classList.toggle("aktiv", aktiv > 0);
    sortBtn.textContent = sortKnopfText(SORT_KUNDEN, kf.sortierung);
    sortBtn.classList.toggle("aktiv", Boolean(kf.sortierung));
    const s = kf.suche.trim().toLowerCase();
    const liste = sortiereKunden(alle.filter((p) => kundenPasst(p, s)),
                                 kf.sortierung);
    rumpf.innerHTML = "";
    rumpf.append(el("div", "stand",
      `${liste.length} von ${alle.length} Aufträgen · sortiert nach ` +
      sortLabel(SORT_KUNDEN, kf.sortierung)));
    if (!liste.length) {
      rumpf.append(el("div", "leerzustand", aktiv
        ? "Nichts passt zu den Filtern."
        : "Nichts passt zur Suche."));
      return;
    }
    const karten = el("div", "karten");
    for (const p of liste) karten.append(pitchKarte(p, true));
    rumpf.append(karten);
  }
}

// Gesamtliste Nutzungsrechte (v200, Backlog 59). Eigener Filterzustand
// (Lehre aus `pf`/`kf`, 17.09.). Abgelaufene sind beim Oeffnen
// ausgeblendet, ein Knopf blendet sie zu (Tobias, 03.10.).
const nf = { suche: "", sortierung: "", zustand: "", art: "", abgelaufen: false };

function renderNutzungsrechte() {
  kopfzeile("Nutzungsrechte", true);
  const c = document.getElementById("inhalt");
  c.innerHTML = "";
  const alle = alleNutzungsrechte();
  if (!alle.length) {
    c.append(el("div", "leerzustand",
      "Noch keine Nutzungsrechte. Sie entstehen im Brand-Sheet einer " +
      "Kundenmarke, Reiter „Nutzungsrechte“ → „＋ Nutzungsrecht erstellen“."));
    return;
  }
  const suche = el("input", "suche");
  suche.type = "search";
  suche.placeholder = "Suchen (Marke)";
  suche.value = nf.suche;
  suche.oninput = () => { nf.suche = suche.value; zeichnen(); };
  c.append(suche);

  const filterBtn = el("button", "chip");
  filterBtn.onclick = () => {
    const w = el("div");
    w.append(filterGruppe("Zustand", [["aktiv", "aktiv"], ["laeuft-ab", "läuft bald ab"]],
      () => nf.zustand, (x) => { nf.zustand = x; }, zeichnen));
    w.append(filterGruppe("Art", NR_ARTEN,
      () => nf.art, (x) => { nf.art = x; }, zeichnen));
    sheetOeffnen("Filter", w);
  };
  const sortBtn = sortierKnopf("rechte", SORT_NR, () => nf.sortierung,
    (w) => { nf.sortierung = w; }, () => zeichnen());
  const abgelaufen = alle.filter((x) => x.zustand === "abgelaufen").length;
  const abBtn = el("button", "chip");
  abBtn.onclick = () => { nf.abgelaufen = !nf.abgelaufen; zeichnen(); };
  const knopfZeile = el("div", "chips");
  knopfZeile.append(filterBtn, sortBtn);
  if (abgelaufen) knopfZeile.append(abBtn);
  c.append(knopfZeile);

  const rumpf = el("div");
  c.append(rumpf);
  zeichnen();

  function zeichnen() {
    const aktiv = [nf.zustand, nf.art].filter(gesetzt).length;
    filterBtn.textContent = "⛭ Filter" + (aktiv ? ` · ${aktiv} aktiv` : "");
    filterBtn.classList.toggle("aktiv", aktiv > 0);
    sortBtn.textContent = sortKnopfText(SORT_NR, nf.sortierung);
    sortBtn.classList.toggle("aktiv", Boolean(nf.sortierung));
    abBtn.textContent = (nf.abgelaufen ? "Abgelaufene ausblenden" : "Abgelaufene einblenden") +
      ` (${abgelaufen})`;
    abBtn.classList.toggle("aktiv", nf.abgelaufen);
    const liste = nutzungsrechtListe(alle, nf);
    rumpf.innerHTML = "";
    rumpf.append(el("div", "stand",
      `${liste.length} von ${alle.length} Nutzungsrechten · sortiert nach ` +
      sortLabel(SORT_NR, nf.sortierung)));
    if (!liste.length) {
      // Alles abgelaufen und nichts gefiltert (Code-Review v200): auf den
      // Knopf verweisen, nicht auf Filter, die gar nicht gesetzt sind.
      const nurAbgelaufen = !aktiv && !nf.suche.trim() && !nf.abgelaufen && abgelaufen;
      rumpf.append(el("div", "leerzustand", nurAbgelaufen
        ? `Alle ${abgelaufen} Nutzungsrechte sind abgelaufen — über „Abgelaufene einblenden“ zeigen.`
        : "Nichts passt zu Suche und Filtern."));
      return;
    }
    const karten = el("div", "karten");
    for (const x of liste) {
      const karte = el("div", "karte tippbar ampel-" + x.klasse);
      const kopf = el("div", "kopf");
      kopf.append(el("span", "pill", nrArtText(x.nr)), el("span", null, x.marke));
      karte.append(kopf, el("div", "titel", x.name),
        el("div", "kontext", deDatum(x.nr.beginn) + " – " + deDatum(x.nr.ende)),
        el("div", "fuss", x.text));
      karte.onclick = () => nutzungsrechtOeffnen(x.marke, Number(x.nr.n));
      karten.append(karte);
    }
    rumpf.append(karten);
  }
}

// Kundenauftrag von Hand anlegen (v188, Backlog 54, Tobias 30.09.).
//   Neuer Name     -> neue Marke NUR mit Kundenauftrag: kein Brandrating,
//                     keine Pitchzeile, kein Book. Andrea traegt vorerst
//                     alles von Hand ein (Kontakt & Infos, Checkliste).
//   Vorhandener    -> Folgeauftrag an dieser Marke. Aus der Pitchliste
//                     verschwindet sie nur in der ANSICHT
//                     (pitchlisteAktuell).
// Auftrags-Objekt und Historie wie in kundenauftragVerschieben() - aendert
// sich dort die Form, hier mitziehen. Ohne Zusage-Pruefung: genau die soll
// dieser Weg umgehen.
// Rueckgabe: die Marke, oder ein Text, warum es nicht ging.
// v233 (E10, Codex F3 #1): Status als ERSTE Pruefung - sonst stuende eine
// neue Marke schon im Datenstand, bevor auftragBeginnen() ablehnt.
function kundeAnlegen(name, jetzt, status) {
  if (!statusGueltig({ status })) return "Bitte erst den Status wählen.";
  const n = String(name == null ? "" : name).trim();
  if (!n) return "Name fehlt.";
  jetzt = jetzt || lokalIso();
  let m = markeZuName(n);
  if (m && m.kundenauftrag) return "„" + m.name + "“ steht schon in den Kundenaufträgen.";
  // Namenspruefung nur fuer NEUE Namen (v194, Code-Review): eine vorhandene
  // Marke heisst schon so - "Neuer Auftrag" aus Archiv/Kundenpflege darf an
  // ihrem Namen nicht scheitern.
  if (!m && !bookNameOk(n)) return BOOK_NAME_HINWEIS;
  if (!m) {
    m = { name: n, quelle: "", gruppe: "", kerninfos: {}, events: [],
          pitchliste: null, erstellt: jetzt };   // erstellt -> darf geloescht werden
    datenstand.marken.push(m);
  }
  auftragBeginnen(m, jetzt, status);
  ruecknahmeEntwerten(m);
  listeVeraltet = true;
  datenstandPersistieren();
  return m;
}

// "✓ Abgeschlossen" (v197, ersetzt Abschliessen/Kundenpflege/abgebrochen):
// der Auftrag wird ein fertiges Objekt in m.auftraege (= Archiv, je Auftrag)
// und die Marke steht GLEICHZEITIG in der Kundenpflege - auch bei einem
// geplatzten Auftrag. Gilt fuer ALLE Marken, auch ohne Pitchzeile. Das
// Nutzungsrecht haengt spaeter an genau diesem Auftrag (Codex).
// Eigene Richtung "abgeschlossen": zusageVerbraucht() liest nur "zurueck".
function auftragAbschliessen(m, jetzt) {
  if (!m || !m.kundenauftrag) return false;
  ruecknahmeEntwerten(m);
  const heute = deDatum(isoInTagen(0));
  const kennung = m.kundenauftrag.kennung;
  auftragAblegen(m, "abgeschlossen", heute);
  m.kundenpflege = { seit: heute, kennung, geaendert: jetzt || lokalIso(),
    checkliste: KUNDENPFLEGE_PUNKTE.map((text) => ({ text, datum: "", erledigt: false })) };
  delete m.kundenauftrag;
  (m.kundenauftragHistorie = m.kundenauftragHistorie || [])
    .push({ richtung: "abgeschlossen", kennung, datum: heute,
            geaendert: jetzt || lokalIso() });
  listeVeraltet = true;
  datenstandPersistieren();
  return true;
}

// "✕ Abbrechen" (v233, Bauplan Abbrechen 3.2): der zweite Ausgang neben
// "✓ Abgeschlossen". Andrea waehlt das Ziel (E5) aus abbruchZiele() - EINE
// Stelle fuer die Chips im Formular und den Guard hier. Pitchliste nur, wenn
// die Marke dort stehen darf, sonst "ruht" an ihrer Stelle.
function abbruchZiele(m) {
  return [pitchlisteMoeglich(m) ? "pitchliste" : "ruhend", "kundenpflege"];
}
// wahl = { ziel, notiz, rechteVerfolgen }. Rueckgabe { ziel } oder false
// (dann ist nichts veraendert). Der Auftrag kommt immer ins Archiv und zaehlt
// nie als Abschluss. Umsatz zaehlt nur bei Status "bestaetigt" (E6, keine
// Rueckfrage) - deshalb geht es ohne gueltigen Status gar nicht (E11).
// Kein antwortStand mehr am Rueckweg: die Anzahl war die Ursache von R1 #2,
// antwortWert ist das DATUM der juengsten Antwort (wirksameZusage Schritt 4).
function auftragAbbrechen(m, wahl, jetzt) {
  const ka = m && m.kundenauftrag;
  const ziel = wahl && wahl.ziel;
  if (!ka || !statusGueltig(ka) || !abbruchZiele(m).includes(ziel)) return false;
  jetzt = jetzt || lokalIso();
  ruecknahmeEntwerten(m);
  const heute = deDatum(isoInTagen(0));
  const kennung = ka.kennung;
  const ausgang = ziel === "pitchliste" ? "zurueck" : "abgebrochen";
  const grund = String(wahl.notiz || "").trim();
  const hist = (m.kundenauftragHistorie = m.kundenauftragHistorie || []);
  // F1: der "hinein" dieses Auftrags traegt den Pflege-Stand von davor
  const hin = hist.filter((h) => h && h.richtung === "hinein" && h.kennung === kennung).pop();
  auftragAblegen(m, ausgang, heute, { ziel, ...(grund ? { grund } : {}),
    ...(ka.status === "bestaetigt" && Number(ka.umsatz) > 0 ? { umsatzZaehlt: true } : {}),
    ...(nrListe(ka).length && wahl.rechteVerfolgen === false ? { rechteRuhen: true } : {}) });
  const j = juengsteAntwort(m.events);
  // datum = ende des Archivobjekts, sonst findet auftragZuEintrag() nichts
  hist.push({ richtung: ausgang, kennung, datum: heute, ziel, ...(grund ? { grund } : {}),
    ...(ziel === "pitchliste" ? { antwortWert: j ? eventDatum(j) : -1 } : {}),
    geaendert: jetzt });
  delete m.kundenauftrag;
  if (ziel === "pitchliste") ruecksprungAufPitch(m, jetzt);
  else if (ziel === "ruhend") m.kundenarchiv = { seit: heute, kennung };
  else {
    // F1: Pflege-Stand von vor dem Folgeauftrag zurueck; die Kennung zeigt auf
    // den letzten ECHTEN Abschluss, damit letzterAuftrag() dessen Ende und
    // Umsatz zeigt, nicht den abgebrochenen.
    const fertig = (m.auftraege || []).filter((a) => a &&
      (a.ausgang === "abgeschlossen" || a.ausgang === "kundenpflege")).pop();
    m.kundenpflege = { seit: hin && hin.archiv ? hin.archiv.seit || heute : heute,
      kennung: fertig ? fertig.kennung : kennung,
      checkliste: hin && hin.archiv ? checklisteKopie(hin.archiv.checkliste)
        : KUNDENPFLEGE_PUNKTE.map((text) => ({ text, datum: "", erledigt: false })),
      geaendert: jetzt };
  }
  listeVeraltet = true;
  datenstandPersistieren();     // EIN Stand, VOR jedem Book-Zugriff
  return { ziel };
}

// Der fertige Auftrag, zu dem Archiv bzw. Kundenpflege gehoert (gleiche
// Kennung).
function letzterAuftrag(m) {
  const z = m.kundenarchiv || m.kundenpflege;
  const k = z && z.kennung;
  return (m.auftraege || []).filter((a) => a && a.kennung === k).pop() || null;
}

// Checkliste als saubere Kopie (null-Zeilen raus) - EINE Stelle fuer
// Ablegen und Kundenpflege verlassen.
function checklisteKopie(liste) {
  return (liste || []).filter(Boolean).map(
    (z) => ({ text: z.text || "", datum: z.datum || "", erledigt: !!z.erledigt }));
}

// Archiv bzw. Kundenpflege verlassen (v194) - EIN Ausstieg fuer "Neuer
// Auftrag" und "Pflege beenden", damit kein kuenftiger Weg das Ablegen vergisst.
// Die Pflege-Aufgaben wandern in den Verlaufseintrag des Wechsels
// (Code-Review): archiviert, nicht weggeworfen - einmal, nicht doppelt. Der
// Verlauf zeigt h.archiv wie die Alt-Eintraege (auftragZuEintrag).
// Rueckgabe: Zusatzfelder fuer den Verlaufseintrag.
function kundenbereichVerlassen(m) {
  const kp = m.kundenpflege;
  const zusatz = kp && (kp.checkliste || []).length
    ? { archiv: { seit: kp.seit || "", checkliste: checklisteKopie(kp.checkliste) } } : {};
  delete m.kundenarchiv;
  delete m.kundenpflege;
  return zusatz;
}

// Die zwei Punkte, die beim Wechsel in die Kundenpflege schon dastehen
// (Andreas Vorgabe, Entscheidung 7): abhakbar, Datum optional, Ampel.
const KUNDENPFLEGE_PUNKTE = ["Nach Verlauf/Performance fragen",
                             "Nach neuer Kooperation fragen"];

// "■ Pflege beenden" (v197): Kundenpflege -> ruhend (m.kundenarchiv). Die
// zwei Pflege-Punkte wandern ueber kundenbereichVerlassen() in den Verlauf.
// Die Notiz ist freiwillig; leer wird sie gar nicht gespeichert, sonst
// haengte verlaufText ein leeres " — " an.
function pflegeBeenden(m, notiz, jetzt) {
  if (!m || !m.kundenpflege) return false;
  const heute = deDatum(isoInTagen(0));
  const kennung = m.kundenpflege.kennung;
  const zusatz = kundenbereichVerlassen(m);
  m.kundenarchiv = { seit: heute, kennung };
  const grund = String(notiz || "").trim();
  (m.kundenauftragHistorie = m.kundenauftragHistorie || [])
    .push({ richtung: "ruhend", kennung, datum: heute, ...(grund ? { grund } : {}),
            geaendert: jetzt || lokalIso(), ...zusatz });
  listeVeraltet = true;
  datenstandPersistieren();
  return true;
}

// Umsatz-Feld (C7/v216): im laufenden Auftrag UND zum Nachtragen im Verlauf -
// EIN Baustein, damit beide Stellen gleich lesen, pruefen und anzeigen.
// `hol()` liefert den Auftrag beim Speichern (null = nicht mehr da),
// `speichern()` persistiert ohne Neuzeichnen. Der gelesene Betrag steht danach
// formatiert im Feld - so faellt ein "500.000" fuer 500 € auf (Codex R1 #4).
function umsatzFeld(hol, speichern) {
  const feld = el("input", "feld");
  feld.type = "text";
  feld.inputMode = "decimal";
  feld.placeholder = "z. B. 1.250,50";
  const anzeige = (a) => (a && Number(a.umsatz) > 0
    ? Number(a.umsatz).toLocaleString("de-DE", { maximumFractionDigits: 2 }) : "");
  feld.value = anzeige(hol());
  feld.onchange = () => {
    const a = hol();
    if (!a) { banner("Das ging nicht — bitte die Liste einmal neu laden."); return; }
    const n = umsatzLesen(feld.value);
    if (Number.isNaN(n)) {
      banner("Betrag nicht lesbar — bitte z. B. 1.250,50 eingeben.");
      feld.value = anzeige(a);
      return;
    }
    if (n) a.umsatz = n; else delete a.umsatz;
    feld.value = anzeige(a);
    speichern();
  };
  const frag = document.createDocumentFragment();
  frag.append(el("div", "stand", "Umsatz brutto (€):"), feld);
  return frag;
}

// Umsatz-Eingabe (C7): "1250" · "1.250" · "1250,50" · "1.250,50" · "1250.50"
// · "1.250 €" -> Zahl; leer -> null; unlesbar/negativ -> NaN. Punkt vor genau
// 3 Ziffern = Tausenderpunkt, sonst Dezimalpunkt (manche Handy-Tastaturen
// haben kein Komma).
function umsatzLesen(text) {
  const t = String(text == null ? "" : text).replace(/[\s€]/g, "");
  if (!t) return null;
  const n = Number(t.replace(/\.(?=\d{3}(?!\d))/g, "").replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : NaN;
}

// Den laufenden Auftrag als fertiges Objekt nach m.auftraege legen (v193).
// EINE Stelle fuer das Abschliessen. Die Checkliste wird
// ARCHIVIERT, nicht weggeworfen (Codex, 17.09.): offene Punkte bleiben darin
// ausdruecklich offen. Sie steht NUR hier, nicht zusaetzlich im Verlauf
// (Tobias, 02.10.: "gilt immer nur fuer den aktuellen Auftrag") - der
// Verlauf liest sie zum Anzeigen hier nach (auftragZuEintrag).
// null-Zeilen (von Hand bearbeiteter Stand) fallen raus statt zu werfen.
// v233: `extra` (ziel, grund, umsatzZaehlt, rechteRuhen) beim Abbruch.
function auftragAblegen(m, ausgang, heute, extra) {
  const ka = m.kundenauftrag;
  (m.auftraege = m.auftraege || [])
    .push({ ...ka, checkliste: checklisteKopie(ka.checkliste), ende: heute, ausgang,
            ...extra });
}

// Der fertige Auftrag zu einem Verlaufseintrag (Abschluss oder Rueckweg).
// Eintraege von vor v193 tragen ihre Checkliste noch selbst (h.archiv).
function auftragZuEintrag(m, h) {
  return h.archiv || (m.auftraege || []).find((a) => a && a.kennung === h.kennung &&
    a.ausgang === h.richtung && a.ende === h.datum) || null;
}

// ================================================ Nutzungsrechte (v199)
// Bauplan: doku/Bauplan Nutzungsrechte.md, Vorgaben Backlog 59.
// Die Rechte haengen AM AUFTRAG (a.nutzungsrechte, eine Liste), nicht in
// einer eigenen Liste der Marke: auftragAblegen() kopiert {...ka}, die Rechte
// wandern beim Abschliessen also von selbst ins Archiv, und ein Recht ohne
// Auftrag kann es nicht geben. kundenauftrag/auftraege stehen als Ganzes in
// IMPORT_TABU und APP_FELDER - keine Whitelist-Aenderung noetig.
// Je Recht: { n, art: ["organisch"|"ad"], beginn, ende (ISO, Ende INKLUSIVE),
//   erinnerung (Tage vorher), verlaengerungen: [{ am, tage }], geaendert }
// Beliebig viele je Auftrag seit v203 (Andrea, 04.10.: 2-3 Videos je
// Auftrag, jedes mit eigenem Recht). Bis v202 genau eins im Einzelfeld
// a.nutzungsrecht - nrListe() liest es weiter mit, nrErsetzen() zieht es
// beim ersten Schreiben in die Liste um. Bewusst ein NEUES Feld statt
// "nutzungsrecht darf auch Array sein": eine alte App wuerde ein Array als
// Einzelrecht lesen und beim Bearbeiten ueberschreiben (Codex 04.10.).
const NR_ARTEN = [["organisch", "organisch"], ["ad", "Ad"]];
const NR_ERINNERUNG_STD = 14;

// ISO-Datum + t Tage, in Lokalzeit (Gegenstueck zu isoInTagen, aber ab einem
// beliebigen Tag statt ab heute - Verlaengern rechnet ab dem bisherigen
// Ende, auch wenn das schon vorbei ist). null bei unbrauchbarem Datum,
// gleiche Rundlauf-Pruefung wie tageBis().
function isoPlusTage(iso, t) {
  if (tageBis(iso) === null || !Number.isInteger(t) || Math.abs(t) > 3650) return null;
  const [j, mo, d] = String(iso).split("-").map(Number);
  const z = new Date(j, mo - 1, d + t);
  return [z.getFullYear(), String(z.getMonth() + 1).padStart(2, "0"),
          String(z.getDate()).padStart(2, "0")].join("-");
}

// Standardname <Marke>_<n> (ohne "NR_", Tobias 03.10. spaet), nicht gespeichert: Umbenennen der Marke zieht
// mit. Andrea kann ihn ueberschreiben (Tobias, 03.10. spaet) - dann steht
// er in nr.name und bleibt beim Umbenennen der Marke, wie sie ihn schrieb.
function nutzungsrechtName(m, nr) {
  return nr.name || m.name + "_" + nr.n;
}

// Alle Auftraege der Marke, fertige zuerst, der laufende zuletzt.
function nrAuftraege(m) {
  return [...(m.auftraege || []), m.kundenauftrag].filter(Boolean);
}

// Alle Rechte eines Auftrags: neue Liste plus altes Einzelfeld (bis v202).
function nrListe(a) {
  return [...(a.nutzungsrechte || []), ...(a.nutzungsrecht ? [a.nutzungsrecht] : [])];
}

// alt durch neu ersetzen (alt = null: neu anhaengen, neu = null: alt
// entfernen) und speichern. Das Altfeld ist danach in der Liste und weg.
function nrErsetzen(a, alt, neu) {
  const liste = nrListe(a).flatMap((x) => x === alt ? (neu ? [neu] : []) : [x]);
  if (!alt) liste.push(neu);
  delete a.nutzungsrecht;
  if (liste.length) a.nutzungsrechte = liste; else delete a.nutzungsrechte;
  listeVeraltet = true;
  datenstandPersistieren();
}

// Ein bestehendes Recht ueber seine Nummer finden (v203) - frisch, ueber
// alle Auftraege der Marke. Nur bei GENAU einem Treffer: bei doppelter
// Nummer lieber nichts aendern als das falsche Recht (Codex 04.10.).
function nrZuNummer(m, n) {
  const treffer = nrAuftraege(m).flatMap((a) =>
    nrListe(a).filter((nr) => Number(nr.n) === n).map((nr) => ({ a, nr })));
  return treffer.length === 1 ? treffer[0] : null;
}

// Nummer je Marke, hoechste vorhandene + 1. Eine geloeschte hoechste
// Nummer wird wieder vergeben - gewollt (Tobias, 03.10.: Tippfehler).
function nutzungsrechtNummerNeu(m) {
  return 1 + Math.max(0, ...nrAuftraege(m).flatMap(nrListe)
    .map((nr) => Number(nr.n) || 0));
}

// Den Auftrag zu einer Kennung FRISCH auflösen (Codex 03.10.): ein offenes
// Formular darf kein Objekt festhalten - wird der Auftrag waehrenddessen
// abgeschlossen, laege das Recht sonst am falschen Auftrag. Alteintraege
// ohne Kennung zaehlen als 1 (wie auftragKennungNeu). Der laufende gewinnt,
// sonst der LETZTE fertige mit dieser Kennung.
function nrAuftragZu(m, kennung) {
  const passt = (a) => (a.kennung || 1) === kennung;
  if (m.kundenauftrag && passt(m.kundenauftrag)) return m.kundenauftrag;
  return (m.auftraege || []).filter((a) => a && passt(a)).pop() || null;
}

// Wo darf ein NEUES Recht entstehen? Im laufenden Auftrag und nachtraeglich
// beim zuletzt abgeschlossenen (Entscheidung C) - seit v203 beliebig viele.
// Bewusst der letzte Eintrag in m.auftraege, nicht letzterAuftrag(): der
// findet nichts mehr, sobald ein neuer Auftrag laeuft (Codex 03.10.).
// v233 (F4): an einem abgebrochenen Auftrag entsteht kein neues Recht.
function nutzungsrechtKandidaten(m) {
  const fertig = (m.auftraege || [])
    .filter((a) => a && !["zurueck", "abgebrochen"].includes(a.ausgang));
  return [fertig[fertig.length - 1], m.kundenauftrag].filter(Boolean);
}

const NR_WEG = "Das Nutzungsrecht gibt es nicht mehr — bitte das Sheet neu öffnen.";

// Anlegen (ziel = { kennung } des Auftrags) oder aendern (ziel = { n }).
// Rueckgabe true oder ein Satz fuer Andrea. d: { art, name, beginn, ende,
// erinnerung }.
function nutzungsrechtSpeichern(m, ziel, d, jetzt) {
  const neu = ziel.n == null;
  const t = m && !neu ? nrZuNummer(m, ziel.n) : null;
  const a = m && (neu ? nrAuftragZu(m, ziel.kennung) : t && t.a);
  if (!a) return neu ? "Den Auftrag gibt es nicht mehr — bitte das Sheet neu öffnen."
                     : NR_WEG;
  const art = NR_ARTEN.map(([k]) => k).filter((k) => (d.art || []).includes(k));
  if (!art.length) return "Bitte organisch und/oder Ad wählen.";
  const b = tageBis(d.beginn), e = tageBis(d.ende);
  if (b === null) return "Bitte einen Beginn wählen.";
  if (e === null) return "Bitte ein Ende wählen.";
  if (e < b) return "Das Ende liegt vor dem Beginn.";
  // 0 ist ein gueltiger Wert ("am Tag selbst") - kein || NR_ERINNERUNG_STD.
  const erinnerung = Number(d.erinnerung);
  if (!Number.isInteger(erinnerung) || erinnerung < 0)
    return "Erinnerung: bitte eine ganze Zahl von Tagen (0 oder mehr).";
  const alt = t ? t.nr : { n: nutzungsrechtNummerNeu(m), verlaengerungen: [] };
  const neuRecht = { ...alt, art, beginn: d.beginn, ende: d.ende, erinnerung,
                     geaendert: jetzt || lokalIso() };
  // Eigener Name nur, wenn er vom Standard abweicht - sonst bliebe ein
  // abgetippter Standardname nach dem Umbenennen der Marke stehen.
  delete neuRecht.name;
  const name = String(d.name || "").trim();
  if (name && name !== nutzungsrechtName(m, neuRecht)) neuRecht.name = name;
  nrErsetzen(a, t && t.nr, neuRecht);
  return true;
}

// Ab dem BISHERIGEN Ende verlaengern (Entscheidung H), mit Vermerk.
function nutzungsrechtVerlaengern(m, n, tage, jetzt) {
  const t = m && nrZuNummer(m, n);
  if (!t) return NR_WEG;
  if (!Number.isInteger(tage) || tage < 1 || tage > 3650)
    return "Bitte die Tage eingeben (1 bis 3650).";
  const nr = t.nr, ende = isoPlusTage(nr.ende, tage);
  if (!ende) return "Das bisherige Ende ist unlesbar — bitte das Recht bearbeiten.";
  nrErsetzen(t.a, nr, { ...nr, ende, geaendert: jetzt || lokalIso(),
    verlaengerungen: [...(nr.verlaengerungen || []), { am: isoInTagen(0), tage }] });
  return true;
}

function nutzungsrechtLoeschen(m, n) {
  const t = m && nrZuNummer(m, n);
  if (!t) return false;
  nrErsetzen(t.a, t.nr, null);
  return true;
}

// Alle Rechte ueber alle Marken (v200), flach fuer Kachel und Gesamtliste.
// Bewusst UNABHAENGIG von archivSichtbar(): ein Recht laeuft weiter, auch
// wenn sein Auftrag im Archiv liegt - genau dafuer gibt es die Liste (Codex).
function alleNutzungsrechte() {
  const aus = [];
  for (const m of (datenstand && datenstand.marken) || []) {
    // v233 (E7 Nein): ruhende Rechte keine Kachel, keine Erinnerung
    for (const a of nrAuftraege(m).filter((x) => !x.rechteRuhen))
      for (const nr of nrListe(a))
        aus.push({ marke: m.name, name: nutzungsrechtName(m, nr), nr,
                   kennung: a.kennung || 1, ...nutzungsrechtZustand(nr) });
  }
  return aus;
}

// Filtern und sortieren (v200), rein - die Liste zeichnet nur.
// f: { suche, sortierung: siehe SORT_NR, zustand, art,
//      abgelaufen: true = einblenden }. Abgelaufene stehen IMMER unten.
// Beginn und Ende auch absteigend (Tobias, 04.10.): Endung "-ab".
const SORT_NR = [["", "Ende aufsteigend"], ["ende-ab", "Ende absteigend"],
                 ["beginn", "Beginn aufsteigend"], ["beginn-ab", "Beginn absteigend"],
                 ["marke", "Marke A–Z"]];
function nutzungsrechtListe(liste, f) {
  const s = String(f.suche || "").trim().toLowerCase();
  const sort = f.sortierung || "", richtung = sort.endsWith("-ab") ? -1 : 1;
  const feld = sort.replace(/-ab$/, "");
  const schluessel = (x) => feld === "marke" ? x.marke.toLowerCase()
    : feld === "beginn" ? x.nr.beginn || "" : x.nr.ende || "";
  return liste
    .filter((x) => f.abgelaufen || x.zustand !== "abgelaufen")
    .filter((x) => !f.zustand || x.zustand === f.zustand)
    .filter((x) => !f.art || (x.nr.art || []).includes(f.art))
    .filter((x) => !s || x.marke.toLowerCase().includes(s))
    .sort((a, b) => (a.zustand === "abgelaufen") - (b.zustand === "abgelaufen") ||
      richtung * schluessel(a).localeCompare(schluessel(b), "de") ||
      a.name.localeCompare(b.name, "de"));
}

// Tipp in der Gesamtliste: Brand-Sheet direkt im Reiter "Nutzungsrechte"
// (Tobias, 03.10.). zuReitern() liest den Merker einst.reiterPitch.
// ZUGEKLAPPT (v202, Tobias 04.10.): das Recht mit Infozeile und Knopf
// "Aendern / verlaengern" - das Formular erst auf Tipp. v201 klappte es
// gleich auf, das war zu viel. n: das angetippte Recht wird markiert (v203) -
// bei mehreren Rechten je Marke sieht man sonst nicht, welches gemeint war.
function nutzungsrechtOeffnen(markeName, n) {
  einst.reiterPitch = "Nutzungsrechte";
  sheetPitch({ name: markeName, nrMarkiert: n });
}

// Punktfarbe in der Liste je Zustandsklasse.
const NR_PUNKT = { gruen: "punkt-positiv", rot: "punkt-faellig", grau: "punkt-antwort" };

function nrArtText(nr) {
  return NR_ARTEN.filter(([k]) => (nr.art || []).includes(k)).map(([, t]) => t)
    .join(" + ") || "—";
}

// Zahlenfeld fuer Tage (wie tPlus beim Termin).
function tageFeld(platzhalter) {
  const f = el("input", "tage");
  f.type = "number";
  f.min = "1";
  f.max = "3650";
  f.inputMode = "numeric";
  f.placeholder = platzhalter;
  return f;
}

// Zustand fuer Liste und Kachel. Ende INKLUSIVE: abgelaufen erst ab dem Tag
// danach. "laeuft-ab" ab `erinnerung` Tagen vorher. Ein Beginn in der
// Zukunft zaehlt als aktiv. klasse passt zu den Ampel-Klassen im CSS.
function nutzungsrechtZustand(nr) {
  const rest = tageBis(nr && nr.ende);
  if (rest === null) return { zustand: "aktiv", klasse: "grau", text: "Ende unlesbar" };
  if (rest < 0) return { zustand: "abgelaufen", klasse: "grau",
                         text: "abgelaufen · Ende " + deDatum(nr.ende) };
  const grenze = Number.isInteger(nr.erinnerung) ? nr.erinnerung : NR_ERINNERUNG_STD;
  if (rest <= grenze) return { zustand: "laeuft-ab", klasse: "rot",
    text: rest === 0 ? "läuft heute ab" : rest === 1 ? "läuft morgen ab"
                     : `läuft in ${rest} Tagen ab` };
  return { zustand: "aktiv", klasse: "gruen", text: `noch ${rest} Tage` };
}

// Detailansicht eines Auftrags oeffnen - mit denselben Zusatzfeldern wie
// die Karte in renderKundenauftraege().
function auftragOeffnen(name) {
  const p = kundenauftraegeAktuell().find((x) => x.name === name);
  if (p) sheetPitch({ ...p, ...ampel(p.naechsterTermin || "", heuteNull()) });
}

// Erst der Name, dann sofort die normale Detailansicht - leer, zum
// Ausfuellen (Tobias: genau so wie jetzt, aber die Felder sind leer).
function sheetNeuerKunde() {
  const wrap = el("div");
  const name = el("input", "suche");
  name.placeholder = "Name des Kunden";
  name.setAttribute("list", "kunden-marken");
  const dl = el("datalist");   // Folgeauftrag: vorhandene Marken vorschlagen
  dl.id = "kunden-marken";
  for (const x of (datenstand ? datenstand.marken || [] : [])
      .filter((m) => !m.kundenauftrag).map((m) => m.name).sort(nameVgl)) {
    const o = el("option");
    o.value = x;
    dl.append(o);
  }
  const okZ = el("div", "chips");
  const ok = el("button", "chip haupt", "✓ Anlegen");
  // v233 (E10): Status unter dem Namen, Knopf gesperrt bis gewaehlt
  const wahl = { status: null };
  const sperre = el("div", "stand", "Bitte erst den Status wählen.");
  const pruefen = () => { ok.disabled = !wahl.status; sperre.hidden = !!wahl.status; };
  pruefen();
  ok.onclick = () => {
    if (!datenstand) { banner("Kein Datenstand geladen."); return; }
    // Rueckfrage (Tobias 30.09.): "+ Kunde" ist fuer neue Namen. Eine
    // Marke nur im Brand Rating geht trotzdem - mit bleibender Karte.
    const vorh = markeZuName(name.value.trim());
    if (vorh && vorh.brandrating && !vorh.pitchliste && !vorh.kundenauftrag &&
        !confirm(`„${vorh.name}“ steht schon im Brand Rating.\n\n` +
          "„＋ Kunde“ ist für neue Kunden gedacht. Trotzdem anlegen? Dann " +
          "bleibt eine Achtung-Karte stehen, bis du den Auftrag abschließt.\n\n" +
          `Status: ${auftragStatusText(wahl.status)}.`)) return;
    const m = kundeAnlegen(name.value, lokalIso(), wahl.status);
    if (typeof m === "string") { banner(m); return; }
    // Vorhandene Marke mit Book (auch aus dem Archiv = neuer Auftrag, v193):
    // das Book wandert mit. Hand-Kunde ohne Book: still.
    bookNachziehen(m);
    // Ueber sheetEbene statt direkt oeffnen: so ersetzt die Detailansicht
    // dieses Sheet, statt eine zweite Zurueck-Stufe anzuhaengen.
    sheetEbene = () => auftragOeffnen(m.name);
    history.back();
  };
  okZ.append(ok);
  wrap.append(name, dl, statusChips(wahl, pruefen), okZ, sperre, erklaerung("Neuer Kunde",
    "Neuer Name: der Kunde steht nur in den Kundenaufträgen — nicht im " +
    "Brand Rating, nicht in der Pitchliste, ohne Brand-Book. Gibt es die " +
    "Marke schon, hängt der Auftrag an ihr (Folgeauftrag)."));
  sheetOeffnen("Neuer Kunde", erklaerungenAnsEnde(wrap));   // kein abschnitt()
}

// ------------------------------------------------------------ Brand Rating

// Brand-Rating-Ansicht (Tobias 31.08., Andreas Workflow Phase A): alle
// Marken mit Brandrating-Zeile aus dem Datenstand, alphabetisch. Hier
// entstehen neue Brands ("+ Neue Brand", seit v32 hierher verlegt) und
// hier kommt in Phase 5 der "Rating abgeschlossen"-Knopf dazu.
const bf = { rating: [], hatRating: "", book: "", befuellt: "", fit: "",
             geist: "", chance: "", partner: "", kategorie: [], dgrund: "",
             suche: "", sortierung: "" };

// Gemerkte Sortierung je Liste zurueckholen. Nur die Sortierung: ein gemerkter
// Filter wuerde beim naechsten Oeffnen Marken verstecken.
for (const [liste, f] of [["pitch", pf], ["kunden", kf], ["rechte", nf], ["brand", bf]])
  f.sortierung = (einst.sortierung && einst.sortierung[liste]) || "";

// Skalenwert aus der Symbol-Kette des Brandrating-Blatts ("⭐⭐⭐" -> 3)
function symAnzahl(s) {
  return (String(s || "").match(/[⭐❤★]/gu) || []).length;
}

// ------------------------------------- Word gegen Excel pruefen (v92)
// Befund 06.09.: das Brand-Book haelt das Rating, das beim SCHREIBEN galt,
// die Excel das aktuelle. Aendert Andrea das Rating, laeuft das Dokument
// stumm aus dem Tritt - bei 3 von 45 Marken mit beiden Quellen war das so
// ("Besser im Glas" B/D, "Deltahub" B/D, "Greevi" A/D). Auffallen konnte
// es niemandem: es gibt keinen Abgleich zwischen den beiden Quellen.
//
// Verglichen wird NORMALISIERT: das Book schreibt "2", Excel/App "⭐⭐" -
// beides ist dieselbe Stufe. Ohne das meldete die Pruefung 45 Fehlalarme.
function ratingStufe(wert) {
  return symAnzahl(wert) || Number(String(wert).trim()) || 0;
}

// Die vier Felder, die in BEIDEN Quellen stehen. Links das Label im Book
// (= Schluessel der Kerninfos), rechts das Feld im Brandrating.
const RATING_PAARE = [["Rating (A-D)", "rating"], ["Brand Fit", "brandfit"],
                      ["Begeisterung", "begeisterung"],
                      ["Erfolgschance", "erfolgschance"]];

// Abweichungen EINER Marke. Leeres Array = in Ordnung.
// Felder, die in einer der Quellen fehlen, werden uebersprungen - ein
// leeres Book-Feld ist kein Widerspruch, sondern nur ungepflegt.
function ratingAbweichung(m) {
  const k = m.kerninfos || {}, br = m.brandrating || {};
  const raus = [];
  for (const [label, feld] of RATING_PAARE) {
    const b = String(k[label] || "").trim();
    const e = String(br[feld] || "").trim();
    if (!b || !e) continue;
    const gleich = label === "Rating (A-D)"
      ? b.toUpperCase() === e.toUpperCase()
      : ratingStufe(b) === ratingStufe(e);
    if (!gleich) raus.push({ feld: label, book: b, excel: e });
  }
  return raus;
}

// ------------------------------------ Word gilt / App gilt (v178, Backlog 44)
// Andrea entscheidet je Feld, welche Seite gilt - die App kann es nicht
// wissen (Entscheidung 18.09.), Andrea schon (Tobias 27.09.).
//
// VARIANTE B (Tobias 27.09., Codex bestaetigt): erst ALLE abweichenden
// Felder waehlen, dann EIN "Uebernehmen". Grund: bookKerninfosMelden()
// schreibt immer alle vier Werte. "App gilt" fuer ein Feld wuerde ein
// noch unentschiedenes zweites Feld im Word still mit ueberschreiben -
// und die Warteliste wiederholt spaeter ebenfalls alle vier. Erst wenn die
// App die VOLLSTAENDIGE Entscheidung haelt, ist "alles schreiben" richtig.

// Word-Wert -> App-Schreibweise. null = im Word steht nichts Eindeutiges;
// dann gibt es fuer dieses Feld keine Word-Wahl. ratingStufe() allein ist
// kein Pruefer: "3.5", "-2" oder "7" liefen sonst ungeprueft in .repeat()
// (Codex 27.09.). Skala wie im Formular: ganze Zahlen 1-5.
const RATING_ZEICHEN = { brandfit: "⭐", begeisterung: "❤️", erfolgschance: "⭐" };
function wordWertInApp(feld, wert) {
  const t = String(wert == null ? "" : wert).trim();
  if (feld === "rating") return /^[A-D]$/i.test(t) ? t.toUpperCase() : null;
  const n = ratingStufe(t);
  if (!Number.isInteger(n) || n < 1 || n > 5) return null;
  return RATING_ZEICHEN[feld].repeat(n);
}

// Darf fuer diese Marke gerade entschieden werden? null = ja, sonst der
// Grund in Worten (steht dann statt der Knoepfe in der Zeile).
//   * ohne Haken "Brand Book": ein Rating-Wechsel verschoebe das Book
//     nicht - das B-Brand laege im A-Ordner (Tobias 27.09.)
//   * offener Word-Auftrag: der schriebe beim naechsten Anlauf den
//     ALTEN App-Stand ins Word, mitten in die Entscheidung
function abgleichGesperrt(m, ausstehend, imFlug) {
  if (!m || !m.brandrating) return "Marke nicht gefunden.";
  if (!String(m.brandrating.brandbook || "").trim())
    return "Erst den Haken „Brand Book“ setzen (Hinweis unten).";
  if (auftraegeMitFlug(m.name, offeneAuftraege(m, ausstehend), imFlug).length)
    return "Wartet noch auf Word (Warteliste) — danach entscheiden.";
  return null;
}

// Die Entscheidung anwenden. `gezeigt` = die Abweichungen, die Andrea
// gesehen hat; `wahl` = { "Rating (A-D)": "word" | "app", ... }.
// Reihenfolge: ALLES pruefen und bestaetigen, DANN aendern - ein
// Abbruch (D-Rueckfrage, veralteter Stand) hinterlaesst nichts halb.
// Rueckgabe: "ok" | "veraltet" | "unvollstaendig" | "ungueltig" |
//            "abgebrochen" | "laeuft". Persistieren und das Schreiben ins
// Word macht der Aufrufer (wie beim Formular).
async function abgleichAnwenden(m, wahl, gezeigt) {
  // 1. Steht noch dasselbe da? Zwischen Anzeigen und Tippen kann ein
  //    Import den Word-Spiegel geaendert haben (Codex 27.09.).
  if (JSON.stringify(ratingAbweichung(m)) !== JSON.stringify(gezeigt))
    return "veraltet";
  const br = m.brandrating;
  const werte = { rating: br.rating, brandfit: br.brandfit,
                  begeisterung: br.begeisterung, erfolgschance: br.erfolgschance };
  let wordDabei = false;
  for (const a of gezeigt) {
    const paar = RATING_PAARE.find(([label]) => label === a.feld);
    const w = wahl[a.feld];
    if (!paar || (w !== "word" && w !== "app")) return "unvollstaendig";
    if (w === "app") continue;
    const neu = wordWertInApp(paar[1], a.book);
    if (neu === null) return "ungueltig";
    werte[paar[1]] = neu;
    wordDabei = true;
  }
  // Im Kundenauftrag bleibt das Rating (v192): "Word gilt" waere eine
  // Aenderung. ratingSetzen() sperrt auch - hier aber VOR der D-Rueckfrage
  // und mit eigener Meldung statt "läuft schon".
  if (wordDabei && imKundenbereich(m)) return "gesperrt";
  // 2. D-Rueckfrage wie im Formular - VOR jeder Aenderung.
  if (werte.rating === "D" && String(br.rating || "").trim() !== "D" &&
      !confirm(`„${m.name}“ auf D setzen?
` +
        "D = inaktiv/Archiv — die Brand verschwindet aus der " +
        "Pitchliste, bleibt aber im Brand Rating.")) return "abgebrochen";
  // 3. Nur "App gilt": am App-Stand aendert sich nichts, es wird nur
  //    geschrieben. Sonst DERSELBE Weg wie das Formular.
  if (wordDabei && await ratingSetzen(m, werte) === null) return "laeuft";
  return "ok";
}

// Alle Marken auf einmal - fuer die Pruefung in den Einstellungen.
function ratingAbweichungen(marken) {
  return (marken || []).map((m) => ({ marke: m, abw: ratingAbweichung(m) }))
    .filter((x) => x.abw.length);
}

// Der Bestandswaechter (v105). Bis v104 verglich "Daten pruefen" genau EINE
// Sache: den Book-Spiegel gegen das Brandrating. Am 11.09. kamen zwei echte
// Fehler ans Licht, die er beide nicht sehen konnte:
//
//   Landpark   Word B · brandrating B · pitchliste A
//   urbanjngl  Word A · brandrating A · pitchliste D
//
// Ein Rating wohnt an DREI Stellen, geprueft wurden zwei. urbanjngl war der
// teure Fall: D heisst "raus aus der Pitchliste", die A-Marke war damit
// wochenlang aus Andreas Arbeitsliste verschwunden. Gefunden habe ich das
// nur, weil ich von Hand nachgerechnet habe (Tobias 11.09.: "brand rating
// gegen pitchliste? brand book befuellt = geht in die pitchliste...").
//
// Getrennt nach Fehler und Hinweis, weil das zwei verschiedene Dinge sind:
// ein Haken ohne Datei ist kaputt, ein vorbereitetes Book ohne Pitch ist
// nur liegengeblieben. Wer beides gleich laut meldet, wird ignoriert.
//
// Pur gehalten (Marken rein, Befunde raus), damit test_v105.js das ohne
// OneDrive und ohne DOM prueft.
// Wie viele Follow-ups stehen SEIT dem letzten Pitch in der Historie?
//
// Nicht insgesamt - nach einem neuen Pitch faengt der Zaehler wieder bei 0
// an (ruecksprungAufPitch). Am 18.09. am echten Bestand nachgemessen, und
// der Unterschied ist genau der Grund, warum diese Pruefung vorher nicht
// gebaut werden konnte:
//
//   ueber ALLE Ereignisse gezaehlt   ->  6 von 57 Marken weichen ab
//   seit dem letzten Pitch gezaehlt  ->  3 von 57
//
// Die ersten drei waren zweite Pitch-Runden, also gar kein Befund. Eine
// Pruefung, die zur Haelfte Fehlalarm ist, haette niemand lange gelesen.
// Hat diese Marke eine gueltige ZUSAGE? Abgeleitet, nicht gespeichert.
//
// Etappe C aus dem Bauplan "Word lesen in der App". Bis v166 stand die
// Antwort in `pitchliste.positivBeantwortet` - einem Flag, das genau EINE
// Stelle setzte (antwortEintragen) und genau eine wieder loeschte
// (ruecksprungAufPitch). Kam eine Antwort auf einem anderen Weg herein -
// aus dem Word, ueber den PC-Import, von Hand -, blieb das Flag stehen wo
// es war. Genau dafuer gab es werkzeuge/zusage_nachtragen.py, das am
// 17.09. neun von 118 Marken nachziehen musste.
//
// Die Regel ist 1:1 die des Werkzeugs, dort an echten Daten erprobt:
//   * nur ANTWORT-Ereignisse
//   * nur LESBAR datierte - ein "noch offen" im Datumsfeld loest nichts aus
//   * nur die JUENGSTE davon entscheidet. Steht nach der Zusage eine
//     Absage, ist die Zusage vorbei
//
// Gemessen am 25.09. gegen den Bestand, BEVOR umgestellt wurde: 9 Marken
// mit Flag, dieselben 9 aus den Ereignissen ableitbar. Keine Abweichung in
// beide Richtungen - die Umstellung nimmt keiner Marke etwas weg.
//
// Das Flag wird weiterhin GESCHRIEBEN (Excel, PC-Werkzeuge, Rueckfallebene),
// aber nirgends mehr GELESEN. Wer es liest, baut die zweite Wahrheit wieder
// auf, die dieser Vorgang gerade abgeraeumt hat.
// Wann wurde zugesagt? Liefert den Datumswert der gueltigen Zusage, oder
// null. EINE Quelle - zusageAusEreignissen() ist nur die Ja/Nein-Sicht
// darauf, verschiebenErlaubt() braucht zusaetzlich das Datum.
// v234 (Bauplan Antwortarten, Abschnitte 1, 2, 12): drei Antwortarten
// Gespraech / Interesse / Absage. Die Art reist weiter in e.positiv /
// e.negativ, als WORT ("GESPRÄCH", "INTERESSE") bzw. "X" in negativ.
// Zusage = Gespraech ODER Interesse (N2: beide verschiebbar). Ob die Kadenz
// still steht, fragt kadenzStill() - das ist NUR das Gespraech (D2).
function istZusage(e, m) {
  const a = antwortArt(e, m);
  return a === "gespraech" || a === "interesse";
}
// Art einer Antwort: "gespraech" | "interesse" | "absage" | "" (Pruefzustand:
// mehr als eine Spalte belegt, oder gar keine). Ein altes "X" in Positiv
// (Book vor v234) ordnet altXArt() ein. Ohne `m` (Altaufrufer): "interesse".
// "VERHANDLUNG" stammt aus dem verworfenen Plan vom 20.11. (nie
// ausgeliefert, nur Tests) und zaehlt als Gespraech.
// Nur "x"/"X" ist ein Kreuz (Tobias 25.11.: nicht jeder Eintrag zaehlt,
// wie in v233). Anderer Text zaehlt nicht; steht sonst nichts da, meldet
// "Daten pruefen" die Antwort als "keine Spalte mit X". Dieselbe Pruefung
// steht in istAltX, antwortBelegung und im Book-Leser (Tests schneiden
// Funktionen einzeln aus, deshalb keine gemeinsame Hilfsfunktion).
function antwortArt(e, m) {
  const p = String((e && e.positiv) || "").trim().toUpperCase();
  const g = p.includes("GESPR") || p.includes("VERHANDLUNG");
  const i = p.includes("INTERESSE");
  const x = p === "X";
  const a = String((e && e.negativ) || "").trim().toUpperCase() === "X";
  if (g + i + x + a !== 1) return "";
  if (g) return "gespraech";
  if (i) return "interesse";
  if (x) return altXArt(m, e);
  return "absage";
}
// Ein altes "X" ist eine Antwort ohne Wort in Positiv und ohne Negativ.
function istAltX(e) {
  return String((e && e.positiv) || "").trim().toUpperCase() === "X" &&
    String((e && e.negativ) || "").trim().toUpperCase() !== "X";
}
// Einordnung eines alten X (Codex R1 Fund 3): steht sie in
// m.antwortEinordnung[datum], gilt NUR das Feld - alte Monatszahlen haengen
// damit nicht am heutigen Zustand. Fehlt sie (X nachtraeglich im alten
// Book), Regel D4: kam danach ein Kundenauftrag -> Gespraech, sonst
// Interesse. Festgeschrieben wird sie in antwortEinordnungPflegen().
function altXArt(m, e) {
  if (!m || !e) return "interesse";
  const eo = m.antwortEinordnung && m.antwortEinordnung[e.datum];
  const art = eo && (typeof eo === "string" ? eo : eo.art);
  if (art === "gespraech" || art === "interesse") return art;
  return hineinNachAntwort(m, e) ? "gespraech" : "interesse";
}
// Liegt nach dieser Antwort (Datum >= ihr Datum) und vor der naechsten
// Antwort derselben Marke ein Eintrag "hinein" (in die Kundenauftraege)?
// Gibt den Eintrag oder null (altXArt: kam danach ein Auftrag -> Gespraech).
function hineinNachAntwort(m, e) {
  const d = eventDatum(e);
  if (d === null) return null;
  let bis = Infinity;
  for (const x of (m && m.events) || []) {
    if (!x || x === e || x.typ !== "Antwort") continue;
    const dx = eventDatum(x);
    if (dx !== null && dx > d && dx < bis) bis = dx;
  }
  for (const h of (m && m.kundenauftragHistorie) || []) {
    if (!h || h.richtung !== "hinein") continue;
    const dh = datumWert(h.datum);
    if (dh < 1e12 && dh >= d && dh < bis) return h;
  }
  return null;
}
// Die Marken der Achtung-Karte "Alte Antworten einordnen" (N1): ein altes X
// ist nur VORLAEUFIG als Gespraech eingeordnet, bis Andrea waehlt.
function altXOffen(m, e) {
  const eo = m && e && m.antwortEinordnung && m.antwortEinordnung[e.datum];
  return !!(eo && typeof eo === "object" && eo.vorlaeufig && istAltX(e));
}
// Liste der offenen alten X einer Marke (fuer die Achtung-Karte).
function altXOffeneAntworten(m) {
  return ((m && m.events) || []).filter(
    (e) => e && e.typ === "Antwort" && altXOffen(m, e));
}
// Einordnung festschreiben (Codex R1 Fund 3). `erstlauf` = Migration beim
// ersten Laden von v234: die offenen (juengste Antwort, Marke wartet in der
// Pitchliste, kein Auftrag danach) werden VORLAEUFIG Gespraech - so bleibt
// ihr Zustand wie in v233 ("Zugesagt"). Spaeter (Import) wird ein neues
// altes X nach D4 eingeordnet, nicht vorlaeufig. Bestehende Eintraege
// bleiben. Rueckgabe: Zahl neuer Eintraege.
function antwortEinordnungPflegen(m, erstlauf) {
  if (!m) return 0;
  let n = 0;
  const j = juengsteAntwort(m.events);
  for (const e of m.events || []) {
    if (!e || e.typ !== "Antwort" || !istAltX(e)) continue;
    if (m.antwortEinordnung && m.antwortEinordnung[e.datum]) continue;
    let eintrag;
    if (hineinNachAntwort(m, e)) eintrag = { art: "gespraech" };
    else if (erstlauf && e === j && m.pitchliste && !imKundenbereich(m))
      eintrag = { art: "gespraech", vorlaeufig: true };
    else eintrag = { art: "interesse" };
    (m.antwortEinordnung = m.antwortEinordnung || {})[e.datum] = eintrag;
    n++;
  }
  return n;
}
// Andreas Wahl auf der Achtung-Karte "Alte Antworten einordnen" (N1). Nur
// fuer ein altes X an diesem Datum. Entfernt `vorlaeufig`. War die Marke bis
// eben still (vorlaeufig Gespraech) und ist es jetzt nicht mehr (Interesse),
// laeuft die Kadenz wieder an (Codex R1 Fund 1). Kein Book-Schreiben - das
// Book traegt weiter "X", deshalb ein eigenes Feld statt das Ereignis
// umzuschreiben (Bauplan Antwortarten 1).
function antwortEinordnungWaehlen(m, datum, art, jetzt) {
  if (!m || (art !== "gespraech" && art !== "interesse")) return false;
  const e = (m.events || []).find(
    (x) => x && x.typ === "Antwort" && x.datum === datum && istAltX(x));
  if (!e) return false;
  jetzt = jetzt || lokalIso();
  const warStill = kadenzStill(m);
  (m.antwortEinordnung = m.antwortEinordnung || {})[datum] = { art };
  if (m.pitchliste) m.pitchliste.geaendert = jetzt;
  // Im Kundenbereich gibt es keine Kadenz (eigene Code-Pruefung 24.11.): die
  // Marke ist inzwischen verschoben, ein Termin in der Pitchzeile waere tot.
  if (warStill && !kadenzStill(m) && !imKundenbereich(m)) kadenzWiederAufnehmen(m, jetzt);
  listeVeraltet = true;
  datenstandPersistieren();
  return true;
}
// Alle offenen alten X ueber den Bestand: [{ marke, antwort }] - fuer die
// Achtung-Karte und ihr Sheet. Leer = keine Karte.
function altXOffeneListe(marken) {
  const raus = [];
  for (const m of marken || [])
    for (const e of altXOffeneAntworten(m)) raus.push({ marke: m, antwort: e });
  return raus;
}
// Einmalige Einordnung aller alten X beim ersten Laden von v234 (Merker
// datenstand.antwortartenStand = 1). true, wenn etwas zu speichern ist.
// Merker und Speichern NUR, wenn wirklich etwas eingeordnet wurde: ein Stand
// ohne alte X bleibt Byte fuer Byte gleich (Anschauen schreibt nie). Sicher,
// weil schon eingeordnete X uebersprungen werden und ein spaeter
// importiertes X dort sofort eingeordnet wird (importAntwortFolgen).
function antwortartenEinordnen(ds) {
  if (!ds || !Array.isArray(ds.marken) || ds.antwortartenStand === 1) return false;
  let n = 0;
  for (const m of ds.marken) n += antwortEinordnungPflegen(m, true);
  if (!n) return false;
  ds.antwortartenStand = 1;
  return true;
}
// Steht die Kadenz still? Nur nach einem wirksamen GESPRAECH (D2): Interesse
// ist eine Zusage (verschiebbar), die Erinnerungen laufen aber weiter.
function kadenzStill(m) {
  const z = wirksameZusage(m);
  return !!z && antwortArt(z, m) === "gespraech";
}
// Belegung der drei Spalten Gespraech / Interesse / Absage einer Antwort
// ({g, i, a} als true/false). Vergleichsgrundlage fuer Import und Dubletten
// im Book (Codex R1 Fund 7/8; historieAktuell entdoppelt nur ueber das
// Datum) - NICHT der Rohtext, nicht die Art: zwei verschiedene Pruefzustaende am selben Tag sind verschieden, ein
// altes X und das Wort seiner Einordnung sind gleich.
function antwortBelegung(e, m) {
  const p = String((e && e.positiv) || "").trim().toUpperCase();
  let g = p.includes("GESPR") || p.includes("VERHANDLUNG");
  let i = p.includes("INTERESSE");
  if (p === "X") { if (altXArt(m, e) === "gespraech") g = true; else i = true; }
  return { g, i, a: String((e && e.negativ) || "").trim().toUpperCase() === "X" };
}
function belegungText(b) {
  return (b.g ? "G" : "-") + (b.i ? "I" : "-") + (b.a ? "A" : "-");
}
// DIE Normalisierungsstelle fuer das Schreiben ins Book (Codex R1 Fund 6):
// aus der Outbox-Nutzlast {positiv, negativ} - Wort-Kodierung ab v234 ODER
// Altform bis v233 (Boolean, true = altes X) - werden die drei Zellen
// {g, i, a} mit "X" oder "". Ein altes X geht ueber altXArt (Einordnung).
function antwortZellen(m, datum, daten) {
  const d = daten || {};
  const text = (v) => v === true ? "X" : (v === false || v == null ? "" : String(v));
  const b = antwortBelegung({ typ: "Antwort", datum,
    positiv: text(d.positiv), negativ: text(d.negativ) }, m);
  return { g: b.g ? "X" : "", i: b.i ? "X" : "", a: b.a ? "X" : "" };
}
// Die drei Antwortarten fuer die Chips (Bauplan Antwortarten 6).
const ANTWORT_ARTEN = [["gespraech", "Gespräch"], ["interesse", "Interesse"],
                       ["absage", "Absage"]];
// Rueckfrage vor dem Eintragen (Texte Bauplan Antwortarten 6). DOM-frei,
// damit der Test die Texte pruefen kann. `alt` = vorhandene Antwort am Tag.
function antwortRueckfrage(m, art, datumDe, alt) {
  const name = (m && m.name) || "";
  const altText = alt ? ({ gespraech: "Gespräch", interesse: "Interesse",
    absage: "Absage" }[antwortArt(alt, m)] || "ohne Bewertung") : "";
  return (alt ? `Für den ${datumDe} ist schon eine Antwort eingetragen ` +
                `(${altText}). Sie wird ERSETZT, auch im Brand-Book.\n\n` : "") +
    (art === "gespraech"
      ? `Antwort „Gespräch“ eintragen, datiert auf den ${datumDe}? Die ` +
        `Erinnerungen hören auf. In die Kundenaufträge schiebst du „${name}“ ` +
        "selbst, der Status steht dann gleich auf „in Verhandlung“."
      : art === "interesse"
      ? `Antwort „Interesse“ eintragen, datiert auf den ${datumDe}? „${name}“ ` +
        "bleibt in der Pitchliste, die Erinnerungen laufen weiter. In die " +
        "Kundenaufträge schieben geht trotzdem, dann wählst du den Status."
      : `Antwort „Absage“ eintragen, datiert auf den ${datumDe}? Die Marke ` +
        "springt danach zurück auf Pitch.");
}
// Juengste Antwort mit lesbarem Datum; Gleichstand -> die spaetere im Array.
function juengsteAntwort(events) {
  let juengste = null, wert = -1;
  for (const e of events || []) {
    if (!e || e.typ !== "Antwort") continue;
    const d = eventDatum(e);
    if (d === null) continue;
    if (d >= wert) { wert = d; juengste = e; }
  }
  return juengste;
}
// Die "historische" Zusage, OHNE Rueckweg. Fuer den Zustand zaehlt
// wirksameZusage(m).
function zusageDatum(events, m) {
  const j = juengsteAntwort(events);
  return j && istZusage(j, m) ? eventDatum(j) : null;
}

function zusageAusEreignissen(events, m) {
  return zusageDatum(events, m) !== null;
}

// Wann wurde zuletzt aus den Kundenauftraegen ZURUECK in die Pitchliste
// geschoben? -1, wenn nie.
//
// Gefunden am 25.09. beim Bau von Etappe C, gemeldet von test_v133 und vom
// Stresslauf gegen den Echtbestand ("Marke ist ohne Zusage verschiebbar"):
// kundenauftragZurueck() laesst die Antwort-Ereignisse ABSICHTLICH stehen -
// der Rueckzug ist ein neuer Eintrag, keine Ruecknahme der Zusage. Eine
// Ableitung, die nur die Ereignisse liest, sieht deshalb die alte Zusage
// und gibt die Marke sofort wieder frei. Mit dem Flag fiel genau das weg,
// weil ruecksprungAufPitch() es zurueckgesetzt hat.
//
// Am Bestand gemessen: 0 Marken sind bisher zurueckgeschoben worden. Der
// Weg ist gebaut und wird benutzt - der Fehler sass nur noch nicht drin.
// Wie viele Antworten stehen in der Historie? Das ist die Sequenznummer,
// an der sich "verbraucht" entscheidet.
function antwortStand(events) {
  let n = 0;
  for (const e of events || []) if (e && e.typ === "Antwort") n++;
  return n;
}

// Ist die Zusage schon einmal in einen Auftrag umgesetzt und wieder
// zurueckgezogen worden?
//
// NICHT ueber Datumsvergleich (erster Entwurf vom 25.09., vom Stresslauf
// widerlegt): Rueckzug und Antwort sind beide nur TAGESGENAU. Schiebt
// Andrea zurueck und sagt am selben Tag neu zu, ist keine Reihenfolge
// feststellbar - "strikt neuer" sperrt dann die echte neue Zusage, und
// "neuer oder gleich" laesst die alte durch. Der Stresslauf trifft den Fall
// in JEDER Runde, er ist also nicht selten, sondern der Normalfall.
//
// Stattdessen merkt sich der Rueckweg, wie viele Antworten es damals gab
// (Codex, 25.09.: "du brauchst eine gemeinsame, eindeutige Reihenfolge").
// Kommt spaeter eine Antwort dazu, ist die Zusage frisch. Das ist exakt,
// unabhaengig von Datumsformaten und von nachgetragenen Antworten.
//
// Fehlt der Merker, sperrt der Rueckzug. Betrifft nur Eintraege aus der
// Zeit vor v167 - im Bestand gemessen: 0 von 9.
function letzterRueckweg(m) {
  let letzter = null;
  for (const h of (m && m.kundenauftragHistorie) || [])
    if (h && h.richtung === "zurueck") letzter = h;   // der spaeteste im Array
  return letzter;
}

// Die Zusage, die den ZUSTAND bestimmt (Etappe 1, ersetzt zusageVerbraucht):
// juengste Antwort ist eine Zusage UND sie ist nicht durch einen spaeteren
// Rueckweg (Abbruch -> Pitchliste) verbraucht. Rueckgabe: Ereignis oder null.
// Reihenfolge der Merker wie Bauplan 2.1: entwertet (App-Eingabe nach dem
// Rueckweg) > antwortWert (ab v233) > antwortStand (v167-v232) > Datum.
function wirksameZusage(m) {
  const j = juengsteAntwort(m && m.events);
  if (!j || !istZusage(j, m)) return null;
  const h = letzterRueckweg(m);
  if (!h || h.entwertet) return j;
  if (Number.isFinite(h.antwortWert)) return eventDatum(j) > h.antwortWert ? j : null;
  if (Number.isFinite(Number(h.antwortStand)))
    return antwortStand(m.events) > Number(h.antwortStand) ? j : null;
  const rueck = datumWert(h.datum);
  if (rueck >= 1e12) return null;        // unlesbares Datum -> sperren
  return eventDatum(j) > rueck ? j : null;
}

// Der Status, wie er auf der Karte steht. "Gespräch" (v234, vorher
// "Zugesagt") UEBERLAGERT den
// gespeicherten Wert, statt ihn zu ersetzen: `status` traegt sonst den
// Schritt ("Follow up", "Creatorpool") oder Freitext aus dem Word, und den
// will niemand verlieren, nur weil eine Zusage vorliegt.
function statusAnzeige(m) {
  const pl = (m && m.pitchliste) || {};
  // v234: nur das Gespraech legt die Kadenz still; Interesse zeigt den
  // gespeicherten Schritt ("Follow up ..."), die Kadenz laeuft weiter.
  return kadenzStill(m) ? "Gespräch" : (pl.status || "");
}

// Zyklusgrenzen (Etappe 1, Codex-Fund folgeSeitPitch): ab hier zaehlen
// Follow-ups neu - eine Absage und ein Rueckweg (Abbruch -> Pitchliste).
function zyklusGrenzen(events, hist) {
  const g = [];
  for (const e of events || [])
    if (e && e.typ === "Antwort" && eventDatum(e) !== null &&
        antwortArt(e) === "absage") g.push(datumWert(e.datum));   // Absage braucht kein m
  for (const h of hist || [])
    if (h && h.richtung === "zurueck" && datumWert(h.datum) < 1e12)
      g.push(datumWert(h.datum));
  return g;
}
// Follow-ups seit dem letzten Pitch bzw. der letzten Zyklusgrenze. Gleiches
// Datum: Kontakt vor Antwort (wie kpiMarke) - eine Absage am Tag eines
// Follow-ups nullt also auch dieses.
function folgeSeitPitch(events, hist) {
  const punkte = (events || [])
    .filter((e) => e && (e.typ === "Pitch" || e.typ === "FollowUp")
                   && eventDatum(e) !== null)
    .map((e) => ({ d: datumWert(e.datum), rang: 0, fu: e.typ === "FollowUp" }))
    .concat(zyklusGrenzen(events, hist).map((d) => ({ d, rang: 1, fu: false })))
    .sort((a, b) => a.d - b.d || a.rang - b.rang);
  let n = 0;
  for (const p of punkte) n = p.fu ? n + 1 : 0;
  return n;
}

function bestandBefunde(marken) {
  const fehler = [], hinweise = [];
  const d = (x) => String(x || "").trim().toUpperCase() === "D";

  for (const m of marken || []) {
    const br = m.brandrating || {}, pl = m.pitchliste;
    // Archiv: D am Brandrating ODER an der Pitchzeile - dieselbe Regel wie
    // in pitchlisteAktuell(). Archivierte Marken haben zu Recht keine
    // Pitchzeile mehr; wer sie meldet, meldet jede Archivierung.
    const archiv = d(br.rating) || (pl && d(pl.rating));

    // --- 1. Word-Book gegen App (gab es schon) ---
    const abw = ratingAbweichung(m);
    if (abw.length) {
      // `abw` strukturiert dazu (v178): "Daten pruefen" baut daraus die
      // Auswahl Word|App je Feld (Backlog 44). `text` bleibt fuer Karte
      // und Protokoll.
      fehler.push({ name: m.name, art: "word-app", abw,
        text: abw.map((a) => `${a.feld}: Word ${a.book} / App ${a.excel}`)
          .join(" · ") });
    }

    // --- 2. Brandrating gegen Pitchzeile (NEU) ---
    // Lauft BEWUSST auch bei D. Gerade der Widerspruch "hier D, dort A" ist
    // der Fall, der eine Marke unsichtbar macht.
    if (pl) {
      const r = String(br.rating || "").trim().toUpperCase();
      const p = String(pl.rating || "").trim().toUpperCase();
      if (r && p && r !== p) {
        fehler.push({ name: m.name, art: "rating-pitch",
          text: `Rating ${r}, in der Pitchliste aber ${p}` +
            (p === "D" ? " — die Marke fehlt dadurch in der Pitchliste" : "") });
      }
    }

    // --- 2c. Rating im Book: genau EIN Buchstabe aus A-D (E2, 23.09.)
    // Entscheidung Tobias: gemeldet wird, nie geraten. Ein Book hat genau
    // ein Rating - aendern ja, zwei nebeneinander nie. Heute im Bestand
    // 0 Faelle (57x A-D, 61x leer, 0 Fremdwerte); die Pruefung ist
    // Vorsorge fuer den Tag, an dem doch etwas anderes in der Zelle steht.
    //
    // Laeuft VOR dem Archiv-Ausstieg: ein Doppelrating auf einer D-Marke
    // ist genauso falsch, und gerade bei D schaut sonst niemand mehr hin.
    // Leer ist KEIN Befund - 61 Books haben schlicht keinen Eintrag.
    const bookRating = String((m.kerninfos || {})["Rating (A-D)"] || "").trim();
    if (bookRating && !/^[A-D]$/i.test(bookRating)) {
      fehler.push({ name: m.name, art: "rating-unklar",
        text: `Im Brand-Book steht „${bookRating}“ als Rating — ` +
          "erwartet wird genau ein Buchstabe A, B, C oder D" +
          (/[\/,;+&]|\s/.test(bookRating)
            ? ". Sieht nach zwei Ratings in einer Zelle aus" : "") });
    }

    // --- 2d. Antworten (v234, Bauplan Antwortarten 2 + Codex R1 Fund 9) ---
    // Hinweis, kein Fehler: eine Antwort mit mehr als einer belegten Spalte
    // oder ganz ohne Kreuz (M2 23.11.: 0 Faelle), und zwei Antworten am
    // selben Datum (Identitaet ist Marke + Datum, die App schreibt die erste).
    const tage = new Map();
    for (const e of m.events || []) {
      if (!e || e.typ !== "Antwort") continue;
      if (antwortArt(e, m) === "") {
        hinweise.push({ name: m.name, art: "antwort-unklar",
          text: "Antwort vom " + e.datum + ": im Brand-Book ist nicht genau eine Spalte " +
            "mit „X“ angekreuzt (Gespräch · Interesse · Absage) — sie zählt nirgends" });
      }
      tage.set(e.datum, (tage.get(e.datum) || 0) + 1);
    }
    for (const [datum, anzahl] of tage) if (anzahl > 1) {
      hinweise.push({ name: m.name, art: "antwort-doppelt",
        text: anzahl + " Antworten am " + datum + " — die App kennt je Tag " +
              "nur eine und schreibt in die erste Zeile" });
    }

    if (archiv) continue;

    // --- 2b. Follow-up-Zaehler gegen die Historie (v139) ---
    //
    // Gefunden beim Durchspielen am 18.09.: Wer von Hand eine Follow-up-Zeile
    // ins Book tippt und danach in der App "erledigt" drueckt, hat die Zeile
    // zweimal im Word - der Zaehler zaehlt aber nur einmal. Umgekehrt geht es
    // auch: ein gezaehltes Follow-up, dessen Zeile nie im Book ankam
    // (Outbox-Fehler, den niemand bemerkt hat).
    //
    // HINWEIS, nicht Fehler. Im echten Bestand stehen drei solche Faelle -
    // als Fehler stuende ab sofort dauerhaft eine Warnkarte da, die niemand
    // wegbekommt. Dieselbe Tapeten-Falle wie beim 4-Sekunden-Banner.
    //
    // Und bewusst OHNE Reparatur-Knopf: die App weiss nicht, welche Seite
    // recht hat - genau wie beim Rating-Konflikt.
    // NICHT nach einem Gespraech (v140, Tobias 19.09.; v234: kadenzStill, Interesse zaehlt weiter): Ab da ist
    // der Zaehler kein laufender Zaehler mehr, sondern eine Notiz darueber,
    // WIE LANGE es gedauert hat - antwortEintragen() laesst ihn deshalb
    // ausdruecklich stehen. Ihn danach gegen die Historie zu halten
    // vergleicht zwei Dinge, die nicht mehr dasselbe messen sollen.
    //
    // Der Fall, der es aufgedeckt hat: Asam Beauty, am 15.09. erneut
    // gepitcht, Zusage noch am selben Tag. Zaehler 1 (vom Follow up davor),
    // null Follow-ups seit dem zweiten Pitch - gemeldet, obwohl alles
    // richtig war. Am Bestand nachgemessen: 9 Marken tragen das Flag, die
    // Regel nimmt genau diesen einen Fehlalarm weg und laesst die zwei
    // echten Befunde stehen.
    if (pl && !kadenzStill(m) &&
        String(pl.zaehler || "").trim()) {          // Etappe C (v167), v234: nur Gespraech friert
      const z = parseInt(pl.zaehler, 10);
      const echt = folgeSeitPitch(m.events, m.kundenauftragHistorie);
      if (!isNaN(z) && z !== echt) {
        hinweise.push({ name: m.name, art: "zaehler-ereignisse",
          text: "Follow-up-Z\u00e4hler steht auf " + z + ", in der Historie "
                + "stehen " + echt + " Follow-ups seit dem letzten Pitch" });
      }
    }

    // --- 3. Book ohne Pitchzeile ---
    //
    // Der Befund "haken-ohne-book" stand bis v170 HIER und verglich
    // `haken && !m.quelle`. Beide Felder setzt bookErstelltDaten()
    // gemeinsam, sie konnten also nie auseinanderlaufen - der Befund war
    // blind (gemessen 25.09.: 64 Haken, 64 quelle). Er sitzt jetzt in
    // bestandDateiBefunde(), wo die echte Dateiliste liegt.
    //
    // Diese Funktion bleibt bewusst PUR (Marken rein, Befunde raus, kein
    // OneDrive) - test_v105 prueft das. Eine Aussage ueber Dateien gehoert
    // deshalb nicht hierher.
    if (m.quelle && !pl) {
      const ereignisse = (m.events || []).length;
      if (ereignisse) {
        fehler.push({ name: m.name, art: "book-ohne-pitchzeile",
          text: `Book mit ${ereignisse} Ereignis(sen), aber keine Zeile in ` +
                "der Pitchliste — die Marke taucht in der Wiedervorlage nie auf" });
      } else {
        hinweise.push({ name: m.name, art: "nie-gepitcht",
          text: "Book liegt bereit, wurde aber nie gepitcht" });
      }
    }
  }
  return { fehler, hinweise };
}

// Spiegel an die eben geschriebene Datei angleichen (Tobias 07.09., v93).
// Gegenstueck zu bookWerte(): DIESELBEN vier Felder, DIESELBE Quelle
// (m.brandrating). Wird nur gerufen, nachdem bookErzeugen() "neu" gemeldet
// hat - dann steht im Word genau das, was hier eingetragen wird.
// Pur gehalten (keine Persistenz, kein DOM), damit test_rating.js es ohne
// OneDrive pruefen kann. Gibt die Zahl geaenderter Felder zurueck.
// ACHTUNG beim Aendern: laeuft bookWerte() und RATING_PAARE auseinander,
// behauptet der Spiegel etwas, das nicht in der Datei steht - schlimmer als
// die alte Meldung, weil dann gar nichts mehr warnt.
// LEERE Excel-Werte werden uebersprungen. Sonst landet "" im Spiegel, und
// kerninfosAktuell() ueberschreibt damit den aus dem Book gelesenen Wert -
// es ueberschreibt bei vorhandenem SCHLUESSEL, nicht erst bei Inhalt. Eine
// Marke ohne Excel-Brandfit haette so ihre Anzeige verloren. Fuer die
// Pruefung ist das ohne Belang: ratingAbweichung ueberspringt leere Seiten
// ohnehin, es gibt also nichts stillzulegen.
function kerninfosNachziehen(m) {
  const br = (m && m.brandrating) || {};
  m.kerninfos = m.kerninfos || {};
  let n = 0;
  for (const [label, feld] of RATING_PAARE) {
    const wert = String(br[feld] || "").trim();
    if (!wert) continue;
    if (m.kerninfos[label] !== wert) { m.kerninfos[label] = wert; n++; }
  }
  return n;
}

// Alter des Book-Spiegels (Tobias 07.09., v93). Die Pruefung vergleicht NICHT
// die Word-Datei, sondern m.kerninfos - deren Abzug aus dem letzten Einlesen.
// Wer direkt im Word korrigiert, sieht hier bis zum naechsten Import weiter die
// alte Meldung. Genau das kostete am 07.09. einen Abend Fehlersuche: die Books
// waren laengst richtig, die App zeigte treu den Stand von morgens 08:09.
//
// v164: Der Hinweis las `datenstand.importiert` - ein Feld, das NUR das
// PC-Werkzeug datenstand.py schreibt. Seit S5b importiert die App selbst,
// und damit log der Satz: am 24.09. stand dort "PC-Import vom 19.09.
// 23:50", obwohl die App um 21:58 desselben Tages 62 Books gelesen hatte.
// Fuenf Tage daneben, und ein Weg genannt, den es nicht mehr gibt.
//
// Massgeblich ist jetzt der juengste Import-Merker ueber alle Marken.
// Die Zahl daneben sagt, fuer wie viele er ueberhaupt gilt - ohne sie
// klaenge "vom 24.09." so, als waeren alle Books an dem Tag gelesen
// worden. `datenstand.importiert` bleibt als Rueckfall fuer Geraete,
// die noch nie selbst importiert haben.
function spiegelHinweis() {
  const marken = (datenstand && datenstand.marken) || [];
  let neuste = "", mit = 0;
  for (const m of marken) {
    const z = (m.bookImport && m.bookImport.zeit) || "";
    if (!z) continue;
    mit++;
    if (z > neuste) neuste = z;   // ISO-Text sortiert wie ein Datum
  }
  // KEIN Bruch "66 von 64". Der erste Entwurf zaehlte als Nenner die Marken
  // mit Haken "Brand Book" - und genau daran ist er zerbrochen: am 24.09.
  // hatten 66 Marken einen Import-Merker, aber nur 64 den Haken. Zwei Books
  // (Bergmensch, Teaballs) wurden gelesen, ohne dass die App weiss, dass es
  // sie gibt. Solange die beiden Zaehlungen auseinanderlaufen koennen, ist
  // die blosse Anzahl ehrlicher als ein Bruch, der Unsinn ergeben kann.
  const wann = neuste || (datenstand && datenstand.importiert) || "";
  return "Der Wert aus dem Word-Dokument ist nicht die Datei selbst, "
    + "sondern ihr Abzug aus dem letzten Einlesen"
    + (wann ? " vom " + String(wann).replace("T", " ").slice(0, 16) : "")
    + (mit ? " (" + mit + " Word-Dokumente gelesen)" : "")
    + ". Was direkt im Word geändert wird, erscheint hier erst nach "
    + "„⭳ Aus Brand-Books aktualisieren“.";
}

// Rating-Wechsel protokollieren. BEWUSST NICHT in m.events:
// dort haengen die KPI-Zaehlung und das Word-Book dran, ein Rating-Wechsel
// ist aber weder Kontakt noch Antwort. Eigene Liste, eigene Anzeige.
// Gibt true zurueck, wenn wirklich etwas eingetragen wurde.
function ratingWechselEintragen(m, alt, neu, datum) {
  const a = String(alt || "").trim().toUpperCase();
  const n = String(neu || "").trim().toUpperCase();
  if (!n || a === n) return false;
  (m.ratingHistorie = m.ratingHistorie || []).push(
    { datum, von: a, nach: n });
  return true;
}

// DER Weg, ein Rating zu aendern (v178, aus ratingFormular() herausgeloest).
// Zwei Aufrufer: das Formular und "Word gilt" in "Daten pruefen"
// (Backlog 44). Vorher stand der Ablauf inline im Speichern-Knopf - ein
// zweiter Aufrufer haette ihn kopieren muessen, und zwei Kopien laufen
// auseinander (das Muster, an dem dieses Projekt dreimal hing).
//
// `werte` in App-Schreibweise: { rating, brandfit, begeisterung,
// erfolgschance } - Buchstabe bzw. "⭐⭐⭐"/"❤️❤️". Rueckfragen (D) und
// Pruefungen gehoeren VOR den Aufruf: ab hier wird geaendert.
//
// Nicht hier: Persistieren und bookKerninfosMelden() - das macht der
// Aufrufer, wie bisher (bookKerninfosMelden NACH dem Verschieben, sonst
// schreibt es in den alten Ordner, v121).
//
// Liefert null, wenn fuer DIESE Marke schon ein Wechsel laeuft. Zwei
// Bedienwege (Formular, Daten pruefen) duerfen sich nicht ueberholen:
// der zweite laese `alt = m.bookordner`, bevor der erste ihn nachzieht -
// der "Besser im Glas"-Schaden (06.09.) ueber zwei Wege statt zwei Klicks.
const ratingLaeuft = new Set();
async function ratingSetzen(m, werte) {
  // Im Kundenbereich ändert sich das Rating nicht (v192, Backlog 58 b; seit
  // v193 auch im Archiv, Tobias 02.10.). Die Knöpfe sind dort ausgeblendet -
  // das hier ist das Netz für jeden Weg, der trotzdem ankommt (offenes
  // Sheet, Brand-Rating-Sheet, Daten prüfen).
  // null wie "läuft schon": beide Aufrufer brechen dann ab, ohne zu
  // speichern oder ins Word zu schreiben - der Banner steht schon.
  if (imKundenbereich(m)) {
    banner("Im Kundenbereich ändert sich das Rating nicht.");
    return null;
  }
  const k = schluessel(m.name);
  if (ratingLaeuft.has(k)) {
    banner("„" + m.name + "“: Rating wird gerade gespeichert — kurz warten.");
    return null;
  }
  ratingLaeuft.add(k);
  try {
    const br = m.brandrating;
    const altRating = String(br.rating || "").trim();
    Object.assign(br, werte);
    // Der Grund gilt nur fuer D, auch wenn der Wechsel aus "Daten pruefen" kommt.
    if (!istD(br.rating)) delete br.dgrund;
    if (m.pitchliste)
      Object.assign(m.pitchliste, { rating: br.rating, geaendert: lokalIso() });

    // Wechsel festhalten (v92). Vorher gab es keinerlei Rating-Historie -
    // die Frage "war das mal ein B?" war schlicht nicht beantwortbar.
    const gewechselt =
      ratingWechselEintragen(m, altRating, br.rating, deDatum(isoInTagen(0)));

    // Book in den Ordner des neuen Ratings ziehen. bookordner wird IMMER
    // gesetzt - auch wenn das Verschieben scheitert, dann eben auf den
    // alten Ordner. Sonst wandert der berechnete Pfad mit dem Rating, die
    // Datei aber nicht ("Besser im Glas", 06.09.). Ziel und Ausgang VOR
    // dem await festhalten (24.3).
    // Liegt das Book in einem Kundenauftrags-Ordner (v191), sagt sein Ort
    // nichts ueber das Rating - es bleibt, wo es ist. Sonst zoege ein
    // Rating-Wechsel es lautlos aus dem Auftrag heraus (Code-Review 01.10.).
    // Seit v193 ueber bookUmziehen() in der Schreib-Kette (Codex, 02.10.):
    // das Ziel bestimmt das Kettenglied frisch (bookSollOrdner = neues
    // Rating, im Kundenbereich ist das Rating ohnehin gesperrt). Deshalb
    // auch dann einreihen, wenn bookordner noch auf einem Auftrags-Ordner
    // steht - laeuft gerade der Rueckweg-Umzug, kaeme das Book sonst im
    // Ordner des ALTEN Ratings an (Codex, Runde 2).
    // bookordner nur nachtragen, wenn er fehlt (Andreas gewachsene Books):
    // ohne ihn rechnete bookOrdner() schon mit dem neuen Rating.
    // Bei D auch ohne Wechsel: D1 -> D2 aendert nur den Grund. Liegt das Book
    // schon richtig, tut bookUmziehen() nichts.
    if ((gewechselt || istD(br.rating)) && br.brandbook) {
      if (!m.bookordner) m.bookordner = altRating;
      umzugMeldung(await bookUmziehen(m));
    }
    return gewechselt;
  } finally {
    ratingLaeuft.delete(k);
  }
}

// Stufe 2 erledigt = Brand hat eine Pitchzeile - eine Bedingung fuer
// Statuszeile und Knopf. Seit v104 reicht der Datenstand: der Snapshot
// fuehrt keine Pitchliste mehr.
function inPitchliste(m) {
  return Boolean(m.pitchliste);
}

// Ratings bearbeiten (Tobias 01.09.): Fit/Begeisterung/Erfolgschance und
// das A-D-Rating koennen im Projektverlauf auch SINKEN - deshalb ueberall
// aenderbar, wo die Brand auftaucht (Brand-Rating-Sheet + Pitchlisten-
// Sheet). Rating D = inaktiv/Archiv: damit fliegt die Brand aus der
// Pitchliste (Filter in pitchlisteAktuell), bleibt aber im Brand Rating.
// ZWEI getrennte Formulare (Tobias 01.09., v48) - getrennt nach Herkunft
// der Daten, nicht nach Bildschirmplatz:
//   "✎ Rating"        (Sheet-Kopfzeile) - Rating/Fit/Begeisterung/Erfolgs-
//                     chance, also die Felder aus dem Excel-Blatt.
//   "✎ Kontaktdaten"  (Knopfreihe)      - Website/Ansprechpartner/E-Mail/
//                     Social Media, die gibt es NUR im Brand-Book.
// Achtung beim Lesen: im Word stehen beide Gruppen in derselben Kerninfos-
// Tabelle. "Kontaktdaten" heisst also "nur im Book zu Hause", nicht
// "das einzige, was ins Book wandert".
// Jedes Formular ist eine eigene History-Ebene (v44): Zurueck/Schliessen/
// Abbrechen/Speichern gehen per history.back() zur Brand-Ansicht zurueck,
// erst das naechste Zurueck schliesst das Sheet.
function formularKnopf(z, bau, modus, label) {
  const b = el("button", "chip", label);
  b.onclick = () => {
    if (z.modus === modus) { history.back(); return; } // erneut = Formular zu
    // Wechsel Kontakt -> Rating: dieselbe Ebene ersetzen, KEIN zweiter
    // History-Eintrag - sonst tat danach eine Zurueck-Geste nichts
    // (Codex 27.10., Fund 5).
    if (!z.modus) {
      sheetEbene = () => { z.modus = null; bau(); };
      history.pushState({ sheet: true }, "");
    }
    z.modus = modus;
    bau();
  };
  return b;
}

// Baut den Formular-Teil eines Sheets. Gibt null zurueck, wenn gerade kein
// Formular offen ist - dann zeichnet der Aufrufer seine normale Ansicht.
function formularAnsicht(z, m) {
  if (z.modus === "rating") {
    const f = document.createDocumentFragment();
    f.append(el("div", "abschnitt", "Rating bearbeiten"),
      ratingFormular(m, () => history.back()));
    return f;
  }
  if (z.modus === "kontakt") {
    const f = document.createDocumentFragment();
    f.append(el("div", "abschnitt", "Kontaktdaten bearbeiten"),
      kontaktFormular(m, () => history.back()));
    return f;
  }
  if (z.modus === "abbrechen") {      // v233, "✕ Abbrechen" im Kundenauftrag
    const f = document.createDocumentFragment();
    f.append(el("div", "abschnitt", "Auftrag abbrechen"),
      abbruchFormular(m, () => history.back()));
    return f;
  }
  return null;
}

// Status-Wahl beim Anlegen eines Auftrags (v233, E10): zwei Chips OHNE
// Vorauswahl, die Wahl steht in z.status. Der Aufrufer sperrt seinen Knopf,
// bis gewaehlt ist - fuer "→ in Kundenaufträge", "＋ Neuer Auftrag", "＋ Kunde".
function statusChips(z, neu) {
  const f = document.createDocumentFragment();
  f.append(el("div", "stand", "Status:"), chipFilter(AUFTRAG_STATUS, z.status || "",
    (w) => { z.status = w || null; }, neu));
  return f;
}

// Formular "Auftrag abbrechen" (v233, Bauplan 3.3). Fragen in dieser
// Reihenfolge: Ziel (immer, keine Vorauswahl, E5), Nutzungsrechte (nur wenn
// welche erfasst sind, E7), Grund (freiwillig). Der Umsatz ist KEINE Frage,
// nur eine Infozeile nach Status (E6). Beim Tippen wird die Marke frisch
// geholt und die Kennung verglichen: wechselte der Auftrag bei offenem
// Formular (OneDrive-Abgleich), wird nichts abgebrochen.
function abbruchFormular(m, fertig) {
  const wrap = el("div");
  m = markeZuName(m.name) || m;
  const ka = m.kundenauftrag;
  const fehler = "Das ging nicht — bitte die Liste einmal neu laden.";
  if (!ka) { wrap.append(el("div", "stand", fehler)); return wrap; }
  const kennung = ka.kennung, rechte = nrListe(ka).length;
  const w = { ziel: "", rechte: "" };
  const rating = m.brandrating ? String(m.brandrating.rating || "").trim() : "";
  const erklaert = {
    pitchliste: `„${m.name}“ steht danach wieder in der Pitchliste, der Pitch ist ` +
      "heute fällig." + (rating ? ` Das Brand-Book zieht zurück nach „${bookOrdnerName(rating)}“.` : ""),
    kundenpflege: `„${m.name}“ ist danach wieder in der Kundenpflege. Das Brand-Book ` +
      "bleibt in „Kundenaufträge“.",
    ruhend: `„${m.name}“ ruht danach im Archiv, „＋ Neuer Auftrag“ holt sie zurück. ` +
      `In die Pitchliste geht es nicht: ${m.pitchliste ? "Rating D" : "keine Pitchzeile"}.`,
  };
  const erkl = el("div", "stand");
  const ok = el("button", "chip haupt", "✕ Auftrag abbrechen");
  const sperre = el("div", "stand", "Bitte erst die Frage(n) oben beantworten.");
  const pruefen = () => {
    const bereit = !!w.ziel && (!rechte || !!w.rechte);
    ok.disabled = !bereit;
    sperre.hidden = bereit;
    erkl.textContent = w.ziel ? "Der Auftrag kommt ins Archiv und zählt nicht als " +
      "Abschluss. " + erklaert[w.ziel] : "";
  };
  const zielText = { pitchliste: "Pitchliste", kundenpflege: "Kundenpflege",
                     ruhend: "ruht (Archiv)" };
  wrap.append(el("div", "stand", `Wohin geht „${m.name}“ danach?`),
    chipFilter(abbruchZiele(m).map((k) => [k, zielText[k]]), "",
      (x) => { w.ziel = x; }, pruefen), erkl);
  const offen = (ka.checkliste || []).filter((z) => z && !z.erledigt).length;
  if (offen) wrap.append(el("div", "stand", `${offen} Punkt(e) der Checkliste sind ` +
    "noch offen. Sie werden archiviert, nicht erledigt."));
  if (Number(ka.umsatz) > 0) {
    const betrag = kpiText("umsatz", Number(ka.umsatz));
    wrap.append(el("div", "stand", ka.status === "bestaetigt"
      ? `Der Betrag von ${betrag} zählt im Auftragswert (Status „bestätigt“), ` +
        "aber nicht als Abschluss."
      : `Der Betrag von ${betrag} zählt nicht, der Auftrag war noch in ` +
        "Verhandlung. Er bleibt im Archiv sichtbar."));
  }
  if (rechte) wrap.append(el("div", "stand", "Für diesen Auftrag " + (rechte === 1
      ? "ist 1 Nutzungsrecht" : `sind ${rechte} Nutzungsrechte`) + " erfasst. Weiter verfolgen?"),
    chipFilter([["ja", "Ja, Erinnerungen laufen weiter"], ["nein", "Nein, nur im Archiv lesbar"]],
      "", (x) => { w.rechte = x; }, pruefen));
  const notiz = el("input", "feld");
  notiz.type = "text";
  notiz.placeholder = "z. B. Budget gestrichen";
  wrap.append(el("div", "stand", "Grund (freiwillig):"), notiz);
  ok.onclick = () => {
    const mm = markeZuName(m.name);
    const r = mm && mm.kundenauftrag && mm.kundenauftrag.kennung === kennung &&
      auftragAbbrechen(mm, { ziel: w.ziel, notiz: notiz.value,
        rechteVerfolgen: w.rechte ? w.rechte === "ja" : undefined }, lokalIso());
    if (!r) { banner(fehler); return; }
    banner(`Abgebrochen. „${mm.name}“ ` + { pitchliste: "steht wieder in der Pitchliste.",
      kundenpflege: "ist wieder in der Kundenpflege.", ruhend: "ruht im Archiv." }[r.ziel] +
      (r.ziel === "ruhend" && !archivSichtbar()
        ? " Das Archiv ist gerade ausgeblendet (Einstellungen)." : ""));
    // K14: bis das Book umgezogen ist, fehlt die Marke in ihrer Rating-Gruppe
    bookNachziehen(mm, r.ziel === "pitchliste" && rating
      ? ` Bis dahin fehlt „${mm.name}“ in der Übersicht „${bookOrdnerName(rating)}“.` : "");
    fertig();
  };
  const zurueck = el("button", "chip", "Zurück");
  zurueck.onclick = fertig;
  const knoepfe = el("div", "chips");
  knoepfe.append(ok, zurueck);
  wrap.append(knoepfe, sperre);
  pruefen();
  return wrap;
}

// Auswahl D1/D2/D3, nur sichtbar, solange im Formular D gewaehlt ist.
function dGrundWahl(f) {
  const knoten = el("div");
  const reihe = chipFilter(D_GRUENDE, f.dgrund, (w) => { f.dgrund = w; }, () => {});
  reihe.className += " untereinander";
  knoten.append(el("div", "stand", "Warum D?"), reihe);
  const zeigen = () => { knoten.hidden = !istD(f.rating); };
  zeigen();
  return { knoten, zeigen };
}

// Kategorie waehlen: die zehn festen, dazu alle, die es sonst noch gibt.
// "+ andere" oeffnet ein Textfeld. wert() liefert die Auswahl.
function kategorieFeld(aktuell) {
  const knoten = el("div");
  const s = el("select", "feld");
  s.setAttribute("aria-label", "Kategorie");
  const weitere = sonstVorschlaege("brandrating", "kategorie")
    .filter((k) => !KATEGORIEN.includes(k));
  if (aktuell && !KATEGORIEN.includes(aktuell) && !weitere.includes(aktuell))
    weitere.push(aktuell);
  s.append(new Option("Kategorie wählen", ""));
  for (const k of [...KATEGORIEN, ...weitere]) s.append(new Option(k, k));
  s.append(new Option("＋ andere …", "+"));
  s.value = aktuell || "";
  const frei = el("input", "feld");
  frei.placeholder = "Neue Kategorie";
  frei.setAttribute("aria-label", "Neue Kategorie");
  frei.hidden = true;
  s.onchange = () => { frei.hidden = s.value !== "+"; if (!frei.hidden) frei.focus(); };
  knoten.append(s, frei);
  return { knoten, wert: () => (s.value === "+" ? frei.value.trim() : s.value) };
}

function ratingFormular(m, fertig) {
  const br = m.brandrating;
  const wrap = el("div");
  const f = { rating: String(br.rating || "").trim(),
    fit: symAnzahl(br.brandfit), geist: symAnzahl(br.begeisterung),
    chance: symAnzahl(br.erfolgschance),
    dgrund: br.dgrund || dGrundVorschlag(m) };
  const skala = [1, 2, 3, 4, 5].map((n) => [n, String(n)]);
  const grund = dGrundWahl(f);
  const zeile = (titel, paare, feld) => wrap.append(
    el("div", "stand", titel),
    chipFilter(paare, f[feld], (w) => { f[feld] = w; }, () => { grund.zeigen(); }));
  zeile("Rating (A–D)",
    [["A", "A"], ["B", "B"], ["C", "C"], ["D", "D — inaktiv"]], "rating");
  wrap.append(grund.knoten);
  zeile("Brand Fit", skala, "fit");
  zeile("Begeisterung", skala, "geist");
  zeile("Erfolgschance", skala, "chance");
  const okZ = el("div", "chips");
  const ok = el("button", "chip haupt", "✓ Speichern");
  ok.onclick = async () => {
    if (!f.rating) { banner("Rating (A–D) fehlt."); return; }
    if (f.rating === "D" && String(br.rating || "").trim() !== "D" &&
        !confirm(`„${m.name}“ auf D setzen?\n` +
          "D = inaktiv/Archiv — die Brand verschwindet aus der " +
          "Pitchliste, bleibt aber im Brand Rating.")) return;
    // v178: Der eigentliche Wechsel steht in ratingSetzen() - DERSELBE Weg
    // wie "Word gilt" in "Daten pruefen" (Backlog 44). Die Werte werden VOR
    // dem await in eine const gezogen: die Chips bleiben waehrend des
    // Verschiebens anklickbar (24.3, Wache 1g in test_invarianten.js).
    const werte = { rating: f.rating,
      brandfit: "⭐".repeat(f.fit || 0),
      begeisterung: "❤️".repeat(f.geist || 0),
      erfolgschance: "⭐".repeat(f.chance || 0) };
    if (istD(f.rating)) werte.dgrund = f.dgrund || "";
    ok.disabled = true;
    try {
      if (await ratingSetzen(m, werte) === null) return;   // laeuft schon
    } finally { ok.disabled = false; }
    listeVeraltet = true;
    datenstandPersistieren();
    // Fix B (v121): das Book verschieben allein reichte nie - im Dokument
    // stand weiter das alte Rating, und "Daten pruefen" meldete es bis in
    // alle Ewigkeit (Landpark, urbanjngl am 11.09.).
    // NACH bookVerschieben, nicht davor: bookPfad() muss den neuen Ordner
    // kennen, sonst liest der Schreibvorgang an der alten Stelle ins Leere.
    bookKerninfosMelden(m);
    fertig();
  };
  const ab = el("button", "chip", "Abbrechen");
  ab.onclick = fertig;
  okZ.append(ok, ab);
  wrap.append(okZ);
  return wrap;
}

// Domain aus einem eingetippten Website-Wert. "https://www.balolo.de/shop"
// -> "balolo.de". Leer, wenn nichts Brauchbares drinsteht.
function domainVon(wert) {
  const t = String(wert || "").trim().toLowerCase()
    .replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0];
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(t) ? t : "";
}

// Suchanfrage je Kontaktfeld (pur, testbar). Kern des Ganzen (Tobias 03.09.):
// Steht die Website schon im Formular, wird die Suche per `site:` auf GENAU
// diese Domain eingegrenzt - dann durchsucht Google die Homepage der Marke
// fuer uns. Das ist der Ersatz fuer das Auslesen der Seite, das aus dem
// Browser wegen CORS nicht geht: nicht wir greifen zu, sondern Googles
// Index, den es ohnehin schon gibt.
// Ohne Website bleibt es bei einer Suche ueber den Markennamen in
// Anfuehrungszeichen - sonst findet Google irgendeine aehnliche Firma.
const SUCHE = "https://www.google.com/search?q=";

function suchAnfrage(label, name, website) {
  const d = domainVon(website);
  const marke = `"${name}"`;
  switch (label) {
    case "Website":      return `${marke} offizielle Website`;
    case "Social Media": return d ? `site:${d} instagram` : `${marke} instagram`;
    // Genau die Woerter, unter denen Firmen ihre Creator-Kontakte fuehren.
    // OR muss in Google GROSS geschrieben sein, sonst zaehlt es als Wort.
    case "Ansprechpartner": return d
      ? `site:${d} (influencer OR ugc OR kooperation OR presse OR marketing)`
      : `${marke} (influencer OR ugc OR kooperation) ansprechpartner kontakt`;
    case "E-Mail": return d
      ? `site:${d} (impressum OR kontakt OR presse) email`
      : `${marke} impressum kontakt email`;
    default: return marke;
  }
}

function suchLink(label, name, website) {
  return SUCHE + encodeURIComponent(suchAnfrage(label, name, website));
}

// Seiten, die auf Firmen-Homepages fast immer unter demselben Pfad liegen
// (Tobias 03.09.). Das Impressum ist in Deutschland sogar Pflicht (§5 DDG)
// und praktisch immer /impressum - dasselbe Muster wie bei den Domains,
// deshalb funktioniert Raten hier, waehrend es bei einem Personennamen
// scheitert. Ein Fehlversuch kostet eine Sekunde; pruefen koennen wir es
// vorher nicht (CORS), also gar nicht erst versuchen.
const MARKEN_SEITEN = [["impressum", "Impressum"], ["kontakt", "Kontakt"],
                       ["kooperation", "Kooperation"], ["presse", "Presse"]];

// "" wenn im Website-Feld keine brauchbare Domain steht.
function seitenLink(website, pfad) {
  const d = domainVon(website);
  return d ? `https://${d}/${pfad}` : "";
}

// Kontaktdaten (Phase 6): standen bisher NUR im Word-Book - bei einer
// App-angelegten Brand waren sie deshalb bis zum naechsten PC-Export
// unsichtbar. Vorbelegt mit dem aktuellen Stand (Book + App-Overlay).
// Kein Pflichtfeld: eine Brand ohne bekannte E-Mail ist ein normaler
// Zwischenstand, kein Fehler.
function kontaktFormular(m, fertig) {
  const wrap = el("div");
  const vorhanden = kerninfosAktuell(m, quelleZuName(m.name));
  const eingaben = {};
  // Zweite E-Mail (v202): nur in der App, nicht im Brand-Book (Tobias, 04.10.).
  // Steht direkt unter "E-Mail" (v203, Backlog 60) - wird unten in der
  // Schleife nach dem E-Mail-Block eingehaengt.
  const email2 = el("input", "feld");
  email2.type = "email";
  email2.value = m.email2 || "";
  // v211: "✨ Kontakt suchen" oben - liest die Felder erst beim Klick.
  const felder = { email2: { input: email2, hinweis: el("div", "stand") } };
  wrap.append(...kontaktKiKnopf(m, felder), erklaerung("Kontakt suchen",
    "ChatGPT sucht Website, Instagram, Ansprechpartner und E-Mail der Marke " +
    "(Impressum, Kontakt- und Presseseite). An OpenAI gehen nur der Name und " +
    "die Website. Leere Felder werden vorausgefüllt, ausgefüllte nie " +
    "überschrieben — weicht ein Fund ab, steht er darunter. Gespeichert wird " +
    "erst mit „✓ Speichern“. Etwa 1–5 Cent je Suche."));
  for (const label of KONTAKT_FELDER) {
    wrap.append(el("div", "stand", label));
    const i = el("input", "feld");
    i.type = label === "E-Mail" ? "email" : "text";
    if (label === "Website") i.inputMode = "url";
    i.value = vorhanden[label] || "";
    eingaben[label] = i;
    wrap.append(i);
    // Such-Knopf fuer JEDES Kontaktfeld (v67; vorher nur Website und Social
    // Media). Das ist NUR ein Link auf eine Suchseite - keine API, kein
    // Schluessel, kein Kontingent. Mit der abgeschalteten Custom Search API
    // (siehe Chronik v56) hat das nichts zu tun.
    // Die Anfrage wird beim KLICK gebaut, nicht beim Zeichnen: so nutzt sie
    // eine Website, die gerade erst eingetragen wurde.
    const suche = () => suchLink(label, m.name, eingaben["Website"].value);
    {
      const z = el("div", "chips");
      const b = el("button", "chip", "🔎 " + label + " suchen");
      const hinweis = el("div", "stand");
      felder[label] = { input: i, hinweis };
      // Website: erst raten lassen (webVorschlag prueft marke.de/.com per
      // DNS - kein Schluessel, kein Kontingent, kein CORS). Trifft es nicht,
      // oeffnet wie bisher die Browser-Suche. Social Media laesst sich so
      // nicht pruefen (instagram.com existiert immer), da bleibt es beim
      // Browser. Google Custom Search war hier kurz drin und ist wieder
      // raus: seit 01/2026 duerfen neue Suchmaschinen nur noch 50 fest
      // eingetragene Domains durchsuchen - fuer "finde die Seite einer
      // unbekannten Marke" damit nutzlos, Abschaltung 01.01.2027.
      b.onclick = async () => {
        if (label !== "Website") {
          window.open(suche(), "_blank", "noopener");
          return;
        }
        b.disabled = true;
        hinweis.textContent = "Suche Domain …";
        const vorher = i.value;
        const gefunden = await webVorschlag(m.name);
        b.disabled = false;
        if (!gefunden) {
          hinweis.textContent = "Keine passende Domain geraten — Browser-Suche geöffnet.";
          window.open(suche(), "_blank", "noopener");
          return;
        }
        // Inzwischen getippt oder von der KI gefuellt: nicht ueberschreiben
        // (Codex 27.10., Fund 9).
        if (i.value !== vorher) { hinweis.textContent = "Geraten: " + gefunden + " — Feld nicht geändert."; return; }
        i.value = gefunden;
        hinweis.textContent = "Geraten und per DNS bestätigt — bitte kurz prüfen.";
      };
      z.append(b);
      wrap.append(z, hinweis);
    }
    if (label === "E-Mail")
      wrap.append(el("div", "stand", "E-Mail 2 (nur in der App)"), email2, felder.email2.hinweis);
  }

  // Direktlinks auf die ueblichen Unterseiten - ein Tipp statt Umweg ueber
  // eine Trefferliste. Immer sichtbar, auch ohne Website: sonst muesste das
  // Formular beim Tippen neu zeichnen, und der Hinweis erklaert besser, was
  // fehlt, als ein Knopf, der gar nicht erst da ist.
  //
  // Standen bis v78 im ratingFormular - dort aber ohne Website-Feld, und
  // der urspruengliche Zugriff auf eingaben["Website"] (v73: ReferenceError)
  // zeigt, dass sie von Anfang an hierher gehoerten. Sie dienen der
  // Kontaktrecherche, nicht dem Rating-Urteil (Tobias 05.09.).
  // Wie bei den Such-Knoepfen wird die Website beim KLICK gelesen: gerade
  // eingetippt und sofort ausprobierbar, ohne Speichern.
  wrap.append(el("div", "stand", "Seiten der Marke direkt öffnen"));
  const sz = el("div", "chips");
  const sHinweis = el("div", "stand");
  for (const [pfad, titel] of MARKEN_SEITEN) {
    const b = el("button", "chip", titel);
    b.onclick = () => {
      const url = seitenLink(eingaben["Website"].value, pfad);
      if (!url) {
        sHinweis.textContent = "Dafür erst die Website eintragen.";
        return;
      }
      sHinweis.textContent = "";
      window.open(url, "_blank", "noopener");
    };
    sz.append(b);
  }
  wrap.append(sz, sHinweis, erklaerung("Seiten der Marke direkt öffnen",
    "Geraten aus der Website — gibt es die Seite nicht, kommt eine " +
    "Fehlermeldung der Marke. Prüfen können wir das vorher nicht."));

  const okZ = el("div", "chips");
  const ok = el("button", "chip haupt", "✓ Speichern");
  ok.onclick = () => {
    // Backup, "Andreas Stand holen" oder ein Import aus den Einstellungen
    // koennen die Marke unter dem offenen Formular austauschen - dann ginge
    // das Speichern still ins Leere (Codex 27.10., Fund 1+2).
    if (markeZuName(m.name) !== m) {
      banner("Der Datenstand wurde inzwischen ersetzt — nichts gespeichert. " +
             "Bitte das Fenster schließen und die Marke neu öffnen.");
      return;
    }
    m.kerninfos = m.kerninfos || {};
    for (const [label, i] of Object.entries(eingaben))
      m.kerninfos[label] = i.value.trim();
    if (email2.value.trim()) m.email2 = email2.value.trim(); else delete m.email2;
    listeVeraltet = true;
    datenstandPersistieren();
    bookKerninfosMelden(m);                       // Fix B (v121)
    fertig();
  };
  const ab = el("button", "chip", "Abbrechen");
  ab.onclick = fertig;
  okZ.append(ok, ab);
  wrap.append(okZ, erklaerung("Kontaktdaten",
    "Landet beim „Brand-Book erstellen“ im Word. Steht das Book schon, " +
    "wird die Änderung dort sofort nachgetragen."));
  // Dieses Formular geht nicht durch abschnitt() - also selbst einsammeln.
  return erklaerungenAnsEnde(wrap);
}

// Löschen nur für App-angelegte Brands (erstellt-Marker) - Andreas
// gewachsene Excel-/Book-Daten fasst die App nicht an. Gemeinsam fuer
// Pitchlisten- und Brand-Rating-Sheet (seit v42 landen neue Brands erst
// nach "Brand-Book befüllt" in der Pitchliste - loeschen muss vorher
// schon gehen).
// C4 (27.09.): "Umbenennen" steht bei ALLEN Brands, auch importierten
// (Tobias) - Loeschen bleibt App-angelegten vorbehalten.
function bereichVerwaltung(m) {
  const frag = document.createDocumentFragment();
  const lz = el("div", "chips");
  const uk = el("button", "chip", "✏️ Umbenennen");
  uk.onclick = async () => {
    const eingabe = prompt(`Neuer Name für „${m.name}“:`, m.name);
    if (eingabe === null || eingabe.trim() === m.name) return;
    // Schliessen nur, wenn DIESES Sheet noch offen ist - wie beim Loeschen.
    const schleier = document.getElementById("schleier");
    uk.disabled = true;
    try {
      const fehler = await markeUmbenennen(m, eingabe);
      if (fehler) { banner(fehler); return; }
      banner(`Umbenannt in „${m.name}“.`);
      if (document.getElementById("schleier") === schleier) history.back();
    } catch (e) {
      logZeile("brand-umbenennen-ausnahme", { marke: m.name, warum: String(e) });
      banner("Umbenennen fehlgeschlagen (" + e.message + ").");
    } finally { uk.disabled = false; }
  };
  lz.append(uk);
  if (!m.erstellt) {
    frag.append(abschnitt("Verwaltung", lz));
    return frag;
  }
  const lk = el("button", "chip", "🗑 Brand löschen");
  lk.onclick = async () => {
    // C7 (Codex R1 #3): mit der Marke gehen auch ihre Umsaetze aus den
    // Kennzahlen - das soll vor dem Loeschen dastehen, nicht danach auffallen.
    // v233: behaltene Betraege abgebrochener Auftraege gehen genauso mit.
    const ab = abschluesse(m), bh = behalteneBetraege(m);
    const summe = [...ab, ...bh].reduce((s, a) => s + a.umsatz, 0);
    if (!confirm(`„${m.name}“ komplett löschen?\n` +
        "Verschwindet aus allen Listen; ein per App angelegtes " +
        "Brand-Book wandert in den OneDrive-Papierkorb." +
        (ab.length || bh.length ? `\n\n${ab.length} abgeschlossene(r) Auftrag/Aufträge ` +
          (bh.length ? `und ${bh.length} Betrag/Beträge abgebrochener Aufträge ` : "") +
          `(${kpiText("umsatz", summe)}) verschwinden damit aus den Kennzahlen.` : ""))) return;
    // v176: erst schliessen, wenn geloescht ist - bleibt das Book
    // gesperrt, bleibt auch das Sheet offen, samt Hinweis.
    // Nur zurueck, wenn DIESES Sheet noch offen ist (Review 26.09.): hat
    // Andrea waehrend des Wartens selbst "zurueck" gedrueckt, ginge ein
    // zweites history.back() einen Schritt zu weit - bis aus der App.
    const schleier = document.getElementById("schleier");
    lk.disabled = true;
    try {
      if (await brandLoeschen(m) &&
          document.getElementById("schleier") === schleier) history.back();
    } finally { lk.disabled = false; }
  };
  lz.append(lk);
  frag.append(abschnitt("Verwaltung", lz, erklaerung("Brand löschen",
    "Nur möglich, weil diese Brand in der App angelegt wurde.")));
  return frag;
}

// ------------------------------------------------------ Sonstiges (v83)
// Vierter Reiter in beiden Brand-Sheets. Hier stehen die Excel-Spalten,
// fuer die es bisher KEIN Eingabefeld gab - sie kamen beim Import herein
// und waren in der App nur Text zum Anschauen (Tobias 06.09.).
// Abgleich Kopfzeile Vorlage <-> App, was fehlte:
//   Brand Rating: Status, Kategorie, Notizen, Paid Ad Aktivitaet,
//                 Adventskalender 2026
//   Pitchliste:   Kooperation
// Der Export braucht dafuer keine Zeile: xlsxRatingZeile/xlsxPitchZeile
// holen jeden Spaltenschluessel per Zugriff auf br/p, "extra:" ein-
// geschlossen. Feld hier gefuellt = Wert steht in der Excel.
// Alles ausser Paid Ad ist ein schlichtes Textfeld - die Excel-Spalten
// sind Freitext, ein Auswahlfeld waere geraten. Vorschlaege kommen per
// <datalist> aus den Werten, die schon im Datenstand stehen: nativ, kein
// Widget, waechst mit den Daten mit. Gegen "Selfcare"/"selfcare"-Dubletten
// beim Tippen auf dem Handy.
// Fehlt der Zweig (Marke ohne Pitchlisten-Zeile), faellt das Feld weg
// statt einen leeren Zweig anzulegen: eine erfundene Pitchlisten-Zeile
// wuerde die Marke in Liste UND Excel schwemmen.
// [Label, Zweig, Feldname, Vorschlagsliste?, volle Breite?]
// "breit" = das Feld bekommt die ganze Zeile statt einer halben Kachel.
// Kurze Werte (Status: "Kontaktiert") vertragen die halbe Breite, Freitext
// nicht. Unbekannte Excel-Spalten bekommen im Zweifel die volle Breite -
// wir wissen nicht, wie lang ihr Inhalt wird.
const SONST_FELDER = [
  ["Status", "brandrating", "status", true, false],
  ["Notizen", "brandrating", "notizen", false, true],
];
// Kooperation steht nicht mehr in der Liste: seit v224 Auswahl + Datum,
// siehe koopTeile() und bereichSonstiges().

// Fallback-Spaltenname, falls noch keine Marke die Spalte hat (frisch in
// der App angelegt, Datenstand ohne die Spalte).
const PAID_AD = "extra:Paid Ad Aktivität";

// Kooperation (v224, Tobias 08.11.): gespeichert bleibt EIN Text
// "Ja, 12.03.2026" / "Nein" / "" - Karte, Suche, Excel und Import lesen ihn
// unveraendert. In der App sind es zwei Felder wie bei Paid Ad. Datum nur
// bei "Ja" (Tobias 08.11., Variante A). null = passt nicht ins Muster, dann
// zeigt der Reiter das alte Freitextfeld, statt den Wert zu verlieren.
function koopTeile(wert) {
  const t = String(wert == null ? "" : wert).trim();
  if (!t) return ["", ""];
  const m = t.match(/^(ja|nein)\s*(?:,\s*(\d{1,2})\.(\d{1,2})\.(\d{4}))?$/i);
  if (!m) return null;
  const jn = m[1].toLowerCase() === "ja" ? "Ja" : "Nein";
  if (!m[2]) return [jn, ""];
  // Unmoegliches Datum ("31.02.") nimmt <input type=date> nicht an - das
  // Feld bliebe leer und Speichern loeschte den Wert still. Dann Freitext.
  const d = new Date(+m[4], +m[3] - 1, +m[2]);
  if (d.getMonth() !== +m[3] - 1 || d.getDate() !== +m[2]) return null;
  return [jn, `${m[4]}-${m[3].padStart(2, "0")}-${m[2].padStart(2, "0")}`];
}

function koopText(jn, iso) {
  if (jn !== "Ja") return jn || "";
  return iso ? "Ja, " + deDatum(iso) : "Ja";
}

// Partnerart (v223, Andrea 08.11.): feste Werte, deshalb ein echtes
// Auswahlfeld statt Freitext. Leer = noch nicht zugeordnet.
const PARTNERART = ["Affiliate / Influencer", "Sonstiges"];

// Die Excel-Zelle "Paid Ad Aktivität" ist EIN String "<Anzeigen> (<Budget>)"
// - "3", "2 (350)", auch "0 ( 830)" mit Leerzeichen. In der App sind es zwei
// Felder (Tobias 06.09.): laufende Anzeigen in der Werbebibliothek und
// Werbebudget der Firma. Beides traegt Andrea von Hand ein, gerechnet wird
// nichts. Zahlen sind NICHT auf 0-3 begrenzt: die Stufen aus dem Kriterien-
// Blatt sind nur Andreas erste Eintraege, kuenftig stehen dort 8, 17, 40.
// Was gar nicht ins Muster passt ("keine Anzeigen"), wandert unveraendert
// ins erste Feld und kommt unveraendert wieder heraus - lieber eine
// unschoene Zelle als ein stillschweigend geloeschter Wert.
function paidAdTeile(wert) {
  const t = String(wert == null ? "" : wert).trim();
  const m = t.match(/^(\d*)\s*(?:\(\s*(\d+)\s*\))?$/);
  return m && (m[1] || m[2]) ? [m[1], m[2] || ""] : [t, ""];
}

function paidAdText(anzeigen, budget) {
  const a = String(anzeigen == null ? "" : anzeigen).trim();
  const b = String(budget == null ? "" : budget).trim();
  return (a + (b ? " (" + b + ")" : "")).trim();
}

// Alle "extra:"-Spalten, die der Import IRGENDWO gefunden hat. Union ueber
// alle Marken, nicht nur die eine im Sheet: eine in der App angelegte Brand
// hat die Schluessel noch gar nicht, braucht die Felder aber trotzdem.
function extraSpalten() {
  const s = new Set();
  for (const x of (datenstand ? datenstand.marken : []))
    for (const k of Object.keys(x.brandrating || {}))
      if (k.startsWith("extra:")) s.add(k);
  return [...s].sort();
}

// Vorschlagswerte fuer ein Feld: was im Datenstand schon unter diesem
// Schluessel steht. Deckel bei 40, damit die Liste bedienbar bleibt.
function sonstVorschlaege(zweig, feld) {
  const werte = new Set();
  for (const x of (datenstand ? datenstand.marken : [])) {
    const w = String((x[zweig] || {})[feld] || "").trim();
    if (w) werte.add(w);
  }
  return [...werte].sort(nameVgl).slice(0, 40);
}

function bereichSonstiges(m, fertig) {
  const frag = document.createDocumentFragment();
  if (!m || !datenstand) return frag;
  const wrap = el("div");
  // Kachel-Gitter (v86, Tobias 06.09.): statt einer flachen Liste aus
  // Label+Feld. Die Spaltenzahl macht CSS per auto-fit - auf dem Handy
  // zwei schmale Kacheln, auf dem Tablet mehr. Freitext-Felder bekommen
  // die volle Zeile ("breit"), damit die Bedienung am Handy nicht
  // schlechter wird als vorher (Vorbehalt Tobias, 06.09.).
  const gitter = el("div", "sonst-gitter");
  const speichern = [];            // Funktionen, die beim Speichern schreiben

  // Eine Kachel: Beschriftung oben, Eingabefeld darunter.
  const kachel = (label, breit) => {
    const k = el("div", "sonst-kachel" + (breit ? " breit" : ""));
    k.append(el("div", "sonst-label", label));
    gitter.append(k);
    return k;
  };

  const feld = (label, zweig, name, vorschlag, breit) => {
    if (!m[zweig]) return;         // kein Zweig, kein Feld (s.o.)
    const k = kachel(label, breit);
    const i = el("input", "feld");
    const w = m[zweig][name];
    i.value = w == null ? "" : String(w);
    if (vorschlag) {
      const liste = sonstVorschlaege(zweig, name);
      if (liste.length) {
        const dl = el("datalist");
        dl.id = "vs-" + zweig + "-" + name.replace(/\W+/g, "-");
        for (const v of liste) {
          const o = el("option");
          o.value = v;
          dl.append(o);
        }
        i.setAttribute("list", dl.id);
        k.append(dl);
      }
    }
    k.append(i);
    speichern.push(() => { m[zweig][name] = i.value.trim(); });
  };

  if (m.brandrating || m.pitchliste) {
    const kat = kategorieFeld(kategorieVon(m));
    kachel("Kategorie", true).append(kat.knoten);
    speichern.push(() => kategorieSetzen(m, kat.wert()));
  }
  for (const [label, zweig, name, vorschlag, breit] of SONST_FELDER)
    feld(label, zweig, name, vorschlag, breit);

  // Kooperation: Ja/Nein + Datum (v224). Nur mit Pitchlisten-Zeile, wie zuvor.
  if (m.pitchliste) {
    const teile = koopTeile(m.pitchliste.kooperation);
    if (!teile) {
      feld("Kooperation (Ja/Nein, Datum)", "pitchliste", "kooperation", false, true);
    } else {
      const kJ = kachel("Kooperation", false);
      const jn = el("select", "feld");
      for (const v of ["", "Ja", "Nein"]) jn.append(new Option(v || "—", v));
      jn.value = teile[0];
      kJ.append(jn);
      const kD = kachel("Datum", false);
      const dat = el("input", "feld");
      dat.type = "date";
      dat.value = teile[1];
      kD.append(dat);
      const zeig = () => { kD.hidden = jn.value !== "Ja"; };
      jn.onchange = zeig;
      zeig();
      speichern.push(() => {
        m.pitchliste.kooperation = koopText(jn.value, dat.value);
      });
    }
  }

  // Zwischen Kooperation und Paid Ad (Andrea 08.11.). Breit, damit das
  // Paid-Ad-Paar darunter in einer Zeile zusammenbleibt.
  if (m.brandrating) {
    const k = kachel("Partnerart", true);
    const s = el("select", "feld");
    const w = m.brandrating.partnerart || "";
    s.append(new Option("— bitte wählen —", ""));
    for (const v of PARTNERART) s.append(new Option(v, v));
    // Fremder Wert (von Hand in den Datenstand getippt) bleibt waehlbar,
    // sonst loescht ihn das naechste Speichern still.
    if (w && !PARTNERART.includes(w)) s.append(new Option(w, w));
    s.value = w;
    k.append(s);
    speichern.push(() => { m.brandrating.partnerart = s.value; });
  }

  const extras = extraSpalten();
  const paidKey = extras.find((k) => k.toLowerCase().includes("paid ad")) || PAID_AD;
  if (m.brandrating) {
    const [a0, b0] = paidAdTeile(m.brandrating[paidKey]);
    // Zwei Zahlenfelder, bewusst nebeneinander: sie gehoeren zusammen und
    // sind beide kurz - genau der Fall, fuer den das Gitter gemacht ist.
    const kA = kachel(paidKey.slice(6) + " — laufende Anzeigen", false);
    const anz = el("input", "feld");
    anz.inputMode = "numeric";
    anz.value = a0;
    kA.append(anz);
    const kB = kachel("Werbebudget der Firma", false);
    const bud = el("input", "feld");
    bud.inputMode = "numeric";
    bud.value = b0;
    kB.append(bud);
    // Vorschau zeigt die fertige Zelle. Die Zusammensetzung passiert sonst
    // unsichtbar, und die Excel ist erst nach dem Export nachpruefbar.
    const vorschau = el("div", "stand sonst-vorschau");
    const zeig = () => { vorschau.textContent =
      "Kommt als eine Zelle in die Excel: „" + paidAdText(anz.value, bud.value) + "“"; };
    anz.oninput = bud.oninput = zeig;
    zeig();
    gitter.append(vorschau);
    speichern.push(() => {
      m.brandrating[paidKey] = paidAdText(anz.value, bud.value);
    });
  }

  // Restliche Excel-Spalten, die der Code nicht namentlich kennt
  // ("Adventskalender 2026", alles Kuenftige). Neue Spalte in der Excel =
  // neues Eingabefeld, ohne eine Zeile Code - gleiche Regel wie beim Import.
  for (const k of extras.filter((k) => k !== paidKey))
    feld(k.slice(6), "brandrating", k, true, true);

  wrap.append(gitter);
  const okZ = el("div", "chips");
  const ok = el("button", "chip haupt", "✓ Speichern");
  ok.onclick = () => {
    for (const s of speichern) s();
    if (m.pitchliste) m.pitchliste.geaendert = lokalIso();
    listeVeraltet = true;
    datenstandPersistieren();
    banner("Gespeichert — steht beim nächsten „Excel erzeugen“ in der Datei.");
    fertig();
  };
  okZ.append(ok);
  wrap.append(okZ);
  frag.append(abschnitt("Sonstiges", wrap, erklaerung("Sonstiges",
    "Die Excel-Spalten ohne eigenes Formular. Landet beim nächsten " +
    "„Excel erzeugen“ in der jeweiligen Spalte.")));
  return frag;
}

function brKarte(m) {
  const br = m.brandrating;
  const karte = el("div", "karte" + (br.brandbook ? "" : " leer"));
  const kopf = el("div", "kopf");
  // Rechts oben das Rating, darunter die Partnerart (v223) - leer = nichts.
  const rechts = el("span", "kopf-rechts", br.rating
    ? "Rating " + br.rating + (istD(br.rating) && br.dgrund ? " · " + br.dgrund : "") : "");
  if (br.partnerart) rechts.append(el("div", null, br.partnerart));
  kopf.append(el("span", "pill", br.kategorie || "—"), rechts);
  const skalen = [br.brandfit, br.begeisterung, br.erfolgschance]
    .filter(Boolean).join(" · ");
  karte.append(kopf, el("div", "titel", m.name),
    el("div", "kontext", (br.status || "—") + (skalen ? " · " + skalen : "")),
    el("div", "fuss",
      (br.brandbook ? "Brand-Book ✓" : "noch kein Brand-Book")
      + (bookGeaendert.has(m.name) ? " · ⭳ noch nicht gelesen" : "")));
  karte.classList.add("tippbar");
  karte.onclick = () => markeFrischOeffnen(m, sheetBrandrating);
  return karte;
}

function sheetBrandrating(m) {
  const wrap = el("div");
  const z = { modus: null };
  // Im Kundenauftrag kein Rating-Knopf (v192), ratingSetzen() sperrt ohnehin.
  const stift = datenstand && !imKundenbereich(m)
    ? formularKnopf(z, bau, "rating", "✎ Rating") : null;
  bau();
  sheetOeffnen(m.name, wrap, stift);

  function bau() {
    wrap.innerHTML = "";
    const br = m.brandrating;
    const formular = formularAnsicht(z, m);
    if (formular) { wrap.append(formular); return; }
    // Beschriftungen exakt wie in den Book-Kerninfos ("Rating (A-D)", ...) -
    // beides zeigt dieselben Werte aus zwei handgepflegten Quellen (Tobias
    // 31.08.: gleich benennen). Weichen sie ab, ist beim Uebertragen
    // zwischen Excel und Book etwas schiefgegangen.
    const felder = [
      ["Status", br.status], ["Kategorie", br.kategorie],
      ["Brand Fit", br.brandfit], ["Begeisterung", br.begeisterung],
      ["Erfolgschance", br.erfolgschance], ["Rating (A-D)", br.rating],
      ["Warum D", istD(br.rating)
        ? (D_GRUENDE.find(([k]) => k === br.dgrund) || [, "noch kein Grund"])[1] : ""],
      // Beide Stufen einzeln sichtbar (Tobias 01.09., v43)
      ["Brand-Book erstellen", br.brandbook ? "✓ erstellt" : "offen"],
      ["Brand-Book befüllt", inPitchliste(m) ? "✓ befüllt" : "offen"],
      // Rating nach dem Erstellen geaendert? Dann liegt die Datei weiter im
      // alten Ordner. Sichtbar machen, statt Ordner und Rating still
      // auseinanderlaufen zu lassen.
      ["Book liegt in",
        m.bookordner && m.bookordner !== ratingOrdner(m)
          ? bookOrdnerName(m.bookordner) + (istRatingOrdner(m.bookordner) &&
            String(m.bookordner)[0] !== String(br.rating).trim()
              ? ` (Rating ist inzwischen ${br.rating})` : "")
          : ""],
      ["Notizen", br.notizen],
      // Die "extra:"-Spalten (Paid Ad Aktivität, Adventskalender 2026, …)
      // standen hier seit v82 - damals der einzige Ort, an dem sie ueber-
      // haupt sichtbar waren. Seit v83 haben sie im Reiter "Sonstiges" ein
      // echtes Eingabefeld, hier waeren sie nur noch eine Dublette
      // (Tobias 06.09.). Unsichtbar werden koennen sie dadurch nicht:
      // renderBrandrating steigt ohne Datenstand vorher aus, und mit
      // Datenstand zeichnet bereichSonstiges die Felder immer.
    ].filter(([, w]) => w);
    const tab = el("div", "tabelle");
    for (const [label, wert] of felder) {
      const zeile = el("div", "zeile");
      zeile.append(el("span", "leise", label),
                   el("span", null, skalaWert(label, wert)));
      tab.append(zeile);
    }
    wrap.append(abschnitt("Brand Rating (Excel-Blatt)", tab));
    wrap.append(bereichAbschluss(br));
    // Gleicher Bauplan wie in der Pitchliste (Tobias 03.09.) - egal ob
    // Word-Import oder in der App angelegt.
    // "✎ Kontaktdaten" gehoert in den Reiter Kontakt, nicht zu den
    // Book-Knoepfen im Reiter Rating (Tobias 03.09.) - dort steht es
    // jetzt unter der Tabelle, die es bearbeitet.
    wrap.append(markenDetails(quelleZuName(m.name), true, m,
      datenstand ? formularKnopf(z, bau, "kontakt", "✎ Kontaktdaten") : null));
    wrap.append(bereichSonstiges(m, bau));
    if (datenstand) wrap.append(bereichVerwaltung(m));
    zuReitern(wrap, "reiterRating");
  }

  // Book-Workflow in ZWEI Stufen (Tobias 01.09., vorher ein Knopf
  // "Rating abgeschlossen"):
  //   Stufe 1 "Brand-Book erstellen" - Template nach OneDrive + Haken.
  //   Stufe 2 "Brand-Book befüllt"  - erst DANACH geht die Brand in die
  //     Pitchliste (ohne Termin, Startdatum setzt Andrea dort, Schritt 7).
  //   Dazwischen befuellt Andrea das Book in Word.
  function bereichAbschluss(br) {
    const frag = document.createDocumentFragment();
    if (!datenstand) return frag;
    // Rückgängig für die letzte Stufe (Regel: Erstellen nur zusammen
    // mit Löschen) - eine Ebene, wie beim Erledigt-Knopf
    const lb = datenstand.letztesBook;
    if (lb && schluessel(lb.name) === schluessel(m.name)) {
      // Bestaetigung auch IM Sheet (Tobias 01.09.) - das Banner allein
      // reichte nicht als Rueckmeldung
      frag.append(el("div", "stand",
        lb.stufe === 2
          ? "✓ Brand-Book befüllt: " + lb.zeit.replace("T", " ").slice(0, 16) +
            " — die Brand steht jetzt in der Pitchliste (ohne Termin)."
          : "✓ Brand-Book erstellt: " + lb.zeit.replace("T", " ").slice(0, 16)));
      const rz = el("div", "chips");
      const rk = el("button", "chip", "↶ Rückgängig");
      rk.onclick = async () => {
        rk.disabled = true;                 // v176: wartet jetzt auf OneDrive
        await bookRueckgaengig(m, lb);
        bau();
      };
      rz.append(rk);
      frag.append(rz);
      // kein return: nach Stufe 1 muss der Stufe-2-Knopf direkt sichtbar sein
    }
    const rating = String(br.rating || "").trim();
    const abc = ["A", "B", "C"].includes(rating);
    const online = typeof OD !== "undefined" && OD.konto();
    // Nur noch die Book-Knoepfe (Tobias 03.09.: "✎ Kontaktdaten" ist in
    // den Reiter Kontakt gewandert). Kann dadurch leer bleiben - dann
    // gar nicht erst einhaengen, sonst steht da eine leere Zeile.
    const reihe = el("div", "chips");
    const reiheRein = (...rest) => {
      if (reihe.children.length) frag.append(reihe);
      frag.append(...rest.filter(Boolean));
    };

    if (!br.brandbook) {
      // ------------------------------------------ Stufe 1: Book erstellen
      if (!abc) {
        reiheRein(el("div", "stand", rating === "D"
          ? "D-Brand = inaktiv/Archiv — kein Brand-Book, keine Pitchliste."
          : "Erst Rating (A–C) vergeben — es bestimmt Template und Ordner."));
        return frag;
      }
      if (!online) {
        reiheRein(el("div", "stand",
          "Fürs Brand-Book erst bei OneDrive anmelden (unten „OneDrive“)."));
        return frag;
      }
      const b = el("button", "chip haupt", "📄 Brand-Book erstellen");
      b.onclick = async () => {
        if (!confirm(`Brand-Book für „${m.name}“ anlegen?\n` +
            `Kommt als ${rating}-Brand nach OneDrive — Kerninfos (Name, ` +
            "Kontakt, Rating) trägt die App schon ein. Den Rest in Word " +
            "befüllen und hier „Brand-Book befüllt“ drücken.")) return;
        b.disabled = true;
        const erg = await bookErzeugen(m);
        if (erg === "fehler") {
          b.disabled = false;
          banner("Book-Anlage fehlgeschlagen — Internet/OneDrive prüfen.");
          return;
        }
        // "neu-leer" zaehlt wie "neu": die Datei LIEGT in OneDrive und muss
        // beim Rückgängig wieder verschwinden.
        bookErstelltDaten(m, erg !== "existiert", lokalIso());
        datenstandPersistieren();
        banner(erg === "existiert"
          ? "Book gab es schon in OneDrive — nur der Haken wurde gesetzt."
          : erg === "neu-leer"
            ? "Brand-Book angelegt, aber die Werte konnten nicht eingetragen "
              + "werden — im Word stehen noch Platzhalter."
            : `Brand-Book angelegt, Kerninfos schon eingetragen: ${rating} `
              + `Brands/Brand-Book ${m.name}.docx`);
        bau();
      };
      reihe.append(b);
      reiheRein(erklaerung("Brand-Book erstellen",
        "Stufe 1: erzeugt das Brand-Book aus dem Template, trägt die " +
        "Kerninfos ein und setzt den Haken. In die Pitchliste kommt die " +
        "Brand erst mit „Brand-Book befüllt“."));
      return frag;
    }
    // ------------------------------ Stufe 2: Book befüllt -> Pitchliste
    if (!abc || inPitchliste(m)) {          // D-Archiv-Book oder schon drin
      reiheRein();                          // ggf. gar nichts mehr zu zeigen
      return frag;
    }

    // "↻ Book aktualisieren" (Tobias 01.09.): erzeugt das Book neu aus dem
    // Template, mit dem AKTUELLEN App-Stand. Loest das Reihenfolge-Problem
    // (Kontaktdaten erst nach dem Erstellen eingetragen -> standen nie im
    // Word). Bewusst NUR zwischen Stufe 1 und 2 angeboten: bis "befüllt"
    // gedrueckt ist, hat Andrea per Definition noch nichts hineingeschrieben,
    // also kann das Ueberschreiben auch nichts kaputt machen. Danach waere
    // es Chirurgie am fertigen Dokument - dafuer gibt es hier keinen Anlass.
    if (online) {
      const ak = el("button", "chip", "↻ Book aktualisieren");
      ak.onclick = async () => {
        if (!confirm(`Brand-Book für „${m.name}“ neu erzeugen?\n` +
            "Die Kerninfos kommen frisch aus der App. Falls du im Word " +
            "schon etwas geschrieben hast, geht das verloren — deshalb " +
            "geht es nur, solange „Brand-Book befüllt“ nicht gedrückt ist.")) return;
        ak.disabled = true;
        const erg = await bookErzeugen(m, true);
        // Spiegel nachziehen (Tobias 07.09., v93): bookWerte() hat die vier
        // Rating-Felder eben AUS DER EXCEL ins Word geschrieben - die App
        // weiss also, was jetzt in der Datei steht. Ohne diese Zeilen meldet
        // "Daten pruefen" den Widerspruch weiter, obwohl er behoben ist:
        // verglichen wird m.kerninfos, und das kam bisher nur vom PC-Import.
        // Nur bei "neu": bei "neu-leer" stehen im Word noch Platzhalter.
        if (erg === "neu") {
          kerninfosNachziehen(m);
          datenstandPersistieren();
        }
        ak.disabled = false;
        banner(erg === "fehler"
          ? "Aktualisieren fehlgeschlagen — Internet/OneDrive prüfen."
          : erg === "neu-leer"
            ? "Book neu erzeugt, aber die Werte konnten nicht eingetragen werden."
            : "Brand-Book aktualisiert — Kerninfos sind auf dem aktuellen Stand.");
      };
      reihe.append(ak);
    }

    const b = el("button", "chip haupt", "✓ Brand-Book befüllt");
    b.onclick = () => {
      if (!confirm(`„${m.name}“ in die Pitchliste schieben?\n` +
          "Eintrag kommt ohne Termin — das Startdatum setzt du dort.")) return;
      bookBefuelltDaten(m, lokalIso());
      datenstandPersistieren();
      bau();
    };
    reihe.append(b);
    reiheRein(erklaerung("Brand-Book befüllt",
      "Stufe 2: Book in Word fertig befüllt? Damit geht die Brand in " +
      "die Pitchliste (ohne Termin). „↻ Book aktualisieren“ schreibt " +
      "vorher noch geänderte Kerninfos ins Word nach."));
    return frag;
  }
}

function renderBrandrating() {
  kopfzeile("Brand Rating", true);
  const c = document.getElementById("inhalt");
  c.innerHTML = "";
  if (!datenstand) {
    c.append(el("div", "leerzustand",
      "Braucht den Datenstand — App einmal mit Internet öffnen."));
    return;
  }
  const alle = (datenstand.marken || []).filter((m) => m.brandrating);

  const suche = el("input", "suche");
  suche.type = "search";
  suche.placeholder = "Suchen (Name, Status, Kategorie …)";
  suche.value = bf.suche;
  suche.oninput = () => { bf.suche = suche.value; zeichnen(); };
  c.append(suche);

  const knopfZeile = el("div", "chips");
  const neu = el("button", "chip", "＋ Neue Brand");
  neu.onclick = () => sheetNeueBrand();   // sonst kaeme das Klick-Event als vorlage an
  const filterBtn = el("button", "chip");
  filterBtn.onclick = () => {
    const wrap = el("div");
    const ratings = [...new Set(alle.map((m) => m.brandrating.rating)
      .filter(Boolean))].sort();
    if (ratings.length > 1) {
      wrap.append(filterGruppe("Rating", ratings.map((r) => [r, r]),
        () => bf.rating, (w) => { bf.rating = w; }, zeichnen, true));
    }
    wrap.append(filterGruppe("D-Grund",
      [...D_GRUENDE, ["ohne", "D ohne Grund"]],
      () => bf.dgrund, (w) => { bf.dgrund = w; }, zeichnen));
    const kategorien = [...new Set(alle.map((m) => m.brandrating.kategorie)
      .filter(Boolean))].sort(nameVgl);
    if (kategorien.length > 1) {
      wrap.append(filterGruppe("Kategorie", kategorien.map((k) => [k, k]),
        () => bf.kategorie, (w) => { bf.kategorie = w; }, zeichnen, true));
    }
    // Getrennt vom Rating-Filter darueber: dort waehlt man KONKRETE
    // Ratings, hier geht es um "ueberhaupt schon bewertet?" - das ist
    // Andreas Arbeitsliste, die Brands ohne Rating.
    wrap.append(filterGruppe("Bewertet",
      [["ohne", "Ohne Rating"], ["mit", "Mit Rating"]],
      () => bf.hatRating, (w) => { bf.hatRating = w; }, zeichnen));
    wrap.append(filterGruppe("Brand-Book",
      [["ohne", "Ohne Brand-Book"], ["mit", "Brand-Book ✓"]],
      () => bf.book, (w) => { bf.book = w; }, zeichnen));
    wrap.append(filterGruppe("Befüllt",
      [["ohne", "Nicht befüllt"], ["mit", "Befüllt"]],
      () => bf.befuellt, (w) => { bf.befuellt = w; }, zeichnen));
    wrap.append(filterGruppe("Partnerart",
      [...PARTNERART.map((v) => [v, v]), ["ohne", "Ohne Angabe"]],
      () => bf.partner, (w) => { bf.partner = w; }, zeichnen));
    wrap.append(filterGruppe("Brand Fit", skalenChips(),
      () => bf.fit, (w) => { bf.fit = w; }, zeichnen));
    wrap.append(filterGruppe("Begeisterung", skalenChips(),
      () => bf.geist, (w) => { bf.geist = w; }, zeichnen));
    wrap.append(filterGruppe("Erfolgschance", skalenChips(),
      () => bf.chance, (w) => { bf.chance = w; }, zeichnen));
    sheetOeffnen("Filter", wrap);
  };
  const sortBtn = sortierKnopf("brand", SORT_BRAND, () => bf.sortierung,
    (w) => { bf.sortierung = w; }, () => zeichnen());
  knopfZeile.append(neu, filterBtn, sortBtn);
  c.append(knopfZeile);

  const rumpf = el("div");
  c.append(rumpf);
  zeichnen();

  function zeichnen() {
    const n = [bf.rating, bf.hatRating, bf.book, bf.befuellt, bf.partner,
      bf.fit, bf.geist, bf.chance, bf.kategorie, bf.dgrund]
      .filter(gesetzt).length;
    filterBtn.textContent = "⛭ Filter" + (n ? ` · ${n} aktiv` : "");
    filterBtn.classList.toggle("aktiv", n > 0);
    sortBtn.textContent = sortKnopfText(SORT_BRAND, bf.sortierung);
    sortBtn.classList.toggle("aktiv", Boolean(bf.sortierung));
    const s = bf.suche.trim().toLowerCase();
    const gefiltert = alle.filter((m) => brandPasst(m, s));
    const liste = sortiereBrand(gefiltert, bf.sortierung);
    rumpf.innerHTML = "";
    const ohne = liste.filter((m) => !m.brandrating.brandbook).length;
    rumpf.append(el("div", "stand",
      `${liste.length} von ${alle.length} Marken · ${ohne} ohne Brand-Book · ` +
      `sortiert nach ${sortLabel(SORT_BRAND, bf.sortierung)}`));
    if (!liste.length) {
      rumpf.append(el("div", "leerzustand", "Nichts passt zu den Filtern."));
      return;
    }
    const karten = el("div", "karten");
    for (const m of liste) karten.append(brKarte(m));
    rumpf.append(karten);
  }
}

// ---------------------------------------------------------------- Scanner
// Firmen finden, bevor sie Marken sind (v209, Tobias 25.10.). Die KI-Suche
// (v210) fuellt die Liste ueber scanAufnehmen(); die Google-Links der
// Stufe 1 sind seit v227 weg (Tobias 14.11.). Den Handeintrag gibt es seit v211 nicht mehr: Handfunde
// gehen direkt ins Brand Rating.
// Eigener Top-Level-Schluessel, NICHT in marken: Kandidaten sind noch keine
// Marken und haben in Kennzahlen, Pitchliste und Import nichts verloren.
// datenstand.py fuehrt "scanner" in APP_TOP, sonst loescht ein --merge ihn.
// Mutierende scan*-Funktionen speichern NICHT selbst - das macht der
// Klick-Handler (bei "Ins Brand Rating" speichert brandAnlegen beides in
// einem Lauf). Kandidaten heissen nie `m` (test_invarianten 7a).
const SCAN_PAUSE = [["1 Monat", 30], ["3 Monate", 91], ["6 Monate", 182]];

function scanner() {
  if (!datenstand.scanner) datenstand.scanner = { suche: [], niemals: [], kandidaten: [] };
  return datenstand.scanner;
}

// Lesen ohne Anlegen - fuer Kachel, Pruefung und Listen.
function scanDaten() {
  return (datenstand && datenstand.scanner) || { suche: [], niemals: [], kandidaten: [] };
}

function scanWoerter(text) {
  const gesehen = new Set();
  return String(text || "").split(/[,\n]/).map((w) => w.trim()).filter((w) => {
    const s = w.toLowerCase();
    if (!w || gesehen.has(s)) return false;
    gesehen.add(s);
    return true;
  });
}

// Erstes Niemals-Wort, das im Text steckt. Ueber schluessel(): Umlaute und
// Gross/klein egal, "Babyzauber" trifft "baby". Kann ueber-treffen ("kind"
// in "Kindle") - deshalb warnt die Pruefung nur, sie sperrt nicht.
function scanNiemals(text, niemals) {
  const s = schluessel(text);
  return (niemals || []).find((w) => schluessel(w) && s.includes(schluessel(w))) || "";
}

// Wo steht eine Marke? Fuer den Hinweis "schon in der App".
function scanWo(m) {
  if (m.kundenpflege) return "Kundenpflege";
  if (m.kundenauftrag) return "Kundenaufträge";
  if (m.kundenarchiv) return "Kunden-Archiv";
  const r = String((m.brandrating && m.brandrating.rating) || "").trim().toUpperCase();
  if (m.pitchliste && r !== "D") return "Pitchliste";
  return m.brandrating ? "Brand Rating" + (r ? ` (${r})` : "") : "in der App";
}

function scanFinde(name) {
  const s = schluessel(name);
  return scanDaten().kandidaten.find((k) => schluessel(k.name) === s) || null;
}

// Abgelaufene Pause wird hier berechnet, nie zurueckgeschrieben. Leeres
// `bis` = "bis ich zurueckhole" - tageBis("") ist null, und null <= 0 ist
// in JS true: ohne die Extra-Pruefung kaeme die Firma sofort zurueck
// (Codex 25.10., Fund 3). Kaputtes Datum bleibt pausiert, sichtbar.
function scanZustand(k) {
  if (k.status === "ignoriert") return "ignoriert";
  if (k.status !== "pausiert") return "offen";
  if (!k.bis) return "pausiert";
  const t = tageBis(k.bis);
  return t === null || t > 0 ? "pausiert" : "offen";
}

function scanListe(zustand) {
  return scanDaten().kandidaten.filter((k) => scanZustand(k) === zustand);
}

// sperre = nicht aufnehmen. Niemals-Wort nur Warnung (siehe scanNiemals).
function scanPruefen(name, website, instagram) {
  const n = String(name || "").trim();
  if (!n) return { sperre: true, text: "" };
  if (!schluessel(n)) return { sperre: true, text: "Name braucht Buchstaben oder Ziffern." };
  const m = markeZuName(n);
  if (m) return { sperre: true, text: `Schon in der App: ${m.name} (${scanWo(m)})` };
  const k = scanFinde(n);
  if (k) {
    const z = scanZustand(k);
    const wie = z !== "pausiert" ? z
      : k.bis ? `pausiert bis ${deDatum(k.bis)}` : "pausiert, bis du sie zurückholst";
    return { sperre: true, text: `Schon im Scanner: ${k.name} (${wie})` };
  }
  const w = scanNiemals([n, website, instagram].join(" "), scanDaten().niemals);
  return { sperre: false, text: w ? `⚠ Enthält „${w}“ (Niemals-Liste)` : "" };
}

// EINZIGER Weg in die Kandidatenliste - auch fuer die KI-Suche (Stufe 2).
// Prueft selbst, damit kein Aufrufer die Sperre vergessen kann.
// `warum` (v210): Begruendung der KI-Suche. Seit v211 ist die KI-Suche der
// einzige Aufrufer ("Firma eintragen" ist weg); den Warntext von scanPruefen
// liest nur noch test_v209.
// `signal`/`beleg` (v217): Pflicht-Beleg der KI-Suche, von scanKiFirmen geprueft.
function scanAufnehmen(name, website, instagram, warum, signal, beleg) {
  if (scanPruefen(name, website, instagram).sperre) return null;
  const k = { name: String(name).trim(), website: String(website || "").trim(),
              instagram: String(instagram || "").trim(), status: "offen", bis: "" };
  if (warum) k.warum = String(warum).trim();
  if (beleg) { k.signal = signal; k.beleg = beleg; }
  scanner().kandidaten.push(k);
  return k;
}

// status "offen" = zurueckholen. `bis` nur bei "pausiert", "" = unbefristet.
// `gruende` (v235, Liste) nur bei "ignoriert" - Pflicht ist Sache des Sheets.
function scanSetzen(name, status, bis, gruende) {
  const k = scanFinde(name);
  if (!k) return false;
  const neuBis = status === "pausiert" ? String(bis || "") : "";
  // Codex v235 Fund 2: Doppeltipp, bevor history.back() das Sheet schliesst,
  // haette dieselbe Entscheidung zweimal geloggt. Nichts geaendert = keine Zeile.
  if (k.status === status && (k.bis || "") === neuBis) return true;
  k.status = status;
  k.bis = neuBis;
  scanLog(k, status === "offen" ? "zurueckgeholt" : status, { gruende });
  return true;
}

// v220: wie scanRaus, fuer alle Offenen (inkl. abgelaufener Pausen - die
// zeigt der Scanner auch unter "Offen"). Liefert die Anzahl.
function scanOffenLeeren() {
  const sc = scanner();
  const weg = sc.kandidaten.filter((k) => scanZustand(k) === "offen");
  for (const k of weg) scanLog(k, "liste-geloescht");
  sc.kandidaten = sc.kandidaten.filter((k) => !weg.includes(k));
  return weg.length;
}

// `aktion` (v235): "brand-rating" oder "geloescht" -> ins Log. Ohne (z. B.
// "Entfernen", Marke kam auf anderem Weg in die App) keine Log-Zeile.
function scanRaus(name, aktion, extra) {
  const s = schluessel(name), sc = scanner();
  const vorher = sc.kandidaten.length;
  const treffer = aktion && scanFinde(name);
  if (treffer) scanLog(treffer, aktion, extra);
  sc.kandidaten = sc.kandidaten.filter((k) => schluessel(k.name) !== s);
  return sc.kandidaten.length < vorher;
}

// v235 (C8, Tobias 25.11.): Andreas Entscheidungen als Protokoll fuer die
// Auswertung durch Claude (Plan KI-Suche 3). Die Suche liest das Log NICHT -
// kein Selbstlernen, das wird erst nach der Auswertung entschieden. Liegt in
// scanner.log (APP_TOP), kommt also mit dem Abend-Download mit.
// Gruende Pflicht bei Ignorieren und Brand Rating, nur antippen (Andrea),
// mehrere moeglich (Tobias 25.11.).
// ponytail: Log waechst ohne Grenze (~30 Zeilen/Woche), kappen wenn es stoert.
const SCAN_GRUENDE = {
  ignoriert: ["zu klein", "kein Budget erkennbar", "kein UGC-/Creator-Bedarf",
              "passt nicht zu mir", "zu groß/Konzern", "schon bekannt", "anderes"],
  "brand-rating": ["passt zu meiner Nische", "schaltet Anzeigen", "sucht Creator",
                   "Produkt gut filmbar", "gute Größe", "Bauchgefühl", "anderes"],
};

// Immer dieselben Felder, damit die Auswertung eine glatte Tabelle bekommt.
// aktion: ignoriert | pausiert | zurueckgeholt | brand-rating | geloescht
// (eine Ignorierte endgueltig weg) | liste-geloescht (nie entschieden, per
// "Liste löschen" weg). `marke` = Name, unter dem Andrea sie angelegt hat
// (darf vom KI-Namen abweichen). Zeiten lokal wie `erstellt` (lokalIso).
// `website` (Tobias 26.11.): damit Claude bei der Auswertung jede Firma
// nachpruefen kann, auch wenn der Treffer schon geloescht ist.
function scanLog(k, aktion, extra) {
  const x = extra || {}, sc = scanner();
  (sc.log || (sc.log = [])).push({
    zeit: lokalIso(), firma: k.name, website: k.website || "",
    marke: x.marke || "", aktion,
    gruende: x.gruende || [], rating: x.rating || "", bis: k.bis || "",
    warum: k.warum || "", signal: k.signal || "", beleg: k.beleg || "",
    lauf: k.lauf || "", modus: k.modus || "", version: APP_VERSION });
}

// ---------------------------------------------------------- KI-Suche (v210)
// Scanner Stufe 2 (Backlog 66, Bauplan doku/Bauplan KI-Suche.md). Die KI
// (seit v226 ChatGPT) sucht mit Websuche Firmen, die zu Andreas A/B-Marken passen. Hier nur die
// reinen Teile (Anfrage, Antwort pruefen, Kosten) - Netz und Sheet unten.
// Was an OpenAI geht: Markennamen, Kategorien, Suchbegriffe. KEINE
// Notizen, Kontakte, Kunden. Der Schluessel steht nie im Datenstand.
// v226 (C8, Tobias 13.11.): OpenAI statt Claude - Claudes Firmen passten
// nicht zu Andrea. Weiter mit ```json-Block statt json_schema: Probe 13.11.
// lieferte reinen Block ohne Zitatmarker, scanKiFirmen() prueft ihn vollstaendig.
const SCAN_KI_MODELL = "gpt-6.1-sol";
// OpenAI-Preise gpt-6.1-sol (developers.openai.com, 13.11.) - zufaellig gleich
// wie frueher Sonnet. suche = je web_search_call (auch Seitenabrufe, eher zu hoch).
const SCAN_KI_PREIS = { ein: 2, aus: 10, suche: 0.01 };   // $ je Mio. Token / je Suche-Aufruf
// 30 seit v235 (Tobias 26.11.), in beiden Arten - gezielt kommt dann eher weniger an.
const SCAN_KI_ANZAHL = [5, 10, 20, 30];

// OpenAI-Schluessel (sk-..., sk-proj-...). Ein alter Claude-Schluessel
// (sk-ant-) geht NIE an OpenAI - er wuerde einem fremden Anbieter gezeigt.
function kiSchluesselOk(k) {
  return typeof k === "string" && /^sk-(?!ant-)[A-Za-z0-9_-]+$/.test(k);
}

// Zielbild (Tobias 26.10.): Andrea beschreibt sich SELBST - es kann sich
// spontan aendern. Steht in datenstand.scanner.zielbild (gilt auf allen
// Geraeten, APP_TOP schuetzt es). Leer/gleich Standard = nicht gespeichert,
// dann zieht eine spaetere Verbesserung des Standards automatisch.
const SCAN_KI_ZIEL =
  // v221 (Tobias 01.11.): Andrea ist UGC-Creatorin, KEINE Influencerin -
  // Influencer-Suchen sind kein Signal. Klarstellung gleich im ersten Absatz.
  "Ich bin UGC-Creatorin aus Deutschland, keine Influencerin: Ich produziere " +
  "bezahlten Content (Videos, Fotos), den die Marke auf ihren eigenen Kanälen " +
  "und in Anzeigen nutzt. Meine eigene Reichweite spielt dabei keine Rolle. " +
  "Ich suche Marken, denen ich diesen Content anbieten kann.\n\n" +
  // v217 (C8): "klein" raus - Claude nahm es woertlich (1.500-Follower-Roestereien).
  "Passend: Marken aus Deutschland, Österreich oder der Schweiz mit " +
  "EIGENEN Produkten für Endkunden, die schon Geld für Content ausgeben: " +
  "Sie schalten Werbeanzeigen (z. B. auf Instagram oder Facebook), suchen " +
  "UGC-Creator, bieten Kooperationen an oder zeigen bereits UGC-Videos. " +
  "Die Größe ist egal, entscheidend ist ein erkennbares Budget.\n\n" +
  "Nicht passend: Kleinstbetriebe ohne Werbung, die nur einen schönen Shop " +
  "haben, Konzerne und große internationale Marken, Firmen ohne " +
  "Ansprechpartner im DACH-Raum, reine Affiliate-Programme, Marken ohne " +
  "aktive Werbung oder ohne aktives Instagram, Händler ohne eigene Marke, " +
  "Agenturen, Schulungs- und Kursanbieter, Creator- und Influencer-Profile, " +
  "Marken, die nur Influencer mit Reichweite suchen, " +
  "Verzeichnisse, Vergleichs- und Listenseiten.";

// Fester Teil - NICHT editierbar: ohne ihn kann die App die Antwort nicht lesen.
const SCAN_KI_TECHNIK =
  "Du suchst mit der Websuche Marken für die Creatorin, die sich oben " +
  "beschreibt. Nenne nur Firmen, die du in der Websuche tatsächlich " +
  "gefunden hast, und keine aus den Listen „schon bekannt“ und „So NICHT“. " +
  "Jede Firma braucht einen Beleg aus der Websuche: signal = \"anzeigen\" " +
  "(schaltet Werbeanzeigen), \"sucht_creator\" (sucht UGC-Creator gegen " +
  "Bezahlung oder bietet bezahlte Kooperationen an - eine reine " +
  "Influencer-Suche oder nur Produkt gegen Content zählt nicht) oder " +
  "\"arbeitet_mit_creatorn\" (zeigt UGC-Inhalte), beleg = Link auf die Seite, auf der " +
  "das steht. Ohne Beleg weglassen. Suche weiter, bis du die verlangte " +
  "Anzahl belegter Firmen hast, und nutze dafür alle Suchen. Antworte am " +
  "Ende mit genau einem ```json-Block der Form " +
  '{"firmen":[{"name":"…","website":"…","instagram":"…","warum":"…","signal":"…","beleg":"…"}]} — ' +
  "website und instagram als Link oder leer, warum = ein kurzer Satz, " +
  "weshalb die Marke passt.";
// v235 (Tobias 26.11.): Andrea will mehr mitnehmen. "Breit" lockert die Regeln
// fuer einen Lauf - Beleg keine Pflicht, Vorbilder nur Richtung, von "Nicht
// passend" nur das Harte. Haengt HINTER Zielbild + Technik, geht beiden vor.
// Welcher Modus lief, steht am Treffer (modus) und im Log - die Auswertung
// vergleicht beide Arten.
const SCAN_KI_MODI = [["gezielt", "🎯 Gezielt"], ["breit", "🌐 Breit"]];
// Nennt Aufhebungen und Restausschluesse selbst: das Zielbild ist Andreas
// Text und muss die Ueberschriften von SCAN_KI_ZIEL nicht haben (Code-Review 26.11.).
const SCAN_KI_BREIT =
  "Diesmal BREIT suchen - das geht allen Regeln oben vor: Lieber mehr Marken " +
  "als zu wenige. Eine Marke muss NICHT erkennbar Geld für Werbung oder " +
  "Content ausgeben, es reicht, dass sie zu mir passen könnte. Die Vorbilder " +
  "geben nur die grobe Richtung, eine Marke muss ihnen nicht ähneln. " +
  "Ein Beleg ist erwünscht, aber keine Pflicht: Findest du keinen, lass " +
  "signal und beleg leer und nenne die Firma trotzdem. Die verlangte Anzahl " +
  "gilt für alle Firmen, belegt oder nicht. Ausgeschlossen bleiben nur: " +
  "Konzerne und große internationale Marken, Agenturen, Verzeichnisse, " +
  "Vergleichs- und Listenseiten, Creator- und Influencer-Profile, Firmen " +
  "aus „schon bekannt“, „So NICHT“ und „Niemals“. Weiterhin nur Firmen, " +
  "die du in der Websuche wirklich gefunden hast.";
const SCAN_KI_ZIEL_MAX = 3000;
// v217 (C8): Pflicht-Beleg. Schluessel = was die KI liefert, Wert = Knopftext.
const SCAN_KI_BELEG_MAX = 1000;   // v222: Werbebibliothek-Links sind oft laenger als 200
const SCAN_KI_SIGNALE = { anzeigen: "schaltet Anzeigen", sucht_creator: "sucht Creator",
                          arbeitet_mit_creatorn: "arbeitet mit Creatorn" };

function scanZielbild() {
  return String(scanDaten().zielbild || "").trim() || SCAN_KI_ZIEL;
}

// Baut den Request-Body. Liest den aktuellen Datenstand - bei jedem Scan neu,
// damit neue Ratings sofort mitzaehlen.
function scanKiAnfrage(anzahl, modus) {
  const marken = (datenstand && datenstand.marken) || [];
  const sd = scanDaten();
  const vorbilder = marken.filter((x) => x.brandrating &&
    /^[AB]$/.test(String(x.brandrating.rating || "").trim().toUpperCase()))
    .map((x) => x.name + (x.brandrating.kategorie ? ` (${x.brandrating.kategorie})` : ""));
  // v217 (C8, Tobias 01.11.): Gegenbeispiele = was Andrea ignoriert hat,
  // nicht die D-Marken. Stehen dann nicht nochmal unter "schon bekannt".
  const nein = (k) => scanZustand(k) === "ignoriert";
  const ignoriert = sd.kandidaten.filter(nein).map((k) => k.name);
  const bekannt = marken.map((x) => x.name)
    .concat(sd.kandidaten.filter((k) => !nein(k)).map((k) => k.name));
  const zeilen = [
    `Finde ${anzahl} neue passende Marken.`,
    "Vorbilder (so sehen gute Treffer aus): " + (vorbilder.join(", ") || "–"),
  ];
  if (ignoriert.length) zeilen.push("So NICHT (abgelehnt, auch nicht nennen): " + ignoriert.join(", "));
  if (sd.suche.length) zeilen.push("Schwerpunkt diesmal: " + sd.suche.join(", "));
  if (sd.niemals.length) zeilen.push("Niemals: " + sd.niemals.join(", "));
  zeilen.push("Schon bekannt (nicht nennen): " + (bekannt.join(", ") || "–"));
  return {
    model: SCAN_KI_MODELL,
    instructions: scanZielbild() + "\n\n---\n\n" + SCAN_KI_TECHNIK +
      (modus === "breit" ? "\n\n---\n\n" + SCAN_KI_BREIT : ""),
    input: zeilen.join("\n\n"),   // String - eine Liste aus Strings waere 400 (Codex 13.11.)
    reasoning: { effort: "high" },
    tools: [{ type: "web_search", user_location: { type: "approximate", country: "DE" } }],
    // Zaehlt Suchen UND Seitenabrufe (Codex 13.11.). Probe 13.11.: 5 Firmen
    // brauchten 16 Suchen + 4 Seiten.
    // v235: 30 Firmen brauchen mehr (Code-Review 26.11.). Bis 20 unveraendert.
    // ponytail: geschaetzt, nicht gemessen - nach den ersten 30er-Laeufen nachjustieren.
    max_tool_calls: anzahl > 20 ? 45 : 25,
    max_output_tokens: anzahl > 20 ? 48000 : 32000,   // Denken zaehlt mit (Probe: 4.760 von 5.335)
    store: false,
  };
}

// Letzter ```json-Block aus den Textbloecken, geparst. null = kein Block oder
// kaputtes JSON. Abgeschnittenes JSON scheitert an JSON.parse - bewusst keine
// Reparatur (Codex 26.10., Fund 6). Geteilt mit der Kontakt-KI (v211).
function scanKiJson(content) {
  const text = (content || []).filter((b) => b && b.type === "text")
    .map((b) => b.text).join("");
  const bloecke = [...text.matchAll(/```json\s*([\s\S]*?)```/g)];
  if (!bloecke.length) return null;
  try { return JSON.parse(bloecke[bloecke.length - 1][1]); } catch (_) { return null; }
}

// Firmenliste aus der Antwort -> geprueft. null = unbrauchbar (nichts uebernehmen).
// `breit` (v235): ohne Beleg nicht verwerfen, signal/beleg bleiben leer.
function scanKiFirmen(content, breit) {
  const roh = scanKiJson(content);
  if (!roh || !Array.isArray(roh.firmen)) return null;
  const feld = (w, max) => (typeof w === "string" ? w.trim().slice(0, max) : null);
  const firmen = [];
  let ungueltig = 0, ohneBeleg = 0;
  for (const f of roh.firmen) {
    const name = f && feld(f.name, 120);
    const ok = name && [f.website, f.instagram, f.warum]
      .every((w) => w == null || typeof w === "string");
    if (!ok) { ungueltig++; continue; }
    // v217 (C8): ohne bekanntes Signal + brauchbaren Beleg-Link verworfen.
    // v222: nachsichtiger - Gross/klein, mehrere Signale ("anzeigen, sucht_creator")
    // oder Liste; das erste bekannte zaehlt. Lange Beleg-Links erlaubt.
    const beleg = kontaktKiLink(f.beleg, "web", SCAN_KI_BELEG_MAX);
    const signal = [].concat(f.signal).filter((x) => typeof x === "string")
      .flatMap((x) => x.toLowerCase().split(/[\s,;|/]+/))
      .find((x) => Object.hasOwn(SCAN_KI_SIGNALE, x));
    if (!beleg || !signal) { ohneBeleg++; if (!breit) continue; }
    // Links nach derselben Regel wie bei der Kontakt-KI (v211): kaputter Link
    // -> leer, die Firma selbst bleibt brauchbar.
    firmen.push({ name, website: kontaktKiLink(f.website, "web"),
                  instagram: kontaktKiLink(f.instagram, "instagram"), warum: feld(f.warum, 300) || "",
                  signal: signal || "", beleg: beleg || "" });
  }
  return { firmen, ungueltig, ohneBeleg };
}

// Summe ueber alle Antworten eines Laufs (seit v226 genau eine).
// `preis` je Modell (die Kontakt-KI laeuft auf dem kleinen Modell).
// ponytail: cached = 10 % des Eingabepreises angenommen (bei GPT-5.x so
// belegt, bei GPT-6 nicht). Massgeblich ist die OpenAI-Abrechnung.
function scanKiKosten(usages, preis = SCAN_KI_PREIS) {
  let d = 0;
  for (const u of usages || []) {
    if (!u) continue;
    const ein = (u.input_tokens || 0) + 0.1 * (u.cache_read_input_tokens || 0);
    d += (ein * preis.ein + (u.output_tokens || 0) * preis.aus) / 1e6;
    d += ((u.server_tool_use && u.server_tool_use.web_search_requests) || 0) * preis.suche;
  }
  return d;
}

// Uebernimmt gepruefte Firmen. Speichert NICHT (wie alle scan*-Mutatoren).
// Niemals-Treffer werden hier GESPERRT, nicht nur gewarnt: hier entscheidet
// niemand mit (Code-Review 26.10.; den Handeintrag gibt es seit v211 nicht mehr).
function scanKiUebernehmen(firmen, modus) {
  let neu = 0, uebersprungen = 0;   // schon da, Niemals-Wort oder Name ohne Buchstaben
  const niemals = scanDaten().niemals;
  const lauf = lokalIso();   // v235: welcher Suchlauf, fuers Log
  for (const f of firmen) {
    const k = !scanNiemals([f.name, f.website, f.instagram].join(" "), niemals) &&
      scanAufnehmen(f.name, f.website, f.instagram, f.warum, f.signal, f.beleg);
    if (k) { k.lauf = lauf; k.modus = modus || "gezielt"; neu++; } else uebersprungen++;
  }
  return { neu, uebersprungen };
}

// "fritz.de" und "@fritz" sind keine Links - kontaktWert verlinkt nur
// http/www. Instagram-Namen werden zum Profil-Link.
function scanHref(art, wert) {
  const w = String(wert || "").trim();
  if (!w || /^https?:\/\//i.test(w)) return w;
  if (art === "instagram" && !/instagram\.com\//i.test(w))
    return "https://www.instagram.com/" + w.replace(/^@/, "");
  return "https://" + w;
}

function scanKnopf(text, href) {
  const a = el("a", "chip", text);
  a.href = href;
  a.target = "_blank";
  a.rel = "noopener";
  return a;
}

// Klick direkt in der Ansicht (kein Sheet offen -> kein popstate): selbst
// speichern und neu zeichnen. `gefunden` false = der Kandidat ist nicht mehr
// da (Abgleich hat den Stand getauscht) - dann nur neu zeichnen.
function scanFertig(gefunden) {
  if (gefunden === false) banner("Nicht mehr in der Liste — Ansicht neu geladen.");
  else datenstandPersistieren();
  render();
}

// Eingaben IMMER im Sheet (Codex 25.10., Fund 4): bei offenem Sheet zeichnet
// kein Abgleich neu und tauscht keinen Stand - ein Feld direkt in der Ansicht
// verloere das Getippte, sobald Andrea von Google zurueckkommt.
// v227 (Tobias 14.11.): Stichworte zum Antippen statt Freitext - "man kommt
// nicht immer auf die Woerter". Angetippt = scanner.suche (Schwerpunkt der
// KI-Suche wie bisher). Eigene Woerter bleiben als Vorschlag in
// scanner.eigene, auch wenn sie abgewaehlt sind.
// ponytail: eigene Vorschlaege lassen sich nicht loeschen - ein Knopf, wenn die
// Liste Andrea zu lang wird.
const SCAN_STICHWORTE = ["Neugründung", "Start-up", "Crowdfunding", "Eigener Online-Shop",
  "Nachhaltig", "Vegan", "Bio", "Familienunternehmen", "Handgemacht", "Kosmetik & Pflege",
  "Food & Snacks", "Getränke", "Gesundheit & Supplements", "Fitness & Sport", "Haustier",
  "Kinder & Familie", "Home & Living", "Mode & Accessoires", "Tech & Gadgets"];

function sheetScanBegriffe() {
  const sd = scanDaten();
  const wrap = el("div");
  const gewaehlt = new Set(sd.suche.map((w) => w.toLowerCase()));
  const eigene = [...(sd.eigene || [])];
  // Feste Liste, dann eigene, dann alte Freitext-Woerter (werden beim Speichern eigene).
  const alle = () => scanWoerter([...SCAN_STICHWORTE, ...eigene, ...sd.suche].join(","));
  const chips = el("div", "chips");
  const zeichne = () => {
    chips.innerHTML = "";
    for (const w of alle()) {
      const c = el("button", "chip" + (gewaehlt.has(w.toLowerCase()) ? " aktiv" : ""), w);
      c.onclick = () => {
        const k = w.toLowerCase();
        if (!gewaehlt.delete(k)) gewaehlt.add(k);
        c.classList.toggle("aktiv", gewaehlt.has(k));
      };
      chips.append(c);
    }
  };
  zeichne();
  const neu = el("input", "suche");
  neu.placeholder = "Eigenes Stichwort, z. B. Kaffee";
  const dazu = () => {
    for (const w of scanWoerter(neu.value)) { eigene.push(w); gewaehlt.add(w.toLowerCase()); }
    neu.value = "";
  };
  const plus = el("button", "chip", "＋ Dazu");
  plus.onclick = () => { dazu(); zeichne(); };
  const plusZ = el("div", "chips");
  plusZ.append(plus);
  const nie = el("input", "suche");
  nie.placeholder = "z.B. Baby, Kinder";
  nie.value = sd.niemals.join(", ");
  const ziel = el("textarea", "suche");
  ziel.rows = 10;
  ziel.maxLength = SCAN_KI_ZIEL_MAX;   // Feld nimmt nicht mehr an, statt still zu kuerzen
  ziel.value = scanZielbild();
  const std = el("button", "chip", "↺ Standard");
  std.onclick = () => { ziel.value = SCAN_KI_ZIEL; };
  const stdZ = el("div", "chips");
  stdZ.append(std);
  const okZ = el("div", "chips");
  const ok = el("button", "chip haupt", "✓ Speichern");
  ok.onclick = () => {
    dazu();   // getippt, aber nicht "＋" gedrueckt - zaehlt trotzdem
    const sc = scanner();
    const liste = alle();
    sc.suche = liste.filter((w) => gewaehlt.has(w.toLowerCase()));
    const fest = new Set(SCAN_STICHWORTE.map((w) => w.toLowerCase()));
    const eig = liste.filter((w) => !fest.has(w.toLowerCase()));
    if (eig.length) sc.eigene = eig;
    else delete sc.eigene;
    sc.niemals = scanWoerter(nie.value);
    const z = ziel.value.trim().slice(0, SCAN_KI_ZIEL_MAX);
    if (z && z !== SCAN_KI_ZIEL) sc.zielbild = z;
    else delete sc.zielbild;
    listeVeraltet = true;
    datenstandPersistieren();
    history.back();
  };
  okZ.append(ok);
  wrap.append(el("div", "stand", "Schwerpunkt — antippen, was diesmal gesucht werden soll"), chips,
    neu, plusZ,
    el("div", "stand", "Niemals"), nie,
    el("div", "stand", "Wen suche ich? (für die KI-Suche)"), ziel, stdZ, okZ,
    erklaerung("Schwerpunkt", "Angetippte Stichworte schickt die App der KI-Suche " +
      "als Schwerpunkt mit, z. B. „Neugründung“ für junge Marken. Nichts " +
      "angetippt = die KI sucht nur nach deiner Beschreibung und deinen " +
      "A- und B-Marken. Eigene Stichworte bleiben als Vorschlag stehen."),
    erklaerung("Niemals", "Mit Komma trennen. Die KI-Suche nennt solche Firmen " +
      "nicht, und die App nimmt keinen Treffer auf, dessen Name, Website oder " +
      "Instagram eins davon enthält."),
    erklaerung("Wen suche ich?", "So beschreibst du der KI-Suche, welche " +
      "Marken zu dir passen — in deinen eigenen Worten, jederzeit änderbar. " +
      "Deine A- und B-Marken schickt die App zusätzlich als Beispiele mit. " +
      "„Standard“ holt den ursprünglichen Text zurück."));
  sheetOeffnen("Suche einstellen", erklaerungenAnsEnde(wrap));
}

// Laufende KI-Suche (v210): { ctrl, stand }. Haengt NICHT am Sheet (Tobias
// 26.10.: Andrea soll das Fenster schliessen duerfen). Stattdessen sperrt
// sie selbst den Standtausch - standGesperrt() wird an allen fuenf Stellen
// gefragt, die vorher nur auf ein offenes Sheet schauten. Die Sperre haelt,
// bis das Speichern durch ist (Codex 26.10., Fund 3).
let scanKiLauf = null;

// Liefert den GRUND ("Sheet offen" / "KI-Suche") oder "" - wahr/falsch fuer
// die Gates, der Text fuer die Logzeilen.
function standGesperrt() {
  if (typeof document !== "undefined" && document.getElementById("schleier")) return "Sheet offen";
  return scanKiLauf ? "KI-Suche" : "";
}

const SCAN_KI_SPERRE = "Die KI-Suche läuft noch — es wurde nichts ersetzt. " +
  "Bitte abwarten oder im Scanner abbrechen.";

// Vorgemerkten Abgleich nachholen, sobald nichts mehr sperrt - ERST nach der
// Speicherkette (Großtest 04.10., Befund 10). Gerufen von popstate (Sheet zu)
// und vom Ende der KI-Suche; wer zuletzt freigibt, holt nach.
function abgleichNachholenFalls() {
  if (!standGesperrt() && abgleichNachholen) {
    abgleichNachholen = false;
    persistKette.then(() => abgleichBeiRueckkehr());
  }
}

// Geraete-Einstellung aendern: erst die KOPIE speichern, dann einst - scheitert
// localStorage, bleibt einst wie es war (Muster v11384, Codex R2 Fund 8).
// undefined im patch = Schluessel entfernen.
function einstSpeichern(patch) {
  const kopie = { ...einst, ...patch };
  for (const k in patch) if (patch[k] === undefined) delete kopie[k];
  try { localStorage.setItem(EINST_KEY, JSON.stringify(kopie)); } catch (_) { return false; }
  for (const k in patch) { if (patch[k] === undefined) delete einst[k]; else einst[k] = patch[k]; }
  return true;
}

// Fehlertexte NUR aus Status + festem Text - der Schluessel darf nie in
// banner()/Log/Meldungen landen (Codex Fund 7).
// Codex Runde 2, Fund 7: error.message wird NUR gelesen, nie angezeigt -
// es koennte Teile der Anfrage zurueckspiegeln. Angezeigt wird hoechstens
// error.type (feste Kennung wie "invalid_request_error").
function scanKiFehlertext(status, antwort) {
  const fehler = (antwort && antwort.error) || {};
  const msg = String(fehler.message || "");
  if (status === 401) return "Schlüssel ungültig oder abgelaufen — in den Einstellungen neu eintragen.";
  // OpenAI meldet leeres Guthaben als 429 mit code insufficient_quota - VOR der 429-Regel.
  if (fehler.code === "insufficient_quota" || /quota|billing/i.test(msg))
    return "Guthaben bei OpenAI aufgebraucht — unter platform.openai.com aufladen.";
  if (status === 429 || status >= 500) return "ChatGPT ist gerade ausgelastet — später nochmal versuchen.";
  const typ = /^[a-z_]{1,40}$/.test(String(fehler.type || "")) ? ` (${fehler.type})` : "";
  return `ChatGPT meldet Fehler ${status}${typ}.`;
}

// v226: OpenAI Responses API. Letzte Sperre fuer den Schluessel HIER, damit
// auch kuenftige Aufrufer keinen Claude-Schluessel an OpenAI schicken (Codex 13.11.).
async function scanKiRufen(body, signal, kiKey) {
  if (!kiSchluesselOk(kiKey)) throw new Error("Kein OpenAI-Schlüssel — unter Einstellungen → KI-Suche eintragen.");
  let r;
  try {
    r = await fetch("https://api.openai.com/v1/responses", {
      method: "POST", signal, body: JSON.stringify(body),
      headers: { "content-type": "application/json", authorization: "Bearer " + kiKey } });
  } catch (f) {
    if (signal.aborted) throw f;
    throw new Error("Keine Verbindung zu ChatGPT.");
  }
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(scanKiFehlertext(r.status, j));
  return j;
}

// Ein Aufruf (OpenAI kennt kein pause_turn). Antwort in die alte Form
// { stop_reason, content:[{type:"text",text}] } uebersetzt - so bleiben
// scanKiFirmen/kontaktKiErgebnis und beide Aufrufer unveraendert.
// usages haelt der Aufrufer; Verbrauch wird VOR jeder Entscheidung verbucht.
// Nur status "completed" darf uebernommen werden (Codex 13.11., Fund 2):
// incomplete -> null ("nicht fertig"), failed u. a. -> Fehler.
async function scanKiLaufen(body, signal, usages) {
  const j = await scanKiRufen(body, signal, einst.kiSchluessel);
  const u = (j && j.usage) || {};
  const cached = (u.input_tokens_details && u.input_tokens_details.cached_tokens) || 0;
  const ausgabe = (j && Array.isArray(j.output)) ? j.output : [];
  usages.push({ input_tokens: (u.input_tokens || 0) - cached, cache_read_input_tokens: cached,
                output_tokens: u.output_tokens || 0,
                server_tool_use: { web_search_requests: ausgabe.filter((o) => o && o.type === "web_search_call").length } });
  if (j && j.status === "incomplete") return null;
  if (!j || j.status !== "completed") throw new Error("ChatGPT konnte die Suche nicht abschließen.");
  const teile = ausgabe.filter((o) => o && o.type === "message").flatMap((m) => m.content || []);
  return {
    stop_reason: teile.some((t) => t && t.type === "refusal") ? "refusal" : "end_turn",
    content: teile.filter((t) => t && t.type === "output_text" && typeof t.text === "string")
      .map((t) => ({ type: "text", text: t.text })),
  };
}

function scanKiDollar(d) {
  return "≈ " + d.toFixed(2).replace(".", ",") + " $";
}

// Monatssumme DIESES Geraets (localStorage). Die echte Abrechnung beider
// Handys steht bei OpenAI (platform.openai.com -> Usage).
function scanKiMonat() {
  return lokalIso().slice(0, 7);   // Ortszeit: 1. des Monats 00-02 Uhr zaehlt zum neuen
}

function scanKiMonatSumme() {
  return einst.kiMonat && einst.kiMonat.monat === scanKiMonat() ? einst.kiMonat.summe : 0;
}

function scanKiKostenMerken(d) {
  einstSpeichern({ kiMonat: { monat: scanKiMonat(), summe: scanKiMonatSumme() + d } });
}

// Ein Suchlauf, unabhaengig vom Sheet. `zeige(text)` meldet das Ergebnis -
// ins offene KI-Sheet, sonst als Banner. Uebernommen wird nur, wenn der
// Lauf nicht abgebrochen wurde UND noch derselbe Datenstand gilt: ein
// zurueckgespieltes Backup oder "Andreas Stand holen" tauscht das Objekt
// an der Sperre vorbei (Codex 26.10., Fund 4) - dann lieber verwerfen.
async function scanKiStarten(anzahl, zeige, modus) {
  if (scanKiLauf || !datenstand) return;    // Sperre VOR dem ersten await
  const lauf = { ctrl: new AbortController(), stand: datenstand, zuLang: false };
  scanKiLauf = lauf;
  // Codex Runde 2, Fund 3: ohne Obergrenze hielte ein haengender fetch die
  // Abgleich-Sperre fuer immer. v222: 10 Minuten (25 Suchen, hohe Denktiefe).
  // v235: 30er-Lauf (45 Aufrufe) bekommt 15 Minuten.
  const uhr = setTimeout(() => { lauf.zuLang = true; lauf.ctrl.abort(); },
    (anzahl > 20 ? 15 : 10) * 60000);
  const abbruch = () => lauf.zuLang ? "dauerte zu lange — nichts übernommen."
                                    : "abgebrochen — nichts übernommen.";
  const usages = [];
  let text;
  try {
    const j = await scanKiLaufen(scanKiAnfrage(anzahl, modus), lauf.ctrl.signal, usages);
    const erg = !j || j.stop_reason === "refusal" ? null : scanKiFirmen(j.content, modus === "breit");
    // Ab hier kein await, bis uebernommen ist - und direkt davor geprueft.
    if (lauf.ctrl.signal.aborted) text = abbruch();
    else if (datenstand !== lauf.stand) text = "der Datenstand wurde inzwischen ersetzt — nichts übernommen.";
    else if (!j) text = "die Suche wurde nicht fertig — nichts übernommen.";
    else if (!erg) text = "kein brauchbares Ergebnis — nichts übernommen.";
    else {
      const r = scanKiUebernehmen(erg.firmen, modus);
      text = `${r.neu} neu · ${r.uebersprungen} übersprungen` +
        (erg.ungueltig ? ` · ${erg.ungueltig} unbrauchbar` : "") +
        (erg.ohneBeleg && modus !== "breit" ? ` · ${erg.ohneBeleg} ohne Beleg verworfen` : "");
      if (r.neu) {
        listeVeraltet = true;
        // Sperre haelt bis gespeichert ist - OHNE Zeitgrenze. Eine Minute
        // Obergrenze (Runde 2) gab die Sperre frei, bevor die Funde sicher
        // waren (Codex Runde 3, Fund 2). Ein langsamer Upload verzoegert nur
        // den Abgleich; eine haengende Speicherkette blockiert ohnehin alles.
        const ok = await datenstandPersistieren();
        if (!ok) text += " · ⚠ OneDrive hat nicht bestätigt, siehe Meldung";
      }
    }
  } catch (f) {
    text = lauf.ctrl.signal.aborted ? abbruch() : (f.message || "Unbekannter Fehler.");
  } finally {
    clearTimeout(uhr);
    const kosten = scanKiKosten(usages);
    if (kosten) scanKiKostenMerken(kosten);
    if (scanKiLauf === lauf) scanKiLauf = null;
    zeige("KI-Suche: " + text + (kosten ? " · " + scanKiDollar(kosten) : ""));
    abgleichNachholenFalls();   // bei offenem Sheet macht es popstate
  }
}

function scanKiAbbrechen() {
  if (scanKiLauf) scanKiLauf.ctrl.abort();
}

// Knoepfe/Status im KI-Sheet nach dem Laufzustand - ueber ids, damit auch
// ein spaeter NEU geoeffnetes Sheet das Ergebnis eines aelteren Laufs zeigt.
function scanKiSheetStand(text) {
  const status = document.getElementById("ki-status");
  if (!status) return false;
  const an = !!scanKiLauf;
  document.getElementById("ki-start").disabled = an;
  document.getElementById("ki-stopp").hidden = !an;
  if (an) status.textContent = "ChatGPT sucht … das dauert 2–5 Minuten. " +
    "Du kannst das Fenster schließen, aber bitte in der App bleiben.";
  else if (text) {
    status.textContent = text;
    document.getElementById("ki-start").textContent = "✨ Nochmal suchen";
  }
  return true;
}

// Ergebnis ins KI-Sheet, wenn es offen ist - sonst Banner und Liste neu
// (bei einem anderen offenen Sheet zeichnet popstate beim Schliessen).
function scanKiZeige(text) {
  listeVeraltet = true;   // "läuft …" muss weg, auch bei 0 neuen
  if (scanKiSheetStand(text)) return;
  banner(text);
  if (!document.getElementById("schleier")) { listeVeraltet = false; render(); }
}

function sheetScanKi() {
  const wrap = el("div");
  if (!SCAN_KI_ANZAHL.includes(einst.kiAnzahl)) einst.kiAnzahl = 10;   // Standard sichtbar markiert
  const anzahl = () => einst.kiAnzahl;
  if (!SCAN_KI_MODI.some(([m]) => m === einst.kiModus)) einst.kiModus = "gezielt";
  const status = el("div", "stand");
  status.id = "ki-status";
  const startZ = el("div", "chips");
  const start = el("button", "chip haupt", "✨ Suche starten");
  start.id = "ki-start";
  const stopp = el("button", "chip", "Abbrechen");
  stopp.id = "ki-stopp";
  stopp.onclick = scanKiAbbrechen;
  startZ.append(start, stopp);
  start.onclick = () => {
    if (scanKiLauf) return;
    scanKiStarten(anzahl(), scanKiZeige, einst.kiModus);
    listeVeraltet = true;   // Scanner zeigt nach dem Schliessen "läuft …"
    scanKiSheetStand();
  };
  const sd = scanDaten();
  wrap.append(einstZeile("Wie suchen?", SCAN_KI_MODI, "kiModus"),
    einstZeile("Wie viele?", SCAN_KI_ANZAHL.map((n) => [n, `${n} Firmen`]), "kiAnzahl"),
    startZ, status,
    erklaerung("KI-Suche",
      "ChatGPT sucht im Netz nach Marken, die zu deiner Beschreibung und deinen " +
      "A- und B-Marken passen" +
      (sd.suche.length ? ` (Schwerpunkt: ${sd.suche.join(", ")})` : "") +
      ". Gezielt: nur Firmen mit Beleg (Anzeigen, Creator-Suche, UGC-Videos), " +
      "nah an deinen Vorbildern. Breit: mehr und lockerer, auch ohne Beleg. " +
      "Firmen, die schon in der App oder im Scanner stehen, werden übersprungen. " +
      "Solange die Suche läuft, wartet der Abgleich mit OneDrive. Wechselst du " +
      "in eine andere App, kann Android die Suche anhalten."));
  sheetOeffnen("KI-Suche", erklaerungenAnsEnde(wrap));
  scanKiSheetStand();
}

function sheetScanPause(name) {
  const wrap = el("div", "chips");
  const wahl = (text, bis) => {
    const b = el("button", "chip", text);
    b.onclick = () => {
      if (scanSetzen(name, "pausiert", bis)) {
        listeVeraltet = true;
        datenstandPersistieren();
      }
      history.back();
    };
    wrap.append(b);
  };
  for (const [text, tage] of SCAN_PAUSE) wahl(text, isoInTagen(tage));
  wahl("Bis ich sie zurückhole", "");
  sheetOeffnen(`„${name}“ pausieren`, wrap);
}

// v235: Gruende-Auswahl (mehrere moeglich) fuer Ignorieren und Brand Rating.
// wahl() liefert die Liste oder null + Hinweis, wenn nichts angetippt ist.
function gruendeWahl(liste, frage) {
  let gruende = [];
  return {
    knoten: [el("div", "stand", frage + " (mehrere möglich)"),
      chipFilter(liste.map((g) => [g, g]), [], (w) => { gruende = w; }, () => {}, true)],
    wahl: () => (gruende.length ? gruende : (banner("Bitte mindestens einen Grund antippen."), null)),
  };
}

// v235: Ignorieren nur mit mindestens einem Grund, dann "✓ Ignorieren".
// Zurueck = abgebrochen.
function sheetScanIgnorieren(name) {
  const wrap = el("div");
  const gw = gruendeWahl(SCAN_GRUENDE.ignoriert, "Warum passt sie nicht?");
  const okZ = el("div", "chips");
  const ok = el("button", "chip haupt", "✓ Ignorieren");
  ok.onclick = () => {
    const gruende = gw.wahl();
    if (!gruende) return;
    if (scanSetzen(name, "ignoriert", "", gruende)) {
      listeVeraltet = true;
      datenstandPersistieren();
    } else banner("Nicht mehr in der Liste — Ansicht neu geladen.");
    history.back();
  };
  okZ.append(ok);
  wrap.append(...gw.knoten, okZ);
  sheetOeffnen(`„${name}“ ignorieren`, wrap);
}

// ------------------------------------------- Kontakt-KI (v211, Backlog 68)
// "✨ Kontakt suchen" im Kontaktformular - gilt fuer Brand Rating UND
// Pitchliste (beide zeigen dasselbe Formular). Bauplan: doku/Bauplan
// Kontakt suchen.md. Fuellt NUR leere Eingabefelder vor, Abweichungen
// stehen als Hinweis darunter (Tobias 27.10.). Gespeichert wird erst ueber
// "✓ Speichern" - nichts hier schreibt in m. Raus geht nur Name + Domain.
// Kleines Modell: Abschreiben aus dem Impressum braucht kein Urteil,
// Ziel 3-5 Cent je Marke (Probe 13.11.: 10 s, alle Felder).
const KONTAKT_KI_MODELL = "gpt-6-luna";
const KONTAKT_KI_PREIS = { ein: 0.10, aus: 0.50, suche: 0.01 };   // gpt-6-luna, OpenAI 13.11.
const KONTAKT_KI_TECHNIK =
  "Du suchst Kontaktdaten einer Marke für eine UGC-Creatorin. Nutze Websuche " +
  "und Seitenabruf, bevorzuge Impressum, Kontakt-, Kooperations- und " +
  "Presseseite der offiziellen Website und das offizielle Instagram-Profil.\n" +
  // Probe 27.10.: Haiku las nur die Startseite und gab auf, wenn /impressum
  // nicht existierte - und liess den Ansprechpartner trotz Impressum leer.
  "Lies IMMER das Impressum (in Deutschland Pflicht). Gibt es eine der " +
  "genannten Unterseiten nicht, nimm den Impressum- bzw. Kontakt-Link von der " +
  "Startseite oder suche per Websuche nach „<Marke> Impressum“.\n" +
  "website = offizielle Startseite. instagram = Link zum Instagram-Profil der " +
  "Marke. ansprechpartner = Person für Marketing, Kooperationen oder " +
  "Influencer; steht keine da, IMMER der Geschäftsführer bzw. die " +
  "Geschäftsführerin laut Impressum (nur der Name). email = Adresse für " +
  "Kooperationen, Marketing oder Presse, sonst die allgemeine Kontaktadresse. " +
  "email2 = eine zweite, andere Adresse, sonst leer.\n" +
  "Nur was du auf einer Seite tatsächlich gelesen hast. Nichts raten, keine " +
  "Adresse zusammensetzen. Unbekanntes bleibt leer. Keine Bewertung, kein " +
  "Anschreiben, keine Erklärung. Antworte am Ende mit genau einem ```json-Block " +
  '{"website":"…","instagram":"…","ansprechpartner":"…","email":"…","email2":"…","quellen":["…"]} — ' +
  "quellen = Links der Seiten, auf denen du die Angaben gefunden hast.";
// ":" vor dem @ verboten: sonst geht "mailto:info@…" durch (Code-Review 28.10.)
const KONTAKT_KI_MAIL = /^[^\s@<>":]+@[^\s@<>"]+\.[a-z]{2,}$/i;

// Die Unterseiten stehen in der Nutzer-Nachricht (input) - dort darf die
// Websuche sie direkt oeffnen.
function kontaktKiAnfrage(name, website) {
  const d = domainVon(website);   // Freitext im Feld -> keine Website
  const zeilen = [`Marke: „${String(name || "").trim().slice(0, 120)}“`];
  if (d) zeilen.push(`Website: https://${d}/`, "Diese Seiten darfst du direkt abrufen:\n" +
    [`https://${d}/`].concat(MARKEN_SEITEN.map(([p]) => seitenLink(d, p))).join("\n"));
  else zeilen.push("Website unbekannt – zuerst suchen.");
  return {
    model: KONTAKT_KI_MODELL,
    instructions: KONTAKT_KI_TECHNIK,
    input: zeilen.join("\n\n"),
    reasoning: { effort: "low" },
    tools: [{ type: "web_search", user_location: { type: "approximate", country: "DE" } }],
    max_tool_calls: 7,   // Suchen + Seitenabrufe zusammen (frueher 3 + 4)
    max_output_tokens: 6000,
    store: false,
  };
}

// "" = unbrauchbar. Nur http(s), hoechstens 200 Zeichen (Codex 27.10., Fund 7),
// Instagram nur als Profil-Link: keine reservierten Pfade (explore, p, reels…),
// ohne ?hl=de (Code-Review 28.10.).
function kontaktKiLink(w, art, max = 200) {
  if (typeof w !== "string" || !w.trim() || w.length > max) return "";
  let u;
  try { u = new URL(scanHref(art, w)); } catch (_) { return ""; }
  if (!/^https?:$/.test(u.protocol) || !domainVon(u.hostname) || u.href.length > max) return "";
  if (art !== "instagram") return u.href;
  return /^(www\.)?instagram\.com$/.test(u.hostname) &&
    /^\/(?!(?:explore|p|reel|reels|stories|accounts|tv|direct)\/?$)[A-Za-z0-9._]+\/?$/i.test(u.pathname)
    ? u.origin + u.pathname : "";
}

// Antwort der KI ist untrusted (gelesene Seiten koennen alles enthalten):
// jedes Feld einzeln pruefen, nichts reparieren. null = gar nichts brauchbar.
function kontaktKiErgebnis(content) {
  const roh = scanKiJson(content);
  if (!roh || typeof roh !== "object" || Array.isArray(roh)) return null;
  let ungueltig = 0;
  const leer = (w) => w == null || (typeof w === "string" && !w.trim());
  const text = (w, max, muster) => {
    if (leer(w)) return "";
    const t = typeof w === "string" ? w.trim() : "";
    if (t.length <= max && muster.test(t)) return t;
    ungueltig++;
    return "";
  };
  const link = (w, art) => {
    if (leer(w)) return "";
    const l = kontaktKiLink(w, art);
    if (!l) ungueltig++;
    return l;
  };
  const erg = {
    website: link(roh.website, "web"),
    instagram: link(roh.instagram, "instagram"),
    // Mind. 2 Buchstaben, keine Platzhalter wie "…" aus der JSON-Vorlage (Code-Review 28.10.)
    ansprechpartner: text(roh.ansprechpartner, 80,
      /^(?!(?:unbekannt|n\/?a|keine?|nicht angegeben)$)(?=(?:[^<>\r\n]*\p{L}){2})[^<>\r\n]+$/iu),
    email: text(roh.email, 120, KONTAKT_KI_MAIL),
    email2: text(roh.email2, 120, KONTAKT_KI_MAIL),
  };
  if (erg.email2.toLowerCase() === erg.email.toLowerCase()) erg.email2 = "";
  if (!erg.email) [erg.email, erg.email2] = [erg.email2, ""];
  erg.quellen = (Array.isArray(roh.quellen) ? roh.quellen : [])
    .map((q) => kontaktKiLink(q, "web")).filter(Boolean).slice(0, 5);
  erg.ungueltig = ungueltig;
  return erg;
}

function kontaktKiNorm(w) {
  return String(w || "").trim().toLowerCase()
    .replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/+$/, "");
}

// felder: { Website, Ansprechpartner, "E-Mail", "Social Media", email2 },
// je { input, hinweis }. Leeres Feld -> Wert rein. Gefuellt und anders ->
// nur Hinweis, NIE ueberschreiben (Tobias 27.10.). Neue Mail-Adressen
// fuellen die freien Mail-Felder der Reihe nach (Kooperation zuerst).
function kontaktKiEinsetzen(felder, ki) {
  let eingetragen = 0, hinweise = 0;
  for (const f of Object.values(felder)) f.hinweis.textContent = "";
  const fand = (f, neu) => {
    const alt = f.hinweis.textContent;
    f.hinweis.textContent = alt.startsWith("✨ KI fand: ") ? alt + ", " + neu
      : (alt ? alt + " · " : "") + "✨ KI fand: " + neu;
    hinweise++;
  };
  // "Gleich" = gleich nach kontaktKiNorm, je Wert im Feld (Trenner , ; Zeile).
  // Kein includes: "o@marke.de" steckt in "info@marke.de" (Code-Review 28.10.).
  const werte = (v, wie = (t) => t) =>
    v.split(/[,;\n]/).map((t) => kontaktKiNorm(wie(t.trim()))).filter(Boolean);
  const setze = (f, neu, wie) => {
    if (!neu) return;
    if (!f.input.value.trim()) {
      f.input.value = neu;
      f.hinweis.textContent = "✨ von der KI — bitte prüfen";
      eingetragen++;
    } else if (!werte(f.input.value, wie).includes(kontaktKiNorm(neu))) fand(f, neu);
  };
  setze(felder.Website, ki.website);
  setze(felder["Social Media"], ki.instagram, (t) => scanHref("instagram", t));
  setze(felder.Ansprechpartner, ki.ansprechpartner);
  const mailFelder = [felder["E-Mail"], felder.email2];
  const da = mailFelder.flatMap((f) => werte(f.input.value));
  for (const mail of [ki.email, ki.email2]) {
    if (!mail || da.includes(kontaktKiNorm(mail))) continue;
    const frei = mailFelder.find((f) => !f.input.value.trim());
    if (frei) setze(frei, mail);
    else fand(felder["E-Mail"], mail);
  }
  return { eingetragen, hinweise };
}

// Knopf + Statuszeile + Quellen fuers Kontaktformular. Laeuft nur, solange
// das Formular steht: Wache statt popstate-Listener, weil das Formular auch
// OHNE popstate verschwindet (✎ Rating, bau() nach dem Book, render() -
// Codex 27.10., Fund 4). Kein globales Lock: das offene Sheet sperrt den
// Standtausch schon ("Sheet offen"), Speichern prueft die Marke selbst.
function kontaktKiKnopf(m, felder) {
  const z = el("div", "chips");
  const b = el("button", "chip", "✨ Kontakt suchen");
  const status = el("div", "stand");
  const quellen = el("div", "chips");
  b.onclick = async () => {
    if (!kiSchluesselOk(einst.kiSchluessel)) {
      status.textContent = "Erst unter Einstellungen → KI-Suche einen OpenAI-Schlüssel eintragen.";
      return;
    }
    b.disabled = true;   // Sperre VOR dem ersten await (Doppeltipp)
    const ctrl = new AbortController();
    let zuLang = false;
    const uhr = setTimeout(() => { zuLang = true; ctrl.abort(); }, 90000);
    const wache = setInterval(() => { if (!b.isConnected) ctrl.abort(); }, 1000);
    const usages = [];
    status.textContent = "✨ ChatGPT sucht … (etwa 10–40 Sekunden)";
    quellen.textContent = "";
    let text = "";
    try {
      const j = await scanKiLaufen(kontaktKiAnfrage(m.name, felder.Website.input.value),
                                   ctrl.signal, usages);
      // Ab hier kein await mehr - und direkt davor geprueft.
      if (!b.isConnected) return;   // Formular weg: verwerfen (finally verbucht)
      const erg = !j || j.stop_reason === "refusal" ? null : kontaktKiErgebnis(j.content);
      if (!j) text = "Suche nicht fertig geworden — nichts eingetragen.";
      else if (!erg) text = "Kein brauchbares Ergebnis — nichts eingetragen.";
      else {
        const r = kontaktKiEinsetzen(felder, erg);
        text = r.eingetragen || r.hinweise
          ? `✨ ${r.eingetragen} eingetragen · ${r.hinweise} Hinweis${r.hinweise === 1 ? "" : "e"} — bitte prüfen und speichern`
          : "✨ Nichts Neues gefunden.";
        if (erg.ungueltig) text += ` · ${erg.ungueltig} unbrauchbar`;   // wie im Scanner (Code-Review 28.10.)
        for (const q of erg.quellen) quellen.append(scanKnopf("Quelle: " + domainVon(q), q));
      }
    } catch (f) {
      text = ctrl.signal.aborted ? (zuLang ? "Dauerte zu lange — nichts eingetragen." : "Abgebrochen.")
                                 : (f.message || "Unbekannter Fehler.");
    } finally {
      clearTimeout(uhr);
      clearInterval(wache);
      const kosten = scanKiKosten(usages, KONTAKT_KI_PREIS);
      if (kosten) scanKiKostenMerken(kosten);
      if (b.isConnected) {
        b.disabled = false;
        status.textContent = text + (kosten ? " · " + scanKiDollar(kosten) : "");
      }
    }
  };
  z.append(b);
  return [z, status, quellen];
}

// Begruendung + Links - offene Karte UND Pausiert/Ignoriert zeigen dasselbe
// (Tobias 26.10.: auch blockierte Treffer sollen ihre Infos behalten).
function scanInfo(karte, k) {
  if (k.warum) karte.append(el("div", "kontext", "✨ " + k.warum));   // v210
  const links = el("div", "chips");
  if (k.website) links.append(scanKnopf("🌐 Website", scanHref("website", k.website)));
  if (k.instagram) links.append(scanKnopf("📷 Instagram", scanHref("instagram", k.instagram)));
  // v217: beim Zeichnen nochmal pruefen - datenstand.json wird auch von Hand bearbeitet
  const beleg = kontaktKiLink(k.beleg, "web", SCAN_KI_BELEG_MAX);
  if (beleg) links.append(scanKnopf("🔎 Beleg: " + (SCAN_KI_SIGNALE[k.signal] || "Quelle"), beleg));
  else if (k.modus === "breit") karte.append(el("div", "stand", "🌐 Breite Suche, ohne Beleg"));
  links.append(scanKnopf("📚 Werbebibliothek", werbeLink(k.name)));
  karte.append(links);
}

// v217 (C8): Facebook-Werbebibliothek, alle Laender (v218: auch AT/CH), nur aktive Anzeigen.
// Ist die Facebook-App installiert, schnappt sie sich den Link. Ein Intent
// fest an Chrome (v219) half nicht und ist in v221 wieder raus. Abhilfe nur
// am Handy: bei Facebook "Unterstuetzte Links oeffnen" aus.
function werbeLink(name) {
  return "https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&q=" +
    encodeURIComponent(String(name || "").trim()) + "&search_type=keyword_unordered";
}

function scanKarte(k, marken) {
  const karte = el("div", "karte block");
  karte.append(el("div", "titel", k.name));
  scanInfo(karte, k);
  const aktionen = el("div", "chips");
  // Inzwischen als Marke angelegt (anderer Weg, anderes Geraet): keine
  // Aktionen mehr, nur noch aus der Liste nehmen.
  const m = marken.get(schluessel(k.name));
  if (m) {
    karte.append(el("div", "stand", `Inzwischen in der App: ${m.name} (${scanWo(m)})`));
    const raus = el("button", "chip", "Entfernen");
    raus.onclick = () => scanFertig(scanRaus(k.name));
    aktionen.append(raus);
  } else {
    const w = scanNiemals([k.name, k.website, k.instagram].join(" "), scanDaten().niemals);
    if (w) karte.append(el("div", "stand", `⚠ Enthält „${w}“ (Niemals-Liste)`));
    const br = el("button", "chip haupt", "→ Brand Rating");
    br.onclick = () => sheetNeueBrand({ name: k.name, website: k.website,
      instagram: k.instagram, gruende: SCAN_GRUENDE["brand-rating"],
      danach: (x) => scanRaus(k.name, "brand-rating", x) });
    const pausKnopf = el("button", "chip", "⏸ Pausieren");
    pausKnopf.onclick = () => sheetScanPause(k.name);
    const ign = el("button", "chip", "✕ Ignorieren");
    ign.onclick = () => sheetScanIgnorieren(k.name);
    aktionen.append(br, pausKnopf, ign);
  }
  karte.append(aktionen);
  return karte;
}

// Zugeklappte Gruppe fuer Pausiert/Ignoriert - Zurueckholen (+ Loeschen).
function scanGruppe(titel, liste, mitLoeschen) {
  const d = el("details", "fgruppe");
  d.append(el("summary", null, `${titel} (${liste.length})`));
  for (const k of liste) {
    const zeile = el("div", "karte block");
    const bis = k.status === "pausiert"
      ? (k.bis ? ` · bis ${deDatum(k.bis)}` : " · unbefristet") : "";
    zeile.append(el("div", "titel", k.name + bis));
    scanInfo(zeile, k);
    const chips = el("div", "chips");
    const zurueck = el("button", "chip", "↩ Zurückholen");
    zurueck.onclick = () => scanFertig(scanSetzen(k.name, "offen"));
    chips.append(zurueck);
    if (mitLoeschen) {
      const weg = el("button", "chip", "Löschen");
      weg.onclick = () => {
        if (confirm(`„${k.name}“ endgültig löschen? Danach lässt sie sich wieder eintragen.`))
          scanFertig(scanRaus(k.name, "geloescht"));
      };
      chips.append(weg);
    }
    zeile.append(chips);
    d.append(zeile);
  }
  return d;
}

function renderScanner() {
  kopfzeile("Scanner", true);
  const c = document.getElementById("inhalt");
  c.innerHTML = "";
  if (!datenstand) {
    c.append(el("div", "leerzustand",
      "Braucht den Datenstand — App einmal mit Internet öffnen."));
    return;
  }
  // v227 (Tobias 14.11.): EINE Karte - was gesucht wird + Start-Knopf.
  // Die KI-Suche braucht keine Stichworte, die A/B-Marken reichen.
  const sd = scanDaten();
  const karte = el("div", "karte block");
  karte.append(el("div", "titel", "✨ KI-Suche"),
    el("div", "stand", "Schwerpunkt: " + (sd.suche.join(", ") || "–")),
    el("div", "stand", "Niemals: " + (sd.niemals.join(", ") || "–")),
    el("div", "stand", "Wen suche ich: " + (sd.zielbild ? "eigene Beschreibung" : "Standard")));
  if (scanKiLauf) karte.append(el("div", "stand", "✨ läuft … das Ergebnis erscheint hier."));
  const [kiText, kiKlasse, kiTat] = scanKiLauf ? ["Abbrechen", "chip", scanKiAbbrechen]
    : kiSchluesselOk(einst.kiSchluessel) ? ["✨ Suche starten", "chip haupt", sheetScanKi]
    : ["✨ KI-Suche einrichten", "chip", () => sheetEinstellungen("KI-Suche")];
  const ki = el("button", kiKlasse, kiText);
  ki.onclick = kiTat;
  const bearb = el("button", "chip", "✎ Einstellen");
  bearb.onclick = sheetScanBegriffe;
  const kz = el("div", "chips");
  kz.append(ki, bearb);
  karte.append(kz);
  c.append(karte);

  const offen = scanListe("offen");
  c.append(el("div", "stand", `Offen (${offen.length})`));
  // v220 (Tobias 01.11.): alle Offenen weg, ohne sie zu ignorieren (dann
  // waeren sie "So NICHT"-Beispiele) - Pausierte und Ignorierte bleiben.
  // v227: heisst "Liste löschen" (Tobias 14.11.).
  if (offen.length) {
    const leeren = el("button", "chip", "🗑 Liste löschen");
    leeren.onclick = () => {
      if (confirm(`Alle ${offen.length} offenen Treffer löschen? Pausierte und ignorierte ` +
                  "bleiben. Gelöschte Firmen kann die KI-Suche später wieder vorschlagen."))
        scanFertig(scanOffenLeeren() > 0);
    };
    const lz = el("div", "chips");
    lz.append(leeren);
    c.append(lz);
  }
  // Einmal pro Zeichnen indizieren - markeZuName je Karte waere
  // Kandidaten x Marken schluessel()-Aufrufe.
  const marken = new Map((datenstand.marken || []).map((x) => [schluessel(x.name), x]));
  for (const k of offen) c.append(scanKarte(k, marken));
  const pausiert = scanListe("pausiert"), ignoriert = scanListe("ignoriert");
  if (pausiert.length) c.append(scanGruppe("Pausiert", pausiert, false));
  if (ignoriert.length) c.append(scanGruppe("Ignoriert", ignoriert, true));
}

// ------------------------------------------------------------- Wochenplan
// Andreas Wochenplanung (v228, Offen-Punkt 76, Bauplan 17.11.). Vorbild ist
// ihre Word-Vorlage: Wochenziel, Top 3, Mo-So mit Haken, Liegen geblieben,
// Notizen. Eigener Top-Level-Teil `wochenplan` im Datenstand - damit gelten
// Speicherkette, Backups, Rueckspielen und Export ohne Zusatzweg.
// datenstand.py fuehrt "wochenplan" in APP_TOP (wie "scanner").
//
// Wochen-Schluessel ist das MONTAGS-Datum ("2026-11-16"): sortiert als
// Text, Blaettern = +-7 Tage, KW 53 ist kein Sonderfall. Die KW gibt es
// nur fuer die Anzeige.
//
// Alles in diesem Block bis zur Oberflaeche ist DOM-frei und wird per
// teil() geprueft (tests/test_wochenplan.js).
// ponytail: Wochen werden nie geloescht (~1-2 KB je Woche). Archivieren
// erst, wenn der Datenstand spuerbar waechst.
const WP_VORLAGE_STD = { tage: [
  { frei: false, aufgaben: [] },
  { frei: false, aufgaben: [] },
  { frei: false, aufgaben: ["UGC Call (Scale)", "UGC: Follow Ups versenden"] },
  { frei: false, aufgaben: ["UGC Call (Premium)"] },
  { frei: false, aufgaben: [] },
  { frei: true, aufgaben: [] },
  { frei: false, aufgaben: ["UGC Call (Premium)", "UGC: Follow Ups versenden",
    "ARK: Kennzahlen erfassen",
    "ARK: Social Media Beiträge auf Instagram für die nächste Woche planen",
    "Wochenplanung"] },
] };
const WP_TAGE = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag",
                 "Samstag", "Sonntag"];
// Abschnitte (v232, Tobias 19.11.): ein Aufbau fuer ALLE Wochen, in
// wochenplan.abschnitte. Fehlt er, gilt genau der Aufbau von v228-v231.
// Eingebaute bleiben an ihrem alten Platz in der Woche (w.ziele, w.prio,
// w.liegen, w.notizen - kein Umzug, v231 liest weiter), eigene liegen in
// w.extra[id]. "tage" ist der Block Mo-So: verschiebbar, sonst fest.
// max 0 = unbegrenzt. Ausblenden setzt nur `aus`, Inhalte bleiben.
// ponytail: ausgeblendete Abschnitte werden nie geloescht - Loeschen
// erst, wenn die Liste im Bearbeiten-Sheet unuebersichtlich wird.
const WP_ABSCHNITTE_STD = [
  { id: "ziele", name: "Wochenziel", art: "liste", max: 2 },
  { id: "prio", name: "Top 3 Prioritäten", art: "liste", max: 3 },
  { id: "liegen", name: "Liegen geblieben", art: "liste", max: 0 },
  { id: "tage", name: "Tage Mo–So", art: "tage", max: 0 },
  { id: "notizen", name: "Notizen", art: "text", max: 0 },
];
// Kalender (v229, Punkt 79): Farbe je Art, Art aus dem Textanfang.
// Bewusst keine Ampelfarben (rot/gelb/gruen tragen in der App Bedeutung).
const WP_ARTEN = [["ugc", "UGC"], ["ark", "ARK"], ["sonst", "Sonstiges"]];
const WP_FARBEN_STD = { ugc: "#2bb3a3", ark: "#b48cf2", sonst: "#8fa3bf" };
const WP_MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli",
                   "August", "September", "Oktober", "November", "Dezember"];

// Montag der Woche, in der `iso` liegt, plus n Wochen. Gelesen wird nur das
// Kalenderdatum (Ortszeit kommt vom Aufrufer, lokalIso()); gerechnet wird mit
// UTC-Tagen - so gibt es an den Umstellungstagen keine 23- oder 25-Stunden-Tage.
// Kaputtes Datum -> "".
function wpMontag(iso, plusWochen) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  if (!m) return "";
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (isNaN(t)) return "";
  const wt = (new Date(t).getUTCDay() + 6) % 7;          // 0 = Montag
  return new Date(t + ((Number(plusWochen) || 0) * 7 - wt) * 86400000)
    .toISOString().slice(0, 10);
}

// Tag `n` der Woche (0 = Montag) als "YYYY-MM-DD".
function wpTag(montag, n) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(montag || ""));
  if (!m) return "";
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) +
    n * 86400000).toISOString().slice(0, 10);
}

// Kalenderwoche nach ISO 8601: die Woche gehoert zu dem Jahr, in dem ihr
// Donnerstag liegt. 28.12.2026 -> KW 53/2026, 04.01.2027 -> KW 1/2027.
function wpKw(montag) {
  const mo = wpMontag(montag, 0);
  if (!mo) return { kw: 0, jahr: 0 };
  const d = wpTag(mo, 3);
  const jahr = Number(d.slice(0, 4));
  const tagImJahr = (Date.UTC(jahr, Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) -
    Date.UTC(jahr, 0, 1)) / 86400000;                      // 0-basiert
  return { kw: Math.floor(tagImJahr / 7) + 1, jahr: jahr };
}

// "KW 47 · 16.–22.11.2026", ueber den Monat "KW 44 · 26.10.–01.11.2026",
// ueber das Jahr "KW 53 · 28.12.2026–03.01.2027".
function wpKopf(montag) {
  const mo = wpMontag(montag, 0);
  if (!mo) return "";
  const so = wpTag(mo, 6);
  const tt = (d) => d.slice(8, 10) + ".", mm = (d) => d.slice(5, 7) + ".";
  const von = mo.slice(0, 4) !== so.slice(0, 4) ? tt(mo) + mm(mo) + mo.slice(0, 4)
    : mo.slice(5, 7) !== so.slice(5, 7) ? tt(mo) + mm(mo) : tt(mo);
  return "KW " + wpKw(mo).kw + " · " + von + "–" + tt(so) + mm(so) + so.slice(0, 4);
}

// Feste ID je Aufgabe/Unterpunkt (Muster Geraetename: Zeit + Zufall).
// Klicks suchen ihr Ziel ueber die ID im AKTUELLEN Datenstand - nie ueber
// ein festgehaltenes Objekt (Fehler v95/v108: verwaister Haken nach Tausch).
function wpId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// Eine Aufgabe auffuellen, IN PLACE. Ergaenzt nur Fehlendes, entfernt nie
// Felder, die eine spaetere Fassung dazuschreibt.
// `idFn` gesetzt = SCHREIBWEG (wochenplan()): fehlende IDs werden vergeben
// (sonst waere die Aufgabe nie antippbar), ein unbekannter Zustand bleibt
// stehen (eine spaetere Fassung kennt vielleicht "verschoben" - v228 darf
// ihn beim naechsten Haken nicht still auf "offen" setzen; Code-Pruefung
// 18.11.). Ohne idFn = Anzeige-KOPIE (wpDaten): unbekannt zeigt als offen.
function wpAufgabeAuffuellen(a, idFn) {
  if (!a || typeof a !== "object") return null;
  if (idFn && !a.id) a.id = idFn();
  if (typeof a.text !== "string") a.text = String(a.text || "");
  const zustand = (z) => (z === "erledigt" || z === "verworfen" ? z
    : idFn && typeof z === "string" && z ? z : "offen");
  a.zustand = zustand(a.zustand);
  if (!Array.isArray(a.unter)) a.unter = [];
  a.unter = a.unter.filter((u) => u && typeof u === "object");
  for (const u of a.unter) {
    if (idFn && !u.id) u.id = idFn();
    if (typeof u.text !== "string") u.text = String(u.text || "");
    u.zustand = zustand(u.zustand);
  }
  return a;
}

function wpWocheAuffuellen(w, idFn) {
  for (const k of ["ziele", "prio", "liegen"]) {
    if (!Array.isArray(w[k])) w[k] = [];
    w[k] = w[k].filter((a) => wpAufgabeAuffuellen(a, idFn));
  }
  if (!Array.isArray(w.tage)) w.tage = [];
  for (let i = 0; i < 7; i++) {
    const t = w.tage[i] && typeof w.tage[i] === "object" ? w.tage[i] : {};
    t.frei = Boolean(t.frei);
    if (!Array.isArray(t.aufgaben)) t.aufgaben = [];
    t.aufgaben = t.aufgaben.filter((a) => wpAufgabeAuffuellen(a, idFn));
    w.tage[i] = t;
  }
  if (typeof w.notizen !== "string") w.notizen = String(w.notizen || "");
  // Eigene Abschnitte (v232): Listen auffuellen, Texte stehen lassen.
  // Nur wenn da - sonst bekaeme jede Woche ein leeres extra.
  const ex = w.extra;
  if (ex && typeof ex === "object" && !Array.isArray(ex)) {
    for (const k of Object.keys(ex)) {
      if (Array.isArray(ex[k])) ex[k] = ex[k].filter((a) => wpAufgabeAuffuellen(a, idFn));
      else if (typeof ex[k] !== "string" && !idFn) delete ex[k];
    }
  } else if (ex !== undefined && !idFn) delete w.extra;
  return w;
}

// Abschnitte auffuellen, IN PLACE je Eintrag (unbekannte Felder bleiben).
// Kaputte und doppelte Eintraege raus, fehlende Eingebaute hinten an.
// Eingebaute behalten ihre Art, "tage" seinen Namen und ist nie aus.
function wpAbschnitte(roh) {
  const aus = [], ids = new Set();
  for (const a of (Array.isArray(roh) ? roh : [])) {
    if (!a || typeof a !== "object" || typeof a.id !== "string" || !a.id || ids.has(a.id)) continue;
    const std = WP_ABSCHNITTE_STD.find((s) => s.id === a.id);
    ids.add(a.id);
    a.art = std ? std.art : a.art === "text" ? "text" : "liste";
    a.name = std && std.art === "tage" ? std.name
      : typeof a.name === "string" && a.name.trim() ? a.name.trim() : std ? std.name : "Abschnitt";
    const max = a.max == null && std ? std.max : Math.floor(Number(a.max));
    a.max = a.art === "liste" && max > 0 ? max : 0;
    a.aus = a.art !== "tage" && Boolean(a.aus);
    aus.push(a);
  }
  for (const s of WP_ABSCHNITTE_STD) if (!ids.has(s.id)) aus.push(Object.assign({}, s, { aus: false }));
  return aus;
}

// Den ganzen Teil auffuellen, IN PLACE. Kaputte Vorlage -> Startvorlage.
// Kaputte Woche (kein Objekt): in der Anzeige-Kopie weg, im Schreibweg
// (idFn) BLEIBT der Schluessel stehen - sonst meldete wochenFehlen beim
// naechsten Laden einen Verlust, den es nicht gibt (Code-Pruefung 18.11.).
function wpAuffuellen(wp, idFn) {
  if (!wp || typeof wp !== "object" || Array.isArray(wp)) wp = {};
  if (!wp.format) wp.format = 1;
  const v = wp.vorlage;
  if (!v || !Array.isArray(v.tage) || v.tage.length !== 7) {
    wp.vorlage = JSON.parse(JSON.stringify(WP_VORLAGE_STD));
  } else {
    for (let i = 0; i < 7; i++) {
      const t = v.tage[i] && typeof v.tage[i] === "object" ? v.tage[i] : {};
      t.frei = Boolean(t.frei);
      t.aufgaben = (Array.isArray(t.aufgaben) ? t.aufgaben : [])
        .filter((x) => typeof x === "string").map((x) => x.trim()).filter(Boolean);
      v.tage[i] = t;
    }
  }
  wp.abschnitte = wpAbschnitte(wp.abschnitte);
  if (!wp.wochen || typeof wp.wochen !== "object" || Array.isArray(wp.wochen)) wp.wochen = {};
  for (const k of Object.keys(wp.wochen)) {
    const w = wp.wochen[k];
    if (!w || typeof w !== "object" || Array.isArray(w)) { if (!idFn) delete wp.wochen[k]; }
    else wpWocheAuffuellen(w, idFn);
  }
  return wp;
}

// LESEN ohne Anlegen und ohne Rueckschreiben: eine aufgefuellte KOPIE.
// Fehlt das Feld, ist es null, [] oder kaputt, kommt eine leere Struktur
// mit Startvorlage. Der Datenstand bleibt Byte fuer Byte, wie er war -
// Anschauen und Blaettern duerfen keinen neuen Stempel erzeugen.
function wpDaten(ds) {
  let roh = null;
  try { roh = JSON.parse(JSON.stringify((ds && ds.wochenplan) || null)); } catch (_) {}
  return wpAuffuellen(roh);
}

// Wie viele Wochen hat ein Stand? Fuer Rueckfragen (Backup laden).
function wpWochenZahl(ds) {
  const w = ds && ds.wochenplan && ds.wochenplan.wochen;
  return w && typeof w === "object" && !Array.isArray(w) ? Object.keys(w).length : 0;
}

// Aufgabe per ID suchen - in allen Abschnitten, Unterpunkte eingeschlossen.
// { liste, aufgabe, eltern } oder null. `eltern` ist bei Unterpunkten die
// Aufgabe darueber, sonst null.
function wpFinde(wp, montag, id) {
  const w = wp && wp.wochen && wp.wochen[montag];
  if (!w || !id) return null;
  const ex = w.extra && typeof w.extra === "object" ? Object.values(w.extra) : [];
  const listen = [w.ziele, w.prio, w.liegen]
    .concat((Array.isArray(w.tage) ? w.tage : []).map((t) => t && t.aufgaben), ex);
  for (const liste of listen) {
    if (!Array.isArray(liste)) continue;
    for (const a of liste) {
      if (!a) continue;
      if (a.id === id) return { liste: liste, aufgabe: a, eltern: null };
      for (const u of (Array.isArray(a.unter) ? a.unter : [])) {
        if (u && u.id === id) return { liste: a.unter, aufgabe: u, eltern: a };
      }
    }
  }
  return null;
}

// Liste eines Orts in einer Woche: { art: "tag", tag: 0-6 } oder
// { art: <Abschnitt-ID> }. Eingebaute an ihrem alten Platz, eigene in
// w.extra. `anlegen` (nur Schreibweg): fehlende eigene Liste anlegen.
const WP_ALTER_PLATZ = ["ziele", "prio", "liegen"];
function wpOrtListe(woche, ort, anlegen) {
  if (!woche || typeof woche !== "object") return null;
  if (ort.art === "tag") {
    const t = Array.isArray(woche.tage) ? woche.tage[ort.tag] : null;
    return t && Array.isArray(t.aufgaben) ? t.aufgaben : null;
  }
  if (WP_ALTER_PLATZ.indexOf(ort.art) >= 0) {
    if (anlegen && !Array.isArray(woche[ort.art])) woche[ort.art] = [];
    return Array.isArray(woche[ort.art]) ? woche[ort.art] : null;
  }
  let ex = woche.extra;
  if (ex && typeof ex === "object" && !Array.isArray(ex) && Array.isArray(ex[ort.art])) return ex[ort.art];
  // Steht an der Stelle schon etwas anderes (Text, fremdes Format), wird es
  // nie ueberschrieben (Codex v232, Fund 4).
  // Gilt auch fuer ein kaputtes extra selbst (Codex v232 R2, Fund 1).
  if (!anlegen || (ex !== undefined && (!ex || typeof ex !== "object" || Array.isArray(ex) ||
      ex[ort.art] !== undefined))) return null;
  if (ex === undefined) ex = woche.extra = {};
  return (ex[ort.art] = []);
}

// Tag, in dem eine Aufgabe steht (0 = Montag), sonst -1 (z. B. "Liegen geblieben").
function wpTagVon(woche, id) {
  return (woche && Array.isArray(woche.tage) ? woche.tage : [])
    .findIndex((t) => t && Array.isArray(t.aufgaben) && t.aufgaben.some((a) => a && a.id === id));
}
// Darf die Aufgabe dorthin? Prueft Quelle UND Ziel, aendert nichts.
function wpVerschiebbar(wp, montag, id, zielMontag, tag) {
  const f = wpFinde(wp, montag, id);
  return Boolean(f && !f.eltern && wp.wochen[zielMontag] &&
    wpOrtListe(wp.wochen[zielMontag], { art: "tag", tag }));
}
// Haengt die ganze Aufgabe um (ID, Zustand, Unterpunkte bleiben). Zum selben
// Tag: nichts. false = nichts geaendert.
function wpVerschieben(wp, montag, id, zielMontag, tag) {
  if (!wpVerschiebbar(wp, montag, id, zielMontag, tag)) return false;
  const f = wpFinde(wp, montag, id);
  const ziel = wpOrtListe(wp.wochen[zielMontag], { art: "tag", tag });
  if (ziel === f.liste) return true;
  f.liste.splice(f.liste.indexOf(f.aufgabe), 1);
  ziel.push(f.aufgabe);
  return true;
}

// Offene Aufgabe gleichen Namens unter "Liegen geblieben" der Zielwoche: beim
// Anlegen einer Woche werden offene Punkte dorthin KOPIERT, das Verschieben
// des Originals ergaebe sonst zwei.
function wpKopieIn(woche, text) {
  return (wpOrtListe(woche, { art: "liegen" }) || []).find((a) => a && a.text === text &&
    (!a.zustand || a.zustand === "offen")) || null;
}

// Text eines Text-Abschnitts: Notizen am alten Platz, eigene in w.extra.
function wpText(woche, id) {
  if (!woche) return "";
  const v = id === "notizen" ? woche.notizen : woche.extra && woche.extra[id];
  return typeof v === "string" ? v : "";
}

// Wie viele Aufgaben einer Woche sind offen? Fuer die Kachel im Cockpit:
// alle SICHTBAREN Listen-Abschnitte und die Tage, nur oberste Ebene.
// Ausgeblendetes zaehlt nicht - sonst stuende eine Zahl ohne sichtbaren Grund.
function wpOffenZahl(woche, abschnitte) {
  if (!woche || typeof woche !== "object") return 0;
  let listen = [];
  for (const a of (abschnitte || WP_ABSCHNITTE_STD)) {
    if (a.aus) continue;
    if (a.art === "tage") {
      listen = listen.concat((Array.isArray(woche.tage) ? woche.tage : []).map((t) => t && t.aufgaben));
    } else if (a.art === "liste") listen.push(wpOrtListe(woche, { art: a.id }));
  }
  let n = 0;
  for (const l of listen) {
    for (const a of (Array.isArray(l) ? l : [])) if (a && (!a.zustand || a.zustand === "offen")) n++;
  }
  return n;
}

// Art einer Aufgabe fuer die Kalenderfarbe: "UGC Call", "UGC: ...", "ark - ..."
// -> ugc/ark. "Arkade" ist kein ARK (danach darf kein Buchstabe folgen).
function wpArt(text) {
  const m = /^\s*(UGC|ARK)(?![A-Za-zÄÖÜäöüß])/i.exec(String(text || ""));
  return m ? m[1].toLowerCase() : "sonst";
}

// Farben aus wochenplan.farben; fehlend oder kaputt -> Standard je Art.
function wpFarben(wp) {
  const f = wp && wp.farben && typeof wp.farben === "object" ? wp.farben : {};
  const r = {};
  for (const [k] of WP_ARTEN) {
    r[k] = typeof f[k] === "string" && /^#[0-9a-f]{6}$/i.test(f[k]) ? f[k].toLowerCase()
      : WP_FARBEN_STD[k];
  }
  return r;
}

// Offene Aufgaben je Tag zwischen von und bis (ISO, beide inklusive), nach Art
// gezaehlt: { "2026-11-18": { ugc: 2, ark: 0, sonst: 1 } }, nur Tage mit
// Offenem. Nur Mo-So, oberste Ebene - Ziele, Top 3 und Liegen geblieben
// haben keinen Tag. Nicht angelegte Wochen bleiben leer (Tobias 18.11.).
function wpOffenJeTag(wp, von, bis) {
  const r = {};
  const wochen = wp && wp.wochen && typeof wp.wochen === "object" ? wp.wochen : {};
  for (let mo = wpMontag(von, 0); mo && mo <= bis; mo = wpMontag(mo, 1)) {
    const w = wochen[mo];
    if (!w || !Array.isArray(w.tage)) continue;
    for (let i = 0; i < 7; i++) {
      const d = wpTag(mo, i);
      const tag = w.tage[i];
      if (d < von || d > bis || !tag || !Array.isArray(tag.aufgaben)) continue;
      for (const a of tag.aufgaben) {
        if (!a || (a.zustand && a.zustand !== "offen")) continue;
        const z = r[d] || (r[d] = { ugc: 0, ark: 0, sonst: 0 });
        z[wpArt(a.text)]++;
      }
    }
  }
  return r;
}

// "2026-11" plus n Monate -> "YYYY-MM".
function wpMonatPlus(ym, n) {
  return new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + n, 1))
    .toISOString().slice(0, 7);
}

// Montage aller Wochen, die den Monat "YYYY-MM" beruehren (4-6 Stueck).
function wpMonatsWochen(ym) {
  const letzter = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0))
    .toISOString().slice(0, 10);
  const r = [];
  for (let mo = wpMontag(ym + "-01", 0); mo && mo <= letzter; mo = wpMontag(mo, 1)) r.push(mo);
  return r;
}

// Antippen des Hakens: erledigt -> offen, alles andere -> erledigt.
function wpUmschalten(z) {
  return z === "erledigt" ? "offen" : "erledigt";
}

// Offene Aufgaben einer Woche (Tage + Liegen geblieben) mit ihren offenen
// Unterpunkten - fuer "Liegen geblieben" der naechsten Woche. Eine
// erledigte Aufgabe mit offenen Unterpunkten zaehlt NICHT: Andrea hat sie
// selbst abgeschlossen. Ziele und Top 3 gelten fuer ihre Woche.
function wpOffene(woche) {
  if (!woche || typeof woche !== "object") return [];
  const listen = [woche.liegen].concat((Array.isArray(woche.tage) ? woche.tage : [])
    .map((t) => t && t.aufgaben));
  const aus = [];
  for (const liste of listen) {
    for (const a of (Array.isArray(liste) ? liste : [])) {
      if (!a || (a.zustand && a.zustand !== "offen")) continue;
      aus.push({ id: a.id, text: String(a.text || ""),
        unter: (Array.isArray(a.unter) ? a.unter : [])
          .filter((u) => u && (!u.zustand || u.zustand === "offen"))
          .map((u) => ({ id: u.id, text: String(u.text || "") })) });
    }
  }
  return aus;
}

// Offene Punkte, die als "Liegen geblieben" ANGEBOTEN werden: ohne Texte,
// die in der Vorlage stehen (kommen ohnehin wieder), ohne Doppelte.
// Dieselbe Regel wie in wpNeueWoche, damit das Sheet nur zeigt, was auch ankommt.
function wpUebernehmbar(vorlage, offene) {
  const norm = (t) => String(t || "").trim().toLowerCase();
  const schon = new Set();
  for (const t of (vorlage && Array.isArray(vorlage.tage) ? vorlage.tage : [])) {
    for (const x of (t && Array.isArray(t.aufgaben) ? t.aufgaben : [])) schon.add(norm(x));
  }
  return (Array.isArray(offene) ? offene : []).filter((a) => {
    const n = norm(a && a.text);
    if (!n || schon.has(n)) return false;
    schon.add(n);
    return true;
  });
}

// Neue Woche aus der Vorlage. Alles offen, alles mit NEUER ID; die
// uebernommenen Punkte der Vorwoche landen in `liegen`. Was als Text schon
// in der Vorlage steht ("Wochenplanung" vom letzten Sonntag), kommt nicht
// ein zweites Mal - es steht ja ohnehin wieder im Tag. Vorlage und Vorwoche
// werden nicht angefasst (nur gelesen).
function wpNeueWoche(vorlage, offeneUebernehmen, idFn) {
  const neuId = idFn || wpId;
  const tage = (vorlage && Array.isArray(vorlage.tage) ? vorlage.tage : []);
  const norm = (t) => String(t || "").trim().toLowerCase();
  const schon = new Set();
  const woche = { ziele: [], prio: [], liegen: [], tage: [], notizen: "" };
  for (let i = 0; i < 7; i++) {
    const t = tage[i] || {};
    const texte = (Array.isArray(t.aufgaben) ? t.aufgaben : [])
      .map((x) => String(x || "").trim()).filter(Boolean);
    for (const x of texte) schon.add(norm(x));
    woche.tage.push({ frei: Boolean(t.frei), aufgaben: texte.map((x) =>
      ({ id: neuId(), text: x, zustand: "offen", unter: [] })) });
  }
  for (const a of (Array.isArray(offeneUebernehmen) ? offeneUebernehmen : [])) {
    const text = String((a && a.text) || "").trim();
    if (!text || schon.has(norm(text))) continue;
    schon.add(norm(text));
    woche.liegen.push({ id: neuId(), text: text, zustand: "offen",
      unter: (Array.isArray(a.unter) ? a.unter : [])
        .map((u) => String((u && u.text) || "").trim()).filter(Boolean)
        .map((u) => ({ id: neuId(), text: u, zustand: "offen" })) });
  }
  return woche;
}

// Welche WOCHEN hat `b`, die `a` nicht hat? Lesbare Texte fuer die
// Verlust-Frage ("Wochenplan KW 46"). Bewusst nur ganze Wochen, nicht
// Aufgaben-IDs (Codex R1, Fund 6): sonst meldete jedes absichtliche
// Loeschen offline einen Verlust und boete den aelteren Stand an.
function wochenFehlen(a, b) {
  const wa = (a && a.wochenplan && a.wochenplan.wochen) || {};
  const wb = (b && b.wochenplan && b.wochenplan.wochen) || {};
  if (typeof wb !== "object" || Array.isArray(wb)) return [];
  const hat = typeof wa === "object" && !Array.isArray(wa) ? wa : {};
  return Object.keys(wb).filter((k) => !Object.prototype.hasOwnProperty.call(hat, k))
    .sort().map((k) => {
      const kw = wpKw(k);
      return kw.kw ? "Wochenplan KW " + kw.kw + "/" + kw.jahr : "Wochenplan " + k;
    });
}

// Was fehlt `a` gegenueber `b`? Marken UND ganze Wochen - die eine Stelle,
// an der die Verlust-Erkennung vom Wochenplan weiss.
function standFehlt(a, b) {
  return markenFehlen(a, b).concat(wochenFehlen(a, b),
    b && b.preise && !(a && a.preise) ? ["Preisliste"] : []);
}

// Unterscheidet sich der Wochenplan zweier Staende? Fuer den Fragetext im
// Gleichstand-Pfad (Codex R1, Fund 7).
function wochenplanAnders(a, b) {
  return JSON.stringify((a && a.wochenplan) || null) !==
    JSON.stringify((b && b.wochenplan) || null);
}

// Die fuenf Plaetze der Leiste (einst.leiste, nur Geraet): Unbekanntes und Doppeltes
// wird zum freien Platz. So uebersteht die Wahl einen neuen oder entfernten Bereich.
function leisteSlots(gespeichert, ids) {
  const l = Array.isArray(gespeichert) ? gespeichert : [];
  return [0, 1, 2, 3, 4].map((i) => ids.includes(l[i]) && l.indexOf(l[i]) === i ? l[i] : null);
}
// Bereich auf einen Platz legen; ist er belegt, tauschen beide. ziel -1 = herausnehmen.
function leisteLegen(slots, id, ziel) {
  const neu = slots.slice(), von = neu.indexOf(id);
  if (von >= 0) neu[von] = ziel < 0 ? null : neu[ziel];
  if (ziel >= 0) neu[ziel] = id;
  return neu;
}

// ------------------------------------------------ Wochenplan: Oberflaeche
// Regeln (Bauplan): Anschauen und Blaettern schreiben NIE (wpDaten liefert
// eine Kopie). In der Ansicht wird nur der Haken angetippt; Texte,
// "verworfen", Unterpunkte, Loeschen, Notizen, FREI und Vorlage gehen ueber
// ein Sheet mit "✓ Speichern" - ein offenes Sheet sperrt den Standtausch.
// Klick-Handler halten nur Montag + ID fest, nie ein Objekt: sie suchen ihr
// Ziel synchron im AKTUELLEN Datenstand, direkt vor der Aenderung.

let wpAnsicht = null;        // gewaehlter Montag, null = diese Woche (nicht im Hash)
let wpModus = "plan";        // "plan" | "woche" | "monat" - App startet immer im Plan
let wpMonat = null;          // gewaehlter Monat "YYYY-MM", null = dieser Monat
let wpSprung = null;         // Tag, den der Plan nach Antippen im Kalender zeigt (einmalig)
let wpLaufWartet = null;     // wartender Speicherlauf (fasst schnelle Haken zusammen)

function wpHeuteMontag() {
  return wpMontag(lokalIso(), 0);
}

// Darf der Wochenplan JETZT schreiben? "" = ja, sonst der Grund fuers Banner.
// Offene Standwahl (Codex R1, Fund 2): ein neuer Haken bekaeme den neuesten
// Stempel und ueberschriebe die Cloud, obwohl die Frage noch offen ist.
// Gilt nur fuer den Wochenplan - die app-weite Sperre ist Punkt 77 (offen).
function wpSchreibSperre() {
  if (!datenstand) return "Kein Datenstand geladen — App einmal mit Internet öffnen.";
  if (standWahlOffen) return "Erst den Datenstand entscheiden (Karte oben) — im " +
    "Wochenplan wurde nichts gespeichert.";
  if (geraetStandGesperrt()) return "⚠ NICHT gespeichert — auf diesem Gerät liegt " +
    "ein älterer Stand als in OneDrive. Bitte mit Internet die App neu öffnen.";
  return "";
}

// Schreibzugriff: legt den Teil an bzw. fuellt ihn auf (Muster scanner()).
// Nur aus Schreibwegen rufen - nie aus einer Ansicht (test_invarianten).
function wochenplan() {
  datenstand.wochenplan = wpAuffuellen(datenstand.wochenplan, wpId);
  return datenstand.wochenplan;
}

// Hoechstens ein laufender und ein wartender Lauf: fuenf schnelle Haken
// werden zu zwei Speichervorgaengen, nicht zu fuenf. Der wartende Lauf
// nimmt beim Start den dann aktuellen Stand mit.
function wpSpeichern() {
  if (wpLaufWartet) return wpLaufWartet;
  const lauf = persistKettenLauf(() => {
    wpLaufWartet = null;
    return datenstandSchreibenEinmal(false);
  });
  wpLaufWartet = lauf;
  return lauf;
}

// Der Stempel wird SOFORT gesetzt, nicht erst, wenn der Speicherlauf dran
// ist (Codex R1, Fund 1): ein Laden dazwischen wuerde sonst einen Stand
// ohne den Haken einsetzen.
function wpGeaendert() {
  datenstand.geaendert = stempelJetzt();
  wpSpeichern();
}

// Haken in der Ansicht. Sucht frisch per ID; nicht gefunden (Stand wurde
// inzwischen getauscht) -> Banner + neu zeichnen, NICHTS schreiben.
function wpAendern(montag, id, fn) {
  const sperre = wpSchreibSperre();
  if (sperre) { banner(sperre); render(); return false; }
  if (!wpFinde(datenstand.wochenplan, montag, id)) {
    banner("Nicht mehr im Wochenplan — Ansicht neu geladen.");
    render();
    return false;
  }
  const f = wpFinde(wochenplan(), montag, id);
  fn(f);
  wpGeaendert();
  render();
  return true;
}

// "✓ Speichern" eines Wochenplan-Sheets. `vorher(roh)` prueft auf dem
// UNVERAENDERTEN Datenstand, ob das Ziel noch da ist - erst danach wird
// angelegt/aufgefuellt, sonst stuende ein ungestempelter Unterschied im
// Speicher. `aenderung(wp)` aendert den lebenden Teil.
function wpSheetSpeichern(vorher, aenderung, nichtDa) {
  const sperre = wpSchreibSperre();
  if (sperre) { banner(sperre); return; }
  if (!vorher(datenstand.wochenplan)) {
    // nichtDa darf eine Funktion sein: Text erst nach der Pruefung (v232)
    banner((typeof nichtDa === "function" ? nichtDa() : nichtDa) ||
      "Nicht mehr im Wochenplan — nichts geändert.");
    listeVeraltet = true;
    history.back();
    return;
  }
  aenderung(wochenplan());
  wpGeaendert();
  listeVeraltet = true;
  history.back();
}

const WP_ZEICHEN = { offen: "☐", erledigt: "☑", verworfen: "⊘" };

// Eine Zeile: Haken (antippen = umschalten) + Text (antippen = Sheet).
// Ein Unterpunkt oeffnet das Sheet seiner Aufgabe - dort werden
// Unterpunkte bearbeitet.
function wpZeile(montag, a, elternId, ort, istUnter) {
  const z = el("div", "wp-zeile" + (istUnter ? " wp-unter" : "") +
    (a.zustand === "erledigt" ? " wp-erledigt" : a.zustand === "verworfen" ? " wp-verworfen" : ""));
  const id = a.id;
  const h = el("button", "wp-haken", WP_ZEICHEN[a.zustand] || WP_ZEICHEN.offen);
  h.setAttribute("aria-label", a.zustand === "erledigt" ? "erledigt — antippen für offen"
    : "antippen für erledigt");
  if (id) h.onclick = () => wpAendern(montag, id, (f) => { f.aufgabe.zustand = wpUmschalten(f.aufgabe.zustand); });
  else h.disabled = true;
  const t = el("button", "wp-text", a.text || "(ohne Text)");
  const sheetId = istUnter ? elternId : id;
  if (sheetId) t.onclick = () => sheetWpAufgabe(montag, ort, sheetId);
  z.append(h, t);
  return z;
}

function wpBlock(titel, montag, liste, ort, extra, max) {
  const k = el("div", "karte wp-karte");
  const kopf = el("div", "titel wp-titel");
  kopf.append(el("span", "", titel));
  if (extra) kopf.append(extra);
  k.append(kopf);
  for (const a of liste) {
    k.append(wpZeile(montag, a, null, ort));
    for (const u of a.unter) k.append(wpZeile(montag, u, a.id, ort, true));
  }
  const chips = el("div", "chips");
  if (!max || liste.length < max) {
    const plus = el("button", "chip", "＋ Aufgabe");
    plus.onclick = () => sheetWpAufgabe(montag, ort, null);
    chips.append(plus);
  }
  if (ort.art === "tag") {
    const tag = el("button", "chip", "✎ Tag");
    tag.onclick = () => sheetWpTag(montag, ort.tag);
    chips.append(tag);
  }
  if (chips.childNodes.length) k.append(chips);
  return k;
}

function renderWochenplan() {
  kopfzeile("Wochenplan", true);
  const c = document.getElementById("inhalt");
  c.innerHTML = "";
  const wolke = wolkenWarnung();
  if (wolke) c.append(wolke);
  const wahl = standWahlWarnung();
  if (wahl) c.append(wahl);
  c.append(wpUmschalter());
  if (wpModus === "monat") { wpMonatZeichnen(c); return; }
  const heute = wpHeuteMontag();
  const montag = wpAnsicht || heute;
  // Kopf: ◀ KW 47 · 16.–22.11.2026 ▶ - Blaettern aendert nur wpAnsicht.
  const kopf = el("div", "wp-kopf");
  const zur = el("button", "chip", "◀");
  zur.setAttribute("aria-label", "Woche davor");
  zur.onclick = () => { wpAnsicht = wpMontag(montag, -1); renderWochenplan(); };
  const vor = el("button", "chip", "▶");
  vor.setAttribute("aria-label", "Woche danach");
  vor.onclick = () => { wpAnsicht = wpMontag(montag, 1); renderWochenplan(); };
  kopf.append(zur, el("div", "wp-kw", wpKopf(montag)), vor);
  c.append(kopf);
  if (montag !== heute) {
    const hz = el("div", "chips");
    const zu = el("button", "chip", "↺ Diese Woche");
    zu.onclick = () => { wpAnsicht = null; renderWochenplan(); };
    hz.append(zu);
    c.append(hz);
  }
  if (!datenstand) {
    c.append(el("div", "leerzustand",
      "Braucht den Datenstand — App einmal mit Internet öffnen."));
    return;
  }
  if (wpModus === "woche") { wpWocheZeichnen(c, montag); return; }
  const sprung = wpSprung;
  wpSprung = null;
  const wp = wpDaten(datenstand);
  const w = wp.wochen[montag];
  const vorlageZ = el("div", "chips");   // v232: Bearbeiten = Abschnitte + Vorlage + Farben
  const vorlage = el("button", "chip", "✎ Bearbeiten");
  vorlage.onclick = sheetWpBearbeiten;
  vorlageZ.append(vorlage);
  if (!w) {
    const k = el("div", "karte wp-karte");
    k.append(el("div", "titel", "Diese Woche ist noch nicht angelegt."),
      el("div", "kontext", "Angelegt wird sie aus der Vorlage; offene Punkte der " +
        "Vorwoche lassen sich als „Liegen geblieben“ übernehmen."));
    const az = el("div", "chips");
    const an = el("button", "chip haupt", "＋ Woche anlegen");
    an.onclick = () => sheetWpAnlegen(montag);
    az.append(an);
    k.append(az);
    c.append(k, vorlageZ);
    return;
  }
  // Reihenfolge und Namen aus wp.abschnitte (v232)
  const oben = el("div", "karten wp-liste");
  for (const ab of wp.abschnitte) {
    if (ab.aus) continue;
    if (ab.art === "tage") {
      for (let i = 0; i < 7; i++) {
        const d = wpTag(montag, i);
        const frei = w.tage[i].frei ? el("span", "pill wp-frei", "FREI") : null;
        const karte = wpBlock(WP_TAGE[i] + " · " + d.slice(8, 10) + "." + d.slice(5, 7) + ".",
          montag, w.tage[i].aufgaben, { art: "tag", tag: i }, frei, 0);
        karte.dataset.datum = d;
        oben.append(karte);
      }
    } else if (ab.art === "liste") {
      oben.append(wpBlock(ab.name, montag, wpOrtListe(w, { art: ab.id }) || [],
        { art: ab.id }, null, ab.max));
    } else {
      const n = el("div", "karte wp-karte tippbar");
      n.append(el("div", "titel", ab.name),
        el("div", "kontext wp-notiz", wpText(w, ab.id) || "Antippen zum Eintragen"));
      n.onclick = () => sheetWpText(montag, ab.id);
      oben.append(n);
    }
  }
  c.append(oben, vorlageZ);
  // Aus dem Kalender kommend: direkt zum angetippten Tag (Tobias 18.11.)
  const ziel = sprung && oben.querySelector('[data-datum="' + sprung + '"]');
  if (ziel) requestAnimationFrame(() => {
    // Abstand = Kopfzeile + klebende Leiste, sonst liegt der Tag darunter
    const kopf = document.querySelector("header"), leiste = c.querySelector(".wp-modus");
    const ab = (kopf ? kopf.offsetHeight : 0) + (leiste ? leiste.offsetHeight : 0);
    if (ab) ziel.style.scrollMarginTop = ab + 8 + "px";
    ziel.scrollIntoView({ block: "start" });
  });
}

// Kalender (v229, Punkt 79). Alles hier liest nur (wpDaten) - geschrieben
// wird allein im Farben-Sheet. Gezaehlt: offene Aufgaben der Tage Mo-So.
function wpUmschalter() {
  const z = el("div", "chips reiter wp-modus");
  // klebt unter der Kopfzeile (v231); deren echte Hoehe inkl. Notch
  const kopf = document.querySelector("header");
  if (kopf && kopf.offsetHeight) z.style.top = kopf.offsetHeight + "px";
  for (const [m, t] of [["plan", "Plan"], ["woche", "Woche"], ["monat", "Monat"]]) {
    const b = el("button", "chip" + (wpModus === m ? " aktiv" : ""), t);
    b.onclick = () => {
      // Monat startet bei der gerade gezeigten Woche
      if (m === "monat" && wpModus !== "monat") {
        const mo = (wpAnsicht || wpHeuteMontag()).slice(0, 7);
        wpMonat = mo === lokalIso().slice(0, 7) ? null : mo;
      }
      // Monat -> Woche/Plan: eine Woche des gezeigten Monats (Pruefung 18.11.:
      // sonst kam nach dem Monatsblaettern die alte Woche zurueck)
      if (m !== "monat" && wpModus === "monat") {
        const ym = wpMonat || lokalIso().slice(0, 7);
        const mo = wpAnsicht || wpHeuteMontag();
        if (mo.slice(0, 7) !== ym && wpTag(mo, 6).slice(0, 7) !== ym) {
          const neu = ym === lokalIso().slice(0, 7) ? wpHeuteMontag() : wpMontag(ym + "-07", 0);
          wpAnsicht = neu === wpHeuteMontag() ? null : neu;
        }
      }
      wpModus = m;
      renderWochenplan();
    };
    z.append(b);
  }
  return z;
}

// Ein Kalendertag: Datum, FREI/Zahl offener Aufgaben, ein Farbpunkt je Art.
// Antippen oeffnet den Plan seiner Woche.
function wpKalTag(d, text, zahl, farben, frei, fremd) {
  const b = el("button", "wp-kal-tag" + (d === lokalIso().slice(0, 10) ? " heute" : "") +
    (fremd ? " fremd" : ""));
  b.append(el("span", "wp-kal-datum", text));
  const n = zahl ? zahl.ugc + zahl.ark + zahl.sonst : 0;
  if (frei) b.append(el("span", "wp-kal-frei", "FREI"));
  const p = el("span", "wp-punkte");
  for (const [k] of WP_ARTEN) {
    if (!zahl || !zahl[k]) continue;
    const pt = el("span", "wp-punkt");
    pt.style.background = farben[k];
    p.append(pt);
  }
  b.append(p);
  if (n) b.append(el("span", "wp-kal-zahl", String(n)));
  b.setAttribute("aria-label", d.slice(8, 10) + "." + d.slice(5, 7) + ".: " +
    (n ? n + " offen (" + WP_ARTEN.filter(([k]) => zahl[k]).map(([k, t]) => t + " " + zahl[k])
      .join(", ") + ")" : "nichts offen") + (frei ? ", frei" : ""));
  b.onclick = () => {
    const mo = wpMontag(d, 0);
    wpAnsicht = mo === wpHeuteMontag() ? null : mo;
    wpModus = "plan";
    wpSprung = d;
    renderWochenplan();
  };
  return b;
}

function wpLegende(c, farben) {
  const l = el("div", "wp-legende");
  for (const [k, t] of WP_ARTEN) {
    const pt = el("span", "wp-punkt");
    pt.style.background = farben[k];
    l.append(pt, el("span", "", t));
  }
  const z = el("div", "chips");
  const f = el("button", "chip", "🎨 Farben");
  f.onclick = sheetWpFarben;
  z.append(f);
  c.append(l, z);
}

function wpWocheZeichnen(c, montag) {
  const wp = wpDaten(datenstand);
  const farben = wpFarben(wp);
  const offen = wpOffenJeTag(wp, montag, wpTag(montag, 6));
  const w = wp.wochen[montag];
  const g = el("div", "wp-kal wp-kal-woche");
  for (let i = 0; i < 7; i++) {
    const d = wpTag(montag, i);
    g.append(wpKalTag(d, WP_TAGE[i].slice(0, 2) + " " + d.slice(8, 10) + ".",
      offen[d], farben, w && w.tage[i].frei, false));
  }
  c.append(g);
  if (!w) c.append(el("div", "leerzustand", "Diese Woche ist noch nicht angelegt."));
  wpLegende(c, farben);
}

function wpMonatZeichnen(c) {
  const ym = wpMonat || lokalIso().slice(0, 7);
  const kopf = el("div", "wp-kopf");
  const zur = el("button", "chip", "◀");
  zur.setAttribute("aria-label", "Monat davor");
  zur.onclick = () => { wpMonat = wpMonatPlus(ym, -1); renderWochenplan(); };
  const vor = el("button", "chip", "▶");
  vor.setAttribute("aria-label", "Monat danach");
  vor.onclick = () => { wpMonat = wpMonatPlus(ym, 1); renderWochenplan(); };
  kopf.append(zur, el("div", "wp-kw", WP_MONATE[Number(ym.slice(5, 7)) - 1] + " " +
    ym.slice(0, 4)), vor);
  c.append(kopf);
  if (ym !== lokalIso().slice(0, 7)) {
    const hz = el("div", "chips");
    const zu = el("button", "chip", "↺ Dieser Monat");
    zu.onclick = () => { wpMonat = null; renderWochenplan(); };
    hz.append(zu);
    c.append(hz);
  }
  if (!datenstand) {
    c.append(el("div", "leerzustand",
      "Braucht den Datenstand — App einmal mit Internet öffnen."));
    return;
  }
  const wp = wpDaten(datenstand);
  const farben = wpFarben(wp);
  const wochen = wpMonatsWochen(ym);
  const offen = wpOffenJeTag(wp, wochen[0], wpTag(wochen[wochen.length - 1], 6));
  const g = el("div", "wp-kal wp-kal-monat");
  g.append(el("div", "wp-kal-kw", "KW"));
  for (const t of WP_TAGE) g.append(el("div", "wp-kal-wt", t.slice(0, 2)));
  for (const mo of wochen) {
    const w = wp.wochen[mo];
    g.append(el("div", "wp-kal-kw", String(wpKw(mo).kw)));
    for (let i = 0; i < 7; i++) {
      const d = wpTag(mo, i);
      g.append(wpKalTag(d, String(Number(d.slice(8, 10))), offen[d], farben,
        w && w.tage[i].frei, d.slice(0, 7) !== ym));
    }
  }
  c.append(g);
  wpLegende(c, farben);
}

// Zustand-Auswahl als drei Chips; liefert { knoten, wert() }.
function wpZustandWahl(start) {
  let wert = start || "offen";
  const z = el("div", "chips");
  const knoepfe = [["offen", "☐ offen"], ["erledigt", "☑ erledigt"], ["verworfen", "⊘ verworfen"]]
    .map(([w, t]) => {
      const b = el("button", "chip" + (w === wert ? " aktiv" : ""), t);
      b.onclick = () => { wert = w; for (const x of knoepfe) x.classList.toggle("aktiv", x === b); };
      return b;
    });
  z.append(...knoepfe);
  return { knoten: z, wert: () => wert };
}

function sheetWpAufgabe(montag, ort, id) {
  const wp = wpDaten(datenstand);
  let f = id ? wpFinde(wp, montag, id) : null;
  if (id && !f) { banner("Nicht mehr im Wochenplan — Ansicht neu geladen."); render(); return; }
  if (f && f.eltern) { id = f.eltern.id; f = wpFinde(wp, montag, id); }   // Unterpunkt -> seine Aufgabe
  if (id && !f) { render(); return; }
  const a = f ? f.aufgabe : { text: "", zustand: "offen", unter: [] };
  const wrap = el("div");
  const text = el("textarea", "suche");
  text.rows = 2;
  text.value = a.text;
  text.placeholder = "z. B. Pitches verfassen";
  const zustand = wpZustandWahl(a.zustand);
  // Unterpunkte: Zeilen mit Text, Zustand (antippen schaltet weiter) und ✕.
  const unter = (a.unter || []).map((u) => ({ id: u.id, text: u.text, zustand: u.zustand }));
  const ul = el("div");
  const folge = { offen: "erledigt", erledigt: "verworfen", verworfen: "offen" };
  const zeichneUnter = () => {
    ul.innerHTML = "";
    unter.forEach((u, i) => {
      const z = el("div", "wp-zeile");
      const h = el("button", "wp-haken", WP_ZEICHEN[u.zustand]);
      h.onclick = () => { u.zustand = folge[u.zustand]; h.textContent = WP_ZEICHEN[u.zustand]; };
      const t = el("input", "feld");
      t.type = "text";
      t.value = u.text;
      t.placeholder = "Unterpunkt";
      t.oninput = () => { u.text = t.value; };
      const weg = el("button", "wp-haken", "✕");
      weg.setAttribute("aria-label", "Unterpunkt entfernen");
      weg.onclick = () => { unter.splice(i, 1); zeichneUnter(); };
      z.append(h, t, weg);
      ul.append(z);
    });
  };
  zeichneUnter();
  const plusZ = el("div", "chips");
  const plus = el("button", "chip", "＋ Unterpunkt");
  plus.onclick = () => { unter.push({ id: "", text: "", zustand: "offen" }); zeichneUnter(); };
  plusZ.append(plus);
  // Verschieben (Andrea 23.12.): Woche und Tag waehlen statt ziehen.
  const naechste = wpMontag(montag, 1);
  const ziel = { montag, tag: id ? wpTagVon(wp.wochen[montag], id) : -1 };
  const vonTag = ziel.tag;
  const zielTeil = el("div");
  if (id) {
    const woZ = el("div", "chips"), taZ = el("div", "chips wp-zieltage");
    const zeichneZiel = () => {
      woZ.innerHTML = ""; taZ.innerHTML = "";
      for (const [mo, name] of [[montag, "Diese Woche"], [naechste, "Nächste Woche"]]) {
        const b = el("button", "chip" + (ziel.montag === mo ? " aktiv" : ""), name);
        b.disabled = !wp.wochen[mo];
        b.onclick = () => { ziel.montag = mo; zeichneZiel(); };
        woZ.append(b);
      }
      WP_TAGE.forEach((name, i) => {
        const b = el("button", "chip" + (ziel.tag === i ? " aktiv" : ""), name.slice(0, 2));
        b.setAttribute("aria-label", name);
        b.onclick = () => { ziel.tag = i; zeichneZiel(); };
        taZ.append(b);
      });
    };
    zeichneZiel();
    zielTeil.append(el("div", "stand", "Tag"), woZ, taZ);
    if (!wp.wochen[naechste]) zielTeil.append(el("div", "kontext",
      "Nächste Woche ist noch nicht angelegt. Erst anlegen, dann verschieben."));
  }
  const okZ = el("div", "chips");
  const ok = el("button", "chip haupt", "✓ Speichern");
  ok.onclick = () => {
    const t = text.value.trim();
    if (!t) { banner("Bitte einen Text eintragen."); return; }
    const weg = id && (ziel.montag !== montag || ziel.tag !== vonTag);
    if (weg && ziel.tag < 0) { banner("Bitte einen Tag wählen."); return; }
    const kopie = weg && ziel.montag !== montag && wpKopieIn(wp.wochen[ziel.montag], a.text);
    if (kopie && !confirm("Diese Aufgabe liegt in der nächsten Woche schon unter „Liegen geblieben“. " +
        "Die Kopie dort ersetzen?\n\nAbbrechen = nichts verschieben.")) return;
    const neuUnter = unter.map((u) => ({ id: u.id || wpId(), text: String(u.text || "").trim(),
      zustand: u.zustand })).filter((u) => u.text);
    const z = zustand.wert();
    if (id) {
      wpSheetSpeichern((roh) => (weg ? wpVerschiebbar(roh, montag, id, ziel.montag, ziel.tag)
        : Boolean(wpFinde(roh, montag, id))), (w) => {
        const g = wpFinde(w, montag, id).aufgabe;
        // Felder, die eine spaetere Fassung an Unterpunkte haengt, bleiben.
        const alt = new Map(g.unter.map((u) => [u.id, u]));
        g.text = t;
        g.zustand = z;
        g.unter = neuUnter.map((u) => Object.assign(alt.get(u.id) || {}, u));
        if (weg) wpVerschieben(w, montag, id, ziel.montag, ziel.tag);
        if (kopie) {
          const l = wpOrtListe(w.wochen[ziel.montag], { art: "liegen" }) || [];
          const i = l.findIndex((x) => x && x.id === kopie.id);
          if (i >= 0) l.splice(i, 1);
        }
      });
    } else {
      // Hoechstzahl erst beim Speichern aus dem AKTUELLEN Stand (Codex v232,
      // Fund 1: ein Knopf aus einem getauschten Stand kennt die alte).
      let grund = "";
      wpSheetSpeichern((roh) => {
        // Genau der Schreibweg (wochenplan() + anlegen), nur auf einer KOPIE:
        // gleiche Entscheidung, Roh bleibt unberuehrt (Codex v232 R1 5, R2 2+3).
        const k = wpAuffuellen(JSON.parse(JSON.stringify(roh || null)), () => "probe");
        const woche = k.wochen[montag];
        grund = "Diese Woche gibt es nicht mehr — nichts angelegt.";
        if (!woche || typeof woche !== "object" || Array.isArray(woche)) return false;
        const ab = k.abschnitte.find((a) => a.id === ort.art);
        const max = ort.art === "tag" || !ab ? 0 : ab.max;
        const liste = wpOrtListe(woche, ort, true);
        grund = !liste ? "Hier liegt etwas Unbekanntes — nichts angelegt."
          : "Hier ist kein Platz mehr (höchstens " + max + ") — nichts angelegt.";
        return Boolean(liste) && (!max || liste.length < max);
      }, (w) => {
        wpOrtListe(w.wochen[montag], ort, true).push({ id: wpId(), text: t, zustand: z, unter: neuUnter });
      }, () => grund);
    }
  };
  okZ.append(ok);
  if (id) {
    const loe = el("button", "chip", "🗑 Löschen");
    loe.onclick = () => {
      if (!confirm("Aufgabe „" + a.text + "“ mit ihren Unterpunkten löschen?")) return;
      wpSheetSpeichern((roh) => Boolean(wpFinde(roh, montag, id)), (w) => {
        const g = wpFinde(w, montag, id);
        g.liste.splice(g.liste.indexOf(g.aufgabe), 1);
      });
    };
    okZ.append(loe);
  }
  wrap.append(el("div", "stand", "Aufgabe"), text,
    el("div", "stand", "Zustand"), zustand.knoten, zielTeil,
    el("div", "stand", "Unterpunkte"), ul, plusZ, okZ);
  sheetOeffnen(id ? "Aufgabe bearbeiten" : "Neue Aufgabe", wrap);
}

function sheetWpTag(montag, i) {
  const wp = wpDaten(datenstand);
  const w = wp.wochen[montag];
  if (!w) { render(); return; }
  const wrap = el("div");
  const zeile = el("label", "wp-zeile");
  const frei = el("input");
  frei.type = "checkbox";
  frei.checked = w.tage[i].frei;
  zeile.append(frei, el("span", "", " Tag ist FREI"));
  const okZ = el("div", "chips");
  const ok = el("button", "chip haupt", "✓ Speichern");
  ok.onclick = () => wpSheetSpeichern((roh) => Boolean(roh && roh.wochen && roh.wochen[montag]),
    (x) => { x.wochen[montag].tage[i].frei = frei.checked; });
  okZ.append(ok);
  wrap.append(zeile, okZ,
    el("div", "stand", "Aufgaben an einem freien Tag bleiben stehen."));
  sheetOeffnen(WP_TAGE[i] + " " + wpTag(montag, i).slice(8, 10) + "." +
    wpTag(montag, i).slice(5, 7) + ".", wrap);
}

// Text-Abschnitt (Notizen oder eigener, v232) einer Woche bearbeiten.
function sheetWpText(montag, id) {
  const wp = wpDaten(datenstand);
  const w = wp.wochen[montag];
  const ab = wp.abschnitte.find((a) => a.id === id);
  if (!w || !ab) { render(); return; }
  const wrap = el("div");
  const t = el("textarea", "suche");
  t.rows = 10;
  t.value = wpText(w, id);
  t.placeholder = "Text eintragen";
  const okZ = el("div", "chips");
  const ok = el("button", "chip haupt", "✓ Speichern");
  ok.onclick = () => wpSheetSpeichern((roh) => Boolean(roh && roh.wochen && roh.wochen[montag]),
    (x) => {
      const woche = x.wochen[montag];
      if (id === "notizen") { woche.notizen = t.value; return; }
      if (!woche.extra || typeof woche.extra !== "object" || Array.isArray(woche.extra)) woche.extra = {};
      woche.extra[id] = t.value;
    });
  okZ.append(ok);
  wrap.append(t, okZ);
  sheetOeffnen(ab.name + " · " + wpKopf(montag), wrap);
}

// Bearbeiten (v232, Tobias 19.11.): Abschnitte umbenennen, verschieben,
// Hoechstzahl, ausblenden/einblenden, eigene anlegen (Liste oder Text).
// Gilt fuer ALLE Wochen. Dazu die Wege zu Vorlage und Farben.
// Gearbeitet wird an einer Kopie; erst "✓ Speichern" schreibt.
function sheetWpBearbeiten() {
  if (!datenstand) { banner("Kein Datenstand geladen — App einmal mit Internet öffnen."); return; }
  const liste = wpDaten(datenstand).abschnitte;
  const start = JSON.stringify(liste);
  const wrap = el("div");
  const feld = el("div");
  // Verschieben unter den SICHTBAREN: Tausch mit dem naechsten sichtbaren
  // Nachbarn, ausgeblendete bleiben dazwischen liegen.
  const schiebe = (ab, r) => {
    const sicht = liste.filter((a) => !a.aus);
    const j = sicht.indexOf(ab) + r;
    if (j < 0 || j >= sicht.length) return;
    const i1 = liste.indexOf(ab), i2 = liste.indexOf(sicht[j]);
    liste[i1] = sicht[j];
    liste[i2] = ab;
    zeichne();
  };
  const zeichne = () => {
    feld.innerHTML = "";
    const sicht = liste.filter((a) => !a.aus);
    sicht.forEach((ab, i) => {
      const z = el("div", "wp-zeile wp-ab-zeile");
      if (ab.art === "tage") z.append(el("span", "wp-ab-name", ab.name));
      else {
        const n = el("input", "feld wp-ab-name");
        n.type = "text";
        n.value = ab.name;
        n.placeholder = ab.art === "text" ? "Name (Textfeld)" : "Name (Liste)";
        n.setAttribute("aria-label", "Name des Abschnitts");
        n.oninput = () => { ab.name = n.value; };
        z.append(n);
      }
      if (ab.art === "liste") {
        const hz = el("input", "feld wp-ab-max");
        hz.type = "number";
        hz.min = "1";
        hz.inputMode = "numeric";
        hz.value = ab.max ? String(ab.max) : "";
        hz.placeholder = "∞";
        hz.setAttribute("aria-label", "Höchstzahl Aufgaben, leer = unbegrenzt");
        hz.oninput = () => { ab.max = Math.max(0, Math.floor(Number(hz.value)) || 0); };
        z.append(hz);
      }
      const hoch = el("button", "wp-haken", "▲");
      hoch.setAttribute("aria-label", "nach oben");
      hoch.disabled = i === 0;
      hoch.onclick = () => schiebe(ab, -1);
      const runter = el("button", "wp-haken", "▼");
      runter.setAttribute("aria-label", "nach unten");
      runter.disabled = i === sicht.length - 1;
      runter.onclick = () => schiebe(ab, 1);
      z.append(hoch, runter);
      if (ab.art !== "tage") {
        const weg = el("button", "wp-haken", "✕");
        weg.setAttribute("aria-label", "ausblenden");
        weg.onclick = () => { ab.aus = true; zeichne(); };
        z.append(weg);
      }
      feld.append(z);
    });
    const versteckt = liste.filter((a) => a.aus);
    if (versteckt.length) {
      feld.append(el("div", "abschnitt", "Ausgeblendet"));
      for (const ab of versteckt) {
        const z = el("div", "wp-zeile wp-ab-zeile");
        const ein = el("button", "chip", "↺ einblenden");
        ein.onclick = () => { ab.aus = false; zeichne(); };
        z.append(el("span", "wp-ab-name", ab.name || "(ohne Namen)"), ein);
        feld.append(z);
      }
    }
  };
  zeichne();
  const neuZ = el("div", "chips");
  for (const [art, t] of [["liste", "＋ Liste"], ["text", "＋ Textfeld"]]) {
    const b = el("button", "chip", t);
    b.onclick = () => {
      liste.push({ id: "x" + wpId(), name: "", art: art, max: 0, aus: false });
      zeichne();
      const felder = feld.querySelectorAll("input.wp-ab-name");
      if (felder.length) felder[felder.length - 1].focus();
    };
    neuZ.append(b);
  }
  const okZ = el("div", "chips");
  const ok = el("button", "chip haupt", "✓ Speichern");
  ok.onclick = () => {
    if (liste.some((a) => a.art !== "tage" && !String(a.name || "").trim())) {
      banner("Bitte jedem Abschnitt einen Namen geben.");
      return;
    }
    wpSheetSpeichern(() => true, (x) => {
      // Felder, die eine spaetere Fassung an Abschnitte haengt, bleiben.
      const alt = new Map(x.abschnitte.map((a) => [a.id, a]));
      x.abschnitte = wpAbschnitte(liste.map((a) => Object.assign(alt.get(a.id) || {}, a)));
    });
  };
  okZ.append(ok);
  // Vorlage/Farben ersetzen dieses Sheet (sheetEbene, wie "＋ Kunde"):
  // eine Zurueck-Stufe, nicht zwei. Ungespeicherte Aenderungen hier gehen dabei verloren.
  const weiterZ = el("div", "chips");
  for (const [t, fn] of [["✎ Vorlage", sheetWpVorlage], ["🎨 Farben", sheetWpFarben]]) {
    const b = el("button", "chip", t);
    b.onclick = () => {
      // Codex v232, Fund 3: Entwurf nicht still verwerfen
      if (JSON.stringify(liste) !== start &&
          !confirm("Änderungen an den Abschnitten sind nicht gespeichert und gehen verloren. Trotzdem weiter?")) return;
      sheetEbene = fn;
      history.back();
    };
    weiterZ.append(b);
  }
  wrap.append(el("div", "stand", "Abschnitte — gelten für alle Wochen"), feld, neuZ, okZ,
    el("div", "abschnitt", "Außerdem"), weiterZ,
    erklaerung("Abschnitte", "Name antippen zum Umbenennen, ▲▼ zum Verschieben, " +
      "Zahl = höchstens so viele Aufgaben über „＋ Aufgabe“ (leer = unbegrenzt; " +
      "vorhandene und übernommene bleiben immer stehen). ✕ blendet aus — " +
      "die Einträge bleiben gespeichert und kommen mit „↺ einblenden“ zurück. " +
      "Ist „Liegen geblieben“ ausgeblendet, bietet „Woche anlegen“ nichts zur " +
      "Übernahme an."));
  sheetOeffnen("Bearbeiten", erklaerungenAnsEnde(wrap));
}

// Vorlage fuer Wiederkehrendes (Tobias 17.11.: aendert sich, wenn das
// UGC-Training auslaeuft). Gilt nur fuer NEUE Wochen - angelegte bleiben.
function sheetWpVorlage() {
  if (!datenstand) { banner("Kein Datenstand geladen — App einmal mit Internet öffnen."); return; }
  const v = wpDaten(datenstand).vorlage;
  const wrap = el("div");
  const felder = [];
  for (let i = 0; i < 7; i++) {
    const zeile = el("label", "wp-zeile");
    const frei = el("input");
    frei.type = "checkbox";
    frei.checked = v.tage[i].frei;
    zeile.append(el("span", "wp-vtag", WP_TAGE[i]), frei, el("span", "", " FREI"));
    const t = el("textarea", "suche");
    t.rows = Math.max(2, v.tage[i].aufgaben.length + 1);
    t.value = v.tage[i].aufgaben.join("\n");
    t.placeholder = "Eine Aufgabe je Zeile";
    felder.push({ frei: frei, text: t });
    wrap.append(zeile, t);
  }
  const stdZ = el("div", "chips");
  const std = el("button", "chip", "↺ Startvorlage");
  std.onclick = () => {
    WP_VORLAGE_STD.tage.forEach((tg, i) => {
      felder[i].frei.checked = tg.frei;
      felder[i].text.value = tg.aufgaben.join("\n");
    });
  };
  stdZ.append(std);
  const okZ = el("div", "chips");
  const ok = el("button", "chip haupt", "✓ Speichern");
  ok.onclick = () => {
    const tage = felder.map((f) => ({ frei: f.frei.checked,
      aufgaben: f.text.value.split("\n").map((x) => x.trim()).filter(Boolean) }));
    wpSheetSpeichern(() => true, (x) => { x.vorlage = { tage: tage }; });
  };
  okZ.append(ok);
  wrap.append(stdZ, okZ, erklaerung("Vorlage", "Eine Aufgabe je Zeile. Die Vorlage " +
    "gilt nur für Wochen, die neu angelegt werden — schon angelegte Wochen bleiben, " +
    "wie sie sind."));
  sheetOeffnen("Vorlage", erklaerungenAnsEnde(wrap));
}

// Farben der Kalenderpunkte (v229). Liegen in wochenplan.farben, gelten
// damit auf allen Geraeten und laufen durch Backup + Abgleich mit.
function sheetWpFarben() {
  if (!datenstand) { banner("Kein Datenstand geladen — App einmal mit Internet öffnen."); return; }
  const f = wpFarben(wpDaten(datenstand));
  const wrap = el("div");
  const felder = {};
  for (const [k, t] of WP_ARTEN) {
    const zeile = el("label", "wp-zeile");
    const i = el("input", "wp-farbwahl");
    i.type = "color";
    i.value = f[k];
    felder[k] = i;
    zeile.append(i, el("span", "", t));
    wrap.append(zeile);
  }
  const stdZ = el("div", "chips");
  const std = el("button", "chip", "↺ Standard");
  std.onclick = () => { for (const [k] of WP_ARTEN) felder[k].value = WP_FARBEN_STD[k]; };
  stdZ.append(std);
  const okZ = el("div", "chips");
  const ok = el("button", "chip haupt", "✓ Speichern");
  ok.onclick = () => {
    const neu = {};
    for (const [k] of WP_ARTEN) neu[k] = String(felder[k].value).toLowerCase();
    wpSheetSpeichern(() => true, (x) => { x.farben = wpFarben({ farben: neu }); });
  };
  okZ.append(ok);
  wrap.append(stdZ, okZ, erklaerung("Farben", "Die Farbe richtet sich nach dem Anfang " +
    "der Aufgabe: „UGC …“, „ARK …“, alles andere ist Sonstiges. Markiert werden nur " +
    "offene Aufgaben an den Tagen Mo–So."));
  sheetOeffnen("Farben", erklaerungenAnsEnde(wrap));
}

// Woche anlegen: Vorlage + offene Punkte der Vorwoche (vorangehakt).
function sheetWpAnlegen(montag) {
  if (!datenstand) { banner("Kein Datenstand geladen — App einmal mit Internet öffnen."); return; }
  const wp = wpDaten(datenstand);
  if (wp.wochen[montag]) { render(); return; }
  const vorMontag = wpMontag(montag, -1);
  // Was die Vorlage ohnehin wieder bringt, und Doppelte, gar nicht erst
  // anbieten - wpNeueWoche liesse es sonst still fallen (Handytest-Vorlauf).
  // Liegen geblieben ausgeblendet (v232): nichts anbieten - es laege
  // sonst unsichtbar in der neuen Woche.
  const liegenAn = (x) => !x.abschnitte.some((a) => a.id === "liegen" && a.aus);
  const offene = liegenAn(wp) ? wpUebernehmbar(wp.vorlage, wpOffene(wp.wochen[vorMontag])) : [];
  // Auswahl ueber die POSITION, nicht die ID: Altdaten ohne ID haetten
  // sonst alle denselben Schluessel (Code-Pruefung 18.11.).
  const gewaehlt = new Set(offene.map((_, i) => i));
  const wrap = el("div");
  wrap.append(el("div", "stand", wpKopf(montag) + " — aus der Vorlage."));
  if (offene.length) {
    wrap.append(el("div", "abschnitt", "Liegen geblieben von letzter Woche"));
    offene.forEach((a, i) => {
      const z = el("label", "wp-zeile");
      const h = el("input");
      h.type = "checkbox";
      h.checked = true;
      h.onchange = () => { if (h.checked) gewaehlt.add(i); else gewaehlt.delete(i); };
      z.append(h, el("span", "", " " + a.text +
        (a.unter.length ? " (" + a.unter.map((u) => u.text).join(", ") + ")" : "")));
      wrap.append(z);
    });
  } else {
    wrap.append(el("div", "stand", !liegenAn(wp) ? "„Liegen geblieben“ ist ausgeblendet — " +
      "nichts wird übernommen." : wp.wochen[vorMontag]
      ? "Aus der Vorwoche ist nichts offen." : "Die Vorwoche ist nicht angelegt."));
  }
  const okZ = el("div", "chips");
  const ok = el("button", "chip haupt", "✓ Woche anlegen");
  ok.onclick = () => wpSheetSpeichern(
    (roh) => !(roh && roh.wochen && typeof roh.wochen === "object" && roh.wochen[montag]),
    (x) => {
      // frisch aus dem lebenden Stand, nur die angehakten; das Sheet
      // sperrt den Standtausch, die Liste ist also dieselbe wie beim Oeffnen
      const mit = !liegenAn(x) ? [] : wpUebernehmbar(x.vorlage, wpOffene(x.wochen[vorMontag]))
        .filter((_, i) => gewaehlt.has(i));
      x.wochen[montag] = Object.assign({ angelegt: stempelJetzt() }, wpNeueWoche(x.vorlage, mit));
    }, "Diese Woche ist schon angelegt — nichts geändert.");
  okZ.append(ok);
  wrap.append(okZ);
  sheetOeffnen("Woche anlegen", wrap);
}

// ---------------------------------------------------------------- Ansichten

// "Heute" (Tobias 23.12., Demo 2): was heute dran ist, steht auf der Startseite
// unter den Kennzahlen. Liest nur.
const HEUTE_MAX = 8;
function heuteAnhaengen(c) {
  if (!datenstand) return;
  const alle = pitchlisteAktuell().map((p) => ({ ...p, ...ampel(p.datum_naechste_aktion, heuteNull()) }))
    .filter((p) => p.tage !== null).sort((a, b) => a.tage - b.tage || nameVgl(a.name, b.name));
  const faellig = alle.filter((p) => p.tage <= 0);
  c.append(el("div", "abschnitt", `Heute · ${faellig.length} fällig`));
  if (faellig.length) {
    const karten = el("div", "karten");
    for (const p of faellig.slice(0, HEUTE_MAX)) karten.append(heuteKarte(p));
    c.append(karten);
  } else {
    c.append(el("div", "leerzustand kompakt", "Heute ist nichts fällig." + (alle.length
      ? ` Als Nächstes: ${alle[0].name} am ${deDatum(alle[0].datum_naechste_aktion)}.` : "")));
  }
  if (faellig.length > HEUTE_MAX) {
    const z = el("div", "chips");
    const b = el("button", "chip", `Alle ${faellig.length} in der Pitchliste`);
    b.onclick = () => { location.hash = "#/pitchliste"; };
    z.append(b);
    c.append(z);
  }

  const montag = wpHeuteMontag();
  const wp = wpDaten(datenstand), w = wp.wochen[montag];
  c.append(el("div", "abschnitt", `Wochenplan · KW ${wpKw(montag).kw}` + (w ? ` · ${wpOffenZahl(w, wp.abschnitte)} offen` : "")));
  if (!w) {
    const z = el("div", "chips");
    const an = el("button", "chip", "＋ Woche anlegen");
    an.onclick = () => sheetWpAnlegen(montag);
    z.append(an);
    c.append(el("div", "leerzustand kompakt", "Diese Woche ist noch nicht angelegt."), z);
    return;
  }
  const an = (id) => wp.abschnitte.some((a) => !a.aus && (a.id === id || a.art === id));
  const tag = (new Date().getDay() + 6) % 7;
  const plan = el("div", "karten wp-liste");
  if (an("tage")) plan.append(wpBlock("Heute · " + WP_TAGE[tag], montag, w.tage[tag].aufgaben, { art: "tag", tag },
    w.tage[tag].frei ? el("span", "pill wp-frei", "FREI") : null, 0));
  const liegen = wpOrtListe(w, { art: "liegen" }) || [];
  const ab = wp.abschnitte.find((a) => a.id === "liegen");
  if (an("liegen") && liegen.some((a) => !a.zustand || a.zustand === "offen")) {
    plan.append(wpBlock(ab.name, montag, liegen, { art: "liegen" }, null, ab.max));
  }
  c.append(plan);
}
// Follow-ups lassen sich direkt abhaken. Pitch (Herkunft) und eigener Schritt (was
// folgt?) brauchen Angaben, dafuer oeffnet die Karte das Blatt der Marke.
function heuteKarte(p) {
  const karte = pitchKarte(p);
  const m = markeZuName(p.name);
  const s = m && naechsterSchritt(p.naechste_aktion, fuSeitPitch(m));
  if (!s || s.typ !== "FollowUp" || kadenzStill(m)) return karte;
  const standard = (m.intervalle || {})[s.key] || KADENZ_STD[s.key];
  const z = el("div", "chips");
  const ok = el("button", "chip haupt", `✓ ${s.aktion} erledigt`);
  ok.onclick = (e) => {
    e.stopPropagation();
    const jetzt = markeZuName(p.name);   // frisch: der Stand kann getauscht worden sein
    if (!jetzt || !jetzt.pitchliste || jetzt.pitchliste.naechste_aktion !== p.naechste_aktion ||
        jetzt.pitchliste.datum_naechste_aktion !== p.datum_naechste_aktion || fuSeitPitch(jetzt) !== fuSeitPitch(m)) {
      banner("Der Eintrag hat sich geändert — Ansicht neu geladen.");
      render();
      return;
    }
    if (!confirm(`${p.name}: ${s.aktion} als erledigt eintragen?\n` +
        `Nächster Schritt: ${s.naechste} am ${deDatum(isoInTagen(standard))}`)) return;
    erledigen(jetzt, s, standard, standard);
    listeVeraltet = false;
    render();
  };
  z.append(ok);
  karte.append(z);
  return karte;
}
// Leiste unten: fuenf Plaetze, die Andrea in den Einstellungen selbst belegt
// (einst.leiste, nur Geraet). LEISTE sind alle waehlbaren Bereiche von UGC; bei
// Autorin ist die Leiste weg, die beiden Bereiche sind getrennt.
const LEISTE = [
  { id: "start", ziel: "#/ugc", bild: "⌂", text: "UGC" },
  { id: "pitch", ziel: "#/pitchliste", bild: "✉\uFE0E", text: "Pitchen" },
  { id: "auftrag", ziel: "#/kundenauftraege", bild: "✓", text: "Aufträge" },
  { id: "plan", ziel: "#/wochenplan", bild: "▦", text: "Plan" },
  { id: "preise", ziel: "#/preise", bild: "€", text: "Preise" },
  { id: "rating", ziel: "#/brandrating", bild: "★", text: "Rating" },
  { id: "scanner", ziel: "#/scanner", bild: "⌕", text: "Scanner" },
  { id: "rechte", ziel: "#/nutzungsrechte", bild: "§", text: "Rechte" },
  { id: "pflege", ziel: "#/kundenpflege", bild: "♥\uFE0E", text: "Pflege" },
  { id: "cloud", ziel: "", bild: "☁\uFE0E", text: "OneDrive" },
];
// Was die Kacheln frueher rot gemeldet haben: [Zeichen, Vorlesetext] oder null.
function leisteHinweis(id) {
  if (id === "cloud") return odKonto() ? null : ["!", "nicht verbunden"];
  if (!datenstand) return null;
  if (id === "pitch") {
    const n = pitchlisteAktuell().filter((p) => {
      const t = ampel(p.datum_naechste_aktion, heuteNull()).tage;
      return t !== null && t <= 0;
    }).length;
    return n ? [String(n), n + " fällig"] : null;
  }
  const rot = id === "auftrag" ? kartenRot(kundenauftraegeAktuell())
    : id === "pflege" ? kartenRot(kundenpflegeAktuell())
    : id === "rechte" && alleNutzungsrechte().some((x) => x.zustand === "laeuft-ab");
  return rot ? ["!", id === "rechte" ? "läuft bald ab" : "Termin steht an"] : null;
}
function leisteZeichnen() {
  const leiste = document.getElementById("leiste");
  if (!leiste) return;
  const h = location.hash;
  const da = LEISTE.find((x) => x.ziel && x.ziel === h) ||
    (h.startsWith("#/ugc/") ? LEISTE[0] : null);
  document.body.classList.toggle("ohne-leiste", h.startsWith("#/buecher"));
  leiste.replaceChildren(...leisteSlots(einst.leiste, LEISTE.map((x) => x.id)).map((id) => {
    const x = LEISTE.find((y) => y.id === id);
    const k = el("button", x ? "" : "frei");
    const bild = el("i", null, x ? x.bild : "＋");
    bild.setAttribute("aria-hidden", "true");
    k.append(bild, el("span", null, x ? x.text : "Menü"));
    if (!x) {
      k.setAttribute("aria-label", "Freier Platz, Menü auswählen");
      k.onclick = () => sheetEinstellungen("Menü");
      return k;
    }
    k.dataset.kachel = id;
    const hinweis = leisteHinweis(id);
    if (hinweis) {
      k.append(el("b", null, hinweis[0]));
      k.setAttribute("aria-label", x.text + ", " + hinweis[1]);
    }
    if (x === da) k.setAttribute("aria-current", "page");
    k.onclick = () => leisteTippen(x);
    return k;
  }));
}
function leisteTippen(x) {
  if (x.id === "cloud") { oneDriveTippen(); return; }
  if (x.id === "plan") { wpAnsicht = null; wpModus = "plan"; }
  scrollTo(0, 0);
  if (location.hash === x.ziel) render(); else location.hash = x.ziel;
}
function odKonto() {
  return typeof OD !== "undefined" && OD.bereit() ? OD.konto() : null;
}
function oneDriveTippen() {
  if (typeof OD === "undefined") return;
  if (odKonto()) { sheetOneDrive(); return; }
  if (OD.fehler()) banner("OneDrive nicht verbunden: " + OD.fehler());
  OD.anmelden();
}

// Cockpit = erste Seite: UGC und Autorin sind zwei getrennte Bereiche, dahinter der
// Rest (Tobias 23.12.). Braucht keinen Snapshot, sonst kommt man auf einem frischen
// Geraet nie an die OneDrive-Anmeldung (Henne-Ei).
function renderCockpit() {
  kopfzeile("Cockpit", false);
  const c = document.getElementById("inhalt");
  c.innerHTML = "";
  startWarnungen(c);
  const liste = el("div", "karten");
  const karte = (titel, text, tun, leer) => {
    const k = el("div", "karte menue-karte" + (leer ? " leer" : ""));
    k.append(el("div", "titel", titel), el("div", "kontext", text));
    k.onclick = tun;
    liste.append(k);
  };
  const konto = odKonto();
  const ohneDatei = "Angemeldet, aber keine snapshot.json im Datenbank-Ordner";
  karte("UGC", snap ? `KPI-Dashboard · ${snap.zeitraeume[0].marken.length} Marken`
    : konto ? ohneDatei : "Keine Daten — erst bei OneDrive anmelden", () => { location.hash = "#/ugc"; }, !snap);
  karte("Autorin", "Buchprojekte · Marketing · Buchblogger", () => { location.hash = "#/buecher"; });
  karte("OneDrive", konto ? `Verbunden als ${konto.name || konto.username}`
    : typeof OD !== "undefined" && OD.fehler() ? "Fehler: " + OD.fehler()
    : "Nicht verbunden — antippen zum Anmelden", oneDriveTippen, !konto);
  const montag = wpHeuteMontag();
  const wp = datenstand ? wpDaten(datenstand) : null, w = wp && wp.wochen[montag];
  karte("Wochenplan", `KW ${wpKw(montag).kw} · ` + (!wp ? "braucht den Datenstand"
    : w ? wpOffenZahl(w, wp.abschnitte) + " offen" : "noch nicht angelegt"),
    () => leisteTippen(LEISTE.find((x) => x.id === "plan")), !wp);
  c.append(liste);
}

function startWarnungen(c) {
  // Auch hier, nicht nur im Dashboard: wer die App oeffnet und veraltete
  // Zahlen sieht, soll den Grund auf dem ersten Bildschirm finden.
  const warnung = pfadWarnung();
  if (warnung) c.append(warnung);
  const altx = altXWarnung();   // v234 (N1): oben in der Achtung-Liste
  if (altx) c.append(altx);
  const wolke = wolkenWarnung();
  if (wolke) c.append(wolke);
  const wahl = standWahlWarnung();
  if (wahl) c.append(wahl);
  const ordner = ordnerWarnung();   // v181, Backlog 42
  if (ordner) c.append(ordner);
  const bef = bestandWarnung();
  if (bef) c.append(bef);
  const auftr = auftragWarnung();   // v188
  if (auftr) c.append(auftr);
  const ohneStatus = statusWarnung();   // v233
  if (ohneStatus) c.append(ohneStatus);
}

// Die Kacheln wie im Original (Wunsch Andrea 23.12.), jetzt unter dem Wochenplan.
function kachelnAnhaengen(c) {
  // Zugang zum Scanner (v209): Firmen finden, bevor sie Marken sind. Steht
  // VOR dem Brand Rating, wie im Ablauf. IMMER sichtbar - sonst kaeme Andrea
  // beim ersten Mal gar nicht hinein. Badge = offene Kandidaten.
  if (datenstand) {
    const offen = scanListe("offen").length;
    const zugang = el("div", "karte block zugang");
    const kopf = el("div", "kopf");
    kopf.append(el("span", "pill", "Suche"), el("span", "badge", String(offen)));
    zugang.append(kopf, el("div", "titel", "Scanner"),
      el("div", "kontext", offen ? `${offen} Firmen offen` : "Neue Firmen zum Pitchen finden"));
    zugang.onclick = () => { location.hash = "#/scanner"; };
    c.append(zugang);
  }

  // Zugang zum Brand Rating (v32): Andreas Vorrat an bewerteten Marken.
  // Badge = Marken ohne Brand-Book (das ist dort die offene Arbeit).
  // Steht VOR der Pitchliste (Tobias 31.08.) - so wie im Ablauf:
  // erst Brand Rating, dann Pitchliste.
  const brMarken = datenstand
    ? (datenstand.marken || []).filter((m) => m.brandrating) : [];
  if (brMarken.length) {
    const ohneBook = brMarken.filter((m) => !m.brandrating.brandbook).length;
    const zugang = el("div", "karte block zugang");
    const kopf = el("div", "kopf");
    kopf.append(el("span", "pill", "Bewertung"),
                el("span", "badge", String(ohneBook)));
    zugang.append(kopf, el("div", "titel", "Brand Rating"),
      el("div", "kontext",
        `${brMarken.length} Marken · ${ohneBook} ohne Brand-Book`));
    zugang.onclick = () => { location.hash = "#/brandrating"; };
    c.append(zugang);
  }

  // Zugang zur Pitchliste, Faellig-Zaehler aus derselben ampel()-Bedingung
  // wie die Listen-Ansicht (Briefing 4.9: ein Zaehler, eine Bedingung)
  const aktuell = pitchlisteAktuell(); // gleiche Liste wie die Ansicht (ohne D-Brands)
  if (aktuell.length) {
    const heute = heuteNull();
    const faellig = aktuell.filter(
      (p) => ampel(p.datum_naechste_aktion, heute).klasse === "rot").length;
    // Rote Kante, sobald eine Karte der Liste rot ist (v202, Tobias 04.10.:
    // wie bei den Nutzungsrechten). Gleiche Regel wie die Karten selbst.
    const zugang = el("div", "karte block zugang" + (faellig ? " ampel-rot" : ""));
    const kopf = el("div", "kopf");
    kopf.append(el("span", "pill", "Wiedervorlage"),
                el("span", "badge" + (faellig ? " voll" : ""), String(faellig)));
    zugang.append(kopf, el("div", "titel", "Pitchliste — Nächste Aktionen"),
      el("div", "kontext",
        `${aktuell.length} Marken · ${faellig} fällig/überfällig`));
    zugang.onclick = () => { location.hash = "#/pitchliste"; };
    c.append(zugang);
  }

  // Preiskalkulation (Andrea 23.12.): zwischen Pitchliste und Kundenauftraegen
  const preisK = el("div", "karte block zugang");
  const preisKopf = el("div", "kopf");
  preisKopf.append(el("span", "pill", "Angebot"));
  preisK.append(preisKopf, el("div", "titel", "Preiskalkulation"),
    el("div", "kontext", preiseEcht() ? "Preis berechnen, Angebot als PDF"
      : "Platzhalter-Preise, bitte anpassen"));
  preisK.onclick = () => { location.hash = "#/preise"; };
  c.append(preisK);

  // Kundenauftraege (v132): aus dem Platzhalter von v86 ist ein echter
  // Zugang geworden. Die Datenquelle ist NICHT das alte Excel-Blatt
  // (Liste2346), sondern m.kundenauftrag im Datenstand - gesetzt beim
  // Verschieben aus der Pitchliste.
  //
  // Kennenlerngespraeche und Kooperationen bleiben vorerst leer (keine
  // Quelle, keine 0 - eine 0 waere eine Behauptung). Abschlussquote und
  // Oe Auftragswert kommen seit C7 (v213) aus dem Umsatz der Auftraege.
  const kListe = kundenauftraegeAktuell();
  const kunden = el("div", "karte block zugang" + (kartenRot(kListe) ? " ampel-rot" : ""));
  const kAnzahl = kListe.length;
  const kArchiv = archivAktuell().length;   // v197: je Auftrag, 0 bei "Archiv aus"
  const kKopf = el("div", "kopf");
  kKopf.append(el("span", "pill", "Aufträge"),
               el("span", "badge" + (kAnzahl ? " voll" : ""), String(kAnzahl)));
  kunden.append(kKopf, el("div", "titel", "Kundenaufträge"),
    el("div", "kontext", kAnzahl || kArchiv
      ? `${kAnzahl} aktiv` + (kArchiv ? ` · ${kArchiv} Archiv` : "")
      : "Noch keine"));
  kunden.onclick = () => { location.hash = "#/kundenauftraege"; };
  c.append(kunden);

  // Nutzungsrechte (v200; v125-v199 Platzhalter): steht bewusst UNTER den
  // Kundenauftraegen - die Rechte entstehen im Auftrag. Zahl = nicht
  // abgelaufene Rechte. Laeuft eins bald ab, wird die Kachel rot
  // (Ampel-Streifen wie in der Pitchliste) - keine Popups (Entscheidung F).
  const nrAlle = alleNutzungsrechte();
  const nrOffen = nrAlle.filter((x) => x.zustand !== "abgelaufen").length;
  const nrBald = nrAlle.filter((x) => x.zustand === "laeuft-ab").length;
  const rechte = el("div", "karte block zugang" + (nrBald ? " ampel-rot" : ""));
  const rKopf = el("div", "kopf");
  rKopf.append(el("span", "pill", "Rechte"),
               el("span", "badge" + (nrOffen ? " voll" : ""), String(nrOffen)));
  rechte.append(rKopf, el("div", "titel", "Nutzungsrechte"),
    el("div", "kontext", nrAlle.length
      ? `${nrOffen} aktiv` + (nrBald ? ` · ${nrBald} läuft${nrBald === 1 ? "" : "en"} bald ab` : "") +
        (nrAlle.length > nrOffen ? ` · ${nrAlle.length - nrOffen} abgelaufen` : "")
      : "Noch keine"));
  rechte.onclick = () => { location.hash = "#/nutzungsrechte"; };
  c.append(rechte);

  // Kundenpflege (v194, R3; bis v193 Platzhalter, bis v189 "Dauerkunden"):
  // dritter Ausgang eines Kundenauftrags - dauerhafte Geschaeftsbeziehung.
  const pListe = kundenpflegeAktuell();
  const pAnzahl = pListe.length;
  const bestand = el("div", "karte block zugang" + (kartenRot(pListe) ? " ampel-rot" : ""));
  const bKopf = el("div", "kopf");
  bKopf.append(el("span", "pill", "Pflege"),
               el("span", "badge" + (pAnzahl ? " voll" : ""), String(pAnzahl)));
  bestand.append(bKopf, el("div", "titel", "Kundenpflege"),
    el("div", "kontext", pAnzahl
      ? `${pAnzahl} Kunde${pAnzahl === 1 ? "" : "n"} in der Pflege`
      : "Noch keine"));
  bestand.onclick = () => { location.hash = "#/kundenpflege"; };
  c.append(bestand);
}

// Einstellungen, Reiter "Menü": fuenf Plaetze, dahin zieht Andrea ihre Bereiche.
// Antippen geht auch (naechster freier Platz bzw. herausnehmen).
function menueEinstellung() {
  const box = el("div", "menue-wahl");
  const zeichnen = () => {
    const slots = leisteSlots(einst.leiste, LEISTE.map((x) => x.id));
    const knopf = (x, da) => {
      const k = el("button", da ? "belegt" : "");
      k.dataset.menue = x.id;
      const bild = el("i", null, x.bild);
      bild.setAttribute("aria-hidden", "true");
      k.append(bild, el("span", null, x.text));
      return k;
    };
    const oben = el("div", "menue-slots");
    slots.forEach((id, i) => {
      const platz = el("div", "menue-platz");
      if (id) {
        const k = knopf(LEISTE.find((x) => x.id === id));
        k.setAttribute("aria-label", `Platz ${i + 1}: ${k.textContent}, antippen zum Herausnehmen`);
        platz.append(k);
      } else platz.append(el("span", "stand", String(i + 1)));
      oben.append(platz);
    });
    const unten = el("div", "menue-liste");
    for (const x of LEISTE) unten.append(knopf(x, slots.includes(x.id)));
    box.replaceChildren(el("div", "stand", "Deine Leiste"), oben, el("div", "stand", "Alle Menüs"), unten);
  };
  const legen = (id, ziel) => {
    const slots = leisteSlots(einst.leiste, LEISTE.map((x) => x.id));
    if (!einstSpeichern({ leiste: leisteLegen(slots, id, ziel) })) {
      banner("Die Leiste konnte auf diesem Gerät nicht gespeichert werden.");
    }
    zeichnen();
    leisteZeichnen();
  };
  let g = null, gezogen = false;
  const los = () => { g = null; zeichnen(); };
  const platzUnter = (e) => [...box.querySelectorAll(".menue-platz")].findIndex((p) => {
    const r = p.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top - 12 && e.clientY <= r.bottom + 12;
  });
  box.addEventListener("pointerdown", (e) => {
    if (g) { los(); return; }                       // zweiter Finger: abbrechen
    const k = e.target.closest("[data-menue]");
    gezogen = false;
    if (!k || e.button) return;
    g = { k, x: e.clientX, y: e.clientY, ausSlot: Boolean(k.closest(".menue-platz")) };
    if (k.setPointerCapture) k.setPointerCapture(e.pointerId);
  });
  box.addEventListener("pointermove", (e) => {
    if (!g) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!gezogen && Math.abs(dx) + Math.abs(dy) < 10) return;
    gezogen = true;
    g.k.classList.add("zieht");
    g.k.style.transform = `translate(${dx}px, ${dy}px)`;
    const ziel = platzUnter(e);
    box.querySelectorAll(".menue-platz").forEach((p, i) => p.classList.toggle("ziel", i === ziel));
  });
  box.addEventListener("pointerup", (e) => {
    if (!g) return;
    const { k, ausSlot } = g, ziel = platzUnter(e);
    g = null;
    if (!gezogen) return;                           // Tipp: macht der Klick darunter
    if (ziel >= 0 || ausSlot) legen(k.dataset.menue, ziel); else zeichnen();
  });
  box.addEventListener("pointercancel", los);
  box.addEventListener("contextmenu", (e) => e.preventDefault());
  box.addEventListener("click", (e) => {
    const k = e.target.closest("[data-menue]");
    if (!k || (gezogen && e.detail)) return;        // detail 0 = Tastatur
    const slots = leisteSlots(einst.leiste, LEISTE.map((x) => x.id));
    if (slots.includes(k.dataset.menue)) { legen(k.dataset.menue, -1); return; }
    const frei = slots.indexOf(null);
    if (frei < 0) banner("Alle fünf Plätze sind belegt. Nimm zuerst ein Menü heraus.");
    else legen(k.dataset.menue, frei);
  });
  zeichnen();
  return abschnitt("Menüleiste", el("div", "stand", "Zieh ein Menü auf einen der fünf Plätze. Antippen geht auch. " +
    "Zum Entfernen wieder herausziehen oder antippen."), box,
    erklaerung("Menüleiste", "Gilt nur für dieses Gerät. Alle Bereiche erreichst du auch über die Kacheln in „UGC“."));
}

// Beweis-Sheet fuer den OneDrive-Zugang: listet die oberste Ordner-Ebene.
// Mehr braucht Phase 3a nicht - der echte Datei-Zugriff kommt danach.
async function sheetOneDrive() {
  const konto = OD.konto();
  // Konto inzwischen weg (abgemeldet, Karte noch nicht neu gezeichnet):
  // anmelden statt "konto.name" auf null (Großtest Serie D, G2).
  if (!konto) { OD.anmelden(); return; }
  const wrap = el("div");
  wrap.append(el("div", "kontext",
    `Verbunden als ${konto.name || konto.username}`));
  wrap.append(el("div", "abschnitt", "Oberste Ordner-Ebene"));
  const status = el("div", "leerzustand kompakt", "Lade OneDrive …");
  wrap.append(status);
  const ab = el("button", "chip", "Abmelden");
  ab.onclick = () => OD.abmelden();
  wrap.append(ab);
  sheetOeffnen("OneDrive", wrap);
  try {
    const d = await OD.graph("/me/drive/root/children");
    const tab = el("div", "tabelle");
    for (const eintrag of d.value) {
      const zeile = el("div", "zeile");
      zeile.append(el("span", null, eintrag.name),
        el("span", "leise", eintrag.folder
          ? `${eintrag.folder.childCount} Elemente` : "Datei"));
      tab.append(zeile);
    }
    status.replaceWith(tab);
  } catch (fehler) {
    status.textContent = "Zugriff fehlgeschlagen: " + fehler.message;
  }
}

// Marken-Filter des UGC-Dashboards (Tobias 29.08.): Rating exakt,
// Skalen-Werte (1-5) als Mindestwert, Antworten aus den KPI-Zahlen.
// Bleibt beim Navigieren erhalten (wie pf) und gilt auch in der Gruppen-
// Ansicht, damit Dashboard-Zaehler und Gruppen-Liste dasselbe zeigen.
const mf = { rating: "", fit: "", geist: "", chance: "", antwort: "" };

function markenFilterAktiv() {
  return Boolean(mf.rating || mf.fit || mf.geist || mf.chance || mf.antwort);
}

function markenFilter(m) {
  // ki ueber kerninfosAktuell() statt roh aus dem Snapshot (Backlog 26,
  // 18.09.): v125 hat das fuer das RATING geradegezogen, die drei Skalen
  // daneben blieben am PC-Import haengen. Aendert Andrea "Brand Fit" in der
  // App, wandert der Wert nach m.kerninfos - der Filter sah ihn nicht.
  // DIESELBE Funktion, die die Detailansicht nutzt: eine Quelle, ein Wert.
  //
  // Zweiter Teil desselben Fundes: die Skalen wurden mit parseInt() gelesen.
  // Andrea schreibt sie in manchen Books direkt als Symbole - am 18.09. in
  // 10 von 62 Quellen. parseInt("⭐⭐⭐⭐") ist NaN, also 0: "Brand Fit >= 4"
  // hat 6 Marken uebersehen, die 4 oder 5 stehen hatten.
  // ratingStufe() (v92) rechnet Symbole und Ziffern seit jeher auf DIESELBE
  // Stufe - dort hat die Word-gegen-Excel-Pruefung denselben Fall geloest.
  // Keine zweite Zahl-Funktion daneben: genau so ist der Fehler entstanden.
  const mv = (typeof datenstand !== "undefined" && datenstand)
    ? markeZuName(m.name) : null;
  const ki = kerninfosAktuell(mv, m.quelle);
  // m.rating kommt aus der App (v125), ki nur noch als Rueckfall fuer
  // Marken, die die App nie angefasst hat.
  const rating = m.rating || String(ki["Rating (A-D)"] || "").trim();
  return (!mf.rating || rating === mf.rating) &&
    (!mf.fit || ratingStufe(ki["Brand Fit"]) >= mf.fit) &&
    (!mf.geist || ratingStufe(ki["Begeisterung"]) >= mf.geist) &&
    (!mf.chance || ratingStufe(ki["Erfolgschance"]) >= mf.chance) &&
    (!mf.antwort ||
      (mf.antwort === "positiv" ? m.positiv > 0 : m.antworten > 0));
}

// Mindestwert-Chips fuer eine 1-5-Skala ("Fit ≥ 4" heisst: 4 oder besser)
function skalenChips() {
  return [[5, "5"], [4, "≥ 4"], [3, "≥ 3"], [2, "≥ 2"]];
}

function markenFilterAnzahl() {
  return [mf.rating, mf.fit, mf.geist, mf.chance, mf.antwort]
    .filter(Boolean).length;
}

// Die Marken-Filterzeilen, gemeinsam genutzt vom Dashboard-Filter-Sheet
// (alle 5) und der Gruppen-Ansicht (nur die 3 Skalen - Antwort waere
// Dashboard-Sache, und Rating ist in "A Brands" immer A, Tobias 30.08.)
function filterZeilen(neuzeichnen, alles) {
  const zeilen = [];
  if (alles) {
    zeilen.push(filterGruppe("Antwort",
      // v234: Wert bleibt "positiv" (= Gespraech + Interesse, m.positiv)
      [["antwort", "Mit Antwort"], ["positiv", "Gespräch/Interesse"]],
      () => mf.antwort, (w) => { mf.antwort = w; }, neuzeichnen));
    // Aus BEIDEN Quellen (v125): sonst fehlt ein Buchstabe als Knopf,
    // sobald Andrea ihn in der App neu vergibt - der Filter koennte dann
    // nach einem Rating suchen, das es laut Snapshot noch nicht gibt.
    const ratings = [...new Set([
      ...Object.values(snap.kerninfos || {})
        .map((k) => String(k["Rating (A-D)"] || "").trim()),
      ...markenAlle(zeitraum())
        .map((m) => String(m.rating || "").trim()),
    ].filter(Boolean))].sort();
    if (ratings.length > 1) {
      zeilen.push(filterGruppe("Rating", ratings.map((r) => [r, r]),
        () => mf.rating, (w) => { mf.rating = w; }, neuzeichnen));
    }
  }
  zeilen.push(filterGruppe("Brand Fit", skalenChips(),
    () => mf.fit, (w) => { mf.fit = w; }, neuzeichnen));
  zeilen.push(filterGruppe("Begeisterung", skalenChips(),
    () => mf.geist, (w) => { mf.geist = w; }, neuzeichnen));
  zeilen.push(filterGruppe("Erfolgschance", skalenChips(),
    () => mf.chance, (w) => { mf.chance = w; }, neuzeichnen));
  return zeilen;
}

// Ist in einer Auftrags-/Pflegeliste mindestens eine Karte rot? Dieselbe
// Ampel wie die Karten (naechster Checklisten-Termin), v202.
function kartenRot(liste) {
  const heute = heuteNull();
  return liste.some((p) => ampel(p.naechsterTermin || "", heute).klasse === "rot");
}

function renderUgc() {
  kopfzeile("UGC KPI-Dashboard", true);
  const c = document.getElementById("inhalt");
  c.innerHTML = "";
  const z = zeitraum();
  const marken = markenAlle(z);   // immer alle, auch ohne Aktivitaet

  startWarnungen(c);
  if (snap.zeitraeume.length > 1) c.append(chipZeile());
  c.append(el("div", "stand",
    `${z.label}: ${z.start} – ${z.ende} · ${snap.quelldateien} Dateien · Stand ${snap.erzeugt.replace("T", " ")}`));
  c.append(kpiKacheln(z.gesamt));
  heuteAnhaengen(c);
  c.append(el("div", "abschnitt", "Bereiche"));
  kachelnAnhaengen(c);
  c.append(el("div", "abschnitt", "Marken"));

  if (!marken.length) {
    c.append(el("div", "leerzustand", "Noch keine Marken."));
    return;
  }

  // Ein Filter-Knopf statt fuenf Chip-Reihen (Tobias: "zu wuchtig") -
  // die Filterzeilen wohnen in einem Sheet, der Knopf zeigt den Zustand
  const filterBtn = el("button", "chip");
  filterBtn.onclick = () => {
    const wrap = el("div");
    for (const zeile of filterZeilen(zeichnen, true)) wrap.append(zeile);
    sheetOeffnen("Filter", wrap);
  };
  const filterReihe = el("div", "chips");
  filterReihe.append(filterBtn);
  c.append(filterReihe);

  const rumpf = el("div");
  c.append(rumpf);
  zeichnen();

  function zeichnen() {
    const n = markenFilterAnzahl();
    filterBtn.textContent = "⛭ Filter" + (n ? ` · ${n} aktiv` : "");
    filterBtn.classList.toggle("aktiv", n > 0);
    rumpf.innerHTML = "";
    const az = bookAenderungZeile();
    if (az) rumpf.append(az);
    const sichtbar = marken.filter(markenFilter);
    if (markenFilterAktiv()) {
      rumpf.append(el("div", "stand",
        `${sichtbar.length} von ${marken.length} Marken entsprechen den Filtern`));
    }
    if (!sichtbar.length) {
      rumpf.append(el("div", "leerzustand", "Nichts passt zu den Filtern."));
      return;
    }
    const zGefiltert = { ...z, marken: sichtbar };
    const gruppen = el("div", "karten");
    for (const [name, marken] of
         [...gruppenMap(zGefiltert)].sort((a, b) => a[0].localeCompare(b[0], "de"))) {
      gruppen.append(gruppenBlock(name, marken));
    }
    rumpf.append(gruppen);
  }
}

function renderGruppe(name) {
  kopfzeile(name, true);
  const c = document.getElementById("inhalt");
  c.innerHTML = "";

  const z = zeitraum();
  const alleG = gruppenMap({ marken: markenAlle(z) }).get(name) || [];
  if (!alleG.length) {
    c.append(el("div", "leerzustand",
      `Gruppe "${name}" hat keine Einträge.`));
    return;
  }

  // Zweite Ebene: die 3 Skalen-Filter direkt als Chips - wenige genug,
  // dass sie keinen Extra-Knopf brauchen (Tobias 30.08.).
  // Gemeinsamer Zustand mf: Dashboard-Zaehler und diese Liste bleiben synchron.
  for (const zeile of filterZeilen(zeichnen, false)) c.append(zeile);

  const rumpf = el("div");
  c.append(rumpf);
  zeichnen();

  function zeichnen() {
    rumpf.innerHTML = "";
    const marken = alleG.filter(markenFilter);
    rumpf.append(el("div", "stand", `${z.label}: ${z.start} – ${z.ende}` +
      (markenFilterAktiv() ? ` · ${marken.length} von ${alleG.length} nach Filter` : "")));
    if (!marken.length) {
      rumpf.append(el("div", "leerzustand", "Nichts passt zu den Filtern."));
      return;
    }
    const karten = el("div", "karten");
    for (const m of marken) karten.append(markenKarte(m));
    rumpf.append(karten);
  }
}

// ------------------------------------------------ Preiskalkulation (Andrea 23.12.)
// Gerechnet wird in Cent. Die Zahlen sind PLATZHALTER, bis Andrea ihre
// Preisliste speichert (datenstand.preise).
const PREISE_STD = {
  pakete: [
    { name: "Kurzgeschichte", videos: 1, cent: 22000, text: "Ein Hook, eine Geschichte. Ideal, um UGC zu testen." },
    { name: "Novelle", videos: 3, cent: 59000, text: "Drei Einstiege, eine Botschaft. So siehst du, was am besten läuft." },
    { name: "Roman", videos: 5, cent: 89000, text: "Eine Serie mit rotem Faden. Für Marken, die regelmäßig testen." }],
  // prozent null = "nach Absprache"
  nutzung: [
    { name: "Eigene Kanäle", prozent: 0 },
    { name: "Werbeanzeige bis 3 Monate", prozent: 30 },
    { name: "Werbeanzeige bis 12 Monate", prozent: 60 },
    { name: "Werbeanzeige dauerhaft", prozent: null }],
  extras: [
    { name: "Zweiter Einstieg", cent: 4000, menge: true },
    { name: "Ungeschnittenes Material", cent: 6000 },
    { name: "Nur das Skript", cent: 9000 },
    { name: "Fünf Produktfotos", cent: 12000 },
    { name: "Englische Untertitel", cent: 3000 }],
  // Tage, null = steht nicht auf dem Angebot
  gueltigTage: 14,
  zahlTage: 14,
  hinweis: "",
};
const PREISE_IMMER = "Idee und Skript · Dreh, Schnitt und Untertitel · eine Runde Änderungen · " +
  "Nutzung auf euren eigenen Kanälen · Hochformat, andere Formate gern";
const PREISE_MAX_VIDEOS = 20;

function preiseDaten() { return (datenstand && datenstand.preise) || PREISE_STD; }
// Erst "Preise aendern" macht aus Platzhaltern echte Preise. Wer nur die
// Kategorien umbaut, behaelt den Hinweis und "ENTWURF" auf dem PDF.
function preiseEcht() {
  return Boolean(datenstand && datenstand.preise && !datenstand.preise.platzhalter);
}
function euroText(cent) {
  return (cent / 100).toLocaleString("de-DE",
    { minimumFractionDigits: cent % 100 ? 2 : 0, maximumFractionDigits: 2 }) + " €";
}
// "1.250,50" -> 125050; null = keine gueltige Zahl.
function centLesen(text) {
  const t = String(text || "").trim().replace(/\s*€$/, "");
  if (!/^(\d+|\d{1,3}(\.\d{3})+)(,\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t.replace(/\./g, "").replace(",", ".")) * 100);
}
// Guenstigste Kombination, die genau n Videos ergibt: { cent, zahl: { Index: Anzahl } }.
function paketKombi(pakete, n) {
  const best = [{ cent: 0, zahl: {} }];
  for (let i = 1; i <= n; i++) {
    pakete.forEach((p, k) => {
      const vor = p.videos > 0 ? best[i - p.videos] : null;
      if (!vor || (best[i] && best[i].cent <= vor.cent + p.cent)) return;
      best[i] = { cent: vor.cent + p.cent, zahl: { ...vor.zahl, [k]: (vor.zahl[k] || 0) + 1 } };
    });
  }
  return best[n] || null;
}
// wahl: { videos, nutzung: Index, extras: { Index: Anzahl } }.
// Prozente gelten nur fuer den Videopreis, Extras je Auftrag.
// offen = "nach Absprache" dabei, dann ist die Summe kein Endpreis.
function preisRechnen(preise, wahl) {
  const zeilen = [];
  const kombi = paketKombi(preise.pakete, wahl.videos);
  if (!kombi) return null;
  for (const [k, zahl] of Object.entries(kombi.zahl)) {
    const p = preise.pakete[k];
    zeilen.push({ text: `${zahl > 1 ? zahl + " × " : ""}${p.name} (${p.videos} ${p.videos === 1 ? "Video" : "Videos"})`,
                  cent: zahl * p.cent });
  }
  preise.extras.forEach((x, i) => {
    const zahl = wahl.extras[i] || 0;
    if (zahl) zeilen.push({ text: (zahl > 1 ? zahl + " × " : "") + x.name, cent: zahl * x.cent });
  });
  const n = preise.nutzung[wahl.nutzung];
  let offen = false;
  if (n && wahl.videos) {
    if (n.prozent === null) { offen = true; zeilen.push({ text: n.name, cent: null }); }
    else if (n.prozent) zeilen.push({ text: `${n.name}, ${n.prozent} % von ${euroText(kombi.cent)}`,
                                      cent: Math.round(kombi.cent * n.prozent / 100) });
  }
  return { zeilen, offen, cent: zeilen.reduce((s, z) => s + (z.cent || 0), 0) };
}
function preisText(z) { return z.cent === null ? "nach Absprache" : euroText(z.cent); }
function summeText(r) { return r.offen ? `${euroText(r.cent)} + Nutzung nach Absprache` : euroText(r.cent); }
// Zeilen "gueltig bis" und Zahlungsziel fuers Angebot, leer = keine Angabe.
function angebotFristen(preise) {
  return [preise.gueltigTage ? "Gültig bis: " + deDatum(isoInTagen(preise.gueltigTage)) : "",
    preise.zahlTage ? `Zahlungsziel: ${preise.zahlTage} ${preise.zahlTage === 1 ? "Tag" : "Tage"} nach Rechnungsdatum` : ""].filter(Boolean);
}
function angebotText(r, kunde, preise) {
  const fristen = angebotFristen(preise), hinweis = preise.hinweis;
  return [`Angebot${kunde ? " für " + kunde : ""}`, "",
    ...r.zeilen.map((z) => `${z.text}: ${preisText(z)}`), "",
    "Gesamt: " + summeText(r), "", "Immer dabei: " + PREISE_IMMER,
    ...(fristen.length ? ["", ...fristen] : []),
    ...(hinweis ? ["", hinweis] : [])].join("\n");
}

// Bleibt beim Navigieren erhalten, wird nicht gespeichert.
const preisWahl = { videos: 3, nutzung: 0, extras: {}, kunde: "" };

function renderPreise() {
  kopfzeile("Preiskalkulation", true);
  const c = document.getElementById("inhalt");
  c.innerHTML = "";
  if (!datenstand) {
    c.append(el("div", "leerzustand", "Braucht den Datenstand — App einmal mit Internet öffnen."));
    return;
  }
  const preise = preiseDaten();
  if (!preiseEcht()) c.append(el("div", "karte block warnung",
    "Das sind Platzhalter-Preise. Unter „✎ Preise ändern“ trägst du deine ein."));
  const kunde = el("input", "suche");
  kunde.placeholder = "Für welche Marke? (optional)";
  kunde.value = preisWahl.kunde;
  kunde.oninput = () => { preisWahl.kunde = kunde.value; };
  c.append(kunde);

  const zaehler = (titel, min, max, holen, setzen) => {
    const z = el("div", "preis-zeile");
    const zahl = el("b", null, String(holen()));
    const knopf = (zeichen, d) => {
      const b = el("button", "chip", zeichen);
      b.setAttribute("aria-label", `${titel} ${d > 0 ? "mehr" : "weniger"}`);
      b.onclick = () => {
        setzen(Math.max(min, Math.min(max, holen() + d)));
        zahl.textContent = String(holen());
        zeichnen();
      };
      return b;
    };
    z.append(el("span", null, titel), knopf("−", -1), zahl, knopf("＋", 1));
    return z;
  };
  c.append(zaehler("Videos", 0, PREISE_MAX_VIDEOS,
    () => preisWahl.videos, (n) => { preisWahl.videos = n; }));
  const nutzung = chipFilter(preise.nutzung.map((n, i) => [i,
    n.name + (n.prozent === null ? " · nach Absprache" : n.prozent ? ` · +${n.prozent} %` : " · inklusive")]),
    preisWahl.nutzung, (w) => { preisWahl.nutzung = w === "" ? 0 : w; }, () => zeichnen());
  nutzung.className += " untereinander";
  c.append(el("div", "stand", "Nutzung"), nutzung, el("div", "stand", "Extras"));
  preise.extras.forEach((x, i) => {
    c.append(zaehler(`${x.name} · ${euroText(x.cent)}`, 0, x.menge ? 10 : 1,
      () => preisWahl.extras[i] || 0, (n) => { preisWahl.extras[i] = n; }));
  });

  const ergebnis = el("div", "karte block");
  // Klebt unten, bis man beim Ergebnis ankommt: der Preis bleibt beim Waehlen sichtbar.
  const fest = el("div", "preis-fest");
  const summe = el("div");
  const gesamt = el("b");
  summe.setAttribute("aria-live", "polite");
  summe.append(el("span", null, "Gesamt"), gesamt);
  const knoepfe = el("div", "chips");
  const pdf = el("button", "chip haupt", "Als PDF");
  pdf.onclick = () => angebotDrucken(preisRechnen(preise, preisWahl), preisWahl.kunde.trim(), preise);
  const kopie = el("button", "chip", "Text kopieren");
  kopie.onclick = () => textKopieren(
    angebotText(preisRechnen(preise, preisWahl), preisWahl.kunde.trim(), preise));
  fest.append(summe, pdf);
  knoepfe.append(kopie);
  const mehr = el("div", "chips");
  const aendern = el("button", "chip", "✎ Preise ändern");
  aendern.onclick = sheetPreise;
  const liste = el("button", "chip", "Preisliste als PDF");
  liste.onclick = () => preislisteDrucken(preise);
  const kategorien = el("button", "chip", "Kategorien");
  kategorien.onclick = sheetPreisKategorien;
  mehr.append(aendern, liste, kategorien);
  mehr.className += " umbruch";
  c.append(ergebnis, fest, knoepfe, mehr);
  zeichnen();

  function zeichnen() {
    const r = preisRechnen(preise, preisWahl);
    ergebnis.innerHTML = "";
    pdf.disabled = kopie.disabled = !r || !r.zeilen.length;
    gesamt.textContent = r ? summeText(r) : "—";
    if (!r) {
      ergebnis.hidden = false;
      ergebnis.append(el("div", "leerzustand", "Für diese Anzahl Videos gibt es kein passendes Paket."));
      return;
    }
    for (const z of r.zeilen) {
      const zeile = el("div", "preis-zeile");
      zeile.append(el("span", null, z.text), el("b", null, preisText(z)));
      ergebnis.append(zeile);
    }
    ergebnis.hidden = !r.zeilen.length;
  }
}

function sheetPreise() {
  const neu = JSON.parse(JSON.stringify(preiseDaten()));
  const wrap = el("div");
  const pruefen = [];
  // Je Bereich ein eigener Kasten, Name links, Betrag rechts (Tobias 23.12.).
  let kasten;
  const gruppe = (titel, hilfe) => {
    kasten = el("div", "preis-gruppe");
    kasten.append(el("div", "abschnitt", titel));
    if (hilfe) kasten.append(el("div", "stand", hilfe));
    wrap.append(kasten);
  };
  const feld = (label, einheit, wert, setzen) => {
    const i = el("input", "feld");
    i.value = wert;
    i.inputMode = "decimal";
    i.setAttribute("aria-label", `${label} (${einheit})`);
    const z = el("label", "preis-zeile");
    z.append(el("span", null, label), i, el("b", null, einheit));
    kasten.append(z);
    pruefen.push(() => (setzen(i.value) ? "" : label));
  };
  const cent = (label, ziel) => feld(label, "€", euroText(ziel.cent).replace(" €", ""), (t) => {
    const w = centLesen(t);
    if (w === null) return false;
    ziel.cent = w;
    return true;
  });
  gruppe("Pakete");
  for (const p of neu.pakete) cent(`${p.name}, ${p.videos} ${p.videos === 1 ? "Video" : "Videos"}`, p);
  if (neu.nutzung.length > 1) gruppe("Nutzung", "Aufschlag auf den Videopreis. Leer = nach Absprache.");
  for (const n of neu.nutzung.slice(1)) {   // 0 = eigene Kanaele, immer inklusive
    feld(n.name, "%", n.prozent === null ? "" : String(n.prozent), (t) => {
      const w = prozentLesen(t);
      if (w === undefined) return false;
      n.prozent = w;
      return true;
    });
  }
  if (neu.extras.length) gruppe("Extras", "Preis je Auftrag.");
  for (const x of neu.extras) cent(x.name, x);
  const hinweis = el("textarea", "suche");
  hinweis.rows = 2;
  hinweis.placeholder = "z. B. ob die Preise netto oder brutto sind";
  hinweis.value = neu.hinweis || "";
  gruppe("Angebot", "Steht auf jedem Angebot. Leer = keine Angabe.");
  const tage = (label, key) => feld(label, "Tage", neu[key] ? String(neu[key]) : "", (t) => {
    const w = t.trim();
    if (w && !(/^\d{1,3}$/.test(w) && Number(w))) return false;
    neu[key] = w ? Number(w) : null;
    return true;
  });
  tage("Gültig", "gueltigTage");
  tage("Zahlungsziel", "zahlTage");
  gruppe("Hinweis", "Steht unter Preisliste und Angebot.");
  hinweis.setAttribute("aria-label", "Hinweis unter Preisliste und Angebot");
  kasten.append(hinweis);
  const okZ = el("div", "chips");
  const ok = autKnopf("✓ Speichern", () => {
    const falsch = pruefen.map((p) => p()).filter(Boolean);
    if (falsch.length) { banner("Bitte prüfen: " + falsch[0]); return; }
    neu.hinweis = hinweis.value.trim();
    delete neu.platzhalter;
    datenstand.preise = neu;
    listeVeraltet = true;
    datenstandPersistieren();
    history.back();
  }, true);
  okZ.append(ok);
  wrap.append(okZ);
  sheetOeffnen("Preise ändern", wrap);
}

// "30" -> 30, leer -> null (nach Absprache), undefined = ungueltig.
function prozentLesen(text) {
  const t = String(text || "").trim().replace(/\s*%$/, "");
  return !t ? null : /^\d{1,3}$/.test(t) ? Number(t) : undefined;
}
// Um einen Platz verschieben; die ersten `fest` Eintraege bleiben, wo sie sind.
function preisSchieben(liste, i, d, fest) {
  const j = i + d;
  if (i < fest || j < fest || i >= liste.length || j >= liste.length) return false;
  [liste[i], liste[j]] = [liste[j], liste[i]];
  return true;
}
// Erster Fehler in den Namen einer Liste, sonst "".
function preisNamenFehler(liste) {
  const da = new Set();
  for (const x of liste) {
    const n = x.name.trim().toLowerCase();
    if (!n) return "Ein Name ist leer.";
    if (da.has(n)) return `„${x.name.trim()}“ gibt es doppelt.`;
    da.add(n);
  }
  return "";
}
// Eigene Nutzung und Extras (Tobias 23.12.): hinzufuegen, umbenennen, sortieren, loeschen.
// Gearbeitet wird auf einer Kopie, erst "Speichern" uebernimmt sie.
function sheetPreisKategorien() {
  const neu = JSON.parse(JSON.stringify(preiseDaten()));
  if (!preiseEcht()) neu.platzhalter = true;
  const wrap = el("div");
  const offen = [];
  const bereich = (titel, liste, fest, wertLabel, wertText, lesen) => {
    const rumpf = el("div");
    let offenerName = null;   // Eintrag, dessen Name gerade ein Feld ist
    const zeichnen = () => {
      rumpf.innerHTML = "";
      liste.forEach((x, i) => {
        const z = el("div", "wp-zeile");
        const knopf = (zeichen, was, aus, tun) => {
          const b = el("button", "wp-haken", zeichen);
          b.setAttribute("aria-label", x.name + " " + was);
          b.disabled = aus;
          b.onclick = () => { tun(); zeichnen(); };
          return b;
        };
        if (x === offenerName) {
          const feld = el("input", "feld");
          feld.value = x.name;
          feld.setAttribute("aria-label", "Neuer Name");
          feld.oninput = () => { x.name = feld.value; };   // geprueft wird beim Speichern
          const fertig = () => { offenerName = null; zeichnen(); };
          feld.onkeydown = (e) => { if (e.key === "Enter") fertig(); };
          z.append(feld, knopf("✓", "übernehmen", false, () => { offenerName = null; }));
          rumpf.append(z);
          feld.focus();
          return;
        }
        if (i < fest) z.append(el("span", "aut-text", `${x.name} · ${wertText(x)}`));
        else {
          const nameB = el("button", "wp-text", `${x.name} · ${wertText(x)} ✎`);
          nameB.setAttribute("aria-label", x.name + " umbenennen");
          nameB.onclick = () => { offenerName = x; zeichnen(); };
          z.append(nameB);
        }
        if (i >= fest) z.append(
          knopf("▲", "nach oben", i <= fest, () => preisSchieben(liste, i, -1, fest)),
          knopf("▼", "nach unten", i === liste.length - 1, () => preisSchieben(liste, i, 1, fest)),
          knopf("✕", "löschen", false, () => liste.splice(i, 1)));
        rumpf.append(z);
      });
    };
    zeichnen();
    const name = el("input", "feld"), wert = el("input", "feld");
    name.placeholder = "Name";
    name.setAttribute("aria-label", titel + ": Name");
    wert.placeholder = wertLabel;
    wert.setAttribute("aria-label", titel + ": " + wertLabel);
    wert.inputMode = "decimal";
    const mehrfach = el("input");
    mehrfach.type = "checkbox";
    const mz = el("label", "wp-zeile");
    mz.append(mehrfach, el("span", "", " Kann mehrfach gewählt werden"));
    const z = el("div", "chips");
    z.append(autKnopf("＋ Hinzufügen", () => {
      const n = name.value.trim();
      if (!n) { banner("Bitte einen Namen eintragen."); return; }
      if (liste.some((x) => x.name.toLowerCase() === n.toLowerCase())) { banner(`„${n}“ gibt es schon.`); return; }
      const w = lesen(wert.value);
      if (!w) { banner("Bitte prüfen: " + wertLabel); return; }
      if (mehrfach.checked) w.menge = true;
      liste.push({ name: n, ...w });
      name.value = wert.value = "";
      mehrfach.checked = false;
      zeichnen();
    }));
    offen.push(() => name.value.trim() || wert.value.trim());
    const kasten = el("div", "preis-gruppe");
    kasten.append(el("div", "abschnitt", titel), rumpf, name, wert);
    if (!fest) kasten.append(mz);
    kasten.append(z);
    wrap.append(kasten);
  };
  bereich("Nutzung", neu.nutzung, 1, "Aufschlag in % (leer = nach Absprache)",   // 1: eigene Kanaele bleiben vorn
    (n) => (n.prozent === null ? "nach Absprache" : n.prozent ? `+${n.prozent} %` : "inklusive"),
    (t) => { const p = prozentLesen(t); return p === undefined ? null : { prozent: p }; });
  bereich("Extras", neu.extras, 0, "Preis in €", (x) => euroText(x.cent),
    (t) => { const w = centLesen(t); return w === null ? null : { cent: w }; });
  const okZ = el("div", "chips");
  okZ.append(autKnopf("✓ Speichern", () => {
    if (offen.some((f) => f())) { banner("Erst „＋ Hinzufügen“ tippen oder die Felder leeren."); return; }
    const falsch = preisNamenFehler(neu.nutzung) || preisNamenFehler(neu.extras);
    if (falsch) { banner(falsch); return; }
    for (const x of [...neu.nutzung, ...neu.extras]) x.name = x.name.trim();
    datenstand.preise = neu;
    // Die Auswahl merkt sich Plaetze in der Liste, die stimmen jetzt nicht mehr.
    preisWahl.nutzung = 0;
    preisWahl.extras = {};
    listeVeraltet = true;
    datenstandPersistieren();
    history.back();
  }, true));
  wrap.append(okZ);
  sheetOeffnen("Kategorien", wrap);
}

async function textKopieren(text) {
  // Ohne HTTPS gibt es keine Zwischenablage: dann den Text zum Markieren zeigen.
  try { await navigator.clipboard.writeText(text); banner("Text kopiert."); return; } catch (_) {}
  const t = el("textarea", "suche");
  t.rows = 14;
  t.value = text;
  sheetOeffnen("Text zum Kopieren", t);
  t.select();
}

// ---- PDF im Aussehen der Homepage (Tobias 23.12.: fertige Datei zum Teilen).
// Dasselbe Blatt und dieselben Regeln wie beim Drucken (@media print): das Blatt
// wird als Bild gezeichnet und Seite fuer Seite in ein PDF gelegt. So bleiben
// Schriften und Farben genau gleich, der Text ist darin aber nicht markierbar.
const PDF_BREITE = 794, PDF_HOEHE = 1123;   // A4 bei 96 dpi
const PDF_RAND = 45, PDF_SCHAERFE = 2.5;

// Seitengrenzen: [von, bis, Abstand oben]. bloecke = [oben, unten], keiner wird zerschnitten.
function pdfSeiten(hoehe, bloecke) {
  const seiten = [];
  for (let von = 0; ;) {
    const rand = von ? PDF_RAND : 0;
    if (hoehe - von + rand <= PDF_HOEHE) { seiten.push([von, hoehe, rand]); return seiten; }
    const voll = von + PDF_HOEHE - rand - PDF_RAND;
    let bis = voll;
    for (let quer; (quer = bloecke.find(([a, b]) => a < bis && b > bis));) bis = quer[0];
    if (bis <= von) bis = voll;               // ein Block hoeher als eine Seite
    seiten.push([von, bis, rand]);
    von = bis;
  }
}
// Kleinstes gueltiges PDF: je Seite ein JPEG ueber das ganze A4-Blatt.
function pdfAusBildern(bilder) {
  const teile = [], pos = [];
  let laenge = 0;
  const dazu = (x) => {
    const b = typeof x === "string" ? new TextEncoder().encode(x) : x;
    teile.push(b);
    laenge += b.length;
  };
  const objekt = (...inhalt) => {
    pos.push(laenge);
    dazu(pos.length + " 0 obj\n");
    inhalt.forEach(dazu);
    dazu("\nendobj\n");
  };
  dazu("%PDF-1.4\n");
  objekt("<< /Type /Catalog /Pages 2 0 R >>");
  objekt("<< /Type /Pages /Count " + bilder.length + " /Kids [" +
    bilder.map((_, i) => (3 + 3 * i) + " 0 R").join(" ") + "] >>");
  bilder.forEach((b, i) => {
    const n = 3 + 3 * i, mal = "q 595.28 0 0 841.89 0 0 cm /B Do Q";
    objekt("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Contents " + (n + 1) +
      " 0 R /Resources << /XObject << /B " + (n + 2) + " 0 R >> >> >>");
    objekt("<< /Length " + mal.length + " >>\nstream\n" + mal + "\nendstream");
    objekt("<< /Type /XObject /Subtype /Image /Width " + b.breite + " /Height " + b.hoehe +
      " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + b.jpg.length +
      " >>\nstream\n", b.jpg, "\nendstream");
  });
  const start = laenge;
  dazu("xref\n0 " + (pos.length + 1) + "\n0000000000 65535 f \n" +
    pos.map((p) => String(p).padStart(10, "0") + " 00000 n \n").join("") +
    "trailer\n<< /Size " + (pos.length + 1) + " /Root 1 0 R >>\nstartxref\n" + start + "\n%%EOF\n");
  return new Blob(teile, { type: "application/pdf" });
}
// Eigene Datei (Logo, Schrift) als data:-Adresse, ein Bild im Bild darf nichts nachladen.
function alsDatenUrl(url) {
  if (url.startsWith("data:")) return Promise.resolve(url);
  return new Promise((ok, nein) => {
    const x = new XMLHttpRequest();
    x.open("GET", url);
    x.responseType = "blob";
    x.onerror = () => nein(new Error("nicht ladbar: " + url));
    x.onload = () => {
      if (x.status !== 200) { x.onerror(); return; }
      const l = new FileReader();
      l.onload = () => ok(l.result);
      l.onerror = x.onerror;
      l.readAsDataURL(x.response);
    };
    x.send();
  });
}
async function druckRegeln() {
  let css = "* { box-sizing: border-box; }";
  for (const blatt of document.styleSheets) {
    for (const r of blatt.cssRules) {
      if (r.type === CSSRule.MEDIA_RULE && r.media.mediaText === "print")
        css += [...r.cssRules].map((x) => x.cssText).filter((x) => /^[#.]druck/.test(x)).join("\n");
      if (r.type !== CSSRule.FONT_FACE_RULE) continue;
      const adresse = /url\("?([^")]+)"?\)/.exec(r.cssText)[1];
      const daten = await alsDatenUrl(new URL(adresse, blatt.href || document.baseURI).href);
      css += r.cssText.replace(adresse, () => daten);
    }
  }
  return css;
}
async function pdfVonBlatt(blatt) {
  const css = await druckRegeln();
  // Kopie ausserhalb des Bildschirms: messen, dann als Bild zeichnen
  const huelle = el("div"), kopie = blatt.cloneNode(true), stil = el("style");
  huelle.id = "druckbild";
  kopie.id = "";
  stil.textContent = css.split("#druck").join("#druckbild > div");
  const logo = kopie.querySelector("img");
  logo.src = await alsDatenUrl(logo.src);
  huelle.append(stil, kopie);
  document.body.append(huelle);
  try {
    await logo.decode();
    const oben = kopie.getBoundingClientRect().top;
    const hoehe = Math.ceil(kopie.getBoundingClientRect().height);
    const seiten = pdfSeiten(hoehe, [...kopie.querySelectorAll("tr, h3, h4, p, img, .druck-pakete, .druck-fuss")]
      .map((k) => { const r = k.getBoundingClientRect();   // Ueberschrift nie allein unten
        return [r.top - oben, r.bottom - oben + (k.tagName === "H4" ? 40 : 0)]; }));
    const bild = new Image();
    bild.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + PDF_BREITE + '" height="' + hoehe +
      '"><foreignObject width="100%" height="100%">' +
      new XMLSerializer().serializeToString(huelle) + "</foreignObject></svg>");
    await bild.decode();
    const bilder = [];
    for (const [von, bis, rand] of seiten) {
      const c = el("canvas"), s = PDF_SCHAERFE;
      c.width = Math.round(PDF_BREITE * s);
      c.height = Math.round(PDF_HOEHE * s);
      const x = c.getContext("2d");
      x.fillStyle = "#dde6ef";
      x.fillRect(0, 0, c.width, c.height);
      x.setTransform(s, 0, 0, s, 0, (rand - von) * s);
      x.beginPath();
      x.rect(0, von, PDF_BREITE, bis - von);
      x.clip();
      x.drawImage(bild, 0, 0, PDF_BREITE, hoehe);
      const jpg = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.92));
      bilder.push({ breite: c.width, hoehe: c.height, jpg: new Uint8Array(await jpg.arrayBuffer()) });
    }
    return pdfAusBildern(bilder);
  } finally { huelle.remove(); }
}
// Eigener Knopf zum Teilen: das Handy erlaubt es nur direkt nach einem Tipp.
function pdfFertig(wrap, blob, name) {
  const datei = new File([blob], name, { type: "application/pdf" });
  const reihe = el("div", "chips umbruch");
  wrap.replaceChildren(el("div", "stand", name));
  if (!preiseEcht()) wrap.append(el("div", "stand warn", "Mit Platzhalter-Preisen, deshalb steht ENTWURF darauf."));
  // Nur am Handy: am PC ginge es am eigenen Mailprogramm vorbei (wie Gewerbe-App)
  const teilbar = Boolean(navigator.canShare) && matchMedia("(pointer: coarse)").matches &&
    navigator.canShare({ files: [datei] });
  if (teilbar) {
    const teilen = el("button", "chip haupt", "Teilen");
    teilen.onclick = async () => {
      try { await navigator.share({ files: [datei], title: name }); } catch (f) {
        if (f.name !== "AbortError") banner("Teilen ging nicht. Bitte „Herunterladen“ nehmen.");
      }
    };
    reihe.append(teilen);
  }
  const laden = el("button", "chip" + (teilbar ? "" : " haupt"), "Herunterladen");
  laden.onclick = () => {
    const a = el("a");
    a.href = URL.createObjectURL(datei);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  };
  reihe.append(laden);
  wrap.append(reihe);
  if (!teilbar) wrap.append(el("div", "stand",
    "„Teilen“ gibt es hier nicht, nur am Handy über die Internetadresse der App."));
}
function druckTabelle(zeilen) {
  const t = el("table");
  for (const [a, b, klasse] of zeilen) {
    const tr = el("tr", klasse || null);
    tr.append(el("td", null, a), el("td", null, b));
    t.append(tr);
  }
  return t;
}
let pdfLaeuft = false;
async function drucken(name, titel, betont, teile, hinweis) {
  if (pdfLaeuft) return;
  const alt = document.getElementById("druck");
  if (alt) alt.remove();
  const blatt = el("div");
  blatt.id = "druck";
  const oben = el("div", "druck-kopf");
  const logo = el("img");
  logo.alt = "UGC by Andrea Fischer";
  logo.src = "angebot/logo.png";
  oben.append(logo);
  // Bis Andrea ihre Preise gespeichert hat, darf das Blatt nicht echt aussehen.
  if (!preiseEcht()) oben.append(el("span", "druck-entwurf", "ENTWURF"));
  const h = el("h3", null, titel + " ");
  h.append(el("span", null, betont));
  const fuss = el("div", "druck-fuss");
  for (const x of ["Andrea Fischer", "info@ugc-andreafischer.de", "ugc-andreafischer.de"]) fuss.append(el("span", null, x));
  blatt.append(oben, h, ...teile);
  if (hinweis) blatt.append(el("p", null, hinweis));
  blatt.append(fuss);
  document.body.append(blatt);
  pdfLaeuft = true;
  // Fenster sofort auf, spaeter nur noch fuellen: sonst verdraengt das fertige PDF,
  // was inzwischen offen ist. Zugemacht = nicht mehr gewollt.
  const wrap = el("div");
  wrap.append(el("div", "stand", "PDF wird erstellt …"));
  sheetOeffnen("PDF", wrap);
  // Erst zeichnen, wenn Logo und Schriften da sind, sonst fehlen sie im PDF.
  try { await Promise.all([logo.decode(), document.fonts.load("20px Satisfy"), document.fonts.load("20px Montserrat")]); } catch (_) {}
  try {
    const pdf = await pdfVonBlatt(blatt);
    pdfFertig(wrap, pdf, name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").trim() + " " + isoInTagen(0) + ".pdf");
  } catch (f) {
    logZeile("pdf-fehler", { text: String(f && f.message) });
    if (!wrap.isConnected) return;   // Fenster zu = nicht mehr gewollt
    wrap.replaceChildren(el("div", "stand", "Bitte im Druckfenster „Als PDF speichern“ wählen."));
    window.print();            // Rueckfall: der Browser macht das PDF
  } finally { pdfLaeuft = false; }
}
function angebotDrucken(r, kunde, preise) {
  const fristen = angebotFristen(preise);
  return drucken("Angebot " + kunde, kunde ? "Angebot für" : "Dein", kunde || "Angebot", [
    el("p", null, "Datum: " + deDatum(isoInTagen(0))), el("h4", null, "Leistung"),
    druckTabelle([...r.zeilen.map((z) => [z.text, preisText(z)]), ["Gesamt", summeText(r), "druck-summe"]]),
    el("h4", null, "Immer dabei"), el("p", null, PREISE_IMMER),
    ...(fristen.length ? [el("h4", null, "Konditionen"), ...fristen.map((t) => el("p", null, t))] : [])], preise.hinweis);
}
function preislisteDrucken(preise) {
  const pakete = el("div", "druck-pakete");
  preise.pakete.forEach((p, i) => {
    const k = el("div", i === 1 ? "druck-tipp" : null);
    k.append(el("em", null, p.name), el("b", null, euroText(p.cent)),
      el("small", null, `${p.videos} ${p.videos === 1 ? "Video" : "Videos"}${i === 1 ? " · Empfehlung" : ""}`),
      el("span", null, p.text));
    pakete.append(k);
  });
  const spalten = el("div", "druck-zwei");
  const links = el("div"), rechts = el("div");
  links.append(el("h4", null, "Nutzung"), druckTabelle(preise.nutzung.map((n) => [n.name,
    n.prozent === null ? "nach Absprache" : n.prozent ? `+${n.prozent} %` : "inklusive"])));
  rechts.append(el("h4", null, "Extras"), druckTabelle(preise.extras.map((x) => [x.name, euroText(x.cent)])));
  spalten.append(links, rechts);
  return drucken("Preisliste", "Deine Geschichte,", "dein Umfang.",
    [pakete, el("h4", null, "Immer dabei"), el("p", null, PREISE_IMMER), spalten], preise.hinweis);
}

// ---------------------------------------------------- Autorin (Andrea 23.12.)
// EIGENE Datenbank, nicht im datenstand (Tobias 23.12.): Buchprojekte,
// Marketing und Buchblogger haben mit den UGC-Kennzahlen nichts zu tun.
// Auf dem Geraet IndexedDB "autorin", in OneDrive autorin.json im eigenen
// Ordner "Autorin" neben "UGC" (Tobias 23.12.: auch die Daten getrennt).
// shortcut: keine eigenen Tages-Sicherungen, aeltere Fassungen nur ueber den
// Versionsverlauf von OneDrive. Nachruesten, wenn Andrea den Bereich fest nutzt.
let autorin = null;
let autorinFehler = "";
const AUTORIN_LISTEN = ["buecher", "marketing", "blogger", "koops"];
const AUTORIN_KATEGORIEN = ["Allgemein", "Instagram"];
const BUCH_PHASEN = ["Idee", "Schreiben", "Überarbeiten", "Lektorat", "Cover & Satz", "Veröffentlicht"];
// [Schritt, Tage bis zum naechsten]
const KOOP_SCHRITTE = [["Blogger anfragen", 7], ["Leseexemplar schicken", 28], ["Nach Rezension fragen", 14]];

function autorinAuffuellen(d) {
  const a = d && typeof d === "object" ? d : {};
  for (const k of AUTORIN_LISTEN) if (!Array.isArray(a[k])) a[k] = [];
  if (!Array.isArray(a.kategorien)) a.kategorien = [];
  return a;
}
async function autorinLaden() {
  try {
    const d = autorinAuffuellen(await idbLies("autorin"));
    if (!autorin) autorin = d;   // zweimal geladen: Karten haengen schon am ersten Objekt
    autorinFehler = "";
  }
  catch (f) { autorinFehler = String((f && f.message) || f); }   // nie mit leerem Stand ueberschreiben
}
async function autorinSpeichern() {
  // Mit Millisekunden: zwei schnelle Eintraege brauchen verschiedene Stempel.
  autorin.geaendert = lokalIso() + "." + String(Date.now() % 1000).padStart(3, "0");
  autorinOffen = true;
  try { await idbSchreib("autorin", autorin); }
  catch (_) { banner("⚠ Nicht gespeichert — bitte noch einmal versuchen."); return; }
  autorinAbgleich();
}
const AUTORIN_ORDNER = () => datenBasis().replace(/\/(?:UGC\/App\/)?[^/]+$/, "/Autorin");
const OD_AUTORIN = () => AUTORIN_ORDNER() + "/autorin.json:/content";
// Graph legt fehlende Ordner beim PUT nicht an. 409 = gibt es schon, wird nie ersetzt.
async function autorinOrdnerAnlegen() {
  const eltern = AUTORIN_ORDNER().replace(/\/Autorin$/, "");
  const r = await OD.graphRoh(eltern.endsWith("root:") ? "/me/drive/root/children" : eltern + ":/children", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Autorin", folder: {}, "@microsoft.graph.conflictBehavior": "fail" }) });
  return Boolean(r && (r.ok || r.status === 409));
}
let autorinOffen = true;    // noch nicht mit OneDrive verglichen
let autorinProblem = "";
let autorinFremdNein = "";  // Konto, in das die Daten nicht sollen (bis zum Neustart)
let autorinKette = Promise.resolve();
function autorinAbgleich() {
  autorinKette = autorinKette.then(() => autorinAbgleichEinmal(true))
    .catch((f) => { autorinProblem = "Abgleich mit OneDrive fehlgeschlagen."; logZeile("autorin-fehler", { text: String(f && f.message) }); })
    .then(() => {
      const z = document.getElementById("autorin-stand");
      if (z) z.textContent = autorinStandText();
    });
  return autorinKette;
}
function autorinOhneSync(a) {
  const k = JSON.parse(JSON.stringify(a));
  delete k.sync;
  return k;
}
// autorin.sync: { konto, pfad, eTag, stand, unterwegs }, bleibt auf dem Geraet. Liegt
// IM Datensatz, damit Daten und Merker nie auseinanderlaufen (zweites Fenster,
// gescheitertes Speichern): sonst gaelte ein aelterer Stand als eigene Aenderung.
// stand = zuletzt
// abgeglichener Stempel, unterwegs = zuletzt abgeschickter (falls die Antwort ausblieb).
// Ueberschrieben wird nur die Fassung, die dieses Geraet kennt, sonst fragen.
async function autorinAbgleichEinmal(nochmal) {
  const konto = kontoKennung();
  if (!konto) return;
  if (!autorin) await autorinLaden();
  if (!autorin) return;
  const pfad = OD_AUTORIN();
  const m = autorin.sync;
  const sync = m && m.konto === konto.id && m.pfad === pfad ? m : null;
  const merken = (eTag, stand, unterwegs) => {
    // Vor dem Hochladen: scheitert das Geraet, geht auch nichts nach OneDrive.
    autorin.sync = { konto: konto.id, pfad, eTag, stand, unterwegs };
    return idbSchreib("autorin", autorin);
  };
  const fertig = (getauscht) => {
    const neu = getauscht || autorinOffen;   // sonst springt die Ansicht bei jeder Rueckkehr
    autorinOffen = false;
    autorinProblem = "";
    if (!neu) return;
    if (standGesperrt()) listeVeraltet = true;
    else if (location.hash === "#/buecher" || (getauscht && location.hash.startsWith("#/buecher"))) render();
  };
  const kopf = await OD.graphRoh(pfad.replace(/:\/content$/, "") + "?$select=eTag");
  if (!kopf || (!kopf.ok && kopf.status !== 404)) { autorinProblem = "OneDrive ist gerade nicht erreichbar."; return; }
  const eTag = kopf.ok ? String((await kopf.json()).eTag || "") : "";
  if (kopf.ok && !ETAG_MUSTER.test(eTag)) { autorinProblem = "OneDrive hat unerwartet geantwortet."; return; }
  if (eTag && !(sync && sync.eTag === eTag)) {
    const cloud = await OD.graphLeise(pfad);
    if (!cloud || !AUTORIN_LISTEN.every((k) => Array.isArray(cloud[k]))) {
      autorinProblem = "Die Datei autorin.json in OneDrive ist nicht lesbar. Sie wird nicht überschrieben.";
      return;
    }
    const gleich = JSON.stringify(cloud) === JSON.stringify(autorinOhneSync(autorin));
    if (gleich) { await merken(eTag, cloud.geaendert, ""); fertig(); return; }
    if (!(sync && sync.unterwegs && sync.unterwegs === cloud.geaendert)) {
      // Ein offenes Blatt haelt Eintraege aus dem alten Objekt fest, dann spaeter.
      if (standGesperrt()) return;
      const stempel = autorin.geaendert;
      let nimmCloud = true;
      if (stempel && !(sync && sync.stand === stempel)) {
        const zeile = (a) => String(a.geaendert || "?").slice(0, 16).replace("T", " ") + " · " +
          AUTORIN_LISTEN.reduce((s, k) => s + (a[k] || []).length, 0) + " Einträge";
        nimmCloud = confirm("Die Autorin-Daten gibt es in zwei Fassungen.\n\n" +
          "OneDrive — " + zeile(cloud) + "\nDieses Gerät — " + zeile(autorin) + "\n\n" +
          "Die andere Fassung wird vorher in OneDrive gesichert.\n\n" +
          "OK = Fassung aus OneDrive nehmen\nAbbrechen = Fassung dieses Geräts behalten");
        const kopie = await sicherungSchreiben(AUTORIN_ORDNER() + "/cockpit-autorin-" +
          lokalIso().slice(0, 19).replace("T", "-").replace(/:/g, "") + ".json:/content", nimmCloud ? autorinOhneSync(autorin) : cloud);
        if (!kopie.ok) { autorinProblem = "Zwei Fassungen, Sicherung nicht möglich. Es wurde nichts ersetzt."; return; }
        // Waehrend des Wartens weitergearbeitet: nichts tauschen, neu vergleichen.
        if (standGesperrt() || autorin.geaendert !== stempel) return;
      }
      if (nimmCloud) {
        const neu = autorinAuffuellen(cloud);
        neu.sync = { konto: konto.id, pfad, eTag, stand: cloud.geaendert, unterwegs: "" };
        await idbSchreib("autorin", neu);
        if (standGesperrt() || autorin.geaendert !== stempel) return;
        autorin = neu;           // ohne await bis zum Zeichnen
        fertig(true);
        return;
      }
    }
  } else if (!autorin.geaendert || (eTag && sync.stand === autorin.geaendert)) { fertig(); return; }
  if (!eTag && m && m.konto !== konto.id) {
    autorinOffen = true;
    if (standGesperrt()) return;
    if (autorinFremdNein === konto.id || !confirm("Diese Autorin-Daten gehören zu einem anderen OneDrive-Konto.\n\n" +
        "Auch in diesem Konto (" + konto.name + ") sichern?")) {
      autorinFremdNein = konto.id;
      autorinProblem = "Nur auf diesem Gerät. Die Daten gehören zu einem anderen OneDrive-Konto.";
      return;
    }
  }
  if (!eTag && !(await autorinOrdnerAnlegen())) {
    autorinProblem = "Noch nicht in OneDrive gesichert, der Ordner „Autorin“ ließ sich nicht anlegen.";
    return;
  }
  const stand = autorinOhneSync(autorin);
  await merken(eTag, sync ? sync.stand : "", stand.geaendert);
  const wache = { eTag };
  // Neu anlegen nur, wenn wirklich noch nichts da ist (409, falls doch).
  const ok = await OD.graphPutLeise(pfad + (eTag ? "" : "?@microsoft.graph.conflictBehavior=fail"), stand, wache);
  if (!ok) {
    autorinProblem = "Noch nicht in OneDrive gesichert.";
    if (nochmal && (wache.status === 412 || wache.status === 409)) await autorinAbgleichEinmal(false);
    return;
  }
  await merken(wache.neu, stand.geaendert, stand.geaendert);
  if (autorin.geaendert === stand.geaendert) fertig();
}
function autorinStandText() {
  if (!kontoKennung()) return "Nur auf diesem Gerät gespeichert. Mit OneDrive verbunden wird es dort mitgesichert.";
  return autorinOffen ? autorinProblem || "Wird mit OneDrive abgeglichen …" : "In OneDrive gesichert.";
}
function autOffen(x) { return (x.todos || []).filter((t) => !t.fertig).length; }
function autTermin(iso) { return iso ? deDatum(iso) : "ohne Termin"; }
function nachTermin(a, b) {
  return String(a.termin || "9999").localeCompare(String(b.termin || "9999")) || nameVgl(a.titel || "", b.titel || "");
}
function koopFaellig(k) { return !k.archiv && ampel(k.termin, heuteNull()).klasse === "rot"; }
// Einen Schritt weiter; nach dem letzten wandert die Kooperation ins Archiv.
function koopWeiter(k, heute) {
  (k.verlauf = k.verlauf || []).push({ schritt: k.schritt, datum: heute });
  const tage = KOOP_SCHRITTE[k.schritt][1];
  k.schritt++;
  if (k.schritt >= KOOP_SCHRITTE.length) { k.archiv = true; k.termin = ""; }
  else k.termin = isoInTagen(tage);
}

function autKarte(pille, rechts, titel, kontext, ziel, rot) {
  const k = el("div", "karte block zugang tippbar" + (rot ? " ampel-rot" : ""));
  const kopf = el("div", "kopf");
  kopf.append(el("span", "pill", pille), el("span", null, rechts || ""));
  k.append(kopf, el("div", "titel", titel), el("div", "kontext", kontext));
  k.onclick = ziel;
  return k;
}
function autKnopf(text, tun, haupt) {
  const b = el("button", "chip" + (haupt ? " haupt" : ""), text);
  let zuletzt = -1000;
  b.onclick = (e) => {   // Doppeltipp: sonst zwei Eintraege oder zwei Schritte
    if (e.timeStamp - zuletzt < 500) return;
    zuletzt = e.timeStamp;
    tun();
  };
  return b;
}

// Ein Formular fuer alle vier Bereiche. felder: [Schluessel, Beschriftung, Art, Auswahl].
// zurueck: gesetzt, wenn schon ein Blatt offen ist. Dann wird das Formular eine
// Ebene DARIN (wie formularKnopf), sonst liefe die Zurueck-Geste danach ins
// Leere. Zeichnet das Blatt neu und liefert seinen Titel.
function autFormular(titel, felder, objekt, fertig, loeschen, zurueck) {
  const wrap = el("div");
  const lesen = felder.map(([key, label, art, auswahl]) => {
    const i = el(art === "wahl" ? "select" : art === "text" ? "textarea" : "input",
      art === "text" ? "suche" : "feld");
    if (art === "wahl") for (const [w, t] of auswahl) i.append(new Option(t, w));
    if (art === "datum") i.type = "date";
    i.setAttribute("aria-label", label);
    i.value = objekt[key] == null ? "" : String(objekt[key]);
    if (art === "wahl" && i.selectedIndex < 0) i.selectedIndex = 0;
    wrap.append(el("div", "stand", label), i);
    return () => [key, i.value.trim()];
  });
  const z = el("div", "chips");
  z.append(autKnopf("✓ Speichern", () => {
    const w = Object.fromEntries(lesen.map((l) => l()));
    if (!w[felder[0][0]]) { banner(felder[0][1] + " fehlt."); return; }
    Object.assign(objekt, w);
    fertig();
    autorinSpeichern();
    listeVeraltet = true;
    history.back();
  }, true));
  if (loeschen) z.append(autKnopf("🗑 Löschen", () => {
    if (!confirm(`„${objekt[felder[0][0]]}“ endgültig löschen?`)) return;
    loeschen();
    autorinSpeichern();
    listeVeraltet = true;
    if (zurueck) { sheetEbene = null; history.go(-2); } else history.back();
  }));
  wrap.append(z);
  if (!zurueck) { sheetOeffnen(titel, wrap); return; }
  const kopf = document.querySelector("#schleier .titel"), rumpf = document.querySelector("#schleier .sheet-inhalt");
  const alt = [...rumpf.childNodes];
  kopf.textContent = titel;
  rumpf.replaceChildren(wrap);
  sheetEbene = () => { rumpf.replaceChildren(...alt); kopf.textContent = zurueck(); };
  history.pushState({ sheet: true }, "");
}
function autEintrag(liste, titel, felder, objekt, neu, zurueck) {
  autFormular(titel, felder, objekt, () => { if (neu) autorin[liste].push(objekt); },
    neu ? null : () => { autorin[liste].splice(autorin[liste].indexOf(objekt), 1); }, zurueck);
}

function renderAutorin(teil) {
  const c = document.getElementById("inhalt");
  c.innerHTML = "";
  kopfzeile({ projekte: "Buchprojekte", marketing: "Marketing", blogger: "Buchblogger",
              koops: "Blogger-Kooperationen" }[teil] || "Autorin", true);
  if (!autorin) {
    c.append(el("div", "leerzustand", autorinFehler
      ? "Die Autorin-Daten ließen sich nicht laden: " + autorinFehler : "Autorin-Daten werden geladen …"));
    if (!autorinFehler) autorinLaden().then(render);
    return;
  }
  if (autorinOffen && !standGesperrt()) autorinAbgleich();
  if (teil === "projekte") return autProjekte(c, "buecher");
  if (teil === "marketing") return autProjekte(c, "marketing");
  if (teil === "blogger") return autBlogger(c);
  if (teil === "koops") return autKoops(c);
  const aktiv = (l) => autorin[l].filter((x) => !x.archiv);
  const offen = (l) => aktiv(l).reduce((s, x) => s + autOffen(x), 0);
  const faellig = autorin.koops.filter(koopFaellig).length;
  const geh = (z) => () => { location.hash = "#/buecher/" + z; };
  const stand = el("div", "stand", autorinStandText());
  stand.id = "autorin-stand";
  c.append(
    autKarte("Bücher", String(aktiv("buecher").length), "Buchprojekte",
      `${aktiv("buecher").length} aktiv · ${offen("buecher")} offene Punkte`, geh("projekte")),
    autKarte("Marketing", String(aktiv("marketing").length), "Marketing",
      `${aktiv("marketing").length} Projekte · ${offen("marketing")} offene Punkte`, geh("marketing")),
    autKarte("Bewertung", String(autorin.blogger.length), "Buchblogger",
      `${autorin.blogger.length} Blogger · ${autorin.blogger.filter((b) => !b.rating).length} ohne Bewertung`, geh("blogger")),
    autKarte("Wiedervorlage", String(faellig), "Blogger-Kooperationen",
      `${aktiv("koops").length} laufend · ${faellig} fällig`, geh("koops"), faellig > 0),
    stand);
}

// Buchprojekte und Marketing: gleiche Liste, gleiches Blatt.
const autFilter = { archiv: false, kategorie: "", suche: "", rating: "" };
function autKategorien() {
  return [...new Set([...autorin.buecher.filter((b) => !b.archiv).map((b) => b.titel),
    ...AUTORIN_KATEGORIEN, ...autorin.kategorien, ...autorin.marketing.map((m) => m.kategorie)])].filter(Boolean);
}
function autProjektFelder(art) {
  return art === "buecher"
    ? [["titel", "Buchtitel"], ["phase", "Phase", "wahl", BUCH_PHASEN.map((p) => [p, p])], ["termin", "Termin", "datum"]]
    : [["titel", "Projekt"], ["kategorie", "Kategorie", "wahl", autKategorien().map((k) => [k, k])], ["termin", "Termin", "datum"]];
}
function autProjekte(c, art) {
  const buch = art === "buecher";
  const z = el("div", "chips");
  z.append(autKnopf(buch ? "＋ Buchprojekt" : "＋ Projekt", () => autEintrag(art, buch ? "Neues Buchprojekt" : "Neues Projekt",
    autProjektFelder(art), { id: wpId(), todos: [], archiv: false }, true), true));
  if (!buch) z.append(autKnopf("＋ Kategorie", () => {
    const o = { name: "" };
    autFormular("Neue Kategorie", [["name", "Name"]], o, () => {
      if (!autKategorien().includes(o.name)) autorin.kategorien.push(o.name);
    });
  }));
  z.append(autKnopf(autFilter.archiv ? "← Aktive" : "Archiv", () => { autFilter.archiv = !autFilter.archiv; render(); }));
  c.append(z);
  if (!buch) {
    const f = chipFilter(autKategorien().map((k) => [k, k]), autFilter.kategorie,
      (w) => { autFilter.kategorie = w; }, render);
    f.className += " umbruch";
    c.append(f);
  }
  const liste = autorin[art].filter((x) => Boolean(x.archiv) === autFilter.archiv &&
    (buch || !autFilter.kategorie || x.kategorie === autFilter.kategorie)).sort(nachTermin);
  if (!liste.length) c.append(el("div", "leerzustand", autFilter.archiv ? "Das Archiv ist leer." : "Noch nichts angelegt."));
  for (const x of liste) c.append(autKarte(buch ? x.phase : x.kategorie, `${autOffen(x)} offen`, x.titel,
    `${autTermin(x.termin)} · ${x.todos.length - autOffen(x)} von ${x.todos.length} erledigt`,
    () => sheetAutProjekt(art, x), Boolean(x.termin && !x.archiv && ampel(x.termin, heuteNull()).tage < 0)));
}

function sheetAutProjekt(art, x) {
  const wrap = el("div");
  bau();
  sheetOeffnen(x.titel, wrap);
  function geaendert() { listeVeraltet = true; autorinSpeichern(); bau(); }
  function bau() {
    wrap.innerHTML = "";
    wrap.append(el("div", "stand", `${x.phase || x.kategorie} · ${autTermin(x.termin)}`));
    for (const t of x.todos) {
      const z = el("div", "wp-zeile" + (t.fertig ? " aut-fertig" : ""));
      const h = el("button", "wp-haken", t.fertig ? "☑" : "☐");
      h.setAttribute("aria-label", `${t.text} ${t.fertig ? "wieder öffnen" : "abhaken"}`);
      h.onclick = () => { t.fertig = !t.fertig; geaendert(); };
      const weg = el("button", "wp-haken", "✕");
      weg.setAttribute("aria-label", t.text + " entfernen");
      weg.onclick = () => { if (confirm(`„${t.text}“ entfernen?`)) { x.todos.splice(x.todos.indexOf(t), 1); geaendert(); } };
      z.append(h, el("span", "aut-text", t.text + (t.termin ? ` · ${deDatum(t.termin)}` : "")), weg);
      wrap.append(z);
    }
    const text = el("input", "feld"), termin = el("input", "feld");
    text.placeholder = "Neuer Punkt";
    text.setAttribute("aria-label", "Neuer Punkt");
    termin.type = "date";
    termin.setAttribute("aria-label", "Termin des Punkts (optional)");
    const plus = el("div", "chips");
    plus.append(autKnopf("＋ Punkt", () => {
      if (!text.value.trim()) { banner("Bitte einen Text eintragen."); return; }
      x.todos.push({ id: wpId(), text: text.value.trim(), termin: termin.value, fertig: false });
      geaendert();
    }));
    wrap.append(el("div", "stand", "Punkt hinzufügen"), text, termin, plus);
    if (art === "buecher") {
      const mk = autorin.marketing.filter((m) => !m.archiv && m.kategorie === x.titel);
      if (mk.length) wrap.append(el("div", "stand", "Marketing zu diesem Buch"));
      for (const m of mk) wrap.append(el("div", "kontext", `${m.titel} · ${autTermin(m.termin)} · ${autOffen(m)} offen`));
    }
    const z = el("div", "chips");
    z.append(autKnopf(x.archiv ? "↺ Aus dem Archiv holen" : "✓ Abschließen → Archiv", () => {
      if (!x.archiv && autOffen(x) && !confirm(`Noch ${autOffen(x)} Punkte offen. Trotzdem abschließen?`)) return;
      x.archiv = !x.archiv;
      listeVeraltet = true;
      autorinSpeichern();
      history.back();
    }, true), autKnopf("✎ Bearbeiten", () => {
      const alt = x.titel;
      autFormular("Bearbeiten", autProjektFelder(art), x, () => {
        // Der Buchtitel ist zugleich Kategorie im Marketing: mitziehen.
        if (art === "buecher") for (const mk of autorin.marketing) if (mk.kategorie === alt) mk.kategorie = x.titel;
        if (autFilter.kategorie === alt) autFilter.kategorie = x.titel;
      }, () => { autorin[art].splice(autorin[art].indexOf(x), 1); }, () => { bau(); return x.titel; });
    }));
    wrap.append(z);
  }
}

const BLOGGER_FELDER = [["name", "Name"], ["kanal", "Kanal (Link oder @Name)"], ["genre", "Genre"],
  ["follower", "Follower"], ["sterne", "Wie gut passt es?", "wahl", [["", "—"], ...[1, 2, 3, 4, 5].map((n) => [String(n), "⭐".repeat(n)])]],
  ["rating", "Rating", "wahl", [["", "noch keins"], ["A", "A"], ["B", "B"], ["C", "C"]]], ["notizen", "Notizen", "text"]];
function autBlogger(c) {
  const suche = el("input", "suche");
  suche.type = "search";
  suche.placeholder = "Suchen (Name, Genre …)";
  suche.value = autFilter.suche;
  const z = el("div", "chips");
  z.append(autKnopf("＋ Blogger", () => autEintrag("blogger", "Neuer Blogger", BLOGGER_FELDER, { id: wpId() }, true), true));
  const f = chipFilter([["A", "A"], ["B", "B"], ["C", "C"], ["ohne", "Ohne Rating"]], autFilter.rating,
    (w) => { autFilter.rating = w; }, zeichnen);
  const rumpf = el("div");
  suche.oninput = () => { autFilter.suche = suche.value; zeichnen(); };
  c.append(suche, z, f, rumpf);
  zeichnen();
  function zeichnen() {
    rumpf.innerHTML = "";
    const s = autFilter.suche.trim().toLowerCase();
    const liste = autorin.blogger.filter((b) => (!autFilter.rating || (b.rating || "ohne") === autFilter.rating) &&
      [b.name, b.genre, b.kanal, b.notizen].join(" ").toLowerCase().includes(s)).sort((a, b) => nameVgl(a.name, b.name));
    if (!liste.length) rumpf.append(el("div", "leerzustand", "Kein Blogger gefunden."));
    for (const b of liste) {
      const k = autKarte(b.genre || "ohne Genre", b.rating ? "Rating " + b.rating : "ohne Rating", b.name,
        [b.kanal, b.follower && b.follower + " Follower", b.sterne && "⭐".repeat(Number(b.sterne))].filter(Boolean).join(" · "),
        () => sheetAutBlogger(b));
      rumpf.append(k);
    }
  }
}
function sheetAutBlogger(b) {
  const wrap = el("div");
  bau();
  sheetOeffnen(b.name, wrap);
  function bau() {
    wrap.innerHTML = "";
    for (const [key, label] of BLOGGER_FELDER.slice(1)) if (b[key]) wrap.append(el("div", "stand", label), el("div", null,
      key === "sterne" ? "⭐".repeat(Number(b[key])) : b[key]));
    const laufend = autorin.koops.some((k) => k.blogger === b.id && !k.archiv);
    const z = el("div", "chips");
    const start = autKnopf("＋ Kooperation starten", () => {
      const buecher = autorin.buecher.filter((x) => !x.archiv);
      if (!buecher.length) { banner("Erst ein Buchprojekt anlegen."); return; }
      autEintrag("koops", "Kooperation mit " + b.name, [["buch", "Welches Buch?", "wahl", buecher.map((x) => [x.id, x.titel])],
        ["termin", "Anfragen am", "datum"]], { id: wpId(), blogger: b.id, schritt: 0, termin: isoInTagen(0), archiv: false }, true, () => { bau(); return b.name; });
    }, true);
    start.disabled = laufend;
    z.append(start, autKnopf("✎ Bearbeiten", () => autFormular("Bearbeiten", BLOGGER_FELDER, b, () => {},
      autorin.koops.some((k) => k.blogger === b.id) ? null : () => { autorin.blogger.splice(autorin.blogger.indexOf(b), 1); },
      () => { bau(); return b.name; })));
    wrap.append(z);
    if (laufend) wrap.append(el("div", "kontext", "Mit diesem Blogger läuft schon eine Kooperation."));
  }
}

function autKoops(c) {
  c.append(el("div", "chips"));
  c.lastChild.append(autKnopf(autFilter.archiv ? "← Laufende" : "Archiv", () => { autFilter.archiv = !autFilter.archiv; render(); }));
  const liste = autorin.koops.filter((k) => Boolean(k.archiv) === autFilter.archiv).sort(nachTermin);
  if (!liste.length) c.append(el("div", "leerzustand", autFilter.archiv ? "Das Archiv ist leer."
    : "Noch keine Kooperation. Du startest sie bei einem Buchblogger."));
  for (const k of liste) {
    const b = autorin.blogger.find((x) => x.id === k.blogger), buch = autorin.buecher.find((x) => x.id === k.buch);
    const a = ampel(k.termin, heuteNull());
    const titel = b ? b.name : "Blogger gelöscht";
    const karte = autKarte(buch ? buch.titel : "Buch gelöscht", k.archiv ? "fertig" : `Schritt ${k.schritt + 1} von ${KOOP_SCHRITTE.length}`,
      titel, k.archiv ? "Abgeschlossen" : `${KOOP_SCHRITTE[k.schritt][0]} · ${k.termin ? deDatum(k.termin) + " — " : ""}${a.text}`,
      () => sheetAutKoop(k, titel));
    if (!k.archiv) karte.classList.add("ampel-" + a.klasse);
    c.append(karte);
  }
}
function sheetAutKoop(k, titel) {
  const wrap = el("div");
  KOOP_SCHRITTE.forEach(([name], i) => {
    const v = (k.verlauf || []).find((x) => x.schritt === i);
    wrap.append(el("div", "stand", `${v ? "☑" : i === k.schritt ? "▶" : "☐"} ${name}${v ? " · " + v.datum : ""}`));
  });
  const ende = () => { listeVeraltet = true; autorinSpeichern(); history.back(); };
  const z = el("div", "chips");
  if (!k.archiv) {
    const termin = el("input", "feld");
    termin.type = "date";
    termin.value = k.termin;
    termin.setAttribute("aria-label", "Nächster Termin");
    wrap.append(el("div", "stand", "Nächster Termin"), termin);
    z.append(autKnopf("✓ " + KOOP_SCHRITTE[k.schritt][0], () => { koopWeiter(k, deDatum(isoInTagen(0))); ende(); }, true),
      autKnopf("Termin speichern", () => { k.termin = termin.value; ende(); }),
      autKnopf("Beenden → Archiv", () => { if (confirm("Kooperation beenden?")) { k.archiv = true; ende(); } }));
  } else z.append(autKnopf("🗑 Löschen", () => {
    if (!confirm("Diese Kooperation endgültig löschen?")) return;
    autorin.koops.splice(autorin.koops.indexOf(k), 1);
    ende();
  }));
  z.className += " umbruch";
  wrap.append(z);
  sheetOeffnen(titel, wrap);
}

function renderFehler() {
  kopfzeile("Cockpit", true);
  const c = document.getElementById("inhalt");
  c.innerHTML = "";
  c.append(el("div", "leerzustand",
    "daten/snapshot.json nicht gefunden oder ungültig (" + ladefehler +
    "). Erst export_snapshot.py laufen lassen oder Update drücken."));
}

// ------------------------------------------------------------------ Router

function render() {
  sheetEntfernen(); // beim Ansichtswechsel darf kein Sheet haengenbleiben
  // Kennzahlen frisch aus dem Datenstand (v87). Hier statt an den
  // Datenquellen, weil render() nach JEDER Änderung läuft - auch nach
  // "✓ erledigt" (listeVeraltet) und nach dem OneDrive-Abgleich.
  kpiNachrechnen();
  leisteZeichnen();
  // v228: der Wochenplan braucht nur den Datenstand, nicht den Snapshot -
  // deshalb VOR der !snap-Sperre (sonst Fehlerbild auf frischem Geraet).
  if (location.hash === "#/wochenplan") { renderWochenplan(); return; }
  // Autorin hat eine eigene Datenbank und braucht keinen Snapshot.
  if (location.hash === "#/buecher" || location.hash.startsWith("#/buecher/")) {
    renderAutorin(location.hash.slice(10)); return;
  }
  if (!snap) {
    // Ohne Daten muss die Startseite erreichbar bleiben, sonst kommt man
    // nie an die OneDrive-Anmeldung (Henne-Ei auf frischem Geraet).
    if (location.hash && location.hash !== "#/") { renderFehler(); return; }
    renderCockpit(); return;
  }
  const h = location.hash;
  if (h.startsWith("#/ugc/")) {
    renderGruppe(decodeURIComponent(h.slice("#/ugc/".length)));
  } else if (h === "#/pitchliste") {
    renderPitchliste();
  } else if (h === "#/kundenauftraege") {
    renderKundenauftraege();
  } else if (h === "#/kundenpflege") {
    renderKundenpflege();
  } else if (h === "#/nutzungsrechte") {
    renderNutzungsrechte();
  } else if (h === "#/brandrating") {
    renderBrandrating();
  } else if (h === "#/scanner") {
    renderScanner();
  } else if (h === "#/preise") {
    renderPreise();
  } else if (h === "#/ugc") {
    renderUgc();
  } else {
    renderCockpit();
  }
}

// ------------------------------------------------- Datenstand (Phase 4)
// Rohdaten-Master (datenstand.py): Marken, Events, Pitchliste, Kerninfos.
// Die Anzeige laeuft weiterhin ueber den Snapshot - hier wird der Stand
// nur bezogen und aufs Geraet gesichert (IndexedDB). Das ist das
// Fundament fuer Phase 4/5: App haelt die Daten selbst, auch offline.

let datenstand = null;
let datenstandQuelle = "";
// Datenbank-Ordner in OneDrive: hier liegen snapshot.json, datenstand.json und
// die datierten Backups. Seit v71 einstellbar (Tobias 04.09.) - bei Andrea
// existiert "/Apps/Cockpit" nicht, ihre Schreibversuche liefen ins Leere und
// die App meldete trotzdem Erfolg. Graph legt fehlende Ordner beim PUT NICHT
// an, ein 404 ist endgueltig. Geraete-Einstellung wie der Book-Pfad.
const DATEN_BASIS_STD = "/UGC/App/Datenbank";

function datenBasis() {
  const roh = String(einst.datenPfad || DATEN_BASIS_STD).trim()
    .replace(/^\/+|\/+$/g, "");
  return "/me/drive/root:/" + (roh || DATEN_BASIS_STD.replace(/^\//, ""));
}
const OD_DATENSTAND = () => datenBasis() + "/datenstand.json:/content";
const OD_SNAPSHOT = () => datenBasis() + "/snapshot.json:/content";

// Sicherungs-Ordner (v105, Tobias 11.09.: "Ich will in Datenbank eigtl nur
// snapshot und datenbestand sehen"). Am 11.09. lagen dort 21 Sicherungen
// gegen 2 echte Dateien. Der Ordner /UGC/App/Backups existiert seit dem
// 06.09. und war bis dahin leer - das ist der vorgesehene Platz.
// Einstellbar wie die anderen beiden Pfade, aus demselben Grund: bei Andrea
// sieht die Ordnerstruktur anders aus als bei Tobias.
const SICHERUNG_BASIS_STD = "/UGC/App/Backups";

// Wie viele Sicherungen im Ordner bleiben (Tobias 11.09.): "Alles was
// aelter als 24 Stunden ist, ist eh veraltet, und alles was innerhalb von
// 24 Stunden passiert, daran erinnert sich Andrea." Die Versionssicherung
// der LAUFENDEN Version zaehlt nicht mit und wird nie geloescht - sie ist
// der einzige Weg zurueck aus einem missratenen Update.
const SICHERUNGEN_MAX = 4;

function sicherungBasis() {
  const roh = String(einst.sicherungsPfad || SICHERUNG_BASIS_STD).trim()
    .replace(/^\/+|\/+$/g, "");
  return "/me/drive/root:/" + (roh || SICHERUNG_BASIS_STD.replace(/^\//, ""));
}

// ------------------------------------------- Erledigt-Knopf (Phase 5)

// Kadenz (Andrea, 29.08.): Pitch→FU1 +5, FU1→FU2 +5, FU2→FU3 +10 Tage,
// nach FU3 +90 Tage Pause bis "Neuer Pitch". Standardwerte — pro Marke
// überschreibbar (m.intervalle, gesetzt beim Ändern des Abstands).
// "eigen" seit v160: ein eigener Schritt bekommt einen EIGENEN Abstand.
// Ohne ihn liefe eine geaenderte Tagezahl in intervalle.fu1 und verstellte
// still die Pitch-Kadenz dieser Marke.
const KADENZ_STD = { fu1: 5, fu2: 5, fu3: 10, pause: 90, eigen: 5 };

// Platzhalter fuer "danach kommt wieder ein eigener Schritt, den Text
// trage ich gleich ein" (Review-Fund zu v160).
//
// Hier stand erst ein leerer String. Der ist aber schon vergeben: LEER
// heisst in naechsterSchritt() "frische Marke, noch kein Schritt" und
// faellt auf Pitch zurueck. Damit las sich eine Marke mit voller
// Historie nach dem Abhaken wie ein unberuehrter Neuzugang - samt
// freigeschaltetem Knopf "✓ Pitch erledigt". Ein Druck darauf haette
// einen Pitch erfunden und die Kadenz zurueckgesetzt: genau die Falle,
// die T4 schliessen sollte, durch die Hintertuer.
//
// Der Text muss selbst als eigener Schritt durchgehen, also keins der
// vier Schluesselwoerter enthalten. "Eigener Schritt" tut das und ist
// zugleich lesbar, wenn Andrea ihn nie ersetzt - dann steht in der
// Liste eine ehrliche Unfertigkeit statt einer falschen Tatsache.
const SCHRITT_OFFEN = "Eigener Schritt";

// Die Erkennungsmarke fuer Andreas eigenen Schritt - EINE Regel fuer drei
// Leser: naechsterSchritt() (was wird abgehakt), klassifiziereAktion() (was
// steht im Word) und klassifiziere_aktion() in ugc_core.py (der PC-Weg).
//
// Warum ein Ausdruck und kein startsWith("schritt:"): beide Gegenpruefer
// haben am 25.09. unabhaengig denselben Fall gefunden. Andrea tippt
// "Schritt : Rueckruf" - Leerzeichen vor dem Doppelpunkt, im Deutschen eine
// haeufige Gewohnheit. Mit startsWith() bricht die Marke, der Text faellt
// auf "Pitch" zurueck, und dieser erfundene Pitch nullt ueber v170/Z1 den
// Follow-up-Zaehler. Genau der Schaden, den v172 verhindern soll.
// Toleriert wird deshalb: Leerraum vorne, Leerraum um den Doppelpunkt,
// Gross-/Kleinschreibung. NICHT toleriert: ein anderes Wort - die Marke
// muss eine Marke bleiben.
const SCHRITT_MARKE = /^\s*schritt\s*:\s*/i;

// Ein eigener Schritt, aus nacktem Text gebaut. EINE Stelle, ZWEI Wege
// dorthin: ein Text, der die Marke schon traegt (dann ist sie abgezogen),
// und ein Freitext ohne jedes Schluesselwort. Beide muessen dasselbe
// ergeben, sonst haengt das Verhalten daran, wie der Text hereinkam.
//
// `status` traegt den NACKTEN Text (das sieht Andrea in der Pitchliste),
// `aktion` die markierte Fassung (das steht im Word und im Ereignis).
function eigenerSchritt(text) {
  const t = String(text == null ? "" : text).trim();
  // Der Platzhalter wird nachsichtig verglichen: "eigener schritt" oder
  // "Eigener  Schritt" sind derselbe Nicht-Eintrag. Ohne die Nachsicht
  // landete eine Tippvariante als echter Schritt im Word (Codex, 25.09.).
  const offen = !t || t.toLowerCase().replace(/\s+/g, " ")
                       === SCHRITT_OFFEN.toLowerCase();
  return { typ: "EigenerSchritt",
    aktion: offen ? SCHRITT_OFFEN : "Schritt: " + t,
    status: offen ? SCHRITT_OFFEN : t,
    zaehlt: false, kontakt: true, ereignis: !offen,
    ereignisTyp: "Eigen", naechste: "", key: "eigen" };
}

// Was wird erledigt und was folgt darauf? aktion = fällige naechste_aktion
// aus der Pitchliste, pos = Follow-ups seit dem letzten Pitch.
// Was bisher als Pitch-Herkunft in den Books steht - als Vorschlagsliste.
// Andrea hat die Texte selbst geschrieben ("Ueber Bewerberformular auf der
// Homepage", "Pitch per E-Mail"); die App soll ihre Sprache uebernehmen
// statt eine eigene zu erfinden. Deckel bei 30, damit die Liste bedienbar
// bleibt. "Pitch" und "Neuer Pitch" fliegen raus - das sind keine
// Herkuenfte, sondern der Standardfall.
function pitchHerkuenfte() {
  const werte = new Set();
  for (const m of (datenstand ? datenstand.marken : [])) {
    for (const e of (m.events || [])) {
      if (e.typ !== "Pitch") continue;
      const t = String(e.aktion || "").trim();
      if (!t || t === "Pitch" || t === "Neuer Pitch") continue;
      // Der Praefix, den die App selbst setzt, gehoert nicht in den Vorschlag
      werte.add(t.replace(/^(Neuer )?Pitch\s*[—-]\s*/i, "").trim());
    }
  }
  werte.delete("");
  return [...werte].sort(nameVgl).slice(0, 30);
}

// "follow" im Text macht aus einem Pitch beim naechsten Import einen
// Follow-up (ugc_core.klassifiziere_aktion: 'follow' im Text -> FollowUp).
// Eine Herkunft wie "nach Follow-up-Anfrage" wuerde die Kennzahlen also
// still verfaelschen. Deshalb hier abfangen statt hinterher suchen.
function herkunftUnzulaessig(text) {
  return String(text || "").toLowerCase().includes("follow");
}

function naechsterSchritt(aktion, pos) {
  const roh = String(aktion || "");
  // Traegt der Text die Marke, ist er ein eigener Schritt - VOR allen
  // Schluesselwoertern. Ohne diesen Vorrang waere "Schritt: Follow-up-Mail
  // aufsetzen" beim Abhaken ein Follow-up (Zaehler steigt), waehrend der
  // Import dieselbe Zeile als "Eigen" liest: zwei Wahrheiten fuer einen
  // Text. Gefunden von Codex, 25.09.
  //
  // Die Marke wird ABGEZOGEN, nicht nur erkannt. Sonst entsteht beim
  // naechsten Abhaken "Schritt: Schritt: Kunde anrufen" - und der Weg
  // dorthin ist kurz: das Termin-Fenster zeigt "Zuletzt eingetragen:
  // Schritt: ..." (app.js, bereichErledigen), also genau den Text, den
  // man wieder eintraegt. Doppelt, dann dreifach, ohne Deckel.
  if (SCHRITT_MARKE.test(roh)) {
    return eigenerSchritt(roh.replace(SCHRITT_MARKE, ""));
  }
  const a = roh.toLowerCase();
  // ---------------------------------- Die Kadenz hat genau drei Follow-ups
  // Andreas Regel (doku/Anleitung Pitchliste.md): Pitch -> FU1 -> FU2 -> FU3
  // -> 90 Tage Pause -> Neuer Pitch. Ein VIERTES Follow-up gibt es nicht.
  //
  // Hier stand `Math.min(pos + 1, 3)`. Der Deckel hat die Regel nicht
  // durchgesetzt, sondern verschluckt: ab pos >= 3 kam wieder "Follow up 3"
  // heraus - dieselbe Nummer ein zweites Mal, neue Zeile im Brand-Book,
  // Zaehler auf 4. Gefunden am 25.09. an "Faroel Naturseife": Pitch, FU1,
  // FU2, FU3, eigener Schritt, FU3.
  //
  // Die Falle ist AELTER als v172, dort war sie nur unerreichbar - nach FU3
  // setzt die Kadenz von selbst "Neuer Pitch". Erreichbar ist sie ueber
  // jeden Weg, der "Follow up" VON HAND in die Pitchzeile schreibt: die
  // Chip-Auswahl nach einem eigenen Schritt (v172) und "✎ Termin aendern"
  // (v113). Am echten Bestand gemessen (25.09., 118 Marken): 12 Marken
  // tragen "Follow up" als naechste Aktion, bei 3 davon stand pos schon auf
  // 3 - dort war ein Klick auf "erledigt" ein viertes Follow-up.
  //
  // Der Guard sitzt HIER und nicht nur an den Chips: beide Handwege und der
  // Excel-Altbestand laufen durch diese eine Funktion. Eine Sperre nur an
  // der Bedienung waere das Pflaster auf dem Symptom.
  //
  // KEIN eigener return: der faellt bis zum Pitch-Zweig am Ende durch, damit
  // es bei EINEM Pitch-Objekt bleibt. Zwei Kopien waeren die Vorlage dafuer,
  // dass in sechs Monaten die eine gepflegt wird und die andere nicht.
  const fuErschoepft = a.includes("follow") && pos >= 3;
  if (a.includes("follow") && !fuErschoepft) {
    const nr = pos + 1;   // durch den Guard oben immer 1, 2 oder 3
    return {
      typ: "FollowUp", aktion: "Follow up " + nr, status: "Follow up",
      zaehlt: true, kontakt: true,
      naechste: nr < 3 ? "Follow up" : "Neuer Pitch",
      key: nr === 1 ? "fu2" : nr === 2 ? "fu3" : "pause",
    };
  }
  // Creatorpool-Prüfung (16.09.): zählt als KONTAKT, aber NICHT als
  // Follow-up. Deshalb zaehlt:false - "zaehlt" erhöht weiter unten
  // pitchliste.zaehler, und das ist der Follow-up-Zähler. Mit true
  // stünde nach einer Prüfung "Follow-ups: 3", obwohl keines war.
  // Erkennung wortgleich zu klassifiziere_aktion() in ugc_core.py.
  if (a.includes("creatorpool")) {
    return { typ: "Creatorpool", aktion: "Creatorpool",
      status: "Creatorpool", zaehlt: false, kontakt: true,
      naechste: "Creatorpool", key: "fu1" };
  }
  // "Rückantworten prüfen" zählt weder in Historie noch KPI (14.09.,
  // bestätigt Tobias 26.09.: "eigener Schritt ohne Wertung").
  // kontakt:false unterdrückt das Ereignis, ereignis:false (v175) auch die
  // Word-Zeile. Bis v174 fehlte das zweite: die Zeile landete im Book, und
  // klassifiziereAktion() las sie beim nächsten Import als PITCH (Backlog 40).
  // ABSICHTLICH eng: nur "rückantwort", NICHT "rückmeldung". Andreas
  // Freitexte ("Warten auf Rückmeldung") verhalten sich damit wie
  // bisher; eine Umdeutung bestehender Daten wäre eine stille
  // Verhaltensänderung an 3 Marken im Bestand.
  if (a.includes("rückantwort") || a.includes("rueckantwort")) {
    return { typ: "Ruecksprache", aktion: "Rückantworten prüfen",
      status: "Rückantworten prüfen", zaehlt: false, kontakt: false,
      ereignis: false, naechste: "Rückantworten prüfen", key: "fu1" };
  }
  // ------------------------------------------- Andreas eigener Schritt (T4)
  // Bis v159 fiel JEDER unbekannte Freitext in den Pitch-Zweig darunter.
  // Stand "Angebot nachfassen" als naechster Schritt, hiess der Knopf
  // trotzdem "✓ Pitch erledigt" - ein Klick darauf verlor den Text, zaehlte
  // einen Pitch und warf die Kadenz von Follow up 2 auf Follow up 1 zurueck.
  // Die Falle stand seit dem 12.09. bewusst offen ("erst bauen, wenn der
  // Fall eintritt"); Tobias hat sie am 24.09. schliessen lassen.
  //
  // Erkannt wird NEGATIV: alles, was keins der VIER Schluesselwoerter
  // traegt ("follow", "creatorpool", "rueckantwort" oben, "pitch" hier)
  // und nicht leer ist. Das ist der einzige Weg, der ohne eine Liste
  // erlaubter Woerter auskommt - Andrea soll schreiben duerfen, was sie
  // will.
  //
  // Am Bestand gemessen (24.09., 59 Marken mit Pitchzeile): 34x "Neuer
  // Pitch", 13x "Follow up", 6x "Rückantworten prüfen", 3x "Pitch",
  // 2x "Creatorpool" - und GENAU EINE, die hier neu landet: "Briefing".
  // Die galt bis heute als Pitch. Eine Umdeutung, ja, aber in die richtige
  // Richtung, und Tobias hat sie ausdruecklich mitlaufen lassen.
  //
  // LEER bleibt Pitch: eine frische Marke ohne Eintrag ist kein eigener
  // Schritt, sie hat nur noch keinen.
  //
  // kontakt und ereignis sind hier GETRENNT - bis v160 entschied `kontakt`
  // ueber beides:
  //   kontakt:true  -> "letzter Kontakt" wird auf heute gesetzt
  //   ereignis:true -> Eintrag in der Historie UND Zeile im Word
  //
  // v160 hatte `ereignis` hart auf false, mit dieser Begruendung: der
  // Import ERSETZT die Ereignisse aus dem Word, ein Ereignis das nur in
  // der App steht waere beim naechsten Lauf lautlos weg. Die Begruendung
  // stimmt - nur war die Schlussfolgerung zu kurz. Richtig ist die andere
  // Haelfte des Satzes: "entweder es steht im Word - dann muessen beide
  // Leser es kennen". Genau das macht v172 (Tobias, 25.09.).
  //
  // Das Praefix "Schritt: " ist die Erkennungsmarke fuer beide Leser.
  // Ohne sie faellt der Freitext in klassifiziereAktion() auf "Pitch"
  // zurueck, und ueber v170/Z1 nullt dieser erfundene Pitch den
  // Follow-up-Zaehler. Warum eine Marke und keine Negativ-Regel ("alles
  // Unbekannte ist ein eigener Schritt"): am Bestand gemessen (25.09.,
  // 197 Ereignisse) stehen dort 5 echte Erstkontakte als Freitext ohne
  // Schluesselwort ("Bewerberformular ausgefuellt", "Registrierung im
  // Bewerberformular", ...). Die MUESSEN Pitch bleiben.
  //
  // ereignisTyp statt typ: `typ` gehoert dem Pending-Namensraum -
  // bereichErledigen() prueft s.typ === "EigenerSchritt", und das ist der
  // GEPLANTE Schritt. Der Ereignistyp ist ein anderer Begriff. Stuenden
  // beide unter einem Namen, saehe die App vor dem Import etwas anderes
  // als danach - und genau das soll v172 ja abstellen.
  //
  // Steht noch der Platzhalter (SCHRITT_OFFEN), bleibt alles wie in v160:
  // kein Ereignis, keine Zeile. Eine Zeile "Schritt: Eigener Schritt"
  // waere fuer Andrea kein Gewinn, sondern Fuellmaterial (Tobias, 25.09.).
  //
  // `naechste` bleibt LEER: was nach einem eigenen Schritt kommt, weiss
  // nur Andrea. bereichErledigen() fragt sie, bevor der Knopf aufgeht.
  //
  // !fuErschoepft ist Pflicht: "Follow up" bei pos >= 3 wuerde hier sonst
  // als Freitext durchgehen und zu einem EIGENEN Schritt namens "Follow up"
  // werden - schlimmer als das doppelte FU3, weil der Text dann auch noch
  // ins Word wandert.
  if (!fuErschoepft && a.trim() && !a.includes("pitch")) {
    return eigenerSchritt(roh);
  }

  return { typ: "Pitch",
    // fuErschoepft: die Marke hatte ihren Zyklus, es ist ein NEUER Pitch -
    // nicht der erste. Sonst hiesse der Knopf "✓ Pitch erledigt" an einer
    // Marke mit voller Historie.
    aktion: fuErschoepft || aktion === "Neuer Pitch" ? "Neuer Pitch" : "Pitch",
    status: "Pitch", zaehlt: false, kontakt: true,
    naechste: "Follow up", key: "fu1" };
}

// Position im aktuellen Zyklus: FollowUp-Events zählen, Pitch setzt zurück.
// Ohne Events (Marke nur in der Pitchliste): Zähler-Spalte als Näherung.
// v177 (Tobias, 26.09.): "Follow up" als naechster Schritt sagt nicht, der
// wievielte. Gespeichert bleibt das schlichte "Follow up" - Excel und die
// PC-Werkzeuge lesen den Text. Nur die ANZEIGE nennt die Nummer, und zwar
// ueber naechsterSchritt(): dieselbe Rechnung, die der Erledigt-Knopf
// eintraegt. Nach Follow up 3 steht dort deshalb "Neuer Pitch".
function schrittAnzeige(aktion, m) {
  if (!m || !/^follow[ -]?up$/i.test(String(aktion || "").trim())) return aktion;
  return naechsterSchritt(aktion, fuSeitPitch(m)).aktion;
}

function fuSeitPitch(m) {
  // CHRONOLOGISCH wie folgeSeitPitch() (Großtest, Codex C3-F2): gezaehlt
  // wurde nach der Reihenfolge im Array. Ein nachgetragener aelterer Pitch
  // am Ende setzte den Zaehler auf 0 - danach waere ein viertes Follow-up
  // moeglich gewesen. Sortiert wird nur, wenn ALLE ein lesbares Datum haben -
  // sonst bleibt die Reihenfolge wie bisher (ein undatiertes Ereignis hat
  // keinen Platz auf der Zeitachse). Ohne Ereignisse: gespeicherter Zaehler.
  const ev = m.events || [];
  if (!ev.length) return parseInt((m.pitchliste || {}).zaehler, 10) || 0;
  const zaehlt = ev.filter((e) => e && (e.typ === "Pitch" || e.typ === "FollowUp"));
  const datiert = zaehlt.length > 0 && zaehlt.every((e) => datumWert(e.datum) < 1e12);
  if (datiert) return folgeSeitPitch(ev, m.kundenauftragHistorie);
  let pos = 0;
  for (const e of zaehlt) pos = e.typ === "Pitch" ? 0 : pos + 1;
  return pos;
}

// Erledigt eintragen: Event anhängen + Pitchlisten-Felder fortschreiben,
// exakt wie Andrea es von Hand macht (Ablauf 8). Der Stand davor wandert
// nach letzteAktion, damit Rückgängig ihn 1:1 wiederherstellen kann.
// Der Parameter zielDatum (v95) ist mit v117 entfallen - das Feld "Einmalig
// auf ein Datum legen" ist ausgebaut. Wer einen eigenen Termin will, nimmt
// "✎ Termin ändern" (terminSetzenDaten), das denselben Zweck erfuellt und
// dabei termin_hand setzt.
// Datenteil "Termin-Dialog" (v113, Andrea 09.09.: "Naechster Schritt und
// Termin von Hand ueberschreiben"). Aendert die PENDING naechste Aktion,
// ohne etwas als erledigt einzutragen.
//
// Die Kadenz (m.intervalle) bleibt unangetastet - dieselbe Regel wie beim
// Datumsfeld aus v95: wer einmal bis nach dem Urlaub schiebt, soll sich
// damit keine neue Dauerkadenz setzen.
//
// termin_hand kennzeichnet den Termin als VON ANDREA gesetzt. Das ist der
// Unterschied zu einem Termin aus dem alten Excel-Import, und nur deshalb
// kann pitchNachrechnen() spaeter gefahrlos laufen: es laesst gekennzeichnete
// Zeilen in Ruhe. Vorher waere die Unterscheidung nur aus dem Zeitstempel
// ABLEITBAR gewesen - und Ableitungen aus Zeitstempeln haben am 11./12.09.
// dreimal danebengelegen.
function terminSetzenDaten(m, aktion, datum, jetzt) {
  const p = m && m.pitchliste;
  if (!p) return false;
  if (!aktion && !datum) return false;
  if (aktion) p.naechste_aktion = aktion;
  if (datum) {
    p.datum_naechste_aktion = datum;
    p.termin_hand = true;
  }
  p.geaendert = jetzt;
  // Ab hier beschreibt ein offener Ruecknahmepunkt einen Stand, den es nicht
  // mehr gibt (v131). Ohne diese Zeile nahm "Rueckgaengig" den Hand-Termin mit.
  ruecknahmeEntwerten(m);
  listeVeraltet = true;
  return true;
}

// Ein Ruecknahmepunkt gilt fuer GENAU den Stand, aus dem er entstanden ist.
// Wird die Marke danach weiterbearbeitet, beschreibt er einen Zustand, den es
// nicht mehr gibt - und ein Klick auf "Rueckgaengig" wirft die spaetere Arbeit
// mit weg.
//
// Gefunden am 16.09. bei der Zustandspruefung (Codex-Gegenpruefung), beide
// Auspraegungen am echten Bestand nachgemessen:
//
//   letzteAktion (aus erledigen)         wurde von terminSetzenDaten nicht
//     entwertet -> das Zurueckrollen auf la.vorher nahm den von Andrea
//     gesetzten Termin mit. 6 Marken trugen einen solchen Termin.
//   letztesBook (aus bookBefuelltDaten)  wurde von erledigen nicht entwertet
//     -> bookRueckgaengig setzte m.pitchliste = null, obwohl inzwischen ein
//     Pitch-Event dranhing. Stand scharf: Ultrahuman, ein Klick entfernt.
//
// EINE Funktion fuer beide Wege, von beiden Seiten gerufen. Zwei getrennte
// Pflaster waeren die Vorlage dafuer, dass in sechs Monaten der eine Weg
// repariert wird und der andere nicht - genau das ist diesem Projekt mit der
// v56-Regel und bookCTag passiert (v130).
function ruecknahmeEntwerten(m) {
  if (!m || !datenstand) return 0;
  const k = schluessel(m.name);
  let weg = 0;
  if (datenstand.letzteAktion &&
      schluessel(datenstand.letzteAktion.name) === k) {
    delete datenstand.letzteAktion;
    weg++;
  }
  if (datenstand.letztesBook &&
      schluessel(datenstand.letztesBook.name) === k) {
    delete datenstand.letztesBook;
    weg++;
  }
  if (weg) logZeile("ruecknahme-entwertet", { marke: m.name, punkte: weg });
  return weg;
}

function erledigen(m, s, tage, standard) {
  const jetzt = lokalIso();
  const heute = deDatum(isoInTagen(0));
  // ZUERST entwerten, dann den eigenen Punkt setzen (v131). Ein offenes
  // letztesBook dieser Marke wuerde sonst weiterhin anbieten, die Pitchliste
  // auf null zu setzen - mit dem Event, das gleich darunter entsteht.
  ruecknahmeEntwerten(m);
  datenstand.letzteAktion =
    { name: m.name, aktion: s.aktion, zeit: jetzt, vorher: { ...m.pitchliste },
      // A7 (Audit 17.09.): merkt sich, dass gleich KEIN Ereignis entsteht.
      // rueckgaengig() sucht sonst eines, findet keins und verweigert -
      // der Punkt blieb als Leiche stehen. Siehe dort.
      ohneEreignis: s.kontakt === false || s.ereignis === false,
    // v160: ein eigener Schritt schreibt NICHTS ins Book - die Gegenbuchung
    // beim Rueckgaengig muss das wissen, sonst laedt sie das Book herunter,
    // um eine Zeile zu entfernen, die nie geschrieben wurde.
    ohneBook: s.ereignis === false,
      // datum mitfuehren, weil es ohne Ereignis nirgends sonst steht:
      // rueckgaengig() braucht es, um die Zeile im Brand-Book wieder
      // herauszunehmen. Der normale Weg holt es aus dem Ereignis.
      datum: heute };
  // Kein Ereignis bei einem Nicht-Kontakt (16.09.): "Rückantworten
  // prüfen" soll weder in der Historie noch in der KPI auftauchen.
  // s.kontakt !== false statt s.kontakt: ein altes s ohne das Feld
  // (z.B. aus einem gespeicherten Rückgängig-Stand) verhält sich dann
  // wie bisher, statt still das Ereignis zu verschlucken.
  // s.ereignis === false (v160, eigener Schritt): KEIN Ereignis, aber
  // trotzdem Kontakt - "letzter Kontakt" weiter unten wird gesetzt. Bis
  // hierher entschied `kontakt` ueber beides; getrennt werden mussten sie,
  // weil ein App-eigenes Ereignis den naechsten Word-Import nicht ueberlebt.
  if (s.kontakt !== false && s.ereignis !== false) {
    // s.ereignisTyp statt s.typ (v172): beim eigenen Schritt heisst der
    // GEPLANTE Schritt "EigenerSchritt", das ENTSTANDENE Ereignis "Eigen".
    // klassifiziereAktion() liest die Word-Zeile spaeter als "Eigen" -
    // stuende hier s.typ, truege derselbe Vorgang vor und nach dem Import
    // zwei verschiedene Typen, und die Historie spraenge bei jedem Lauf.
    (m.events = m.events || []).push(
      { typ: s.ereignisTyp || s.typ, datum: heute, aktion: s.aktion,
        positiv: "" });
  }
  // termin_hand wird hier GELOESCHT (v116/v117), und das ist zwingend:
  // Dieses Datum kommt aus der Kadenz, darf also von pitchNachrechnen()
  // nachgerechnet werden. v113 setzte den Merker, niemand loeschte ihn -
  // eine Marke waere nach EINEM Handtermin auf Dauer vom Nachrechnen
  // ausgenommen gewesen, auch nach zwanzig normalen Follow-ups.
  // Gesetzt wird er nur noch in terminSetzenDaten() ("✎ Termin ändern").
  // Kommentar steht ABSICHTLICH hier und nicht im Objekt: der
  // Stempel-Waechter in test_invarianten.js prueft "geaendert:" nur in den
  // 8 Zeilen nach dem Schreibzugriff.
  // letzter_kontakt wird nur bei echtem Kontakt fortgeschrieben (16.09.):
  // eine Rückantworten-Prüfung ist keiner, sonst behauptete die Pitchliste
  // einen Kontakt, den es nie gab. Kommentar steht hier oben und NICHT im
  // Objekt - aus demselben Grund wie der Absatz darüber: der Stempel-Wächter
  // sucht "geaendert:" nur in den 8 Zeilen nach dem Schreibzugriff.
  const kontaktDatum = s.kontakt !== false ? heute : m.pitchliste.letzter_kontakt;
  Object.assign(m.pitchliste, {
    status: s.status,
    letzter_kontakt: kontaktDatum,
    naechste_aktion: s.naechste,
    datum_naechste_aktion: isoInTagen(tage),
    termin_hand: false,
    geaendert: jetzt,
  });
  if (s.zaehlt) {
    m.pitchliste.zaehler = String(
      (parseInt(datenstand.letzteAktion.vorher.zaehler, 10) || 0) + 1);
  } else if (s.typ === "Pitch" && !kadenzStill(m)) {   // v234: nur Gespraech friert
    // Z1 (gefunden 24.09. an "7 Hauben", gebaut als v170): Ein neuer Pitch
    // faengt die Kadenz von vorne an - also muss der Follow-up-Zaehler auf
    // 0. Vorher tat er hier GAR NICHTS: erhoeht wurde nur bei s.zaehlt
    // (Follow-up), genullt nur in ruecksprungAufPitch(), und das laeuft
    // ausschliesslich bei einer Absage oder beim Zurueckschieben aus den
    // Kundenauftraegen. Gemessen: vier Ereignisse (Pitch, FU1, Pitch, FU1),
    // Historie zaehlt 1 Follow-up seit dem zweiten Pitch, der Zaehler stand
    // auf 2. "Daten pruefen" meldete es jedes Mal neu.
    //
    // Der Guard auf das Gespraech ist Pflicht (v140, Asam Beauty; v234: kadenzStill): ab da ist
    // der Zaehler kein laufender Zaehler mehr, sondern die Notiz "so lange
    // hat es gedauert". antwortEintragen() laesst ihn aus genau dem Grund
    // stehen - hier darf er ihn nicht hintenherum doch noch plattmachen.
    m.pitchliste.zaehler = "0";
  }
  if (tage !== standard) (m.intervalle = m.intervalle || {})[s.key] = tage;
  // A1 (Tobias, 17.09.): Nach einem Gespraech (v234; bis v233 jede Zusage) haekelt der Erledigt-Knopf nur
  // die von Hand gesetzte Wiedervorlage ab - er startet KEINE neue Kadenz.
  // Das Ereignis bleibt stehen (Andrea hat ja etwas getan), aber die
  // Terminfelder werden sofort wieder geleert, sonst rechnete die Kadenz
  // munter weiter, obwohl die Marke laengst zugesagt hat.
  // Kommentar ueber dem Aufruf, nicht im Objektliteral: der Stempel-Waechter
  // sucht "geaendert:" nur in den 8 Zeilen nach dem Schreibzugriff.
  // `status` wird MIT zurueckgesetzt: erledigen() hat ihn oben auf den
  // Schritt gesetzt ("Creatorpool"), und danach stuende auf der Karte wieder
  // etwas anderes als "Zugesagt" - A2 waere ausgehebelt. Gemessen 17.09.
  if (kadenzStill(m)) {   // Etappe C (v167), Etappe 1: wirksam, v234: nur Gespraech
    Object.assign(m.pitchliste, {
      status: "Zugesagt",
      naechste_aktion: "",
      datum_naechste_aktion: "",
      termin_hand: false,
      geaendert: jetzt,
    });
  }
  listeVeraltet = true;
  // Reihenfolge ist Absicht (A5-Fix, 22.09.): bookHistorieMelden() legt
  // SYNCHRON den Nachholauftrag an. Steht er vor dem Persistieren, traegt
  // schon der erste Schreibvorgang Ereignis UND Auftrag. Andersherum liefe
  // ein Stand "Ereignis ohne Auftrag" auf die Platte, und stirbt die App
  // genau dann, ist das Loch wieder offen - nur schmaler.
  // Punkt 4 im Brand-Book sofort mitschreiben (Andrea 02.09.) - ausser
  // bei einem eigenen Schritt OHNE Text (v172): solange dort nur der
  // Platzhalter steht, gehoert keine Zeile ins Word. Mit Text schreibt
  // auch der eigene Schritt, als "Schritt: <Text>".
  if (s.ereignis !== false) bookHistorieMelden(m, heute, s.aktion);
  datenstandPersistieren();
}

// Ruecksprung auf Pitch nach einer Absage. Seit v197 der einzige Ausloeser
// (der Rueckweg aus den Kundenauftraegen ist weg) - der Termin ist deshalb
// immer "heute faellig", kein Handtermin.
//
// Ruft ABSICHTLICH NICHT ruecknahmeEntwerten(): das macht der Aufrufer
// selbst, VOR seinem eigenen Rueckgaengig-Punkt. Taete es diese Funktion,
// loeschte sie den Punkt, den der Aufrufer zwei Zeilen vorher gesetzt hat -
// "Rueckgaengig" nach einer negativen Antwort taete dann nichts, ohne Meldung.
//
// Erzeugt KEIN Pitch-Ereignis (Tobias, 16.09.): das entsteht erst, wenn
// Andrea "Pitch erledigt" drueckt. Bis dahin weicht fuSeitPitch() (rechnet
// aus Ereignissen) vom Feld zaehler ab - folgenlos, weil pos nur im
// Follow-up-Zweig von naechsterSchritt() benutzt wird und hier "Pitch" steht.
function ruecksprungAufPitch(m, jetzt) {
  if (!m || !m.pitchliste) return false;
  Object.assign(m.pitchliste, {
    status: "Pitch",
    naechste_aktion: "Pitch",
    datum_naechste_aktion: isoInTagen(0),
    zaehler: "0",
    termin_hand: false,
    positivBeantwortet: false,
    geaendert: jetzt,
  });
  listeVeraltet = true;
  return true;
}

// Eine Brandantwort eintragen (Release 4, Baustein 1). `datumIso` ist der
// LETZTE KONTAKT, nicht der naechste Termin (Andrea, 16.09.): die Antwort
// ist selbst ein Kontaktereignis. Das Wiedervorlage-Datum setzt sie danach
// getrennt ueber "Termin aendern".
//
// KEIN Rueckgaengig-Punkt, anders als bei erledigen(). Korrigiert wird durch
// erneutes Eintragen am selben Tag (Tobias, 17.09.), und zwar aus drei
// nachgemessenen Gruenden:
//   1. rueckgaengig() vergleicht ev[last].aktion gegen la.aktion. Ein
//      Antwort-Ereignis hat aktion:"" - der Vergleich traefe nie.
//   2. Das Ereignis MUSS aktion:"" behalten: ugc_core.extract_events()
//      erzeugt fuer eine Antwort aus dem Word exakt dasselbe. Stuende in
//      der App "Antwort", haetten App- und Word-Ereignis verschiedene
//      historieSchluessel - historieAktuell() zeigte die Antwort DOPPELT.
//   3. rueckgaengig() endet mit bookHistorieMelden(..., true) und leert eine
//      Zeile in der HISTORIEN-Tabelle. Die Antwort steht in der
//      Antwort-Tabelle; dort faende es nichts und meldete Andrea Handarbeit
//      fuer etwas, das nie dort stand.
//
// ruecknahmeEntwerten() laeuft trotzdem, und das ist zwingend: ein offener
// Punkt dieser Marke wuerde sonst weiter anbieten, die Pitchliste auf einen
// Stand VOR der Antwort zurueckzurollen - waehrend das Antwort-Ereignis
// stehen bleibt. Genau der v131-Fehler, nur an einer neuen Stelle.
// v234 (Codex R1 Fund 1/2): die Kadenz wieder anlaufen lassen, wenn eine
// Marke von "still" (Gespraech) auf "laeuft" wechselt - neue Antwort
// Interesse, Korrektur Gespraech -> Interesse, Achtung-Karte "Interesse",
// Import. KEINE zweite Kadenz-Rechnung: der zuletzt erledigte Schritt wird
// aus dem (beim Gespraech eingefrorenen) Zaehler ueber naechsterSchritt()
// bestimmt, Abstand wie in bereichErledigen (m.intervalle > KADENZ_STD).
// Termin = letzter Kontakt + Abstand, liegt er zurueck -> heute.
// `status` wie erledigen() ihn fuer diesen Schritt geschrieben haette.
function kadenzWiederAufnehmen(m, jetzt) {
  const pl = m && m.pitchliste;
  if (!pl) return false;
  const roh = parseInt(pl.zaehler, 10);
  const pos = Math.max(0, Math.min(3, Number.isFinite(roh) ? roh : fuSeitPitch(m)));
  const zuletzt = pos === 0 ? naechsterSchritt("Pitch", 0)
                            : naechsterSchritt("Follow up", pos - 1);
  const tage = (m.intervalle || {})[zuletzt.key] || KADENZ_STD[zuletzt.key];
  const lk = String(pl.letzter_kontakt || "");
  const lkIso = datumWert(lk) < 1e12 ? lk.split(".").reverse().join("-") : "";
  let termin = (lkIso && isoPlusTage(lkIso, tage)) || isoInTagen(0);
  if (termin < isoInTagen(0)) termin = isoInTagen(0);
  Object.assign(pl, {
    status: zuletzt.status,
    naechste_aktion: zuletzt.naechste,
    datum_naechste_aktion: termin,
    termin_hand: false,
    geaendert: jetzt || lokalIso(),
  });
  listeVeraltet = true;
  return true;
}

// v234: `art` = "gespraech" | "interesse" | "absage". Boolean-Uebergang fuer
// Altaufrufer (Tests): true -> Gespraech, false -> Absage.
// Ereignis nach Bauplan Antwortarten Tabelle 1 (Wort in Positiv bzw. X in
// Negativ). Gespraech: Kadenz still wie frueher "positiv". Interesse: nur
// letzter Kontakt + Stempel, Termin/Zaehler/Status bleiben - war die Marke
// still (Gespraech), laeuft die Kadenz wieder an (kadenzWiederAufnehmen).
// Beide entwerten Rueckwege (Codex R1 Fund 4: Interesse ist eine Zusage,
// das Verhalten ist dasselbe wie frueher bei "positiv", bewusst so).
function antwortEintragen(m, datumIso, art, bemerkung, jetzt) {
  if (art === true) art = "gespraech";
  else if (art === false) art = "absage";
  if (["gespraech", "interesse", "absage"].indexOf(art) < 0) return false;
  if (!m || !m.pitchliste) return false;
  // Antworten gehoeren in die Pitchliste (Tobias, 17.09.). Steht die Marke
  // im Kundenbereich, gibt es seit v197 keinen Weg zurueck - Antworten sind
  // dort gesperrt.
  //
  // Die Sperre steht HIER und nicht nur in der Oberflaeche: ohne sie liefe
  // der Negativ-Zweig ueber ruecksprungAufPitch() und setzte Flag, Status
  // und Zaehler zurueck, waehrend m.kundenauftrag stehen bliebe. Die Marke
  // waere dann in der Pitchliste unsichtbar und liefe dort trotzdem eine
  // Kadenz - nachgemessen am 17.09., genau so eingetreten.
  if (imKundenbereich(m)) return false;   // v193: auch im Archiv
  // Ohne Datum wird NICHTS geschrieben (Pruefkriterien Fall 12). Der Guard
  // steht hier und nicht nur im Knopf: was allein im Klick-Handler haengt,
  // ist nicht pruefbar und faellt beim naechsten Umbau still weg.
  // Ohne ihn liefe deDatum(undefined) durch und die Marke bekaeme ein
  // Ereignis mit unbrauchbarem Datum - das der PC-Import spaeter einliest.
  if (!datumIso) return false;
  jetzt = jetzt || lokalIso();
  const datum = deDatum(datumIso);
  ruecknahmeEntwerten(m);
  // Ereignis ERSETZEN statt anhaengen, wenn fuer dieses Datum schon eine
  // Antwort steht - das ist die Korrektur. Ohne diesen Zweig entstuende
  // beim Umtippen ein zweites Ereignis, und die KPI zaehlte zwei Antworten.
  // Dieselbe Regel wie im Book (antwortXml) und in der Warteschlange
  // (outboxSchluessel mit art "antwort"): Marke + Datum ist die Identitaet.
  // A3 (Tobias, 17.09.): Steuert diese Antwort ueberhaupt noch den Zustand?
  // Nur die JUENGSTE tut das. Wird nachtraeglich die Bemerkung einer
  // aelteren Antwort korrigiert, sollen Ereignis und Word-Zeile stimmen -
  // aber Flag, Termin und letzter Kontakt duerfen sich nicht ruehren.
  // Vorher ueberstimmte eine Korrektur vom 15. stillschweigend die Absage
  // vom 17.: das Flag stand wieder, und die Marke war sofort verschiebbar.
  // Berechnet VOR dem Einfuegen und ohne den eigenen Eintrag.
  const neuereAntwort = (m.events || []).some(
    (e) => e && e.typ === "Antwort" && e.datum !== datum &&
           datumWert(e.datum) > datumWert(datum));
  const warStill = kadenzStill(m);
  const ereignis = { typ: "Antwort", datum, aktion: "",
                     positiv: art === "gespraech" ? "GESPRÄCH"
                       : art === "interesse" ? "INTERESSE" : "",
                     negativ: art === "absage" ? "X" : "",
                     bemerkung: bemerkung || "" };
  m.events = m.events || [];
  const i = m.events.findIndex(
    (e) => e && e.typ === "Antwort" && e.datum === datum);
  // Codex R2 Fund 10: ersetzt diese Antwort eine Absage vom selben Tag, hat
  // ruecksprungAufPitch() Zaehler/Status/Termin schon auf "neuer Pitch"
  // gesetzt - das muss die Korrektur zuruecknehmen.
  // Nur wenn der Zustand noch der Ruecksprung IST (Opus-Pruefung R3, Fund 4):
  // eine per Import gekommene Absage, ein Handtermin oder ein schon
  // erledigter neuer Pitch bleiben unberuehrt.
  // Ein erledigter neuer Pitch laesst Status/Zaehler auf Pitch/0 stehen -
  // erkennbar nur an einem Ereignis NACH der Antwort (Codex R3 26.11.,
  // Fund 4). Jedes spaetere Ereignis zaehlt: dann ist der Zustand weiter.
  const pl0 = m.pitchliste;
  const warAbsage = i >= 0 && art !== "absage" && !neuereAntwort && !!pl0 &&
    String(m.events[i].negativ || "").trim().toUpperCase() === "X" &&
    pl0.status === "Pitch" && String(pl0.zaehler) === "0" && !pl0.termin_hand &&
    !m.events.some((e) => e && datumWert(e.datum) > datumWert(datum));
  if (i >= 0) m.events[i] = ereignis;
  else m.events.push(ereignis);
  if (warAbsage) pl0.zaehler = String(fuSeitPitch(m));
  if (neuereAntwort) {
    // Reine Korrektur an einer ueberholten Antwort: Ereignis und Book
    // aktualisieren, Zustand in Ruhe lassen.
    listeVeraltet = true;
    datenstandPersistieren();
    bookAntwortMelden(m, datum, ereignis);
    return true;
  }
  if (art === "interesse") {
    // Interesse (D2): die Kadenz laeuft weiter. Nur der letzte Kontakt
    // ruckt vor - Termin, Zaehler, Status bleiben, ausser die Marke stand
    // bis eben still (Gespraech am selben Tag korrigiert): dann neu anlaufen.
    Object.assign(m.pitchliste, {
      letzter_kontakt: datum,
      positivBeantwortet: true,   // v167: geschrieben, nicht mehr gelesen
      geaendert: jetzt,
    });
    if (warStill || warAbsage) kadenzWiederAufnehmen(m, jetzt);
    for (const h of m.kundenauftragHistorie || [])
      if (h && h.richtung === "zurueck") h.entwertet = true;
  } else if (art === "gespraech") {
    // Stilllegung nach Gespraech (bis v233: positiv), Option A (Tobias, 16.09.): die Kadenz wird
    // still gelegt, indem BEIDE Terminfelder geleert werden. Das
    // entscheidende Feld ist das DATUM - daran haengt die Faelligkeit;
    // ampel("") liefert sauber grau statt eines Fehlers (vorab geprueft).
    // termin_hand faellt mit, sonst bliebe die Marke vom Nachrechnen
    // ausgenommen (v116/v117).
    // Der Kommentar steht hier oben und NICHT im Objektliteral: der
    // Stempel-Waechter sucht "geaendert:" nur in den 8 Zeilen nach dem
    // Schreibzugriff.
    // A2 (Tobias, 17.09.): `status` sagt jetzt "Zugesagt" statt weiter
    // "Follow up" - auf der Auftragskarte stand sonst "Follow up ·
    // Follow-ups: 4", obwohl die Marke laengst zugesagt hatte.
    // `zaehler` bleibt ABSICHTLICH unberuehrt: eine Zusage kann direkt nach
    // dem Pitch kommen oder nach Follow-up 1, und genau das haelt der
    // Zaehler fest. Zuruecksetzen wuerde diese Information wegwerfen.
    Object.assign(m.pitchliste, {
      letzter_kontakt: datum,
      status: "Zugesagt",
      positivBeantwortet: true,   // v167: geschrieben, nicht mehr gelesen
      naechste_aktion: "",
      datum_naechste_aktion: "",
      termin_hand: false,
      geaendert: jetzt,
    });
    // Eine frisch eingetragene Zusage hebt eine Rueckweg-Sperre auf (v167,
    // Tobias 25.09.). Muss hier stehen und nicht in zusageVerbraucht():
    // liegt der Rueckweg auf demselben Tag, ersetzt der Zweig oben nur das
    // vorhandene Ereignis - an der Ereignisliste aendert sich dann gar
    // nichts, und eine reine Ableitung koennte den Unterschied nie sehen.
    for (const h of m.kundenauftragHistorie || [])
      if (h && h.richtung === "zurueck") h.entwertet = true;
  } else {
    // Absage: zurueck auf Pitch. ruecksprungAufPitch() stempelt selbst und
    // setzt positivBeantwortet zurueck - es entwertet ABSICHTLICH keine
    // Ruecknahmepunkte, das ist oben schon passiert.
    Object.assign(m.pitchliste, { letzter_kontakt: datum, geaendert: jetzt });
    ruecksprungAufPitch(m, jetzt);
  }
  listeVeraltet = true;
  datenstandPersistieren();
  bookAntwortMelden(m, datum, ereignis);
  return true;
}

// ------------------------------------ Kundenauftraege (Release 6, v132)
//
// Ein Bereich ist ein OBJEKT, das da ist oder fehlt - dasselbe Muster wie
// m.pitchliste und m.brandrating. Kein zusaetzliches Zustandsfeld, das mit
// dem Objekt synchron gehalten werden muesste.
//
// m.pitchliste bleibt beim Verschieben STEHEN. Objekte werden addiert, nicht
// ersetzt, genau wie beim Uebergang Brand Rating -> Pitchliste. Sichtbar
// wird der Wechsel allein ueber den Filter in pitchlisteAktuell(); der
// Rueckweg muss deshalb NICHTS rekonstruieren, es faellt nur der Filtergrund
// weg.
//
// Beide Wege erzeugen KEIN Ereignis (Tobias, 16.09.): ein Bereichswechsel
// ist keine Kontaktaufnahme und darf in keiner Kennzahl auftauchen. Die
// Spur davon steht in m.kundenauftragHistorie - einem EIGENEN Feld, nicht
// in m.events, damit sie gar nicht erst in die Naehe der KPI-Rechnung
// kommt.
// Darf diese Marke in die Kundenauftraege? EINE Stelle, zwei Leser: die
// Funktion unten und die Graustellung des Knopfs (Pruefkriterien 27/29).
// Vorher stand dieselbe Bedingung zweimal da - die Vorlage dafuer, dass in
// sechs Monaten die eine Stelle gelockert wird und die andere nicht.
//
// Das Flag ist die EINZIGE Bedingung. Kein Termin, kein Mindestalter, kein
// erledigter Schritt - Pruefkriterium R7 prueft ausdruecklich, dass die
// Sperre nicht zu eng gebaut ist.
// Leere Checklisten-Zeilen werden nicht gespeichert (Pruefkriterien Fall 36).
// Eine frisch angelegte Zeile lebt nur in der Anzeige, bis Text drinsteht -
// deshalb ruft "+ Zeile" bewusst KEIN sichern(). Haken und Datum ohne Text
// sind nichts wert: die Zeile sagt dann nicht, WAS erledigt ist.
// Gibt zurueck, wie viele Zeilen verworfen wurden (fuer den Test).
function checklisteBereinigen(ka) {
  if (!ka || !Array.isArray(ka.checkliste)) return 0;
  const vorher = ka.checkliste.length;
  ka.checkliste = ka.checkliste.filter(
    (z) => z && String(z.text == null ? "" : z.text).trim());
  return vorher - ka.checkliste.length;
}

// Die naechste offene Aufgabe mit Datum - im Kundenauftrag ersetzt sie die
// Kadenz (Tobias, 17.09.). Gibt { datum, text } oder null.
//
// Nur OFFENE Punkte zaehlen: eine erledigte Aufgabe ist kein Termin mehr.
// Punkte ohne Datum bleiben aussen vor - sie sind eine Aufgabe, aber keine
// Verabredung. Sortiert wird ueber datumWert(), das auch mit deutschem und
// ISO-Format zurechtkommt.
//
// ABLEITEN, NICHT ZURUECKSCHREIBEN: der Wert wandert NICHT nach
// m.pitchliste. Zwei Quellen fuer denselben Termin synchron zu halten waere
// die Sorte Zustand, an der dieses Projekt schon zweimal haengengeblieben
// ist (Codex, 17.09.: "schafft zusaetzliche widerspruchsanfaellige Zustaende").
function naechsterCheckpunkt(ka) {
  if (!ka || !Array.isArray(ka.checkliste)) return null;
  let treffer = null;
  for (const z of ka.checkliste) {
    if (!z || z.erledigt || !z.datum || !String(z.datum).trim()) continue;
    if (!treffer || datumWert(z.datum) < datumWert(treffer.datum)) treffer = z;
  }
  return treffer ? { datum: treffer.datum, text: treffer.text || "" } : null;
}

// Darf diese Marke in die Kundenauftraege verschoben werden?
//
// Etappe C (v167): abgeleitet statt am Flag. Das ist die Abnahmebedingung
// aus dem Bauplan - dieselbe Ereignisliste muss mit `true`, `false` und
// fehlendem Feld dieselbe Erlaubnis ergeben.
//
// Drei Bedingungen, jede aus einem eigenen Grund:
//   1. `!m.kundenauftrag` - wer schon drin ist, wird nicht nochmal
//      verschoben. Und eine spaetere ABSAGE loest einen bestehenden
//      Auftrag NICHT auf: kundenauftragVerschieben() legt einen eigenen
//      Vorgang samt Historie an, den raeumt nur der Rueckweg wieder ab.
//   2. Es gibt eine gueltige Zusage (juengste Antwort ist Gespraech oder Interesse, v234).
//   3. Die Zusage ist nicht VERBRAUCHT - nach einem Rueckweg braucht es
//      eine neue (Tobias, 25.09.).
function verschiebenErlaubt(m) {
  // v193: auch aus Archiv/Kundenpflege nicht - von dort geht es nur ueber
  // "＋ Neuer Auftrag" weiter (v197), nicht ueber eine alte Zusage.
  if (!m || !m.pitchliste || imKundenbereich(m)) return false;
  return !!wirksameZusage(m);
}

// Interne Kennung eines Auftrags (v191, Backlog 58): je Marke gezaehlt,
// 1, 2, 3 ... Ein Kunde kann mehrere Auftraege nacheinander haben, und jeder
// bekommt spaeter sein eigenes Nutzungsrecht - dafuer braucht der Auftrag eine
// Kennung, die bleibt, auch wenn er laengst abgeschlossen ist. Gezaehlt wird
// ueber ALLES, was je eine Kennung trug (laufend, fertig, Verlauf), damit
// eine Nummer nie zweimal vergeben wird. Auftraege von vor v191 haben keine
// Kennung und zaehlen als 1 - sonst bekaeme der naechste Auftrag einer
// Marke mit Vorgeschichte noch einmal die 1.
// Neuer laufender Auftrag + Verlaufseintrag - EIN Weg fuer "aus der
// Pitchliste", "＋ Kunde" und "Neuer Auftrag" aus Archiv/Kundenpflege.
// v233 (E10): der Status ist Pflicht. Ohne gueltigen Status false, BEVOR
// irgendetwas veraendert ist (kein kundenbereichVerlassen). Kein eigener
// status-Verlaufseintrag: der Anfangsstatus steht im Auftrag (Codex F3 #4).
function auftragBeginnen(m, jetzt, status) {
  if (!statusGueltig({ status })) return false;
  const heute = deDatum(isoInTagen(0));
  const kennung = auftragKennungNeu(m);
  // Hoechstens EIN Zweig (v193): ein neuer Auftrag holt die Marke aus Archiv
  // bzw. Kundenpflege. Ihr Book zieht der Aufrufer mit bookUmziehen() nach.
  const pflege = kundenbereichVerlassen(m);
  m.kundenauftrag = { kennung, seit: heute, prio: null, checkliste: [], status,
                      geaendert: jetzt };
  (m.kundenauftragHistorie = m.kundenauftragHistorie || [])
    .push({ richtung: "hinein", kennung, datum: heute, ...pflege });
  return true;
}
// Status eines laufenden Auftrags (v192, Release 2a). Seit v233 Pflicht
// (E10): gesetzt beim Anlegen, danach nur noch WECHSEL zwischen den zwei
// Werten - nochmal auf denselben tippen hebt nicht mehr auf. null (= "offen"
// bis v232) und der Altwert "abgebrochen" (bis v196) bleiben lesbar und
// zeigen am laufenden Auftrag "Status fehlt" (E11). Nur ein echter Wechsel
// landet im Verlauf; Rueckgabe true, wenn sich etwas geaendert hat.
const AUFTRAG_STATUS = [["verhandlung", "in Verhandlung"], ["bestaetigt", "bestätigt"]];
function auftragStatusText(s) {
  if (s === "abgebrochen") return "abgebrochen";
  const t = AUFTRAG_STATUS.find(([k]) => k === s);
  return t ? t[1] : "offen";
}
// Die EINE Pruefung "Status gesetzt" (E10/E11). Nur auf Rohdaten (ka), nie
// auf Kartenobjekte - dort ist status schon Text (Codex F3 #2).
function statusGueltig(ka) {
  return !!ka && AUFTRAG_STATUS.some(([k]) => k === ka.status);
}
function auftragStatusSetzen(m, status, jetzt) {
  const ka = m && m.kundenauftrag;
  if (!ka || !statusGueltig({ status }) || ka.status === status) return false;
  const von = ka.status || null;
  const nach = status;
  ka.status = nach;
  ka.geaendert = jetzt || lokalIso();
  (m.kundenauftragHistorie = m.kundenauftragHistorie || [])
    .push({ richtung: "status", kennung: ka.kennung, von, nach,
            datum: deDatum(isoInTagen(0)) });
  return true;
}

// Verlauf je Auftrag (v192): Map kennung -> Eintraege, in Reihenfolge.
// Ein Eintrag ohne Kennung gehoert zum Auftrag davor - vor v191 trug keiner
// eine (= Auftrag 1), und in v191 hatte der Rueckweg noch keine, obwohl der
// Auftrag selbst schon eine bekam.
function auftragsverlaufGruppen(hist) {
  const gruppen = new Map();
  let aktuell = 1;
  for (const h of hist || []) {
    if (!h) continue;
    if (h.kennung) aktuell = Number(h.kennung) || 1;
    if (!gruppen.has(aktuell)) gruppen.set(aktuell, []);
    gruppen.get(aktuell).push(h);
  }
  return gruppen;
}
// Punktfarbe wie in der Historie: gruen = in den Auftrag / fortgesetzt /
// Kundenpflege, gelb = Wechsel (wie Rating-Wechsel), blau = zurueck in die
// Pitchliste, grau = Ende/sonst.
function verlaufPunkt(h) {
  // v233: Abbruch in die Kundenpflege wie die Kundenpflege, "ruht" grau
  if (h.richtung === "abgebrochen" && h.ziel === "kundenpflege") return "punkt-eigen";
  return { hinein: "punkt-positiv", fortgesetzt: "punkt-positiv",
           kundenpflege: "punkt-eigen", status: "punkt-rating",
           zurueck: "punkt-pitch" }[h.richtung] || "punkt-antwort";
}
function verlaufText(h) {
  const was = h.richtung === "hinein" ? "in den Auftrag"
    : h.richtung === "beendet" ? "Auftrag beendet"
    : h.richtung === "abgeschlossen" ? "Auftrag abgeschlossen"
    : h.richtung === "kundenpflege" ? "Auftrag abgeschlossen → Kundenpflege"
    : h.richtung === "fortgesetzt"
      ? "Auftrag fortgesetzt" + (h.checkliste ? " (Checkliste wiederhergestellt)" : "")
    // v233: "zurueck" ist ein Abbruch mit Ziel Pitchliste (Altdaten v193-v196
    // ebenso: auch damals ein Ende ohne Abschluss, Bauplan 1.3)
    : h.richtung === "zurueck" ? "abgebrochen → zurück in die Pitchliste"
    : h.richtung === "abgebrochen"
      ? { kundenpflege: "abgebrochen → zurück in die Kundenpflege",
          ruhend: "abgebrochen, Marke ruht" }[h.ziel] || "abgebrochen"
    : h.richtung === "ruhend" ? "Kundenpflege beendet — Marke ruht"
    : h.richtung === "status"
      ? `Status: ${auftragStatusText(h.von)} → ${auftragStatusText(h.nach)}`
    // Unbekannt (neuere App, von Hand bearbeitet): neutral, nicht raten.
    : "Eintrag" + (h.richtung ? ` „${h.richtung}“` : "");
  return was +
    (h.grund ? ` — ${h.grund}` : "") +
    (h.naechsterPitch ? ` · nächster Pitch am ${deDatum(h.naechsterPitch)}` : "");
}

function auftragKennungNeu(m) {
  // Pflege/Archiv tragen dieselbe Kennung wie ihr Auftrag in m.auftraege -
  // mitgezaehlt nur als Schutz fuer Altbestand ohne passenden Eintrag (Codex).
  const alle = [m.kundenauftrag, m.kundenpflege, m.kundenarchiv, ...(m.auftraege || []),
                ...(m.kundenauftragHistorie || [])].filter(Boolean);
  return 1 + Math.max(0, ...alle.map((x) => Number(x.kennung) || 1));
}

function kundenauftragVerschieben(m, jetzt, status) {
  // geaendert: die Zeitspur AN DER MARKE (Audit A9, 17.09.). "seit" und der
  // Historien-Eintrag tragen nur ein Datum ohne Uhrzeit; beim Nachsehen, in
  // welcher Reihenfolge an einem Tag etwas passiert ist, half das nicht.
  // Der Parameter `jetzt` wurde bis dahin entgegengenommen und nirgends
  // benutzt - hier ist die Stelle, fuer die er gedacht war.
  // v233: ohne gueltigen Status false (auftragBeginnen prueft zuerst).
  // v234 (D1): nach "Gespräch" steht der Status automatisch auf "in
  // Verhandlung". Nach "Interesse" bleibt er Pflicht (N2).
  if (!status && kadenzStill(m)) status = "verhandlung";
  if (!verschiebenErlaubt(m) || !auftragBeginnen(m, jetzt || lokalIso(), status))
    return false;
  // Ab hier beschreibt ein offener Ruecknahmepunkt einen Stand, den es nicht
  // mehr gibt - dieselbe Regel wie in terminSetzenDaten() (v131). Ohne das
  // naehme "Rueckgaengig" die Marke aus dem Auftrag heraus, ohne den Auftrag
  // selbst anzufassen.
  ruecknahmeEntwerten(m);
  listeVeraltet = true;
  datenstandPersistieren();
  return true;
}

function rueckgaengig(m, la) {
  // A7 (Audit 17.09.): "Rückantworten prüfen" erzeugt ABSICHTLICH kein
  // Ereignis. Bis v134 legte erledigen() trotzdem einen Rücknahmepunkt an,
  // den niemand einlösen konnte: die Suche unten fand nichts, meldete
  // "geht nicht mehr" und liess den Punkt liegen. Zurückzunehmen gibt es
  // hier trotzdem etwas - die fortgeschriebene Pitchliste.
  // Steht ZWINGEND vor dem Herausziehen unten: ein älteres Ereignis mit
  // derselben Aktion würde sonst gepoppt - ein Rückgängig, das ein fremdes
  // Ereignis löscht, waere genau der Halbe-Sachen-Fehler, den v96 abstellte.
  // Ein alter Rücknahmepunkt ohne das Feld faellt auf den bisherigen Weg
  // zurueck (ehrliche Absage) statt still etwas anderes zu tun.
  if (la.ohneEreignis) {
    m.pitchliste = { ...la.vorher, geaendert: lokalIso() };
    delete datenstand.letzteAktion;
    listeVeraltet = true;
    // Reihenfolge wie in erledigen() (A5-Fix, 22.09.) - hier nachgezogen am
    // 25.09., gefunden von Codex: bookHistorieMelden() legt SYNCHRON den
    // Nachholauftrag an, also muss es VOR dem Persistieren laufen. Stand es
    // danach, lag ein Stand "Ruecknahme ohne Loeschauftrag" auf der Platte;
    // stirbt die App genau dann, bleibt die Zeile im Word stehen und der
    // naechste Import holt das zurueckgenommene Ereignis wieder herein.
    // Dasselbe Loch wie A5, nur am anderen Ende des Handgriffs.
    // Ins Brand-Book hat erledigen() TROTZDEM geschrieben - bookHistorie-
    // Melden() haengt dort nicht am Ereignis, sondern laeuft immer.
    // Ohne diese Gegenbuchung saehe die App "nie passiert" und das Word
    // weiterhin den Eintrag: zwei Stellen, die dasselbe anders sehen.
    // Das ist der Fehler, den v96 fuer den normalen Weg abgestellt hat.
    // ... ausser bei einem eigenen Schritt OHNE Text (v172, la.ohneBook):
    // dort hat erledigen() bewusst NICHT geschrieben. Ohne diese Bedingung
    // liefe ein Download plus Upload des Books, um eine Zeile zu entfernen,
    // die es nie gab - und der cTag der Datei aendert sich dabei.
    // Ein eigener Schritt MIT Text laeuft seit v172 gar nicht mehr hier
    // durch, sondern unten ueber den normalen Zweig: er hat ein Ereignis.
    if (la.datum && !la.ohneBook) bookHistorieMelden(m, la.datum, la.aktion, true);
    datenstandPersistieren();
    return;
  }
  const ev = m.events || [];
  // Auch das DATUM muss passen (Großtest, Codex F3-F3): holte ein Import
  // nach dem Klick eine zweite Zeile mit derselben Aktion ans Ende, nahm
  // Rueckgaengig sonst DIESE zurueck - samt ihrer Word-Zeile. Alte Punkte
  // ohne datum vergleichen wie bisher nur die Aktion.
  const letzte = ev.length ? ev[ev.length - 1] : null;
  const weg = letzte && letzte.aktion === la.aktion &&
    (!la.datum || letzte.datum === la.datum) ? ev.pop() : null;
  // Kein Treffer -> GAR NICHTS zuruecknehmen (v96). Vorher wurde die
  // Pitchliste trotzdem zurueckgerollt, das Ereignis blieb aber stehen:
  // die Liste sagte "nie passiert", die KPI zaehlte es weiter. Wieder zwei
  // Stellen, die dasselbe anders sehen - die Form aller Fehler vom 07.09.
  // Ein Rueckgaengig, das nur die Haelfte zuruecknimmt, ist schlimmer als
  // eines, das ehrlich sagt, dass es nicht mehr geht.
  if (!weg) {
    banner(`„${la.aktion}“ lässt sich nicht mehr zurücknehmen — seither ` +
      "ist ein neueres Ereignis dazugekommen. Die Pitchliste bleibt, " +
      "wie sie ist.");
    return;
  }
  // geaendert NEU stempeln (v95). Ein Rueckgaengig ist selbst eine
  // Aenderung - la.vorher traegt aber den Zeitstempel von DAVOR.
  // Der urspruengliche Grund ist mit v104 entfallen (die Anzeige fiel
  // sonst auf die Snapshot-Zeile zurueck, das Rueckgaengig blieb
  // unsichtbar - Tobias 07.09.). Der Stempel bleibt trotzdem: er sagt
  // ehrlich, wann diese Zeile zuletzt angefasst wurde.
  m.pitchliste = { ...la.vorher, geaendert: lokalIso() };
  delete datenstand.letzteAktion;
  listeVeraltet = true;
  // Auftrag vor dem Persistieren, wie oben und wie in erledigen()
  // (A5-Fix; hier nachgezogen 25.09.).
  bookHistorieMelden(m, weg.datum, weg.aktion, true);
  datenstandPersistieren();
}

// ----------------------------------------------- Neue Brand (Phase 5)

// Formular für Ablauf 1-3 + 6: Brandrating-Werte (Rating trägt Andrea
// selbst ein — NICHT berechnen, Tobias 29.08.) + Pitchlisten-Eintrag
// "nächste Aktion: Pitch, heute". Löschen-Gegenstück: brandLoeschen()
// in der Detailansicht (Regel: Erstellen nur zusammen mit Löschen).
// vorlage (v209, Scanner): {name, website, instagram, danach}. Vorbelegt,
// nie automatisch gespeichert - Andrea sieht und aendert alles vor dem Anlegen.
function sheetNeueBrand(vorlage) {
  const wrap = el("div");
  const name = el("input", "suche");
  name.placeholder = "Name der Brand";
  name.value = (vorlage && vorlage.name) || "";
  const kategorie = kategorieFeld("");
  wrap.append(name, kategorie.knoten);
  const web = el("input", "suche"), ig = el("input", "suche");
  if (vorlage) {
    web.placeholder = "Website";
    web.value = vorlage.website || "";
    ig.placeholder = "Instagram";
    ig.value = vorlage.instagram || "";
    wrap.append(web, ig);
  }
  // Erfolgschance im Standard 3 (Andreas Workflow, 31.08.)
  const f = { rating: "", fit: "", geist: "", chance: 3, dgrund: "" };
  const grund = dGrundWahl(f);
  const skala = [1, 2, 3, 4, 5].map((n) => [n, String(n)]);
  const zeile = (titel, paare, feld) => wrap.append(
    el("div", "stand", titel),
    chipFilter(paare, f[feld], (w) => { f[feld] = w; }, () => { grund.zeigen(); }));
  zeile("Rating (A–D)", ["A", "B", "C", "D"].map((r) => [r, r]), "rating");
  wrap.append(grund.knoten);
  zeile("Brand Fit", skala, "fit");
  zeile("Begeisterung", skala, "geist");
  zeile("Erfolgschance", skala, "chance");
  // v235: aus der KI-Suche ist ein Grund Pflicht (antippen, fuers Log).
  const gw = vorlage && vorlage.gruende && gruendeWahl(vorlage.gruende, "Warum übernimmst du sie?");
  if (gw) wrap.append(...gw.knoten);
  const okZ = el("div", "chips");
  const ok = el("button", "chip haupt", "✓ Brand anlegen");
  ok.onclick = () => {
    const n = name.value.trim();
    if (!n) { banner("Name fehlt."); return; }
    if (!bookNameOk(n)) { banner(BOOK_NAME_HINWEIS); return; }
    if (markeExistiert(n)) { banner("Diese Brand gibt es schon."); return; }
    const ki = {};
    // Als volle Adresse: kontaktWert verlinkt nur http/www (Code-Review 25.10.)
    if (web.value.trim()) ki.Website = scanHref("website", web.value);
    if (ig.value.trim()) ki["Social Media"] = scanHref("instagram", ig.value);
    // ERST nach allen Pruefungen, VOR brandAnlegen: das speichert Scanner
    // und neue Marke in einem Lauf (kein zweites Hochladen).
    const gruende = gw ? gw.wahl() : [];
    if (!gruende) return;
    if (vorlage && vorlage.danach) vorlage.danach({ gruende, rating: f.rating, marke: n });
    brandAnlegen(n, kategorie.wert(), f, ki);
    history.back(); // Sheet zu, popstate zeichnet die Liste frisch
  };
  okZ.append(ok);
  wrap.append(okZ, erklaerung("Brand anlegen",
    "Landet im Brand Rating. In die Pitchliste kommt die Brand erst " +
    "über „Brand-Book erstellen“ + „Brand-Book befüllt“. Löschen: in " +
    "der Detailansicht der Brand."));
  sheetOeffnen("Neue Brand", erklaerungenAnsEnde(wrap));   // kein abschnitt()
}

// ------------------------------------ Website-Vorschlag (Andrea 02.09.)
// Wunsch: Website + Social Media beim Anlegen automatisch finden.
// Was im Browser OHNE Schluessel geht: pruefen, ob eine Domain ueberhaupt
// EXISTIERT - per DNS-over-HTTPS (dns.google erlaubt CORS). Was NICHT
// geht: eine echte Websuche (Google/Bing/DuckDuckGo blocken CORS, ihre
// APIs kosten Schluessel) und Instagram (blockt CORS komplett).
// Deshalb: Domain-Raten + Existenzpruefung als VORSCHLAG, den Andrea im
// Kontaktformular sieht und korrigiert. Fuer Social Media gibt es dort
// einen Such-Knopf statt eines geratenen Werts - ein falscher Instagram-
// Link im Book waere schlimmer als ein leeres Feld.
// ponytail: DNS sagt "Domain existiert", nicht "gehoert der Brand".
// Upgrade auf echte Suche, sobald ein API-Schluessel da ist.
function domainSlug(name) {
  return String(name).toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue")
    .replace(/ß/g, "ss").replace(/&/g, "und")
    .replace(/[^a-z0-9]/g, "");
}

async function domainLebt(host) {
  try {
    const r = await fetch(
      "https://dns.google/resolve?type=A&name=" + encodeURIComponent(host));
    const d = await r.json();
    return d && d.Status === 0 && Array.isArray(d.Answer) && d.Answer.length > 0;
  } catch (_) {
    return false;
  }
}

// Erste erreichbare Kandidaten-Domain, sonst "". .de zuerst (Andreas
// Brands sind ueberwiegend deutsch), dann .com.
async function webVorschlag(name) {
  const slug = domainSlug(name);
  if (slug.length < 3) return "";
  for (const host of [slug + ".de", "www." + slug + ".de",
                      slug + ".com", "www." + slug + ".com"]) {
    if (await domainLebt(host)) return "https://" + host.replace(/^www\./, "");
  }
  return "";
}

function brandAnlegen(name, kategorie, f, kerninfos) {
  const jetzt = lokalIso();
  datenstand.marken.push({
    name, quelle: "", gruppe: "", kerninfos: { ...(kerninfos || {}) }, events: [],
    // KEIN Pitchlisten-Eintrag mehr (Tobias 01.09., v42): der Weg in die
    // Pitchliste fuehrt jetzt immer ueber Brand-Book erstellen + befüllt.
    pitchliste: null,
    // Feldnamen + Symbol-Skalen exakt wie im Brandrating-Blatt
    brandrating: {
      status: "Neu", kategorie,
      brandfit: "⭐".repeat(f.fit || 0),
      begeisterung: "❤️".repeat(f.geist || 0),
      erfolgschance: "⭐".repeat(f.chance || 0),
      rating: f.rating, brandbook: "", notizen: "",
      ...(istD(f.rating) && f.dgrund ? { dgrund: f.dgrund } : {}),
    },
    erstellt: jetzt, // von der App angelegt -> darf gelöscht werden
  });
  const neu = datenstand.marken[datenstand.marken.length - 1];
  listeVeraltet = true;
  datenstandPersistieren();
  // Website-Suche laeuft NEBENHER (Andrea 02.09.: Anlegen als Trigger) -
  // das Formular soll nicht auf DNS-Antworten warten. Nur fuellen, nie
  // ueberschreiben: bis die Antwort da ist, kann Andrea schon getippt haben.
  webVorschlag(name).then((url) => {
    if (!websiteNachtragen(name, url)) return;
    datenstandPersistieren();
    banner(`Website-Vorschlag für „${name}“: ${url} — bitte prüfen.`);
  });
}

// Den Website-Vorschlag im AKTUELLEN Datenstand ablegen (v139).
//
// Vorher hielt der .then()-Callback die eben angelegte Marke per Closure
// fest. Wird der Datenstand waehrend der DNS-Suche ausgetauscht - Abgleich,
// Backup laden, die Standwahl aus v136 -, schreibt er in ein Objekt, das
// niemand mehr liest: der Vorschlag landet im Nichts, die Erfolgsmeldung
// kommt trotzdem. Zeitfenster Sekunden, Schaden ein verlorener Vorschlag,
// aber es ist dieselbe Klasse wie v129 (Befund vom 16.09.).
//
// Deshalb wird die Marke hier im laufenden Stand GESUCHT statt mitgeschleppt.
// Rueckgabe sagt dem Aufrufer, ob es etwas zu melden gibt - so bleibt die
// Entscheidung pruefbar, statt im Callback zu stecken.
function websiteNachtragen(name, url) {
  if (!url) return false;
  const m = typeof datenstand !== "undefined" && datenstand
    ? markeZuName(name) : null;
  if (!m) return false;            // Marke weg oder Stand getauscht
  m.kerninfos = m.kerninfos || {};
  // Nie ueberschreiben: bis die Antwort da ist, kann Andrea schon getippt
  // haben. Das galt vorher auch und bleibt.
  if (String(m.kerninfos.Website || "").trim()) return false;
  m.kerninfos.Website = url;
  return true;
}

// Book loeschen und das ERGEBNIS abwarten (v176, Backlog 19). Liefert null,
// wenn das Book weg ist, sonst den Text fuer das Banner.
//
// Bis v175 ging das DELETE ohne await raus, und die Marke verschwand
// trotzdem. Gemessen 26.09. (Tobias, Handy, Word offen): OneDrive lehnt das
// LOESCHEN eines geoeffneten Books ab - das Verschieben nicht. Ergebnis war
// eine Waise im Ordner, obwohl der Dialog "Papierkorb" versprach.
//
// Nur ok und 404 gelten als "weg". 404 heisst: am erwarteten Ort liegt
// nichts. Liegt die Datei woanders (von Hand verschoben), bleibt eine Waise
// - bewusst akzeptiert (Tobias 26.09.), "Daten pruefen" meldet sie.
// null (offline, Anmeldung) zaehlt NICHT als weg: das DELETE kann
// durchgegangen sein, nur die Antwort fehlt. Marke behalten ist die
// vorsichtige Seite - ein zweiter Versuch trifft dann auf 404.
// Keine Warteschlange (Tobias 26.09.): Andrea versucht es bewusst nochmal.
async function bookEntfernen(m) {
  if (!bookNameOk(m.name)) return null;      // so ein Name hat kein Book
  if (typeof OD === "undefined" || !OD.konto())
    return "Ohne OneDrive-Anmeldung kann das Brand-Book nicht mit " +
      "gelöscht werden — es wurde nichts entfernt.";
  const r = await OD.graphRoh(bookPfad(m), { method: "DELETE" });
  if (r && (r.ok || r.status === 404)) return null;
  // Review 26.09.: ohne Antwort ist Word nicht der Grund - nicht raten.
  if (!r) return "Löschen nicht bestätigt — keine Antwort von OneDrive " +
    "(Netz?). Es wurde nichts entfernt, bitte nochmal versuchen.";
  // v177 (Tobias' Geraetetest 26.09.): Bis hierher sagte JEDE Ablehnung
  // "Word geoeffnet?" - auch nach dem Schliessen. Ob das die nachlaufende
  // Sperre war (Word am Handy gibt sie verzoegert frei) oder ein anderer
  // Fehler, liess sich nicht klaeren: der Status stand nirgends. Jetzt im
  // Protokoll und in der Meldung.
  logZeile("book-loeschen-abgelehnt", { marke: m.name, status: r.status });
  return r.status === 423
    // Geraetetest 26.09.: Word am Handy haelt die Sperre, solange das
    // Dokument in Word offen ist - Wegwischen aus der App-Uebersicht reicht
    // nicht, Word laeuft im Hintergrund weiter und erneuert sie. Auch der
    // OneDrive-Client am PC konnte das Book in dieser Zeit nicht loeschen.
    ? "Löschen abgelehnt — das Brand-Book ist noch gesperrt, weil es in " +
      "Word offen ist. In Word das Dokument oben links schließen, nicht nur " +
      "wegwischen — sonst bleibt es bis zu 30 Minuten gesperrt. Es wurde " +
      "nichts entfernt."
    : "Löschen nicht bestätigt — OneDrive antwortete mit Fehler " +
      r.status + ". Es wurde nichts entfernt, bitte nochmal versuchen.";
}

async function brandLoeschen(m) {
  // App-erzeugtes Book mit in den OneDrive-Papierkorb (Tobias 01.09.:
  // "löschen aus allen Listen + dem Brand-Book") - nur bei App-angelegten
  // Brands, und DELETE landet im Papierkorb, nichts ist hart weg.
  //
  // m.erstellt ist die EINZIGE inhaltliche Bedingung und bleibt unangetastet:
  // importierte Books gehören Andrea, die fasst ein Klick in der App nie an.
  // m.brandrating ist nur eine Absturzsicherung - bookPfad() liest
  // m.brandrating.rating.
  //
  // Der Haken brandrating.brandbook ist als Bedingung RAUS (v110, Tobias
  // 11.09.): Er war nur eine ANNAHME darüber, ob eine Datei existiert - die
  // Datei selbst ist die Wahrheit. Am 11.09. ging der Haken beim
  // Datenverlust verloren; die Marke wurde gelöscht, das Book blieb als
  // Waise liegen ("Brand-Book 54321.docx"). Ein DELETE auf etwas, das es
  // nicht gibt, beantwortet Graph mit 404 - harmlos. Rät bookPfad() den
  // Ordner falsch, zeigt der Pfad ins Leere, also ebenfalls 404; der
  // Dateiname kommt aus dem Markennamen und ist markenspezifisch.
  //
  // v176: Die Marke geht erst, wenn das Book nachweislich weg ist. Ohne
  // OneDrive bleibt sie jetzt auch OHNE Haken stehen - der Haken beweist
  // nichts (siehe oben), und still loeschen hiess bis v175: Waise.
  if (m.erstellt && m.brandrating) {
    const fehler = await bookEntfernen(m);
    if (fehler) { banner(fehler); return false; }
  }
  // Waehrend des Wartens kann der Stand getauscht oder die Marke schon
  // entfernt worden sein (zweiter Klick) - dann nichts mehr anfassen.
  if (!datenstand || !datenstand.marken.includes(m)) return false;
  datenstand.marken = datenstand.marken.filter((x) => x !== m);
  if (datenstand.letzteAktion &&
      schluessel(datenstand.letzteAktion.name) === schluessel(m.name)) {
    delete datenstand.letzteAktion;
  }
  if (datenstand.letztesBook &&
      schluessel(datenstand.letztesBook.name) === schluessel(m.name)) {
    delete datenstand.letztesBook;
  }
  listeVeraltet = true;
  datenstandPersistieren();
  return true;
}

// C4 · Brand umbenennen (27.09., Andrea: "falls ich mich vertippt habe").
// Rueckgabe: Meldung fuer banner() oder null = umbenannt.
//
// Der Name steckt in m.name, m.quelle, im DATEINAMEN und im Book-Feld
// "Name". Die DATEI entscheidet, nicht der Book-Haken (Lehre vom 11.09.,
// siehe brandLoeschen). Je ein GET auf den alten und den neuen Dateinamen:
//   alt da, neu = andere Datei -> Abbruch, nichts geaendert
//   alt da                     -> PATCH per Datei-ID. Per ID, nicht per
//                                 Pfad (Codex 27.09.): eine Pfad-Kontrolle
//                                 faende bei Gross/klein-Korrektur die alte
//                                 Datei und haelt sie fuer die neue
//   alt weg, neu da            -> SELBSTHEILUNG (Tobias 27.09.): die Datei
//                                 heisst schon so - App stuerzte nach dem
//                                 PATCH ab oder der Stand wurde getauscht.
//                                 Nochmal umbenennen zieht nur die App nach.
//                                 Nur wenn neu.id === m.bookImport.itemId,
//                                 sonst ist es eine fremde Datei -> Abbruch
//   beide weg                  -> mit Haken/quelle Abbruch, sonst nur die App
//
// Gesperrt (Tobias 27.09.) ohne OneDrive, waehrend Import/Warteliste
// laufen und solange fuer die Marke ein Word-Auftrag offen ist:
// outboxAbarbeiten() loescht Auftraege, deren Marke es nicht mehr gibt.
// Importierte Books duerfen umbenannt werden (Tobias 27.09.) - die
// Grundregel "importierte Books fasst die App nie an" gilt hier nicht.
//
// Bewusst hingenommen (27.09.): snap.historie/snap.kerninfos aus dem
// PC-Export sind nach der ALTEN quelle geschluesselt. Bis zum naechsten
// PC-Export fehlt deren Anteil im Sheet; m.events und m.kerninfos (das,
// was der App-Import liest) ziehen sofort mit.
//
// Bekannte Grenzen (Codex-Code-Review 27.09., beide mit Meldung, nicht still):
//  * PATCH durch, Antwort UND Nachkontrolle verloren, und genau in dieser
//    Sekunde entsteht ein Word-Auftrag unter dem alten Namen: der zweite
//    Versuch sperrt wegen der Warteliste, der Auftrag laeuft ins Leere
//    ("braucht dich"). Drei Zufaelle zugleich.
//  * Stand-Tausch waehrend des PATCH, und im neuen Stand hat die Marke ohne
//    bookordner ein ANDERES Rating: der zweite Versuch sucht im falschen
//    Ordner und meldet "nicht gefunden". "Daten pruefen" findet die Datei.
// Immer nur EIN Umbenennen zur Zeit (Codex 27.09.): Sheet zu, neu auf,
// nochmal umbenennen - zwei PATCHes mit vertauschten Antworten liessen
// Datei und App still auseinanderlaufen.
let umbenennungLaeuft = false;
async function markeUmbenennen(m, eingabe) {
  if (umbenennungLaeuft)
    return "Es läuft schon ein Umbenennen — bitte kurz warten.";
  umbenennungLaeuft = true;
  try { return await markeUmbenennenEinmal(m, eingabe); }
  finally { umbenennungLaeuft = false; }
}

async function markeUmbenennenEinmal(m, eingabe) {
  const neu = String(eingabe || "").trim();
  const alt = m.name;
  if (!neu) return "Name fehlt.";
  if (neu === alt) return "Der Name ist unverändert.";
  if (!bookNameOk(neu)) return BOOK_NAME_HINWEIS;
  if (markeExistiert(neu, m)) return "Diese Brand gibt es schon.";
  if (typeof OD === "undefined" || !OD.konto())
    return "Ohne OneDrive-Anmeldung kann nicht umbenannt werden — es " +
      "wurde nichts geändert.";
  if (importLaeuft || outboxLaeuft)
    return "Gerade läuft ein Abgleich mit OneDrive — bitte gleich " +
      "nochmal versuchen. Es wurde nichts geändert.";
  const s = schluessel(alt);
  if (bookImFlug.has(s) || outbox().some((e) => schluessel(e.marke) === s))
    return "Für diese Brand ist noch ein Word-Auftrag offen (Warteliste). " +
      "Erst wenn er durch ist, kann sie umbenannt werden — es wurde " +
      "nichts geändert.";

  // Ordner VOR dem ersten await festhalten und nach dem Umbenennen als
  // bookordner eintragen: dort liegt die Datei nachweislich.
  // Ohne Brandrating und bookordner gibt es keinen Ordner und kein Book -
  // bookOrdner() wuerde dann werfen (Review 27.09.; im Bestand 0 von 120).
  const ordner = m.bookordner || m.brandrating ? bookOrdner(m) : null;
  const dateiInfo = async (name) => {
    if (!ordner || !bookNameOk(name)) return null;   // kann kein Book haben
    const r = await OD.graphRoh(bookDateiPfad(ordner, name) +
                                "?$select=id,name");
    if (r && r.status === 404) return null;
    return r && r.ok ? r.json() : undefined;  // undefined: unklar
  };
  const vorher = await dateiInfo(alt);
  const ziel = await dateiInfo(neu);
  if (vorher === undefined || ziel === undefined)
    return "OneDrive hat nicht sauber geantwortet (Netz?) — es wurde " +
      "nichts geändert, bitte nochmal versuchen.";

  // Welche Datei ist UNSERE? Kennt der Import die ID (Bestand 68/68), zaehlt
  // nur sie - auch fuer die Datei am alten Pfad (Codex 27.09.: eine Kopie
  // mit dem Markennamen am erwarteten Ort, das echte Book woanders - die
  // App haette die Kopie umbenannt). Sonst ist es die am alten Pfad.
  // Eine Datei unter dem neuen Namen mit anderer ID ist fremd, auch fuer
  // die Selbstheilung (Zufallstest 27.09.: die App uebernahm sie still).
  // ponytail: ein frisch angelegtes, noch nie importiertes Book hat keine
  // itemId - bricht genau dann der PATCH-Moment ab, heilt erst der Import.
  const importId = m.bookImport && m.bookImport.itemId;
  if (vorher && importId && vorher.id !== importId)
    return "Am erwarteten Ort liegt ein anderes Brand-Book als das zuletzt " +
      "eingelesene. Bitte die App einmal schließen und neu öffnen (Books " +
      "werden neu eingelesen) oder „Daten prüfen“ — es wurde nichts geändert.";
  const eigeneId = importId || (vorher && vorher.id);
  if (ziel && ziel.id !== eigeneId)
    return `„Brand-Book ${neu}.docx“ gibt es in „${bookOrdnerName(ordner)}“ ` +
      "schon — es wurde nichts geändert.";

  let datei = false;               // hat die Marke hinterher ein Book?
  if (vorher) {
    const dateiName = `Brand-Book ${neu}.docx`;
    const item = "/me/drive/items/" + vorher.id;
    const r = await OD.graphRoh(item, { method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: dateiName }) });
    logZeile("brand-umbenennen-datei", { alt, neu, ordner,
      status: r ? r.status : 0, code: await logFehlerCode(r) });
    let ok = !!(r && r.ok);
    if (!r) {
      // Keine Antwort heisst nicht "nicht passiert" - per ID nachsehen.
      const k = await OD.graphRoh(item + "?$select=name");
      ok = !!(k && k.ok && (await k.json()).name === dateiName);
    }
    if (!ok) {
      if (!r) return "Umbenennen nicht bestätigt — keine Antwort von " +
        "OneDrive. Bitte nochmal umbenennen; war es schon durch, zieht " +
        "die App nur noch nach.";
      // Codex 27.09.: dass Word ein Umbenennen sperrt, ist nicht
      // nachgemessen - deshalb "vermutlich".
      return r.status === 423
        ? "Umbenennen abgelehnt — das Brand-Book ist gesperrt, vermutlich " +
          "weil es in Word offen ist. In Word schließen und nochmal " +
          "versuchen. Es wurde nichts geändert."
        : "Umbenennen abgelehnt — OneDrive antwortete mit Fehler " +
          r.status + ". Es wurde nichts geändert.";
    }
    datei = true;
  } else if (ziel) {
    datei = true;
    logZeile("brand-umbenennen-nachgezogen", { alt, neu, ordner });
  } else if ((m.brandrating && m.brandrating.brandbook) || m.quelle ||
             importId) {
    // Haken, quelle ODER Import-ID: alle sagen "es gibt ein Book". Nur der
    // Haken reichte nicht - Zufallstest 27.09.: Book im falschen Ordner,
    // Haken weg, quelle da -> die App benannte still nur sich um (im
    // Bestand 1 Marke mit quelle ohne Haken). Die ID: Codex 27.09.
    return `Brand-Book nicht gefunden (erwartet in „${bookOrdnerName(ordner)}“) — ` +
      "es wurde nichts geändert.";
  }

  // Waehrend des Wartens kann der Stand getauscht worden sein (Laden,
  // Import). Dann NICHT per Namen nachraten (Codex 27.09.: traefe ggf. die
  // falsche Marke) - nochmal umbenennen heilt ueber "alt weg, neu da".
  if (!datenstand || !datenstand.marken.includes(m)) {
    logZeile("brand-umbenennen-abbruch", { alt, neu, datei,
      warum: "Datenstand waehrend des Wartens getauscht" });
    return "Der Datenstand wurde zwischendurch neu geladen. Bitte die " +
      "Brand nochmal öffnen und nochmal umbenennen.";
  }
  m.name = neu;
  if (datei) {
    m.quelle = "Brand-Book " + neu;
    m.bookordner = ordner;
    // Datei nachweislich da, Haken fehlt -> mitsetzen (Tobias 27.09.), wie
    // "Haken setzen" in "Daten pruefen" (book-ohne-haken). Ohne Haken
    // verwirft bookKerninfos() den Name-Nachtrag still als "kein-book".
    if (m.brandrating && !String(m.brandrating.brandbook || "").trim()) {
      m.brandrating.brandbook = "✔️";
      logZeile("brand-umbenennen-haken", { alt, neu });
    }
  }
  for (const p of [datenstand.letzteAktion, datenstand.letztesBook])
    if (p && schluessel(p.name) === s) p.name = neu;
  // Netz fuers Wartefenster (Codex 27.09.): ein Auftrag, der WAEHREND des
  // PATCH unter dem alten Namen entstand, zieht mit - sonst loescht
  // outboxAbarbeiten() ihn als "Marke weg". Der Schluessel beginnt immer
  // mit schluessel(name), siehe outboxSchluessel().
  // ponytail: bookKette/bookImFlug behalten fuer diesen Moment den alten
  // Schluessel - ein Word-Vorgang aus genau diesem Fenster kann parallel
  // zu einem neuen laufen. Sperre ueber die ganze App, falls das je auftritt.
  for (const e of outbox()) if (schluessel(e.marke) === s) {
    e.marke = neu;
    e.k = schluessel(neu) + e.k.slice(s.length);
  }
  listeVeraltet = true;
  datenstandPersistieren();
  logZeile("brand-umbenannt", { alt, neu, datei });
  // Feld "Name" im Book - ueber den normalen Kerninfos-Weg, scheitert es,
  // steht der Auftrag in der Warteliste (Tobias 27.09.).
  if (datei) bookKerninfosMelden(m);
  return null;
}

// -------------------------------------- Rating abgeschlossen (Phase 5)

// Book-Ablage in OneDrive (Ordner je Rating darunter: "A Brands"…).
// Seit v56 (Tobias 03.09.) in den Einstellungen aenderbar - Andreas Ordner
// kann sich aendern. Pro Geraet in localStorage, wie die uebrigen
// Einstellungen: der Pfad haengt am OneDrive-Konto, nicht an den Daten.
const BOOK_BASIS_STD = "/UGC/Brand-Books";

// Eingetippten Pfad -> Graph-Adresse. Fuehrender Slash wird ergaenzt,
// nachlaufende entfernt, damit "Dokumente/Brand-Books/" genauso geht wie
// "/Dokumente/Brand-Books". Leer = Standard.
function bookBasis() {
  const roh = String(einst.bookPfad || BOOK_BASIS_STD).trim()
    .replace(/^\/+|\/+$/g, "");
  return "/me/drive/root:/" + (roh || BOOK_BASIS_STD.replace(/^\//, ""));
}
const DOCX_TYP = "application/vnd.openxmlformats-officedocument" +
                 ".wordprocessingml.document";

// Wo das Book WIRKLICH liegt. Der Ordner kommt vom Rating - aendert sich
// das Rating spaeter (seit v42 jederzeit moeglich), zeigt ein frisch
// berechneter Pfad in den falschen Ordner: Loeschen, Rueckgaengig und
// Aktualisieren griffen dann ins Leere und liessen eine verwaiste Datei
// zurueck (Tobias 01.09., "Brand-Book Tobiiiiii.docx"). Deshalb merkt sich
// die Brand beim Erstellen ihren Ordner; nur wenn der fehlt (Andreas
// gewachsene Books, die die App nie angelegt hat) wird gerechnet.
function bookPfad(m) {
  // Der Ordner kommt aus bookOrdner() - EINE Stelle, die entscheidet, wo ein
  // Book liegt. Zwei Stellen mit derselben Fallunterscheidung sind genau das
  // Muster, aus dem der m.gruppe/m.bookordner-Fehler von v122 entstanden ist.
  return bookDateiPfad(bookOrdner(m), m.name);
}

// EIN Ort, der den Dateipfad baut (v176) - bookVerschieben() hatte bis v175
// eine eigene Kopie. Der Name geht ROH in die Graph-URL; was darin nichts
// verloren hat, haelt bookNameOk() vor jedem schreibenden Zugriff fern.
function bookDateiPfad(ordner, name) {
  return `${bookBasis()}/${bookOrdnerName(ordner)}/Brand-Book ${name}.docx`;
}

// Sicherheits-Review 26.09. (Backlog 14): ein Markenname wie
// "x/../../Wichtig" traf nach der URL-Normalisierung eine BELIEBIGE .docx
// in Andreas OneDrive - DELETE, PATCH und PUT inklusive (nachgemessen).
// / \ : * ? " < > | verbietet OneDrive im Dateinamen ohnehin, # und %
// zerschneiden den Pfad. Geprueft wird beim Anlegen UND vor jedem
// schreibenden Book-Zugriff: im Bestand steht "Zenwatch / Zenring" (Rating
// D, ohne Book) - der Name bleibt, Book-Aktionen werden abgewiesen
// (Tobias 26.09.). Ein solcher Name KANN kein Book haben.
// Großtest 04.10.: auch Steuerzeichen (U+0000-U+001F) - OneDrive lehnt sie im
// Dateinamen ab, und im Book-Text machten sie document.xml ungueltig.
const BOOK_NAME_VERBOTEN = /[\\/:*?"<>|#%\u0000-\u001F]/;
const BOOK_NAME_HINWEIS = "Der Name enthält ein Zeichen, das in einem " +
  "Dateinamen nicht erlaubt ist ( / \\ : * ? \" < > | # % oder ein " +
  "unsichtbares Steuerzeichen).";
function bookNameOk(name) {
  return !BOOK_NAME_VERBOTEN.test(String(name == null ? "" : name));
}

// ---------------------------------------- Book-Waechter (v154, Backlog 23)
//
// EINE Wahrheit, nicht zwei (23.09., Entscheidung mit Codex gegengeprueft).
//
// Bis v153 gab es zwei Mechanismen fuer dieselbe Frage "hat sich ein Book
// geaendert?": diesen Waechter mit einem eigenen cTag-Merker im
// localStorage, und seit v142 den Import-Merker je Marke im Datenstand.
// Vier gemeldete Fehler (B3, B5, B6, B7) waren allesamt Folgen davon, dass
// der Waechter eine eigene Vergleichsbasis pflegte, die niemand sonst kannte:
//
//   B3  Nach einem PC-Snapshot setzte er die Basis STILL neu - wer in dem
//       Fenster im Word tippte, wurde nie gemeldet.
//   B5  Ein eigener PUT zog den Merker nach und loeschte damit den Hinweis
//       auf eine FREMDE Aenderung mit.
//   B6  Er mass die DATEI, nicht den Inhalt: das Abendritual (herunterladen,
//       arbeiten, hochladen) meldete 57 Marken als "in Word geaendert",
//       waehrend der Import-Probelauf +0/-0 sagte.
//   B7  Bei einem Befund zog er den Merker absichtlich NICHT nach - der
//       Hinweis liess sich durch Nachpruefen nie aufloesen.
//
// Alle vier verschwinden mit der Basis. Gefragt wird jetzt der Import:
// `importFaellig()` vergleicht driveId, itemId, cTag UND Leser-Version
// gegen den Merker, den der Import beim Uebernehmen weitersetzt. Damit
// gilt:
//
//   * kein Snapshot-Reset mehr, also kein blindes Fenster (B3)
//   * ein eigener PUT beruehrt den Import-Merker nicht (B5)
//   * ein Import loest den Hinweis auf, auch wenn der Inhalt gleich war -
//     Nachpruefen wirkt wieder (B7)
//   * die Aussage ist ehrlich: nach dem Abendritual sind die Books
//     tatsaechlich ungelesen, nicht "in Word geaendert" (B6)
//
// Was der Hinweis kostet: er sagt jetzt "noch nicht gelesen" statt "in Word
// geaendert". Das ist weniger, als es klingt - der Waechter konnte den
// Unterschied noch nie kennen, er hat ihn nur behauptet.
//
// Gelesen wird ueber bookListe() - dieselbe Funktion, die der Import
// benutzt: mit Blaetterung, mit Warteschleife bei Drosselung, und mit
// itemId und driveId statt nur dem Namen. Vier Abrufe fuer 62 Marken.
let bookGeaendert = new Map();   // Markenname -> aktueller cTag. Nur Anzeige.

// Die Dateiliste des letzten Ordner-Abrufs (v137, Backlog 7).
// bookAenderungenPruefen() holt sie ohnehin und warf sie bisher bis auf den
// cTag weg - genau das war der blinde Fleck: der Waechter verglich Daten
// gegen Daten, nie DATEIEN gegen Daten. Im Quelltext stand der Hinweis sogar
// schon ("keine Datei -> Backlog 7, nicht hier").
// Ordnerbuchstabe -> Map(Dateiname -> cTag).
// Nur Anzeige, wie bookGeaendert: weder Datenstand noch localStorage.
let bookDateien = new Map();

// Ordner, deren Listing beim letzten Waechterlauf nicht lesbar war.
// Nur Anzeige, wie bookDateien: ohne sie meldet "Daten pruefen" Ruhe
// fuer Marken, ueber die es gar nichts erfahren hat (Review 23.09.).
let bookOrdnerFehlt = [];

// Die vier Rating-Ordner. Bis v136 lief der Abruf nur ueber die Ordner, die
// aus den Marken abgeleitet waren - eine verwaiste Datei liegt aber gerade
// dort, wo die App keine Marke erwartet. Praktisch aendert das nichts an den
// vier Abrufen: im echten Bestand sind ohnehin alle vier Ordner belegt.
// v191 (Backlog 58): dazu die zwei Kundenauftrags-Ordner. Anders als A-D sagen
// sie nichts ueber das Rating, sondern ueber den Zustand: laufender Auftrag und
// Kundenpflege -> "Kundenaufträge", abgeschlossen -> ".../Archiv". m.bookordner
// speichert wie bei A-D den Ort, an dem die Datei WIRKLICH liegt.
// D1-D3 (Tobias 23.12.): Unterordner von "D Brands", je Grund einer.
const BOOK_ORDNER = ["A", "B", "C", "D", "Kundenaufträge", "Kundenaufträge/Archiv",
                     "D1", "D2", "D3"];

// Ordnerkennung -> Ordnername unter Brand-Books. EINE Stelle (v191): A-D
// heissen "X Brands", die Kundenauftrags-Ordner heissen wie ihre Kennung.
// Bis v190 haengten fuenf Stellen " Brands" von Hand an - mit einem fuenften
// Ordner waere daraus "Kundenaufträge Brands" geworden.
function bookOrdnerName(o) {
  if (/^D[1-3]$/i.test(String(o))) return "D Brands/" + String(o).toUpperCase();
  return istRatingOrdner(o) ? `${o} Brands` : String(o);
}
function istRatingOrdner(o) { return /^([A-D]|D[1-3])$/i.test(String(o)); }

// Dateiname -> Markenname. Muss zu bookPfad() passen, das genauso baut.
// ponytail: Books, die NICHT so heissen, sieht die Waisen-Suche nicht. Das
// ist die bewusste Grenze - lieber ein uebersehener Sonderfall als ein
// Fehlalarm auf jede fremde .docx im Ordner.
const BOOK_DATEI = /^Brand-Book (.+)\.docx$/i;

// Ohne Brandrating (von Hand angelegter Kunde, v188): "" statt Absturz.
// Bis v187 warf das hier - und importLauf() ruft es fuer JEDE Marke, ein
// einziger solcher Kunde haette den Word-Import fuer alle abgebrochen.
function bookOrdner(m) {
  return m.bookordner ||
    (m.brandrating ? String(m.brandrating.rating).trim() : "");
}

// Steht die Marke im Kundenbereich (Auftrag, Archiv, Kundenpflege)?
// EIN Praedikat fuer alles, was dort gesperrt ist: Pitchliste, Antworten,
// Verschieben, Rating (v193). Hoechstens einer der drei Zweige existiert.
function imKundenbereich(m) {
  return !!(m && (m.kundenauftrag || m.kundenarchiv || m.kundenpflege));
}

// Wohin GEHOERT das Book nach dem Zustand (v193)? NICHT bookOrdner(): das
// sagt, wo es wirklich liegt (m.bookordner), und wird nie hieraus berechnet.
// v197 (Andrea, 03.10.): ab dem Kundenauftrag bleibt das Book in
// "Kundenaufträge" - auch in Kundenpflege und ruhend, vorerst. Es zaehlt nur
// fuer Rating und Pitch. "Kundenaufträge/Archiv" bleibt in BOOK_ORDNER, damit
// "Daten prüfen" alte Books dort findet und zum Zurueckschieben meldet.
function bookSollOrdner(m) {
  if (imKundenbereich(m)) return "Kundenaufträge";
  return ratingOrdner(m);
}

// DER Weg, ein Book in einen anderen Ordner zu ziehen (v193). Rating-Wechsel,
// Kundenauftrag und "Daten pruefen" laufen alle hier durch.
//
// IN der Schreib-Kette der Marke (bookImFlugKettig), nicht daneben (Codex,
// 02.10.): ein laufender Word-Eintrag wird erst fertig, jeder spaetere
// wartet und liest bookPfad() danach mit dem NEUEN Ordner. Bis v192 lief
// der Rating-Umzug neben der Kette - ein Eintrag konnte am alten Pfad landen.
// Und es wird NICHTS abgewiesen: zwei Umzuege kurz hintereinander (in den
// Auftrag, gleich abschliessen) laufen nacheinander, der zweite sieht den
// neuen Zustand. Eine Sperre, die "laeuft schon" sagt, haette ihn verschluckt.
//
// von/nach erst IM Kettenglied bestimmen (Ziel = bookSollOrdner()).
// Rueckgabe { erg, von, nach }; erg wie bookVerschieben, dazu "ohne" (kein
// Book) und "gleich". Setzt bookordner, SPEICHERT aber nicht - das tut der
// Aufrufer, der ohnehin speichert (Formular, Daten pruefen, bookNachziehen).
// Sonst ginge je Umzug ein zweiter kompletter Datenstand-Upload raus.
async function bookUmziehen(m) {
  if (!m.brandrating || !String(m.brandrating.brandbook || "").trim())
    return { erg: "ohne" };                  // Hand-Kunde: nicht erst warten
  // ponytail: wartet, bis ein laufender Import durch ist - der liest die
  // Ordner nacheinander und saehe eine wandernde Datei sonst gar nicht oder
  // doppelt (Codex). Ein Import, der WAEHREND des PATCH startet, bleibt
  // moeglich; der naechste Lauf stimmt wieder.
  // VOR der Kette warten, nicht darin (Code-Review 02.10.): der Import reiht
  // sich je Marke in DIESELBE Kette ein (importEinBook) - wartete der Umzug
  // drinnen auf ihn, warteten beide aufeinander, bis zum Neuladen.
  while (importLaeuft) await new Promise((r) => setTimeout(r, 1000));
  return bookImFlugKettig(m, async () => {
    // Frisch aufloesen: der Import ersetzt Marken-Objekte im Datenstand.
    // Am alten Objekt gesetzt, ginge bookordner beim Speichern verloren -
    // Datei verschoben, Daten zeigen woanders hin ("Besser im Glas").
    m = (datenstand && markeZuName(m.name)) || m;
    if (!m.brandrating || !String(m.brandrating.brandbook || "").trim())
      return { erg: "ohne" };
    const von = bookOrdner(m);
    const nach = bookSollOrdner(m);
    if (!nach || String(von) === String(nach)) return { erg: "gleich", von, nach };
    let erg = await bookVerschieben(m, von, nach);
    // Unklar heisst nicht "liegt noch da" (Codex): ging nur die Antwort
    // verloren, ist die Datei schon drueben. Einmal nachsehen - auch bei
    // "nicht gefunden" (jemand hat sie schon von Hand verschoben).
    // Als verschoben gilt sie nur, wenn sie an der QUELLE nachweislich weg
    // (404) UND am Ziel da ist. Nur "am Ziel da" reicht nicht: dort kann eine
    // gleichnamige Kopie liegen, an der der PATCH gerade gescheitert ist -
    // das Original bliebe zurueck (Codex, Runde 2).
    if (erg !== "verschoben" && bookNameOk(m.name)) {
      const q = await OD.graphRoh(bookDateiPfad(von, m.name) + "?$select=id");
      const z = q && q.status === 404 &&
        await OD.graphRoh(bookDateiPfad(nach, m.name) + "?$select=id");
      if (z && z.ok) erg = "verschoben";
    }
    if (erg === "verschoben") m.bookordner = nach;
    return { erg, von, nach };
  });
}

// Nach einem Zustandswechsel (Knopf) das Book nachziehen, ohne zu warten:
// der Zustand ist schon gespeichert, die Datei folgt. Scheitert es, sieht
// "Daten pruefen" den Unterschied (Befund book-zustand) und bietet ihn an.
// `zusatz` (v233, K14): Satz, der an eine FEHLER-Meldung angehaengt wird.
// Erst warten, bis der eingereihte Zustand gespeichert ist (Codex 20.11.,
// seit v193): sonst konnte bei laufendem Upload das Book schon umziehen,
// waehrend der Zustand noch in der Kette wartet - App zu, Handgriff weg.
function bookNachziehen(m, zusatz) {
  return persistRuhe().then(() => bookUmziehen(m)).then((r) => {
    if (r.erg === "verschoben") { listeVeraltet = true; datenstandPersistieren(); }
    umzugMeldung(r, zusatz);
  }, () => umzugMeldung({ erg: "fehler", von: bookOrdner(m) }, zusatz));
}

// Banner zum Umzug. Still bei "ohne"/"gleich": da ist nichts passiert.
function umzugMeldung(r, zusatz) {
  if (!r || r.erg === "ohne" || r.erg === "gleich") return;
  banner(r.erg === "verschoben"
    ? `Book nach „${bookOrdnerName(r.nach)}“ verschoben.`
    : (r.erg === "nicht gefunden"
      ? `Book nicht in „${bookOrdnerName(r.von)}“ gefunden — „Daten prüfen“ zeigt, wo es liegt.`
      : `Book konnte nicht verschoben werden — es bleibt in „${bookOrdnerName(r.von)}“. ` +
        "„Daten prüfen“ bietet es später nochmal an.") + (zusatz || ""));
}

// ENTFALLEN mit v154: der geraetespezifische cTag-Merker (CTAG_KEY,
// merkerLies/Setz/Loeschen/Sichern, bookMerkerSetzen). Er war die zweite
// Vergleichsbasis neben dem Import-Merker und die Ursache von B3, B5, B6
// und B7. Die Begruendungen von v123 und v130 stehen in der Chronik; sie
// gelten fuer ein Problem, das es nicht mehr gibt.
//
// Was damit ebenfalls weg ist: das Nachziehen nach einem eigenen PUT. Ein
// eigener Schreibvorgang macht die Datei jetzt "noch nicht gelesen", bis
// der naechste Import sie geholt hat. Das ist ABSICHT und die sichere
// Richtung - die App behauptet nie, einen Stand gelesen zu haben, den sie
// nicht gelesen hat. Preis: nach einem Rating-Wechsel oder einem
// Historien-Eintrag laedt der naechste Import dieses eine Book neu.

// Vier Ordner-Abrufe (A-D Brands), nicht 104 Einzelabfragen. Muster wie
// pruefeSicherungen(). NIE ueber ":/content" abfragen: darauf antwortet
// Graph mit einer 302 auf eine Download-URL, fetch folgt ihr, und das ETag
// der Endantwort gehoert dann dem Storage-Blob statt dem driveItem.
async function bookAenderungenPruefen() {
  if (!datenstand || typeof OD === "undefined" || !OD.konto()) return [];
  const liste = await bookListe();
  // Ein nicht lesbarer Ordner darf nicht spurlos bleiben (Review-Fund
  // 23.09.): Seine Marken tauchen weder im Waechter noch in "Daten
  // pruefen" auf - beide melden dann Ruhe, obwohl sie nichts wissen. Der
  // alte Waechter hat das protokolliert, beim Umbau ist es verlorengegangen.
  // `bookOrdnerFehlt` traegt es bis in die Anzeige.
  bookOrdnerFehlt = liste.fehlt || [];
  for (const o of bookOrdnerFehlt) {
    logZeile("book-pruefen", { ordner: o, warum: "Listing nicht lesbar" });
  }
  // Gar nichts gelesen -> nichts behaupten. Ein leeres Ergebnis wuerde
  // sonst jeden offenen Hinweis loeschen.
  if (!liste.ordner.size) return [];

  // Dateiliste fuer bestandDateiBefunde() ("Daten pruefen", Backlog 7).
  // Sie kam bisher aus dem eigenen Listing des Waechters; jetzt aus
  // demselben Abruf. Dort wird nur Ordner -> (Dateiname -> cTag)
  // gebraucht, nicht der ganze Datensatz.
  const flach = new Map();
  for (const [o, map] of liste.ordner) {
    const eintraege = new Map();
    for (const [name, d] of map) eintraege.set(name, d.cTag || "");
    flach.set(o, eintraege);
  }
  bookDateien = flach;

  const offen = new Map();
  for (const m of datenstand.marken || []) {
    if (!(m.brandrating && m.brandrating.brandbook)) continue;
    const map = liste.ordner.get(bookOrdner(m));
    if (!map) {
      // Ordner diesmal nicht lesbar (Netz, Sperre, Drosselung). Ein schon
      // erkannter Hinweis darf dadurch NICHT aus der Anzeige fallen - die
      // Lage besteht ja weiter.
      const alt = bookGeaendert.get(m.name);
      if (alt !== undefined) offen.set(m.name, alt);
      continue;
    }
    const datei = map.get(`Brand-Book ${m.name}.docx`);
    if (!datei) continue;              // keine Datei -> Backlog 7, nicht hier
    // Der cTag bleibt der WERT: das Wegklicken merkt sich ihn, damit
    // dieselbe Lage weg bleibt und eine neue Aenderung die Zeile von
    // selbst zurueckholt (bookAenderungZeile).
    if (importFaellig(m, datei)) offen.set(m.name, datei.cTag || "");
  }
  bookGeaendert = offen;
  return [...offen.keys()];
}

// Dateien gegen Daten (v137, Backlog 7 + 28).
//
// REIN wie bestandBefunde(): Marken rein, Dateiliste rein, Befunde raus. Die
// Liste wird hier NICHT geholt - sie kommt aus bookAenderungenPruefen().
// Gleiches Muster und gleicher Grund wie bei sicherungenAussortieren(): so
// prueft der Test beide Faelle ohne OneDrive und ohne DOM.
//
// Zwei Befunde, mit Absicht verschieden eingestuft:
//
//   falscher Ordner -> FEHLER, mit Reparatur. `m.bookordner` ist das Feld
//     "wo die Datei liegt", NICHT das Rating - die beiden duerfen
//     auseinanderlaufen (Landpark, urbanjngl, 11.09.). Stimmt es nicht,
//     zeigt bookPfad() ins Leere und die Gruppenanzeige luegt.
//
//   verwaiste Datei -> HINWEIS, ohne Reparatur. Sie kann gewollt sein
//     (Entwurf, Zwischenstand, von Hand angelegt). Als Fehler wuerde sie die
//     Warnkarte bei JEDEM Start hochziehen und waere nach drei Tagen Tapete
//     - dieselbe Falle wie beim 4-Sekunden-Banner vom 04.09.
//
// Ein nicht gelesener Ordner fehlt in `dateien` und erzeugt deshalb gar
// nichts. Geschwiegen wird hier vom Aufbau her, nicht durch eine Sonderabfrage
// - das ist die Projektregel "lieber schweigen als raten" als Struktur.
//
// ponytail: liegt dieselbe Datei in ZWEI Ordnern, gewinnt der zuletzt
// gelesene. Aufmachen, wenn Kopien real vorkommen - dann ist "doppelt
// vorhanden" ein eigener Befund und keine stille Auswahl.
function bestandDateiBefunde(marken, dateien) {
  const fehler = [], hinweise = [];
  if (!dateien || !dateien.size) return { fehler: fehler, hinweise: hinweise };
  // Wo liegt welche Datei wirklich? Schluessel des Markennamens -> Fundort.
  const gefunden = new Map();
  for (const paar of dateien) {
    const ordner = paar[0];
    for (const datei of paar[1].keys()) {
      const t = BOOK_DATEI.exec(String(datei));
      if (t) gefunden.set(schluessel(t[1]), { ordner: ordner, datei: datei });
    }
  }
  const bekannt = new Set();
  for (const m of marken || []) {
    const s = schluessel(m.name);
    bekannt.add(s);
    const ort = gefunden.get(s);

    // --- Z2 (v171): der Haken gegen die WIRKLICHKEIT, beide Richtungen ---
    //
    // Bis v170 beantwortete die App "hat diese Marke ein Brand-Book?" an
    // DREI Stellen verschieden:
    //   * der Waechter          am Haken brandrating.brandbook
    //   * "Daten pruefen"       am Feld m.quelle
    //   * der Import            an der Datei im Ordner
    //
    // Gemessen am 25.09.: Haken 64, quelle 64, Datei 66. Haken und quelle
    // laufen IMMER synchron - bookErstelltDaten() setzt beide zusammen -,
    // weshalb der alte Befund "haken-ohne-book" gar nichts finden KONNTE:
    // er verglich zwei Felder, die nicht auseinanderlaufen koennen. Die
    // echte Luecke waren zwei Marken, die nur der Import kannte
    // (Bergmensch, Teaballs): ihre Dokumente werden gelesen, aber der
    // Waechter ueberspringt sie, also kommt kein "noch nicht gelesen".
    //
    // Hier ist die einzige Stelle mit der TATSACHE - die Dateiliste aus dem
    // Ordner-Listing. Deshalb wird der Haken jetzt gegen sie geprueft und
    // nicht mehr gegen einen zweiten Datenbank-Eintrag.
    const haken = !!String((m.brandrating && m.brandrating.brandbook) || "").trim();
    if (ort && !haken) {
      // HINWEIS, nicht Fehler: es geht nichts verloren, der Waechter ist nur
      // blind. Ein Fehler stuende als dauerhafte Warnkarte da - dieselbe
      // Ueberlegung wie beim Zaehler-Befund (test_v139).
      hinweise.push({ name: m.name, art: "book-ohne-haken",
        ordner: ort.ordner,
        text: "Dokument liegt in \u201e" + bookOrdnerName(ort.ordner) + "\u201c, "
              + "aber der Haken \u201eBrand Book\u201c fehlt \u2014 "
              + "\u201enoch nicht gelesen\u201c wird f\u00fcr diese Marke "
              + "nie gemeldet" });
    } else if (!ort && haken) {
      // SCHWEIGEN STATT RATEN (Regel aus v137, hier prompt wieder
      // zugeschlagen): "keine Datei gefunden" ist nicht dasselbe wie "es
      // gibt keine Datei". Wurde der Ordner, in dem sie liegen MUESSTE,
      // gar nicht gelesen - kein Zugriff, Listing fehlgeschlagen -, weiss
      // die App nichts und darf nichts behaupten. Der erste Entwurf vom
      // 25.09. hat hier gemeldet und ist an test_v137 aufgelaufen.
      const soll = String(bookOrdner(m) || "").trim().toUpperCase();
      let gelesen = false;
      for (const o of dateien.keys())
        if (String(o).toUpperCase() === soll) gelesen = true;
      if (soll && gelesen) {
        fehler.push({ name: m.name, art: "haken-ohne-book",
          text: "Haken \u201eBrand Book\u201c gesetzt, aber in \u201e"
                + bookOrdnerName(bookOrdner(m)) + "\u201c liegt keine Datei" });
      }
    }

    if (!ort) continue;                       // keine Datei -> Rest entfaellt
    const gross = (o) => String(o || "").trim().toUpperCase();
    const soll = gross(bookOrdner(m));
    if (!soll) continue;
    if (soll === gross(ort.ordner)) {
      // --- v193: Ort stimmt, aber der ZUSTAND verlangt einen anderen Ordner
      // (Verschieben gescheitert, z. B. offline - oder das eine Auftrags-Book
      // von vor v193). Nur im Kundenbereich oder wenn die Datei in einem
      // Auftrags-Ordner liegt: ein normales Book im "falschen" Rating-Ordner
      // meldet schon der Rating-Abgleich, das hier waere doppelt. Steht
      // bewusst HINTER dem Vergleich mit bookordner: erst der gespeicherte
      // Ort richtig, nie beide Befunde fuer dieselbe Marke (Codex).
      const zustand = bookSollOrdner(m);
      if (haken && zustand && gross(zustand) !== soll &&
          (imKundenbereich(m) || !istRatingOrdner(ort.ordner) ||
           // Alles rund um D1-D3 (auch D1 -> B gescheitert): den Fall sieht
           // kein anderer Abgleich.
           (zustand[0] === "D" && soll[0] === "D") ||
           /^D[1-3]$/.test(gross(zustand)) || /^D[1-3]$/.test(soll))) {
        fehler.push({ name: m.name, art: "book-zustand", ordner: ort.ordner,
          text: "Book liegt in „" + bookOrdnerName(ort.ordner) + "“, "
                + "gehört nach „" + bookOrdnerName(zustand) + "“" });
      }
      continue;
    }
    fehler.push({ name: m.name, art: "book-falscher-ordner",
      ordner: ort.ordner,
      text: "Datei liegt in \u201e" + bookOrdnerName(ort.ordner) + "\u201c, erwartet "
            + "wurde \u201e" + bookOrdnerName(bookOrdner(m)) + "\u201c" });
  }
  for (const paar of gefunden) {
    if (bekannt.has(paar[0])) continue;
    hinweise.push({ name: paar[1].datei, art: "book-verwaist",
      text: "liegt in \u201e" + bookOrdnerName(paar[1].ordner) + "\u201c, dazu gibt es "
            + "keine Marke" });
  }
  return { fehler: fehler, hinweise: hinweise };
}

// Werte fuer die Template-Platzhalter (pur, testbar): Name + Kontaktfelder
// aus den Kerninfos + die vier Rating-Werte aus dem Brand Rating. Die
// Schluessel sind die Labels aus der Kerninfos-Tabelle, weil der Platzhalter
// im Template {{Label}} heisst (siehe template_platzhalter.py).
// ================================================================ S3
// WORD-LESER ÜBER DOMParser
//
// Gegenstück zu ugc_core.extract_events() / extract_kerninfos(), damit die
// App die Brand-Books selbst lesen kann und der PC aus der Schleife fällt.
//
// WARUM DOMParser und nicht die vorhandenen Regex-Helfer (wordZeilen/
// wordZellen/wordText): wordText() setzt zwischen Word-Runs ein Leerzeichen.
// Word zerlegt Text ständig in Runs - im echten Bestand steht das Datum
// FÜNFMAL IN VIER BOOKS zerlegt ("3"·"1."·"08."·"2026"), und die Regex-Lesart
// macht daraus "3 1. 08. 2026" -> geparst 01.08. statt 31.08. Vier von vier
// falsch, ohne jede Meldung. Heute schaltet das nicht durch, weil der
// SCHREIBweg über historieSchluessel() vergleicht und Punkte wie Leerzeichen
// wegwirft. Beim LESEN entsteht der Fehler sofort.
//
// DOMParser ist im Browser eingebaut - keine Bibliothek, kein Build. Im Test
// stellt jsdom denselben DOMParser. EIN Leser, zwei Wirte.
//
// Die Regex-Helfer bleiben, wo sie sind: der Schreibweg braucht die
// Original-XML als Text, weil er sie per replace() zurückschreibt.

// Spiegel von ugc_core.klassifiziere_aktion().
//
// REIHENFOLGE BEACHTET: Python prüft "creatorpool" VOR "follow",
// naechsterSchritt() in dieser Datei umgekehrt. Bei "Creatorpool Follow-up"
// liefert Python 'Creatorpool', naechsterSchritt 'FollowUp' - eine der fünf
// bekannten Abweichungen (17.09., im Bestand 0 Treffer). Der Leser folgt
// PYTHON, weil Python die Referenz des Paritätstests ist.
function klassifiziereAktion(aktion) {
  const a = String(aktion == null ? "" : aktion).toLowerCase();
  // "Schritt: ..." ZUERST (v172): Andreas eigener Schritt, von der App
  // geschrieben oder von ihr selbst getippt. Muss vor allen anderen
  // stehen - "Schritt: Follow-up-Mail aufsetzen" ist ein eigener Schritt,
  // kein Follow-up. Ein Ereignis dieses Typs zaehlt in keiner Quote:
  // KONTAKT_TYPEN ist eine Positivliste, "Eigen" steht nicht drin.
  // Ohne diesen Zweig faellt der Text unten auf "Pitch" zurueck und nullt
  // ueber v170/Z1 den Follow-up-Zaehler - ein Pitch, den niemand gemacht
  // hat. Das Gegenstueck heisst klassifiziere_aktion() in ugc_core.py und
  // muss mitwandern.
  if (SCHRITT_MARKE.test(aktion == null ? "" : aktion)) return "Eigen";
  // "Rückantworten prüfen" (v175, Backlog 40): Sicherheitsnetz für Zeilen,
  // die bis v174 ins Word geschrieben wurden oder die Andrea selbst tippt.
  // Ohne diesen Zweig -> "Pitch" -> erfundener Kontakt + Zähler genullt.
  // Wortgleich eng wie in naechsterSchritt(): nur "rückantwort".
  if (a.includes("rückantwort") || a.includes("rueckantwort"))
    return "Ruecksprache";
  if (a.includes("creatorpool")) return "Creatorpool";
  return a.includes("follow") ? "FollowUp" : "Pitch";
}

// Namensraum von WordprocessingML. Geprüft wird die URI, NICHT das Präfix
// (Codex 19.09.): `nodeName === "w:tbl"` verlässt sich darauf, dass Word
// immer "w:" schreibt. Tut es heute in allen 64 Books - aber ein Dokument
// aus einem anderen Werkzeug darf deswegen nicht stillschweigend als leer
// gelten. python-docx löst über qualifizierte Namen auf, nicht über Text.
const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

function istW(el, name) {
  return !!el && el.localName === name && el.namespaceURI === W_NS;
}

// Direkte Kindelemente mit diesem lokalen Namen - NICHT getElementsByTagName().
// tbl.tr_lst, tr.tc_lst und cell.paragraphs sind bei python-docx direkte
// Kinder; getElementsByTagName() liefe in verschachtelte Tabellen hinein und
// läse deren Zeilen als eigene.
//
// ACHTUNG, KEINE VOLLE PARITÄT: `row.cells` bei python-docx ist NICHT
// tr.tc_lst - es expandiert gridSpan und zieht bei vMerge den Wert der
// Ursprungszelle nach. Verbundene Zellen werden hier deshalb nicht
// unterstützt, sondern ERKANNT UND GEMELDET (siehe domVerbunden).
function domKinder(el, name) {
  const raus = [];
  for (let k = el && el.firstElementChild; k; k = k.nextElementSibling) {
    if (istW(k, name)) raus.push(k);
  }
  return raus;
}

// Ist in dieser Zeile eine Zelle verbunden? Dann stimmt die Spaltenzuordnung
// nicht mehr, und "Bemerkung" kann als Negativ-Kreuz gelesen werden -
// nachgemessen am 19.09. Im echten Bestand 0 von 64 Books; trotzdem gemeldet
// statt geraten.
function domVerbunden(tr) {
  for (const tc of domKinder(tr, "tc")) {
    for (const pr of domKinder(tc, "tcPr")) {
      for (let k = pr.firstElementChild; k; k = k.nextElementSibling) {
        if (istW(k, "gridSpan") || istW(k, "vMerge")) return true;
      }
    }
  }
  return false;
}

// Text EINES Runs, wortgleich zu python-docx CT_R.text:
//   "".join(str(e) for e in xpath("w:br | w:cr | w:noBreakHyphen | w:ptab
//                                  | w:t | w:tab"))
// Die Umsetzungen stammen aus den __str__-Methoden von python-docx 1.2.0,
// nicht aus dem Gedächtnis - w:br ist nur bei textWrapping ein Umbruch,
// Spalten- und Seitenumbrüche liefern "".
function domLaufText(r) {
  let t = "";
  for (let k = r.firstElementChild; k; k = k.nextElementSibling) {
    if (k.namespaceURI !== W_NS) continue;
    switch (k.localName) {
      case "t": t += k.textContent; break;
      case "tab": case "ptab": t += "\t"; break;
      case "noBreakHyphen": t += "-"; break;
      case "cr": t += "\n"; break;
      case "br": {
        // Nur der Zeilenumbruch ist ein \n. Spalten- und Seitenumbruch
        // liefern "" (python-docx CT_Br.__str__).
        const typ = k.getAttributeNS(W_NS, "type") || k.getAttribute("w:type");
        if (!typ || typ === "textWrapping") t += "\n";
        break;
      }
    }
  }
  return t;
}

// Text eines Absatzes, wortgleich zu python-docx CT_P.text:
//   "".join(e.text for e in xpath("w:r | w:hyperlink"))
//
// HYPERLINKS ZÄHLEN MIT. Das war im ersten Entwurf falsch herum, und der
// Paritätslauf hat es gefunden: 14 Abweichungen in 13 Books, alle an
// verlinkten Websites und E-Mail-Adressen. Bei "Manufaktur X NS" stand die
// Instagram-Adresse als Hyperlink im ersten Absatz und der Rest als
// gewöhnlicher Run im zweiten - Python las den Link, der Entwurf den Rest.
// Ein sauberer Beleg dafür, warum echte Books geprüft werden und nicht nur
// nachgebaute XML.
function domAbsatzText(p) {
  let t = "";
  for (let k = p.firstElementChild; k; k = k.nextElementSibling) {
    if (istW(k, "r")) t += domLaufText(k);
    else if (istW(k, "hyperlink")) {
      for (const r of domKinder(k, "r")) t += domLaufText(r);
    }
  }
  return t;
}

// Zellentext wie python-docx _Cell.text: Absätze mit \n verbunden.
function domZellText(tc) {
  return domKinder(tc, "p").map(domAbsatzText).join("\n");
}

function domZeilen(tbl) { return domKinder(tbl, "tr"); }
function domZellen(tr) { return domKinder(tr, "tc"); }

// Kopfzeile prüfen wie _ist_pitch_tabelle() / _ist_antwort_tabelle():
// erste Zelle enthält "datum", zweite enthält das erwartete Wort.
function domKopfPasst(tbl, zweites) {
  const zeilen = domZeilen(tbl);
  if (!zeilen.length) return false;
  const z = domZellen(zeilen[0]);
  if (z.length < 2) return false;
  return domZellText(z[0]).trim().toLowerCase().includes("datum") &&
         domZellText(z[1]).trim().toLowerCase().includes(zweites);
}

// Ein Brand-Book lesen. Gibt IMMER ein Ergebnis zurück, nie null.
//
// Der Rückgabewert unterscheidet VIER Lagen je Tabellenart:
//   "fehlt"           - keine solche Tabelle gefunden. NICHT leer, unbekannt
//   "leer"            - Tabelle da, keine Datenzeilen. GÜLTIG leer
//   "gelesen"         - Tabelle da, Datenzeilen gelesen
//   "unvollstaendig"  - etwas stand da, das nicht gelesen werden konnte
// Dazu ok=false, wenn die XML gar nicht erst geparst werden konnte.
//
// Daran hängt der Löschfall: ein blankes [] darf nicht gleichzeitig
// "Andrea hat alles gelöscht" und "wir konnten nicht lesen" heißen.
//
// WARUM DIE VIERTE LAGE (Codex 19.09., beide nachgemessen):
//   - Eine Zeile MIT Inhalt, aber ohne Datum, wurde übersprungen und die
//     Tabelle galt als "leer". Ein Import hätte daraus Löschen abgeleitet.
//   - Verbundene Zellen verschieben die Spalten: eine Bemerkung landete als
//     Negativ-Kreuz. Im Bestand 0 von 64 Books - trotzdem gemeldet.
//
// AGGREGIERT, NICHT ÜBERSCHRIEBEN: Bei zwei Antwort-Tabellen gewann vorher
// die letzte. Eine gefüllte gefolgt von einer leeren ergab ein Ereignis UND
// den Status "leer" - gemessen am 19.09. Jetzt gewinnt die höhere Lage,
// und Unvollständigkeit sticht alles.
const LAGE_RANG = { fehlt: 0, leer: 1, gelesen: 2, unvollstaendig: 3 };

function lageHoeher(bisher, neu) {
  return LAGE_RANG[neu] > LAGE_RANG[bisher] ? neu : bisher;
}

function bookLesen(xml, parser) {
  const leer = { ok: false, grund: "", events: [], kerninfos: {},
                 kerninfosLeer: [], befunde: [],
                 tabellen: { pitch: "fehlt", antwort: "fehlt",
                             kerninfos: "fehlt" } };
  const P = parser || (typeof DOMParser !== "undefined" ? new DOMParser() : null);
  if (!P) return { ...leer, grund: "kein DOMParser" };

  let doc;
  try { doc = P.parseFromString(String(xml == null ? "" : xml), "application/xml"); }
  catch (fehler) { return { ...leer, grund: "XML nicht lesbar: " + fehler.message }; }
  if (!doc || !doc.documentElement ||
      doc.getElementsByTagName("parsererror").length) {
    return { ...leer, grund: "XML nicht lesbar" };
  }

  // Nur Tabellen der OBERSTEN Ebene, wie doc.tables bei python-docx.
  const body = domKinder(doc.documentElement, "body")[0];
  if (!body) return { ...leer, grund: "keine w:body" };
  const tabellen = domKinder(body, "tbl");

  const erg = { ok: true, grund: null, events: [], kerninfos: {},
                kerninfosLeer: [], befunde: [], hinweise: [],
                tabellen: { pitch: "fehlt", antwort: "fehlt",
                            kerninfos: "fehlt" } };
  // v234 (Codex R1 Fund 10): hat das Book die NEUE Antwort-Tabelle, gilt nur
  // sie - eine daneben stehende alte wird nicht gelesen (keine Doppelung).
  const neueAntwort = tabellen.some((t) =>
    !domKopfPasst(t, "aktion") && domKopfPasst(t, "gespr"));
  const setze = (art, lage) => {
    erg.tabellen[art] = lageHoeher(erg.tabellen[art], lage);
  };
  const melde = (art, code, wo, text) => {
    erg.befunde.push({ art, code, zeile: wo, text });
    setze(art, "unvollstaendig");
  };
  // Eine übersprungene Zeile ist nur dann harmlos, wenn sie WIRKLICH leer
  // ist. Steht Text drin, den wir nicht zuordnen können, darf daraus kein
  // "gültig leer" werden.
  const zeileHatText = (tr) =>
    domZellen(tr).some((tc) => domZellText(tc).trim());

  for (const tbl of tabellen) {
    const zeilen = domZeilen(tbl);
    const istPitch = domKopfPasst(tbl, "aktion");
    // v234: zwei Formen. Neu "Datum | Gespräch | Interesse | Absage |
    // Bemerkung", alt "Datum | Positiv | Negativ | Bemerkung".
    const antwortNeu = !istPitch && domKopfPasst(tbl, "gespr");
    const antwortAlt = !istPitch && !antwortNeu && domKopfPasst(tbl, "positiv");
    if (antwortAlt && neueAntwort) {
      erg.hinweise.push({ art: "antwort", code: "alte-antwort-tabelle",
        text: "Alte Antwort-Tabelle (Positiv/Negativ) neben der neuen — " +
              "sie wird nicht mehr gelesen und kann gelöscht werden" });
      continue;
    }
    const istAntwort = antwortNeu || antwortAlt;

    if (istPitch || istAntwort) {
      const art = istPitch ? "pitch" : "antwort";
      if (istAntwort) erg.antwortForm = antwortNeu ? "neu" : "alt";
      let n = 0;
      for (let i = 1; i < zeilen.length; i++) {
        const tr = zeilen[i];
        const z = domZellen(tr);
        if (domVerbunden(tr)) {
          melde(art, "verbundene-zelle", i,
                "Zeile hat verbundene Zellen - Spalten nicht zuverlässig");
          continue;
        }
        if (z.length < 2) {
          if (zeileHatText(tr)) melde(art, "zu-wenig-spalten", i,
            "Zeile mit Text, aber weniger als zwei Zellen");
          continue;
        }
        const datum = domZellText(z[0]);          // ROHTEXT, nicht getrimmt
        if (!datum.trim()) {
          if (zeileHatText(tr)) melde(art, "kein-datum", i,
            "Zeile mit Inhalt, aber ohne Datum");
          continue;
        }
        if (istPitch) {
          const aktion = domZellText(z[1]).trim();
          // negativ und bemerkung sind hier IMMER leer - aber sie gehören
          // trotzdem hin. werkzeuge/datenstand.py hängt sie an JEDES
          // Ereignis, auch an Pitches. Ohne sie hätte jeder PC-Lauf die
          // Schlüssel ergänzt und jeder App-Import sie wieder entfernt:
          // zwei Schreiber, zwei Formen derselben Daten, und bei jedem
          // Wechsel ein "geändert", das keins ist.
          //
          // Gefunden am 20.09. beim Löschtest an Loonas: die Zeile wurde
          // sauber entfernt, die Kennzahlen stimmten wieder - nur der
          // Fingerabdruck sprang nicht auf den Ausgangswert zurück.
          erg.events.push({ typ: klassifiziereAktion(aktion), datum,
                            aktion, positiv: "", negativ: "", bemerkung: "" });
        } else if (antwortNeu) {
          // Je Spalte ein Kreuz: nur "x"/"X" (Tobias 25.11.), Leerzeichen
          // egal. Anderer Text zaehlt nicht. Kodierung wie
          // im Datenstand (Bauplan Antwortarten 1): Woerter in positiv,
          // "X" in negativ. Mehr als eine Spalte = Pruefzustand.
          const belegt = (k) => z.length > k &&
            domZellText(z[k]).trim().toUpperCase() === "X";
          erg.events.push({
            typ: "Antwort", datum, aktion: "",
            positiv: [belegt(1) ? "GESPRÄCH" : "", belegt(2) ? "INTERESSE" : ""]
              .filter(Boolean).join(" "),
            negativ: belegt(3) ? "X" : "",
            bemerkung: z.length > 4 ? domZellText(z[4]).trim() : "",
          });
        } else {
          erg.events.push({
            typ: "Antwort", datum, aktion: "",
            positiv: domZellText(z[1]).trim().toUpperCase(),
            // Ältere Books haben nur zwei Spalten - eine fehlende Spalte ist
            // kein Fehler, sondern "". Länge einzeln geprüft, wie in Python.
            negativ: z.length > 2 ? domZellText(z[2]).trim().toUpperCase() : "",
            bemerkung: z.length > 3 ? domZellText(z[3]).trim() : "",
          });
        }
        n++;
      }
      setze(art, n ? "gelesen" : "leer");
      continue;
    }

    // Kerninfos: erste 2-Spalten-Tabelle, deren erste Zelle "name" enthält.
    // Erkannt wird über den INHALT, nicht über die Position - die kann sich
    // in Word verschieben.
    if (erg.tabellen.kerninfos !== "fehlt") continue;
    if (!zeilen.length) continue;
    const kopf = domZellen(zeilen[0]);
    if (kopf.length < 2) continue;
    if (!domZellText(kopf[0]).trim().toLowerCase().includes("name")) continue;

    let n = 0;
    for (let i = 0; i < zeilen.length; i++) {
      const tr = zeilen[i];
      const z = domZellen(tr);
      if (domVerbunden(tr)) {
        melde("kerninfos", "verbundene-zelle", i,
              "Zeile hat verbundene Zellen - Label/Wert nicht zuverlässig");
        continue;
      }
      if (z.length < 2) {
        if (zeileHatText(tr)) melde("kerninfos", "zu-wenig-spalten", i,
          "Zeile mit Text, aber weniger als zwei Zellen");
        continue;
      }
      const label = domZellText(z[0]).trim().replace(/:+$/, "").trim();
      // Bei mehrzeiligen Zellen zählt die erste NICHT-LEERE Zeile.
      const wert = domZellText(z[1]).split("\n")
        .map((s) => s.trim()).find((s) => s) || "";
      // Nicht ersetzter Template-Platzhalter ist KEIN Wert.
      const platzhalter = wert.startsWith("{{") && wert.endsWith("}}");
      if (!label) continue;
      if (wert && !platzhalter) { erg.kerninfos[label] = wert; n++; continue; }
      // "Label da, Wert ausdrücklich leer" ist etwas anderes als "Label gar
      // nicht vorhanden" - S4 braucht die Unterscheidung für den Löschfall
      // einzelner Felder (Codex 19.09.). In `kerninfos` taucht beides nicht
      // auf, deshalb die zweite Liste.
      erg.kerninfosLeer.push(label);
    }
    setze("kerninfos", n ? "gelesen" : "leer");
  }

  return erg;
}

// ================================================================ S4
// ABGLEICH-ENTSCHEIDUNG UND IMPORT-MERKER
//
// WAS S4 NICHT TUT: importieren, schreiben, etwas verändern. Das ist S5.
// Hier steht nur, WAS bei einem Leseergebnis passieren DARF - als reine
// Funktionen ohne Netz und ohne DOM, damit der Test sie ohne OneDrive prüft.
//
// Die drei Zusagen, die S4 einlösen muss (Codex, 19.09.):
//   1. "selbst geschrieben" heißt NICHT "vollständig importiert"
//   2. unvollständig gelesen sperrt Löschungen
//   3. unbekannt heißt ungeprüft - nicht still als Basis setzen

// ---------------------------------------------------------------- Merker
//
// EIN MERKER, und das ist seit v154 der Kern:
//
//   m.bookImport (Datenstand)   "so weit habe ich gelesen"
//
// Bis v153 stand daneben ein zweiter (bookMerker im localStorage, v123/v130)
// mit der Bedeutung "diese Änderung war ich selbst". Er ist entfallen: vier
// gemeldete Fehler (B3, B5, B6, B7) waren allesamt Folgen davon, dass zwei
// Vergleichsbasen dieselbe Frage unterschiedlich beantworteten. Die Anzeige
// "noch nicht gelesen" leitet der Wächter jetzt aus DIESEM Merker ab.
//
// Die Regel, die den zweiten Merker nötig machte, gilt weiter und ist
// wichtiger denn je: Die App lädt beim Schreiben die GANZE Datei herunter -
// samt einer Änderung, die Andrea gerade im Word gemacht hat. Würde ein
// Schreibvorgang den Import-Merker fortschreiben, gälte ihre Änderung als
// gesehen, ohne je gelesen worden zu sein. Genau der Fall, den Andreas
// Alltag täglich erzeugt: sie klebt die Kundenantwort ins Word, die App
// trägt kurz darauf eine Zeile nach.
//
// Der Import-Merker wird deshalb AUSSCHLIESSLICH von einer vollständigen,
// dauerhaft gespeicherten Übernahme fortgeschrieben - nie von einem
// Schreibvorgang. Seit v154 gibt es keinen zweiten Merker mehr, der diese
// Regel unterlaufen könnte.
//
// driveId gehört dazu: eine Item-ID ist laut Microsoft nur innerhalb eines
// Drives eindeutig. Ohne sie würde Tobias' Testkopie Andreas Book quittieren.
// Version des LESERS, nicht der App. Hochzählen, sobald bookLesen() etwas
// anders versteht als vorher - dann gelten alle bisherigen Importe als
// ungeprüft und werden neu gelesen.
//
// WARUM ES DAS BRAUCHT (20.09., am eigenen Leib gelernt): v143 hat den
// Leser korrigiert - Pitch-Ereignisse tragen jetzt `negativ` und
// `bemerkung` wie im Datenstand. Nach dem Ausliefern meldete der Knopf
// "Nichts zu tun". Natürlich: importFaellig() verglich nur den cTag, und
// die Word-Dateien hatten sich nicht geändert. Die Korrektur wäre erst
// wirksam geworden, wenn Andrea das jeweilige Book zufällig anfasst.
//
// Codex hatte genau das in der ersten Runde benannt - "Gültigkeit des
// Vergleichs hängt mindestens an Book-ID, Word-Version, relevanter
// App-Revision und Leser-/Vergleichsversion". Notiert und beim Bauen
// liegengelassen.
//
// 1 = bis v142, 2 = ab v144 (negativ/bemerkung an allen Ereignissen)
// v159: 2 -> 3. Nicht der LESER hat sich geaendert, sondern was mit dem
// Gelesenen geschieht (abgeleitetePitchfelder). Derselbe Hebel, derselbe
// Grund: ohne ihn wirkt die Korrektur nur bei Books, die sich zufaellig
// sowieso aendern - 18 der 118 Marken blieben schief stehen.
// v234: 3 -> 4. bookLesen() liest die NEUE Antwort-Tabelle (Gespräch ·
// Interesse · Absage). Ein Book, das Andrea schon vor v234 umgestellt hat,
// lief beim alten Leser ohne Antwort-Tabelle durch ("fehlt"; ohne Antworten
// in der App kein Befund) - der Merker rueckte weiter und die Antworten darin
// kaemen ohne neuen Lauf nie an (eigene Code-Pruefung 24.11.).
const LESER_VERSION = 4;

function importMerkerLies(m) {
  const i = m && m.bookImport;
  return i && i.itemId ? i : null;
}

// Muss dieses Book gelesen werden? UNBEKANNT HEISST JA.
//
// Die v123-Regel "beim ersten Lauf die Basis still setzen" darf hier NICHT
// gelten. Sie war für eine Anzeige gedacht ("in Word geändert"), und dort
// ist ein stiller Erstlauf richtig. Für den Import wäre sie ein Datenverlust
// mit Ansage: ein frisches Handy oder ein geleerter Browserspeicher
// erklärte 62 ungelesene Books zu "schon gesehen".
function importFaellig(m, datei) {
  if (!datei || !datei.itemId) return false;     // keine Datei -> nichts zu lesen
  const i = importMerkerLies(m);
  if (!i) return true;                            // nie gelesen
  if (i.driveId !== datei.driveId) return true;   // anderes Konto/Drive
  if (i.itemId !== datei.itemId) return true;     // andere Datei (umbenannt?)
  // Neuer Leser = alles ungeprüft. Ohne diese Zeile ist eine Korrektur am
  // Leser nicht auslieferbar: sie wirkt erst, wenn das Book aus einem
  // anderen Grund noch einmal angefasst wird.
  if (Number(i.leser || 1) !== LESER_VERSION) return true;
  return i.cTag !== datei.cTag;                   // verändert
}

// ------------------------------------------------------- Abgleich-Plan
//
// Eine reine Funktion: Leseergebnis + Marke + Warteliste rein, Plan raus.
// Vier Ausgänge, nach Sperrkraft geordnet - der erste, der greift, gewinnt.
const ABGLEICH_AUSGAENGE = ["nicht-gelesen", "befund", "zurueckstellen",
                            "uebernehmen"];

// Ereignisse dieser Art, die im Datenstand stehen. Gebraucht für die Regel
// "Tabelle verschwunden ist kein Löschauftrag".
function hatEreignisArt(m, art) {
  const evs = (m && m.events) || [];
  return art === "antwort"
    ? evs.some((e) => e.typ === "Antwort")
    : evs.some((e) => e.typ !== "Antwort");
}

function offeneAuftraege(m, ausstehend) {
  const name = schluessel((m && m.name) || "");
  return (ausstehend || []).filter(
    (e) => schluessel(e.marke || "") === name);
}

// Offene Aufträge PLUS die Klick-Schreibvorgänge, die gerade unterwegs sind.
//
// Das Loch, das diese Funktion stopft (Codex 20.09., nachgemessen):
// Ein Klick auf "Erledigt" legt das Ereignis ZUERST in den Datenstand
// (app.js 5213) und schickt es DANN Richtung Word (5266). Ein Auftrag in der
// Warteliste entsteht aber erst, wenn dieser Weg fehlschlägt
// (outboxAufnehmen() steht nur in den Fehlerzweigen, 8875/8888). Dazwischen
// liegt ein Fenster, in dem das Ereignis im Datenstand steht, im Word noch
// nicht, und in KEINER Liste. Läuft in genau diesem Fenster ein Import über
// dieselbe Marke, sieht Guard 4 nichts Offenes und ersetzt die Ereignisse
// durch den älteren Word-Stand - Andreas frischer Eintrag verschwindet aus
// der App, bis der nächste Import ihn aus dem Word zurückholt.
//
// Bewusst KEIN zweiter Guard in abgleichPlan(): der laufende Vorgang wird
// als Auftrag verkleidet und geht durch dieselbe Prüfung wie alle anderen.
// Zwei Stellen mit derselben Bedingung sind zwei Stellen, die auseinander-
// laufen können.
function auftraegeMitFlug(name, ausstehend, imFlug) {
  const liste = ausstehend || [];
  if (!imFlug || !imFlug.has(schluessel(name || ""))) return liste;
  return liste.concat([{ marke: name, grund: "im-flug" }]);
}

// ersteLesung (Großtest 04.10., Befund 1): Diese DATEI wird zum ersten Mal
// gelesen (kein Import-Merker fuer ihre Element-Id). Eine LEERE Tabelle ist
// dann kein Beleg, dass Andrea alles geloescht hat - meist ist es ein frisch
// aus der Vorlage erzeugtes Book. Die Hoheitsregeln versprechen: "bricht ab,
// wenn dabei etwas verschwinden wuerde". Bei einer schon bekannten Datei
// bleibt eine geleerte PITCH-Tabelle ein gueltiges Loeschen in Word; eine
// leere Antwort-Tabelle (alt oder neu) sperrt, solange die App Antworten der
// Marke kennt (F1, alle Geraete), dazu die Umstellungspruefung 3c.
function abgleichPlan(lese, m, ausstehend, ersteLesung) {
  const befunde = [];
  const nein = (tun, grund) => ({ tun, grund, befunde,
                                  darfLoeschen: false, merkerWeiter: false });

  // 1. Gar nicht gelesen. Bisherigen Bestand behalten, nichts ableiten.
  if (!lese || !lese.ok) {
    return nein("nicht-gelesen", (lese && lese.grund) || "kein Leseergebnis");
  }

  // 2. Unvollständig gelesen -> sperrt ALLES, auch das Übernehmen.
  //    Ein Teilbestand sähe wie eine Löschung aus.
  for (const art of ["pitch", "antwort", "kerninfos"]) {
    if (lese.tabellen[art] === "unvollstaendig") {
      befunde.push({ art, code: "unvollstaendig",
                     text: "Tabelle konnte nicht vollständig gelesen werden" });
    }
  }
  // 3. Tabelle weg, aber im Datenstand stehen Ereignisse dieser Art.
  //    Daraus KEINE Löschabsicht ableiten (Codex): eine fehlende Tabelle
  //    ist genauso gut ein umgebautes Dokument.
  for (const art of ["pitch", "antwort"]) {
    if (lese.tabellen[art] === "fehlt" && hatEreignisArt(m, art)) {
      befunde.push({ art, code: "tabelle-verschwunden",
                     text: "Tabelle fehlt, im Datenstand stehen Ereignisse" });
    }
    // 3b. Neue Datei, leere Tabelle, aber Ereignisse in der App.
    //     Antworten auch bei BEKANNTER Datei (Opus-Pruefung 25.11., F1):
    //     v234 - Andrea tauscht die alte Antwort-Tabelle gegen die leere
    //     neue und uebertraegt die Zeilen nicht. Ohne diese Sperre loescht
    //     der Import alle Antworten der Marke aus dem Datenstand.
    if (lese.tabellen[art] === "leer" && hatEreignisArt(m, art) &&
        (ersteLesung || art === "antwort")) {
      befunde.push({ art, code: "neues-book-leer",
                     text: (ersteLesung
                       ? "Book zum ersten Mal gelesen und leer"
                       : "Antwort-Tabelle im Book ist leer (umgestellt, ohne die " +
                         "alten Zeilen zu übertragen?)") +
                       ", im Datenstand stehen Ereignisse - nichts übernommen" });
    }
  }
  // 3c. Umstellung alt -> neu (Codex R2 Fund 1, Tobias 25.11.: Variante A).
  //     Zum ersten Mal die NEUE Antwort-Tabelle gelesen: jede Antwort, die
  //     die App kennt, muss darin stehen (Vergleich ueber das Datum). Sonst
  //     nichts uebernehmen - 3b allein reicht nicht: traegt die Warteliste
  //     oder Andrea eine Zeile ein, ist die Tabelle nicht mehr leer und der
  //     Import loeschte die alten Antworten. Wartende Auftraege desselben
  //     Datums zaehlen nicht als fehlend (stehen absichtlich noch nicht drin).
  //     Merker ohne antwortForm (vor dieser Pruefung) = einmal nachpruefen.
  //     Andere Datei unter dem Namen (ersteLesung) = auch pruefen: der Merker
  //     mit "neu" gehoert dann zur alten Datei (Codex R3 26.11., Fund 1).
  const vorher = m && m.bookImport;   // direkt: Tests schneiden abgleichPlan einzeln aus
  if (lese.antwortForm === "neu" &&
      (ersteLesung || !(vorher && vorher.antwortForm === "neu"))) {
    // Nur Zeilen mit mindestens einem gueltigen Kreuz (x/X) - "✓", "ja" oder
    // leer haetten sonst die Art still geloescht (Opus-Pruefung R3, Fund 2).
    const imBook = new Set(lese.events.filter((e) => e.typ === "Antwort" &&
                                                     (e.positiv || e.negativ))
                                      .map(eventDatum));
    // ponytail: Auftrag gleichen Datums deckt jede Art ab, Art-Feld pruefen
    // falls dadurch je eine fehlende Antwort uebersehen wird.
    const wartet = new Set(offeneAuftraege(m, ausstehend).map(eventDatum));
    // Gleiche Regel auf beiden Seiten: eine App-Antwort ohne Kreuz kann im
    // Book auch nicht "mit Kreuz" stehen - sonst sperrt sie fuer immer
    // (Codex R3 26.11., Fund 2).
    const fehlen = ((m && m.events) || []).filter((e) => e.typ === "Antwort" &&
      (e.positiv || e.negativ) &&
      eventDatum(e) !== null && !imBook.has(eventDatum(e)) &&
      !wartet.has(eventDatum(e)));
    if (fehlen.length) {
      const tage = fehlen.slice(0, 3).map((e) => e.datum).join(", ") +
                   (fehlen.length > 3 ? " …" : "");
      befunde.push({ art: "antwort", code: "umstellung-unvollstaendig",
        text: "Neue Antwort-Tabelle: " + fehlen.length + " Antwort(en) aus " +
              "der alten Tabelle fehlen (" + tage + ") - bitte ins Book " +
              "übertragen, bis dahin nichts übernommen" });
    }
  }
  if (befunde.length) {
    return nein("befund", "Befund offen - erst klären");
  }

  // 4. Offene Schreibaufträge: die App will noch etwas ins Book, das dort
  //    noch nicht steht. Der gelesene Stand ist also absichtlich älter.
  //    Marke zurückstellen statt einen Konfliktlöser zu bauen.
  const offen = offeneAuftraege(m, ausstehend);
  if (offen.length) {
    return nein("zurueckstellen",
                offen.length + " offene(r) Schreibauftrag/-aufträge");
  }

  // 5. Sauber gelesen, nichts offen: übernehmen. NUR HIER darf gelöscht
  //    und nur hier darf der Import-Merker weiterrücken.
  return { tun: "uebernehmen", grund: "vollständig gelesen", befunde: [],
           darfLoeschen: true, merkerWeiter: true,
           antwortForm: lese.antwortForm || "" };
}

// Der Merker darf NUR nach einer dauerhaft gespeicherten Übernahme weiter.
// Getrennte Funktion, damit die Reihenfolge erzwingbar ist: erst der
// Bestand und die Befunde in den Datenstand, DANN der Merker. Ein Absturz
// dazwischen kostet höchstens eine Wiederholungsprüfung - andersherum
// kostet er eine Änderung von Andrea.
function importMerkerWeiter(m, datei, plan, gespeichert) {
  if (!plan || !plan.merkerWeiter) return false;
  if (!gespeichert) return false;
  if (!datei || !datei.itemId) return false;
  m.bookImport = { driveId: datei.driveId || "", itemId: datei.itemId,
                   cTag: datei.cTag || "", leser: LESER_VERSION,
                   antwortForm: plan.antwortForm || "", zeit: lokalIso() };
  return true;
}

// ================================================================ S5
// DEN GELESENEN WORD-BESTAND ÜBERNEHMEN
//
// Der erste Schritt, der den Datenstand tatsächlich verändert - deshalb
// hier als REINE Funktion: Marke rein, geänderte Marke raus. Kein Netz,
// kein Speichern, kein DOM. Wer speichert, entscheidet der Aufrufer.
//
// Das Zustandsmodell (Bauplan, bestätigt von Codex am 17.09.):
//
//   Angezeigte Kontakte/Antworten
//     = letzter erfolgreich gelesener Word-Bestand
//     + die noch offenen App-Änderungen (Outbox)
//
// Word hat also Hoheit über ALLES, was auch im Book steht. Damit fallen
// Hinzufügen, Korrigieren und Löschen in EINE Operation - es braucht keine
// stabile Identität je Tabellenzeile und keine Tombstones.
//
// Der zweite Summand steht hier nicht drin, und das ist Absicht:
// abgleichPlan() stellt eine Marke mit offenen Aufträgen zurück. Wo
// übernommen wird, IST die Outbox leer.

// Felder, die NIE aus Word kommen. Spiegelbild von APP_FELDER in
// werkzeuge/datenstand.py - läuft das auseinander, löscht entweder der
// Import oder der nächste --merge etwas weg.
//
// EINE Ausnahme seit v159, und sie ist eng: aus `pitchliste` werden
// `zaehler` und `letzter_kontakt` nachgezogen - siehe
// abgeleitetePitchfelder(). Beide sind reine Rechenergebnisse aus den
// Ereignissen, die der Import ohnehin ersetzt. Alles andere in der
// Pitchzeile bleibt App-Gebiet, allen voran `datum_naechste_aktion`.
const IMPORT_TABU = ["brandrating", "pitchliste", "ratingHistorie",
                     "kundenauftrag", "kundenauftragHistorie", "intervalle",
                     "bookordner", "bookCTag", "bookImport", "erstellt",
                     "name", "quelle", "gruppe",
                     // Kundenauftrags-Paket (v191, Backlog 58): fertige
                     // Auftraege, Archiv, Kundenpflege - nur die App kennt sie.
                     // Spiegel: APP_FELDER in werkzeuge/datenstand.py.
                     "auftraege", "kundenarchiv", "kundenpflege",
                     // Zweite E-Mail (v202, Andrea 04.10.): steht NICHT im
                     // Word - in m.kerninfos waere sie beim naechsten Import
                     // weg (Import ERSETZT die Kerninfos). Darum eigenes Feld.
                     "email2",
                     // v234 (Bauplan Antwortarten 1): Einordnung alter X als
                     // Gespraech/Interesse - App-Hoheit, das Book traegt "X".
                     "antwortEinordnung"];

// Zwei Felder der Pitchzeile sind reine RECHENERGEBNISSE aus den
// Ereignissen - und liefen deshalb still auseinander, seit der Import die
// Ereignisse ersetzt: `pitchliste` steht in IMPORT_TABU, also blieb der
// Zaehler auf dem Stand, den zuletzt ein Klick in der App gesetzt hat.
//
// Gefunden von Tobias am 24.09. an Calibar: vier Ereignisse im Word, vier
// in der App, Zaehler 2 und letzter Kontakt 13.09. - obwohl Follow up 3 am
// 23.09. dastand. "Daten pruefen" meldete es (zaehler-ereignisse), abstellen
// konnte es niemand.
//
// ABSICHTLICH nur diese zwei (Tobias, 24.09.):
//   - `datum_naechste_aktion` ist Andreas ARBEITSANWEISUNG, keine Tatsache.
//     Sie darf aus einer Ereignisliste nicht verschwinden (Bauplan, Etappe C).
//   - `status` wird nicht GESCHRIEBEN, sondern in statusAnzeige()
//     ueberlagert (Etappe C, v167). Der gespeicherte Wert traegt den
//     Schritt oder Word-Freitext und bleibt deshalb stehen.
//
// Zwei Sonderfaelle, beide aus Schaden gelernt:
//   1. KEIN Zaehler-Nachziehen nach einem Gespraech (v234: kadenzStill; bis v233 jede Zusage). Ab da ist er
//      kein laufender Zaehler mehr, sondern die Notiz "so lange hat es
//      gedauert" - antwortEintragen() laesst ihn aus demselben Grund stehen
//      (v140, Asam Beauty). Dieselbe Bedingung wie in bestandBefunde().
//   2. Ohne datierte Ereignisse bleibt `letzter_kontakt` stehen. Ein Book
//      ohne Pitch-Historie ist kein Beleg dafuer, dass es nie Kontakt gab.
//
// "Rueckantworten pruefen" zaehlt nicht als Kontakt (16.09.) - im Bestand
// heute 0x, die Regel steht trotzdem hier, weil erledigen() sie auch hat.
// v234 (Codex R1 Fund 1/2): `m` = die GANZE Marke, damit antwortEinordnung
// und kadenzStill richtig gelesen werden. events/hist bleiben eigene
// Parameter: der Import rechnet mit den NEU gelesenen Ereignissen.
function abgeleitetePitchfelder(pl, events, hist, m) {
  if (!pl) return null;
  const raus = {};
  // eventDatum() statt e.datum: datumWert() liefert fuer Unlesbares 1e12,
  // und das sortiert als "ganz spaet" ans Ende. Eine vertippte Datumszelle
  // wuerde dadurch zum juengsten Kontakt - und weil die Vorwaerts-Regel
  // danach nie wieder ein echtes Datum groesser 1e12 sieht, waere das Feld
  // DAUERHAFT vergiftet. Der Waechter steht seit v88 in der Datei und warnt
  // woertlich davor ("koennte letzterKontakt verfaelschen"); er wurde hier
  // nur nicht wiederverwendet. Gefunden im Review zu v159, im Bestand
  // 0 von 195 Ereignissen - nicht ausloesbar, aber einmal ausgeloest
  // unumkehrbar.
  const kontakte = (events || [])
    .filter((e) => e && e.typ !== "Ruecksprache" && eventDatum(e) !== null);
  if (kontakte.length) {
    const letzt = kontakte.slice()
      .sort((a, b) => datumWert(a.datum) - datumWert(b.datum)).pop();
    // NUR VORWAERTS. Am Bestand gemessen (24.09., 118 Marken): bei Airup
    // und Wunderberg steht ein letzter Kontakt, der im Book gar nicht
    // vorkommt - 02.07. gegen ein juengstes Ereignis vom 29.06. bzw. 25.06.
    // Altlast aus der Excel-Zeit. Wuerde hier stumpf ersetzt, verloere die
    // App einen Kontakt, von dem sie mehr weiss als das Word. Ein Datum
    // zurueckzusetzen ist nie eine Korrektur, immer ein Verlust.
    const alt = String(pl.letzter_kontakt || "");
    if (alt !== String(letzt.datum) &&
        datumWert(letzt.datum) > (alt ? datumWert(alt) : -1)) {
      raus.letzter_kontakt = String(letzt.datum);
    }
  }
  if (!kadenzStill(Object.assign({}, m || {}, { events, kundenauftragHistorie: hist }))) {   // Etappe C (v167), v234: nur Gespraech friert
    const z = String(folgeSeitPitch(events, hist));
    if (String(pl.zaehler || "") !== z) raus.zaehler = z;
  }
  return Object.keys(raus).length ? raus : null;
}

// Was hat sich geändert? Für die Anzeige und fürs Log - und damit ein
// Import, der nichts ändert, auch nichts schreibt.
function importUnterschied(m, lese) {
  const alt = (m && m.events) || [];
  const neu = lese.events || [];
  // v234 (Codex R1 Fund 7/8): Antworten ueber die BELEGUNG der drei
  // Spalten, ein altes X ueber die Einordnung der Marke - der Rundlauf
  // App -> neues Book -> Import ist damit keine Schein-Aenderung.
  const zeile = (e) => e.typ === "Antwort"
    ? [e.typ, e.datum, e.aktion, belegungText(antwortBelegung(e, m)),
       e.bemerkung || ""].join("|")
    : [e.typ, e.datum, e.aktion, e.positiv,
       e.negativ || "", e.bemerkung || ""].join("|");
  const altZ = alt.map(zeile), neuZ = neu.map(zeile);

  // Mehrfachvorkommen zählen mit: zwei gleiche Zeilen sind zwei Zeilen.
  // Ein Mengenvergleich würde genau die Kollision verschlucken, um die es
  // beim Löschfall geht.
  const zaehl = (liste) => liste.reduce((acc, z) => {
    acc[z] = (acc[z] || 0) + 1; return acc;
  }, {});
  const a = zaehl(altZ), b = zaehl(neuZ);
  let dazu = 0, weg = 0;
  for (const z of new Set([...altZ, ...neuZ])) {
    const d = (b[z] || 0) - (a[z] || 0);
    if (d > 0) dazu += d; else if (d < 0) weg += -d;
  }

  const kAlt = (m && m.kerninfos) || {}, kNeu = lese.kerninfos || {};
  const felder = [];
  for (const label of new Set([...Object.keys(kAlt), ...Object.keys(kNeu)])) {
    if (String(kAlt[label] || "") !== String(kNeu[label] || "")) {
      felder.push({ label, vorher: kAlt[label], nachher: kNeu[label] });
    }
  }
  // Auch OHNE Ereignis-Aenderung kann etwas zu tun sein: bei Calibar standen
  // die Ereignisse laengst richtig da, nur der Zaehler nicht. Ohne diese
  // Zeile faellt der Lauf in "keine Aenderung" und die Marke bliebe fuer
  // immer schief.
  const abgeleitet = abgeleitetePitchfelder(m && m.pitchliste, lese.events,
                                            m && m.kundenauftragHistorie, m);
  return { dazu, weg, felder, abgeleitet,
           etwas: !!(dazu || weg || felder.length || abgeleitet) };
}

// v234: Folgen eines uebernommenen Imports fuer die Antwortarten. `vorher`
// ist die Marke vor dem Import, `neu` die Kopie aus importAnwenden() (wird
// veraendert). Einordnung und Pitchzeile werden KOPIERT, die Vorlage teilt
// sie sonst. Rueckgabe: true, wenn die Kadenz wieder anlief.
function importAntwortFolgen(vorher, neu) {
  if (!neu) return false;
  if (neu.antwortEinordnung) neu.antwortEinordnung = Object.assign({}, neu.antwortEinordnung);
  antwortEinordnungPflegen(neu, false);
  if (!neu.pitchliste || !kadenzStill(vorher) || kadenzStill(neu)) return false;
  // Absage: das macht der Import heute schon nicht (kein Ruecksprung) -
  // nur der Wechsel Gespraech -> Interesse laesst die Kadenz anlaufen.
  const z = wirksameZusage(neu);
  if (!z || antwortArt(z, neu) !== "interesse") return false;
  neu.pitchliste = Object.assign({}, neu.pitchliste);
  return kadenzWiederAufnehmen(neu, lokalIso());
}

// Den Plan ausführen. Gibt IMMER ein Ergebnis zurück.
//
// `marke` ist eine KOPIE - die Vorlage bleibt unangetastet, damit der
// Aufrufer bei einem Fehler beim alten Stand bleibt und nicht bei einem
// halb umgebauten.
function importAnwenden(m, lese, plan) {
  const nichts = (grund) => ({ getan: false, grund, marke: m,
                               unterschied: null });
  if (!plan || plan.tun !== "uebernehmen") {
    return nichts((plan && plan.grund) || "kein Übernahme-Plan");
  }
  if (!lese || !lese.ok) return nichts("nicht gelesen");

  const unterschied = importUnterschied(m, lese);
  // Kein Schreibvorgang ohne echte Änderung. Dieselbe Regel wie beim
  // Book-Upload (v121): ein Speichern, das nichts ändert, erzeugt nur
  // einen neuen Zeitstempel und eine Frage beim nächsten Vergleich.
  if (!unterschied.etwas) {
    return { getan: false, grund: "keine Änderung", marke: m, unterschied };
  }

  // Kopie mit ALLEN Feldern, dann werden GENAU ZWEI ersetzt. Alles andere
  // ist damit automatisch unangetastet - die App-eigenen Felder aus
  // IMPORT_TABU brauchen keine eigene Rettungsschleife.
  //
  // (Hier stand eine. Die Mutationsprobe vom 19.09. hat sie als wirkungslos
  // entlarvt: sie holte zurück, was Object.assign nie weggenommen hatte.
  // Was bleibt, ist IMPORT_TABU als niedergeschriebener Vertrag - test_s5
  // prüft damit, dass er sich nicht von APP_FELDER entfernt.)
  const neu = Object.assign({}, m);

  // ERSETZEN, nicht zusammenführen. Das ist der Löschfall: eine Zeile oder
  // ein Kerninfos-Label, das im Word nicht mehr steht, ist weg.
  // abgleichPlan() hat vorher geprüft, dass vollständig gelesen wurde -
  // ohne das wäre dieser Schritt der gefährlichste im ganzen Projekt.
  neu.events = (lese.events || []).map((e) => Object.assign({}, e));
  neu.kerninfos = Object.assign({}, lese.kerninfos || {});

  // ... und die zwei Rechenergebnisse daraus (T6, Tobias 24.09.). Die
  // Pitchzeile wird dafuer KOPIERT: `neu` teilt sie sonst mit der Vorlage,
  // und ein Fehler weiter unten liesse einen halb umgebauten Stand zurueck.
  if (unterschied.abgeleitet) {
    neu.pitchliste = Object.assign({}, neu.pitchliste,
                                   unterschied.abgeleitet,
                                   { geaendert: lokalIso() });
  }

  return { getan: true, grund: "übernommen", marke: neu, unterschied };
}

// ================================================================ S5b
// DER RUNDLAUF: Books lesen und übernehmen
//
// Hier laufen S3 (bookLesen), S4 (abgleichPlan, Merker) und S5
// (importAnwenden) zum ersten Mal zusammen — und zum ersten Mal wird in
// Andreas Datenstand geschrieben.
//
// DREI REGELN, die aus der Gegenprüfung stammen und die man beim Umbauen
// nicht verletzen darf:
//
//   1. Zwischen dem letzten `await` und dem Einsetzen der Marke steht NICHTS.
//      Der erste Entwurf sammelte fertige Markenkopien und setzte sie danach
//      ein. Gegenbeispiel von Codex: Import kopiert die Marke, die Kette wird
//      frei, die Outbox trägt ein Ereignis nach — und das Einsetzen macht es
//      wieder weg. Dasselbe trifft eine Prio-Änderung während des Downloads.
//
//   2. Der cTag aus dem Listing belegt NICHT die heruntergeladenen Bytes.
//      Nach dem Download werden die Metadaten über die Item-ID nachgelesen;
//      nur bei unverändertem cTag wird übernommen.
//
//   3. Der Merker rückt auch dann weiter, wenn sich NICHTS geändert hat.
//      Sonst bliebe jedes unveränderte Book für immer fällig und würde bei
//      jedem Lauf neu geladen.

// Alle Book-Dateien mit Item-ID und cTag — je Gruppenordner, wie der
// v123-Wächter. `bookBasis():/children` allein liefert nur die vier Ordner,
// nicht die Books (Codex, 20.09.).
async function bookListe() {
  const ordner = new Map();       // "A" -> Map(dateiname -> {itemId, cTag, driveId})
  const fehlt = [];
  for (const o of BOOK_ORDNER) {
    const map = new Map();
    let pfad = `${bookBasis()}/${bookOrdnerName(o)}:/children` +
               "?$select=name,id,cTag,file,parentReference&$top=200";
    let gelesen = false;
    // nextLink abarbeiten. 200 je Seite, 20 Seiten wären 4000 Dateien -
    // heute sind es 62, aber eine stille Obergrenze wäre eine Zeitbombe.
    for (let seite = 0; seite < 20 && pfad; seite++) {
      // Auch hier mit Warteschleife (R4): ein gedrosseltes Listing macht den
      // GANZEN Ordner unlesbar - alle seine Marken fallen aus dem Lauf.
      const r = await graphMitWarten(pfad);
      // D1-D3 legt die App erst mit dem ersten Book an: noch nicht da = leer.
      if (r && r.status === 404 && /^D[1-3]$/.test(o) && ordner.has("D")) { gelesen = true; break; }
      if (!r || !r.ok) break;
      let d;
      try { d = await r.json(); } catch (_) { break; }
      for (const x of d.value || []) {
        if (!x.file) continue;                     // Unterordner ignorieren
        map.set(String(x.name), {
          itemId: String(x.id || ""),
          cTag: String(x.cTag || ""),
          driveId: String((x.parentReference || {}).driveId || ""),
        });
      }
      gelesen = true;
      const weiter = d["@odata.nextLink"];
      pfad = weiter
        ? String(weiter).replace("https://graph.microsoft.com/v1.0", "")
        : null;
    }
    // Ein nicht lesbarer Ordner ist NICHT "keine Books" - sonst gälten seine
    // Marken als gelesen-und-leer. Gleiche Regel wie im Wächter.
    if (gelesen) ordner.set(o, map); else fehlt.push(o);
  }
  return { ordner, fehlt };
}

// Ein Graph-Abruf MIT Warteschleife (R4, 20.09.).
//
// Der Schreibweg wiederholt seit v102 bei "wartet" (423 Sperre, 429
// Drosselung, 5xx) - der Leseweg tat es nie. Ein Import holt 62 Books in
// Folge; genau dort ist eine Drosselung wahrscheinlich, und bisher kam sie
// als "graph-fehler" zurueck und die Marke fiel still aus dem Lauf.
//
// Dieselbe Einstufung (schreibStatus) und dieselben Abstaende
// (BOOK_WARTEN_MS) wie beim Schreiben. Zwei Regeln fuer dieselbe Frage
// waeren zwei Regeln, die auseinanderlaufen.
//
// ABSICHTLICH NICHT wiederholt wird der Fall "kein r": kein Netz, kein
// Token. Das ist keine Drosselung, sondern der Offline-Fall - und ihn zu
// wiederholen hiesse, 62-mal 22 Sekunden zu warten, bevor der Lauf merkt,
// dass er gar nicht online ist.
async function graphMitWarten(pfad) {
  for (let i = 0; ; i++) {
    const r = await OD.graphRoh(pfad);
    if (!r || schreibStatus(r) !== "wartet" || i >= BOOK_WARTEN_MS.length) return r;
    await pause(BOOK_WARTEN_MS[i]);
  }
}

// EIN Book. Läuft ausschließlich innerhalb von bookKettig(), damit sich
// Import und Outbox nicht überholen.
async function importEinBook(m, datei, abbrechen) {
  const r = await graphMitWarten("/me/drive/items/" +
                                 encodeURIComponent(datei.itemId) + "/content");
  if (!r) return { lage: "offline" };
  if (r.status === 404) return { lage: "datei-weg" };
  if (!r.ok) return { lage: "graph-fehler", status: r.status };

  let xml = null;
  try {
    const zip = await JSZip.loadAsync(await r.arrayBuffer());
    const d = zip.file("word/document.xml");
    if (d) xml = await d.async("string");
  } catch (_) { /* kaputtes ZIP */ }
  if (xml === null) return { lage: "kein-docx" };

  // Regel 2: hat sich die Datei zwischen Listing und Download geändert?
  const meta = await graphMitWarten("/me/drive/items/" +
                                    encodeURIComponent(datei.itemId) + "?$select=id,cTag");
  if (!meta || !meta.ok) return { lage: "unbestaetigt" };
  let jetzt = "";
  try { jetzt = String((await meta.json()).cTag || ""); }
  catch (_) { return { lage: "unbestaetigt" }; }
  if (jetzt !== datei.cTag) return { lage: "waehrenddessen-geaendert" };

  // ------------------------------------------------------------------
  // AB HIER KEIN await MEHR. Regel 1.
  // ------------------------------------------------------------------
  // v177 (S6-Szenario sheet_download, 20/20 rot): Ging WAEHREND des
  // Downloads ein Sheet auf, haelt es die Marke per Closure fest - ersetzen
  // wir sie jetzt, landet jede Eingabe dort im verwaisten Objekt (v95-Falle,
  // derselbe Waechter wie in datenstandUebernehmen seit v108). Die Pruefung
  // vor jedem Book in importLauf kommt dafuer zu frueh. Hier, nach dem
  // letzten await, kann sich bis zur Zuweisung nichts mehr dazwischenschieben.
  // Nur fuer den automatischen Lauf: der Knopf laeuft AUS einem Sheet heraus.
  if (typeof abbrechen === "function" && abbrechen()) return { lage: "sheet-offen" };
  const k = schluessel(m.name);
  const stelle = datenstand.marken.findIndex((x) => schluessel(x.name) === k);
  if (stelle < 0) return { lage: "marke-weg" };
  const frisch = datenstand.marken[stelle];

  const lese = bookLesen(xml);
  const merker = importMerkerLies(frisch);
  const ersteLesung = !merker || merker.itemId !== datei.itemId ||
                      merker.driveId !== datei.driveId;
  const plan = abgleichPlan(lese, frisch, auftraegeMitFlug(
    frisch.name, (datenstand && datenstand.ausstehend) || [], bookImFlug),
    ersteLesung);
  const erg = importAnwenden(frisch, lese, plan);

  // --- Protokoll (v163) ------------------------------------------
  // Bis v162 hinterliess der ganze Leseweg (Word -> App) KEINE Spur,
  // waehrend der Schreibweg (App -> Word) lueckenlos protokolliert ist.
  // Gemessen am 24.09. in Andreas Logdateien: 17 Arten, ueber 1.500
  // Zeilen — und keine einzige davon aus dem Import.
  //
  // Das ist die Richtung, die SCHREIBT: sie ersetzt Ereignisse und
  // Kerninfos und rechnet seit v159 zwei Pitchlisten-Felder nach.
  // Ging dabei etwas schief, liess sich hinterher nicht einmal
  // feststellen, dass ein Import gelaufen ist.
  //
  // `frisch` traegt hier noch die ALTEN Werte: importAnwenden() gibt
  // eine Kopie zurueck, eingesetzt wird erst darunter.
  const abgeleitet = erg.unterschied && erg.unterschied.abgeleitet;
  logZeile("import-buch", {
    marke: frisch.name, tun: plan.tun, grund: plan.grund,
    getan: !!erg.getan, ergebnis: erg.grund,
    dazu: (erg.unterschied && erg.unterschied.dazu) || 0,
    weg: (erg.unterschied && erg.unterschied.weg) || 0,
    ...logMehr({
      felder: ((erg.unterschied && erg.unterschied.felder) || [])
        .map((f) => f.label),
      befunde: (plan.befunde || []).map((b) => b.art || b),
    }),
  });
  // Eigene Zeile, damit sie such- und zaehlbar ist: das Nachrechnen
  // ist der einzige Schreibvorgang des Imports, den Andrea nie
  // ausgeloest hat. Laut Kommentar in abgeleitetePitchfelder() kann
  // ein unlesbares Datum den letzten Kontakt dauerhaft verderben —
  // dann steht hier, welche Marke es wann getroffen hat.
  if (abgeleitet) {
    const vorher = frisch.pitchliste || {};
    logZeile("pitchfelder-abgeleitet", {
      marke: frisch.name,
      zaehler: abgeleitet.zaehler === undefined ? ""
        : (vorher.zaehler || "") + " -> " + abgeleitet.zaehler,
      letzter_kontakt: abgeleitet.letzter_kontakt === undefined ? ""
        : (vorher.letzter_kontakt || "") + " -> "
          + abgeleitet.letzter_kontakt,
    });
  }

  // v234: ein neu gelesenes altes X einordnen (D4, nicht vorlaeufig) und,
  // wenn der Import die juengste Antwort von Gespraech auf etwas anderes als
  // Gespraech dreht, die Kadenz wieder anlaufen lassen (Codex R1 Fund 1).
  if (erg.getan) importAntwortFolgen(frisch, erg.marke);
  if (erg.getan) datenstand.marken[stelle] = erg.marke;

  return { lage: "gelesen", plan, erg,
           marke: datenstand.marken[stelle], datei };
}

// Was der Lauf gebracht hat, in einem Satz. Bewusst ausführlich bei
// Problemen und knapp bei Erfolg: ein Bericht, der jedes Mal gleich lang
// ist, wird nach drei Tagen nicht mehr gelesen.
function importBericht(b) {
  if (!b) return "Nichts passiert.";
  if (b.fehler) return "✗ " + b.fehler;
  // "Nichts zu tun" heisst NICHT "nichts zu melden" (Codex-Fund 23.09.,
   // nachgemessen): Eine Marke mit Book-Haken ohne Datei ist gerade dann
  // unsichtbar, wenn sonst nichts faellig ist - sie kommt ja nie in die
  // Arbeitsliste. Genau der Fall, den R3 sichtbar machen sollte. Der
  // Ruecksprung sparte ihn wieder ein.
  if (!b.faellig) {
    // v177: Die Entwarnung gilt nur fuer das, was gelesen wurde (S6-Szenario
    // fehler_sichtbar). Bis v176 stand "alle Brand-Books sind auf dem
    // Stand" direkt neben "Ordner nicht lesbar" - obwohl gerade dort eine
    // ungelesene Word-Aenderung liegen kann.
    const ohneDatei = b.bookFehlt || [];
    let ruhe = b.ordnerFehlt.length
      ? `⚠ Ordner nicht lesbar: ${b.ordnerFehlt.join(", ")} — dort konnte ` +
        "nichts geprüft werden."
      : ohneDatei.length
        ? "✓ Alle vorhandenen Brand-Books sind auf dem Stand der App."
        : "✓ Nichts zu tun — alle Brand-Books sind auf dem Stand der App.";
    if (ohneDatei.length)
      ruhe += ` ⚠ ${ohneDatei.length} Marke(n) mit Book-Haken, aber ohne ` +
        "Datei: " + ohneDatei.slice(0, 3).map((x) => x.marke).join(", ") +
        (ohneDatei.length > 3 ? " …" : "") +
        (b.fremd.length ? " — umbenannt?" : "");
    if (b.fremd.length)
      ruhe += ` · ${b.fremd.length} Datei(en) ohne Marke: ` +
        b.fremd.slice(0, 3).join(", ") + (b.fremd.length > 3 ? " …" : "");
    return ruhe;
  }
  const teile = [];
  if (b.uebernommen) teile.push(`${b.uebernommen} übernommen`);
  if (b.unveraendert) teile.push(`${b.unveraendert} unverändert`);
  if (b.zurueckgestellt.length) {
    teile.push(`${b.zurueckgestellt.length} zurückgestellt ` +
               `(${b.zurueckgestellt.map((x) => x.marke).join(", ")})`);
  }
  let text = `${b.faellig} geändert · ` + (teile.join(" · ") || "nichts");

  // Befunde zuerst, mit Namen UND Grund: das ist der Teil, bei dem Andrea
  // etwas entscheiden muss. Bis v234 stand nur der Name da - ob eine Zeile
  // fehlt oder die Tabelle verschwunden ist, sah sie nirgends (Browsertest
  // 26.11., Umstellungssperre Coffeecycle).
  if (b.befunde.length) {
    text = `⚠ ${b.befunde.length} Marke(n) brauchen einen Blick: ` +
      b.befunde.map((x) => {
        const gruende = (x.befunde || []).map((f) => f && f.text).filter(Boolean);
        return x.marke + (gruende.length ? " — " + gruende.join("; ") : "");
      }).join(" · ") + ". " + text;
  }
  if (b.probleme.length) {
    // v177 (Backlog 42/F6): Worte und Markennamen statt "1× graph-fehler".
    // Mit S6 kommt dieser Satz ungefragt - er muss ohne Tobias lesbar sein.
    const wort = { "waehrenddessen-geaendert": "gerade in Word geändert",
      "datei-weg": "Datei nicht mehr da", unbestaetigt: "nicht bestätigt",
      "graph-fehler": "OneDrive-Fehler", offline: "keine Verbindung",
      "kein-docx": "kein lesbares Word-Dokument", ausnahme: "Lesefehler",
      "marke-weg": "Marke nicht mehr da" };
    const liste = b.probleme.slice(0, 3).map((p) => `${p.marke} (` +
      (wort[p.lage] || p.lage) + (p.status ? " " + p.status : "") + ")");
    text += " · nicht gelesen: " + liste.join(", ") +
      (b.probleme.length > 3 ? ` und ${b.probleme.length - 3} weitere` : "") +
      " — wird beim nächsten Zurückkommen nochmal versucht";
  }
  if (b.ordnerFehlt.length) {
    text += ` · ⚠ Ordner nicht lesbar: ${b.ordnerFehlt.join(", ")}`;
  }
  // Zuerst die Marken ohne Datei: sie sind die Haelfte, die bisher fehlte,
  // und die einzige mit Folgen - so eine Marke wird nie wieder importiert
  // (R3, 22.09.).
  // `|| []` weil importBericht() auch auf aelteren Berichten laeuft - in
  // den Pruefstaenden werden sie von Hand gebaut (R3, 22.09.).
  const bookFehlt = b.bookFehlt || [];
  if (bookFehlt.length) {
    text += ` · ⚠ ${bookFehlt.length} Marke(n) mit Book-Haken, aber ohne ` +
      `Datei: ` + bookFehlt.slice(0, 3).map((x) => x.marke).join(", ") +
      (bookFehlt.length > 3 ? " …" : "") +
      (b.fremd.length ? " — umbenannt?" : "");
  }
  if (b.fremd.length) {
    text += ` · ${b.fremd.length} Datei(en) ohne Marke: ` +
      b.fremd.slice(0, 3).join(", ") + (b.fremd.length > 3 ? " …" : "");
  }
  return text;
}

let importLaeuft = false;

// Der ganze Lauf. Gibt einen Bericht zurück, schreibt zweimal:
// erst den Bestand, dann die Merker (Codex: niemals umgekehrt).
async function importLauf(fortschritt, abbrechen) {
  if (importLaeuft) return { fehler: "läuft bereits" };
  if (typeof OD === "undefined" || !OD.konto()) return { fehler: "nicht angemeldet" };
  if (typeof JSZip === "undefined") return { fehler: "JSZip noch nicht geladen" };
  if (!datenstand || !Array.isArray(datenstand.marken)) {
    return { fehler: "kein Datenstand" };
  }
  // v234: auch ein frisch getauschter Stand (Andreas Stand holen) hat seine
  // alten X noch nicht eingeordnet - vor dem ersten Lesen nachholen.
  if (antwortartenEinordnen(datenstand)) datenstandPersistieren();
  importLaeuft = true;
  const b = { faellig: 0, gelesen: 0, uebernommen: 0, unveraendert: 0,
              befunde: [], zurueckgestellt: [], probleme: [], fremd: [],
              ordnerFehlt: [], bookFehlt: [], merker: 0 };
  try {
    const liste = await bookListe();
    b.ordnerFehlt = liste.fehlt;

    // Zuordnen. Eine Datei ohne Marke wird nur GEMELDET - "unbekannt"
    // beweist keine neue Marke, es kann eine Kopie oder eine Umbenennung
    // sein (Codex, 20.09.).
    const benutzt = new Set();
    const arbeit = [];
    for (const m of datenstand.marken) {
      const map = liste.ordner.get(bookOrdner(m));
      if (!map) continue;                       // Ordner nicht gelesen
      const name = `Brand-Book ${m.name}.docx`;
      const datei = map.get(name);
      if (!datei) {
        // R3 (22.09.): Bis hierher wurde JEDE Marke ohne passende Datei
        // still uebersprungen - auch die, die laut Datenstand ein Book
        // HAT. Wurde die Datei in OneDrive umbenannt, stand danach
        // dieselbe Tatsache zweimal halb im Bericht: die Marke fehlte
        // lautlos in der Arbeitsliste, die Datei tauchte unter "ohne
        // Marke" auf, und niemand verband die beiden. Der Import lief
        // gruen durch, waehrend die Marke dauerhaft aussen vor blieb.
        //
        // Zugeordnet wird NICHT automatisch: eine Datei ohne Marke kann
        // eine Kopie, ein Entwurf oder eine fremde Umbenennung sein
        // (Codex, 20.09.). Geraten waere schlimmer als gemeldet.
        if (m.brandrating && m.brandrating.brandbook)
          b.bookFehlt.push({ marke: m.name, erwartet: bookOrdner(m) + "/" + name });
        continue;                               // kein Book - nicht hier klären
      }
      benutzt.add(bookOrdner(m) + "/" + name);
      if (importFaellig(m, datei)) arbeit.push([m, datei]);
    }
    for (const [o, map] of liste.ordner) {
      for (const name of map.keys()) {
        if (name.startsWith("Template ")) continue;
        if (!benutzt.has(o + "/" + name)) b.fremd.push(o + "/" + name);
      }
    }
    b.faellig = arbeit.length;

    const merkerAufgaben = [];
    let i = 0;
    for (const [m, datei] of arbeit) {
      // Kontrolliert aussteigen. Der automatische Lauf bricht ab, sobald
      // ein Sheet aufgeht: der Import ERSETZT Markenobjekte, und ein
      // offenes Sheet haelt seine Marke per Closure fest - das ist die
      // v95-Falle, an der datenstandLaden() schon einmal Eintraege
      // verloren hat. Was bis hierher uebernommen wurde, bleibt gueltig
      // und wird unten normal gespeichert.
      if (typeof abbrechen === "function" && abbrechen()) {
        b.abgebrochen = arbeit.length - i;
        break;
      }
      // v177: i zaehlt IMMER - bis v176 nur mit Fortschrittsanzeige, im
      // automatischen Lauf stand b.abgebrochen deshalb stets auf "alle".
      i++;
      if (typeof fortschritt === "function") fortschritt(i, arbeit.length, m.name);
      let e;
      try {
        e = await bookKettig(m, () => importEinBook(m, datei, abbrechen));
      } catch (fehler) {
        // Weitermachen statt abbrechen: EINE kaputte Marke darf die
        // anderen 61 nicht mitnehmen. Ihr Merker rueckt nicht weiter,
        // sie ist beim naechsten Lauf wieder faellig.
        logZeile("import-ausnahme", {
          marke: m.name, warum: String(fehler),
          ...logMehr({ stapel: String(fehler && fehler.stack || "") }),
        });
        b.probleme.push({ marke: m.name, lage: "ausnahme", status: 0 });
        continue;
      }
      // Kein Problem, sondern derselbe Ausstieg wie oben - nur spaeter
      // bemerkt. Dieses Book zaehlt zum Rest (sein Merker rueckt nicht).
      if (e.lage === "sheet-offen") {
        b.abgebrochen = arbeit.length - i + 1;
        break;
      }
      if (e.lage !== "gelesen") {
        b.probleme.push({ marke: m.name, lage: e.lage, status: e.status });
        continue;
      }
      b.gelesen++;
      if (e.plan.tun === "befund") {
        b.befunde.push({ marke: m.name, befunde: e.plan.befunde });
      } else if (e.plan.tun === "zurueckstellen") {
        b.zurueckgestellt.push({ marke: m.name, grund: e.plan.grund });
      }
      if (e.erg.getan) b.uebernommen++;
      else if (e.plan.tun === "uebernehmen") b.unveraendert++;
      // Regel 3: auch ohne DATENänderung darf der Merker weiter, sonst
      // bleibt das Book für immer fällig. Ob er DARF, entscheidet allein
      // importMerkerWeiter() anhand von plan.merkerWeiter - hier wird
      // bewusst nicht ein zweites Mal gefiltert. Zwei Stellen mit derselben
      // Bedingung sind zwei Stellen, die auseinanderlaufen können.
      merkerAufgaben.push([e.marke, e.datei, e.plan]);
    }

    // Erst der Bestand ...
    if (b.uebernommen || b.befunde.length) {
      // STRIKT auf true prüfen, nicht auf "nicht falsch". Ein undefined
      // wäre genau der stille Fehlschlag, den wir hier ausschließen wollen -
      // und bis heute gab datenstandSchreibenEinmal() genau das zurück.
      const ok = await importSpeichern();
      if (ok !== true) {
        b.fehler = "Speichern fehlgeschlagen - keine Merker gesetzt";
        return b;                     // Merker NICHT setzen (Codex)
      }
    }
    // ... dann die Merker.
    //
    // Der Import-Merker rueckt weiter - und nur er (v154; bis v153 stand
    // hier ein zweiter, geraetespezifischer daneben):
    //
    //  1. m.bookImport - "dieses Book habe ich in dieser Fassung gelesen".
    //     Steuert, ob das Book beim naechsten Lauf nochmal geholt wird.
    //  2. der cTag-Merker des WAECHTERS (localStorage, v130) - er steuert
    //     das ✎ "in Word geaendert" an der Marke.
    //
    // Bis v144 fasste der Import nur den ersten an. Der zweite wurde allein
    // durch einen frischen PC-Snapshot zurueckgesetzt (basisNeu in
    // bookAenderungenPruefen) - und seit v141 gibt es den PC nicht mehr im
    // Alltag. Das ✎ blieb damit nach dem Import stehen, dauerhaft. Ein
    // Hinweis, der nie erlischt, wird nach drei Tagen nicht mehr gelesen;
    // genau so ist das Sicherungsbanner am 04.09. gestorben.
    //
    // Der cTag ist an dieser Stelle belegt: er wurde nach dem Download ueber
    // die Item-ID nachgelesen und gegen das Listing geprueft (Regel 2 oben).
    // Gesetzt wird nur, wenn importMerkerWeiter() das Uebernehmen bestaetigt
    // hat - dieselbe Bedingung, keine zweite daneben.
    for (const [marke, datei, plan] of merkerAufgaben) {
      if (!importMerkerWeiter(marke, datei, plan, true)) continue;
      b.merker++;
      // Hinweis sofort weg, nicht erst beim naechsten Waechterlauf. Seit
      // v154 ist das die EINZIGE Stelle, die ihn aufloest - der Waechter
      // leitet ihn aus genau diesem Merker ab.
      bookGeaendert.delete(marke.name);
    }
    // v177: Ergebnis zaehlt jetzt. Harmlos in der Richtung (das Book wird
    // nochmal gelesen), aber der Bericht darf keinen Erfolg behaupten.
    if (b.merker && (await importSpeichern()) !== true)
      b.fehler = "Merker nicht gespeichert - Books werden erneut gelesen";
    logZeile("import-lauf", {
      faellig: b.faellig, gelesen: b.gelesen, uebernommen: b.uebernommen,
      unveraendert: b.unveraendert, befunde: b.befunde.length,
      zurueckgestellt: b.zurueckgestellt.length,
      probleme: b.probleme.length, merker: b.merker,
      abgebrochen: b.abgebrochen || 0, fehler: b.fehler || "",
    });
    logSichern();   // nicht erst bei 40 Zeilen: ein Import ist selten,
                    // und genau danach wird ins Protokoll geschaut
    return b;
  } finally {
    importLaeuft = false;
  }
}

// ================================================================ S6
// DER WÄCHTER LÖST DEN IMPORT SELBST AUS
//
// Ausgelöst wird bei der Rückkehr in die App (visibilitychange). Das ist
// genau der Moment, in dem Andrea aus Word kommt - und es ist der einzige
// verlässliche Auslöser, den eine PWA hat: es gibt keinen Hintergrunddienst,
// keinen Timer in einer geschlossenen App und ohne öffentlichen Endpunkt
// auch keine Graph-Benachrichtigung.
//
// STILL, solange nichts passiert. Ein Banner bei jeder Rückkehr wäre nach
// drei Tagen Tapete - dieselbe Lehre wie beim Sicherungsbanner am 04.09.
//
// Läuft ein Sheet, wird gar nicht erst angefangen und mittendrin abgebrochen.
// v181 (Backlog 42, F4 aus S6): dieselbe Stoerung nicht bei JEDER Rueckkehr
// neu melden. Bleibt z.B. ein Book gesperrt, kam bisher bei jeder Rueckkehr
// dasselbe Banner - nach dem dritten wird es nicht mehr gelesen, und eine
// ECHTE Neuigkeit geht darin unter.
//
// Nur STOERUNGEN werden zusammengefasst (Codex): nicht gelesen (mit Lage
// UND Status - aus 423 wird 429 = neue Meldung), zurueckgestellt, Book
// fehlt, Ordner nicht lesbar. Uebernommene Books und Befunde sind
// Neuigkeiten und kommen immer. Ein Lauf ohne Stoerung setzt zurueck:
// kommt dieselbe Stoerung spaeter wieder, wird sie wieder gemeldet.
// Ephemer (pro App-Start): nach dem Neustart kommt sie einmal - die
// bleibenden Anzeigen ("noch nicht gelesen", Karten) tragen dazwischen.
let importStoerungZuletzt = "";
function importStoerungSignatur(b) {
  return JSON.stringify([
    (b.probleme || []).map((p) => [p.marke, p.lage, p.status || ""]),
    (b.zurueckgestellt || []).map((x) => x.marke),
    (b.bookFehlt || []).map((x) => x.marke),
    b.ordnerFehlt || []]);
}
function importStoerungNeu(b) {
  const sig = importStoerungSignatur(b);
  const leer = sig === importStoerungSignatur({});
  const zuletzt = importStoerungZuletzt;
  importStoerungZuletzt = leer ? "" : sig;
  if (b.uebernommen || (b.befunde || []).length) return true;
  return leer || sig !== zuletzt;
}

async function importAutomatisch() {
  if (standGesperrt()) {
    if (scanKiLauf) abgleichNachholen = true;   // v210: nach der Suche nachholen (Codex R2, Fund 5)
    return null;
  }
  if (typeof OD === "undefined" || !OD.konto()) return null;
  if (typeof JSZip === "undefined") return null;

  // v177: Bricht der Lauf wegen eines Sheets ab, SOFORT das Nachholen
  // vormerken - nicht erst nach dem Speichern. Schliesst Andrea das Sheet
  // in der Zwischenzeit, findet popstate den Merker sonst noch nicht (Codex).
  const sheetOffen = () => {
    const offen = standGesperrt();   // v210: auch waehrend der KI-Suche
    if (offen) abgleichNachholen = true;
    return offen;
  };
  let b;
  try {
    b = await importLauf(null, sheetOffen);
  } catch (fehler) {
    // v177: Bis v176 blieb eine Ausnahme hier unbehandelt - der Aufruf bei
    // der Rueckkehr wartet nicht, niemand haette sie gesehen.
    logZeile("import-ausnahme", { marke: "", warum: String(fehler) });
    banner("⚠ Brand-Books konnten nicht gelesen werden: " + String(fehler));
    b = null;   // weiter: ein vorgemerkter Nachlauf darf nicht liegenbleiben (Codex)
  }
  // v177: Kam eine Rueckkehr, waehrend schon ein Lauf lief, einmal hinterher
  // nachholen - sonst wartet eine Word-Aenderung bis zur uebernaechsten
  // Rueckkehr (S6-Szenario rueckkehr_serie). Nur HIER, nicht auch in
  // importLauf: zwei Stellen, die nachstarten, starten doppelt (Codex).
  if (b && b.fehler === "läuft bereits") { importNochmal = true; return b; }
  // Dieser Lauf ist fertig (importLaeuft ist frei). Seit v178 MIT await:
  // das Versprechen dieses Aufrufs deckt damit die ganze Kette ab, und
  // importDannPruefen() kann den Bestandslauf wirklich DANACH starten.
  // Ohne await lief er neben dem Nachlauf her (Codex 27.09., Q6).
  if (importNochmal) { importNochmal = false; await importAutomatisch(); }
  // Die uebrigen Fehler sind entweder bewusst still (nicht angemeldet, kein
  // Datenstand) oder schon laut: ein gescheitertes Speichern meldet
  // datenstandSchreibenEinmal() selbst, auch im stillen Modus.
  if (!b || b.fehler) return b;
  // v181 (Backlog 42): Karte "Ordner nicht lesbar" folgt jedem Lauf.
  if (String(importOrdnerFehlt) !== String(b.ordnerFehlt)) {
    importOrdnerFehlt = b.ordnerFehlt.slice();
    listeVeraltet = true;
  }

  // Nur melden, wenn es etwas zu melden gibt - aber "etwas" ist mehr als
  // eine gelungene Uebernahme (Codex-Fund 23.09., nachgemessen). Vorher
  // schwieg der automatische Lauf bei Lesefehlern, Rueckstellungen,
  // fehlenden Dateien und unlesbaren Ordnern: aus "Word geaendert" wurde
  // dauerhaft Stille. Seit v154 haengt der Hinweis an der Marke zwar am
  // Import-Merker und bleibt stehen, solange nichts gelesen wurde - aber
  // Andrea saehe nur den Rueckstand, nie den Grund.
  if (b.uebernommen || b.befunde.length || b.probleme.length ||
      b.zurueckgestellt.length || (b.bookFehlt || []).length ||
      b.ordnerFehlt.length) {
    if (importStoerungNeu(b)) banner(importBericht(b));
  }
  // v178: Kam oben ein Nachlauf, meldet dieser Bericht den AELTEREN Lauf
  // nach dem des Nachlaufs. Beide Banner stehen da; die Reihenfolge ist
  // der Preis dafuer, dass die Kette als Ganzes abwartbar ist.
  // v177: Neuzeichnen haengt nicht mehr am Banner - rueckt nur ein Merker
  // weiter, verschwindet "noch nicht gelesen", und die Liste muss es zeigen.
  if (b.uebernommen || b.merker || b.befunde.length || b.probleme.length ||
      b.zurueckgestellt.length || (b.bookFehlt || []).length ||
      b.ordnerFehlt.length) {
    const offen = typeof document !== "undefined" &&
                  !!document.getElementById("schleier");
    if (!offen) { listeVeraltet = false; render(); }
    else listeVeraltet = true;
  }
  return b;
}

// ERST EINLESEN, DANN PRUEFEN (v178, Codex 27.09., Q6). Bis v177 liefen
// Import und Bestandslauf bei der Rueckkehr GLEICHZEITIG an, beide ohne
// await. importLauf() aendert datenstand.marken Book fuer Book - die rote
// Karte "Daten pruefen hat etwas gefunden" sah deshalb den Stand VOR dem
// Import oder einen halben (am 27.09. am Geraet gesehen).
//
// "läuft bereits": dieser Aufruf hat nur den Nachlauf vorgemerkt. Der
// laufende Aufruf wartet seit v178 auf den Nachlauf und prueft danach -
// hier ein zweites Mal zu pruefen hiesse wieder: waehrend des Imports.
//
// Preis: "noch nicht gelesen" erscheint erst nach dem Import. Gewollt -
// nach einem gelungenen Import IST nichts mehr ungelesen; was scheitert
// oder zurueckgestellt wird, bleibt ungelesen und wird dann auch gezeigt.
function importDannPruefen() {
  return importAutomatisch().then((b) => {
    if (b && b.fehler === "läuft bereits") return;
    return bestandNachziehen();
  });
}

// Bestandslauf + Neuzeichnen. Eine Stelle fuer Start und Rueckkehr.
// Bei offenem Sheet nur vormerken: popstate zeichnet beim Schliessen neu.
// Fehler bleiben still wie bisher - der Lauf ist eine Anzeige, kein Schreiben.
function bestandNachziehen() {
  return bestandStillPruefen().then((neu) => {
    if (document.getElementById("schleier")) {
      if (neu) listeVeraltet = true;
      return;
    }
    if (!bookGeaendert.size && !neu) return;
    listeVeraltet = false;
    render();
  }).catch((fehler) => {
    // Nicht mehr spurlos (Codex 27.09., Diff-Review): ins Protokoll. Die
    // Karte bleibt auf dem letzten Stand - ein Banner bei jeder Rueckkehr
    // waere Tapete (Backlog 42).
    logZeile("bestand-ausnahme", { marke: "", warum: String(fehler) });
  });
}

function bookWerte(m) {
  const br = m.brandrating || {};
  const k = kerninfosAktuell(m, quelleZuName(m.name));
  const werte = { "Name": m.name,
    "Rating (A-D)": br.rating || "",
    "Brand Fit": br.brandfit || "",
    "Begeisterung": br.begeisterung || "",
    "Erfolgschance": br.erfolgschance || "" };
  for (const label of KONTAKT_FELDER) werte[label] = k[label] || "";
  return werte;
}

// Werte landen als Text in der document.xml - kaufmaennisches Und & Co.
// muessen escaped werden, sonst ist das Word-Dokument kaputt (es gibt
// wirklich eine Marke "Juno &me").
// Großtest 04.10.: ausserdem alles raus, was XML 1.0 verbietet (Steuerzeichen
// ausser Tab/Zeilenumbruch, U+FFFE/FFFF, einzelne Surrogate). Ein einziges
// solches Zeichen - z.B. aus einer Mail eingefuegt - machte document.xml
// ungueltig, Word oeffnete das Book nicht mehr. Hier, weil ALLE Word- und
// Excel-Schreibwege durch diese Funktion gehen.
function xmlText(s) {
  return String(s)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    // Surrogat-PAARE (Emoji) bleiben, einzelne Haelften fliegen raus
    .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDFFF]/g,
             (m) => (m.length === 2 ? m : ""))
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// .docx ist ein ZIP: word/document.xml raus, Platzhalter ersetzen, rein.
// Ersetzt wird per split/join (literal) statt per RegExp - Labels wie
// "Rating (A-D)" enthalten Sonderzeichen, die als Muster explodieren wuerden.
// Die Platzhalter stehen dank template_platzhalter.py garantiert als EIN
// Word-Run in der Datei und sind deshalb am Stueck auffindbar.
async function docxBefuellen(puffer, werte) {
  const zip = await JSZip.loadAsync(puffer);
  const datei = zip.file("word/document.xml");
  if (!datei) return puffer; // kein Word-Dokument - unveraendert lassen
  let xml = await datei.async("string");
  for (const [label, wert] of Object.entries(werte)) {
    xml = xml.split("{{" + label + "}}").join(xmlText(wert));
  }
  // Rest-Platzhalter entfernen: haette Andreas Template eine Zeile, die
  // die App (noch) nicht kennt, stuende sonst "{{...}}" im fertigen Book.
  xml = xml.replace(/\{\{[^{}]{1,40}\}\}/g, "");
  zip.file("word/document.xml", xml);
  return zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" });
}

// ---------------------------------------- Excel aus der Vorlage (v80)
// Dieselbe Mechanik wie docxBefuellen: die Datei ist ein ZIP mit XML,
// JSZip oeffnet sie im Browser, Graph laedt sie zurueck. Unterschied zum
// Word: dort wird ein Platzhalter ersetzt, hier werden Tabellenzeilen neu
// gebaut.
//
// Drei Entscheidungen, die das klein halten:
//   1. Die Datenzeilen werden KOMPLETT neu erzeugt, nicht einzeln
//      gepatcht. Muster ist die erste Datenzeile der Vorlage - dort steht
//      der Style je Spalte (s="12"/"13"/"40") schon drin, die App muss
//      ihn nie berechnen. Auch die Datumsformate haengen daran.
//   2. Texte gehen als t="inlineStr" direkt in die Zelle. Damit bleibt
//      xl/sharedStrings.xml unangetastet - sonst muesste jeder neue Text
//      dort angehaengt und sein Index verwaltet werden.
//   3. Formeln werden nicht angefasst. Damit Excel sie mit den neuen
//      Zahlen rechnet, setzt fullCalcOnLoad das Neuberechnen beim Oeffnen
//      an - eine Zeile statt calcChain-Pflege.
const XLSM_TYP = "application/vnd.ms-excel.sheet.macroEnabled.12";

// Spaltenindex -> Excel-Buchstabe. 0 -> "A", 25 -> "Z", 26 -> "AA".
function spalteName(i) {
  let s = "";
  for (i += 1; i > 0; i = Math.floor((i - 1) / 26))
    s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
}

// "2026-08-17" oder "17.08.2026" -> Excel-Serienzahl (Tage seit
// 30.12.1899). null, wenn nichts Brauchbares drinsteht.
// Gerechnet wird in UTC: mit lokalen Daten verschiebt die Sommerzeit das
// Ergebnis um einen Tag. Im PC-Generator dieselbe Falle - dort deshalb
// auch eine Serienzahl statt eines datetime an Excel-COM.
function excelSerial(text) {
  const t = String(text || "").trim();
  let j, m, d, tr = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (tr) { j = tr[1]; m = tr[2]; d = tr[3]; }
  else {
    tr = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/);
    if (!tr) return null;
    d = tr[1]; m = tr[2]; j = tr[3];
  }
  return Math.round(Date.UTC(+j, +m - 1, +d) / 86400000) + 25569;
}

// Eine Zelle. Zahl -> <v>, Text -> inlineStr, leer -> Zelle ohne Inhalt
// (der Style muss trotzdem stehen, sonst verliert sie die Formatierung).
function xlsxZelle(ref, stil, wert) {
  const s = stil ? ' s="' + stil + '"' : "";
  if (wert === null || wert === undefined || wert === "")
    return "<c r=\"" + ref + "\"" + s + "/>";
  if (typeof wert === "number")
    return "<c r=\"" + ref + "\"" + s + "><v>" + wert + "</v></c>";
  return "<c r=\"" + ref + "\"" + s + " t=\"inlineStr\"><is><t xml:space=\"preserve\">"
    + xmlText(wert) + "</t></is></c>";
}

// Ersetzt alle Datenzeilen eines Blatts (alles unter der Kopfzeile).
// Liefert das neue XML und die letzte belegte Zeilennummer.
function xlsxBlatt(xml, kopfzeile, zeilen) {
  const alle = [...xml.matchAll(/<row r="(\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)];
  const daten = alle.filter((m) => +m[1] > kopfzeile);
  if (!daten.length) throw new Error("Vorlage hat keine Datenzeile als Muster");
  // Muster: Zeilenattribute (Hoehe) und Style je Spalte aus der ersten
  // Datenzeile. spans wird neu gesetzt, es haengt an der Spaltenzahl.
  const attr = daten[0][2].replace(/ spans="[^"]*"/, "");
  const stile = {};
  for (const c of (daten[0][3] || "").matchAll(/<c r="([A-Z]+)\d+"([^>]*)>?/g)) {
    const s = c[2].match(/s="(\d+)"/);
    if (s) stile[c[1]] = s[1];
  }
  const neu = zeilen.map((werte, i) => {
    const r = kopfzeile + 1 + i;
    const zellen = werte.map((w, j) =>
      xlsxZelle(spalteName(j) + r, stile[spalteName(j)], w)).join("");
    return '<row r="' + r + '"' + attr + ' spans="1:' + werte.length + '">'
      + zellen + "</row>";
  }).join("");
  const von = daten[0].index;
  const letzte = daten[daten.length - 1];
  const bis = letzte.index + letzte[0].length;
  return { xml: xml.slice(0, von) + neu + xml.slice(bis),
           letzteZeile: kopfzeile + zeilen.length };
}

// Tabellenbereich (und der Autofilter darin) muss die neue Zeilenzahl
// abdecken - sonst stehen Zeilen ausserhalb der Tabelle und Andreas
// bedingte Formatierung greift dort nicht.
function xlsxTabelle(xml, letzteZeile) {
  return xml.replace(/ref="([A-Z]+)(\d+):([A-Z]+)\d+"/g,
    (_, a, z1, b) => 'ref="' + a + z1 + ":" + b + letzteZeile + '"');
}

// Regex-Sonderzeichen in einem Blattnamen entschaerfen ("Brand Rating
// (Entwurf)" hat Klammern, die sonst als Gruppe gelesen wuerden).
function reEscape(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Blattname -> Pfad im ZIP. Die Nummer im Dateinamen sagt NICHTS ueber
// die Reihenfolge: "Brand Rating" liegt in sheet4.xml, seine Tabelle aber
// nur zufaellig in table4.xml. Der Weg fuehrt immer ueber workbook.xml
// (Name -> r:id) und die rels-Datei (r:id -> Datei).
async function xlsxBlattPfad(zip, blattName) {
  const wb = await zip.file("xl/workbook.xml").async("string");
  const treffer = wb.match(
    new RegExp('<sheet[^>]*name="' + reEscape(blattName) + '"[^>]*>'));
  if (!treffer) throw new Error("Blatt fehlt in der Vorlage: " + blattName);
  const rid = treffer[0].match(/r:id="([^"]+)"/);
  if (!rid) throw new Error("Blatt ohne r:id: " + blattName);
  const rels = await zip.file("xl/_rels/workbook.xml.rels").async("string");
  const ziel = rels.match(
    new RegExp('Id="' + rid[1] + '"[^>]*Target="([^"]+)"'));
  if (!ziel) throw new Error("Blattdatei nicht auffindbar: " + blattName);
  return "xl/" + ziel[1].replace(/^\/?xl\//, "");
}

// Die Tabellendefinitionen eines Blatts (0..n), ueber seine rels-Datei.
async function xlsxTabellenPfade(zip, blattPfad) {
  const rels = zip.file(blattPfad.replace("xl/worksheets/",
    "xl/worksheets/_rels/") + ".rels");
  if (!rels) return [];
  const text = await rels.async("string");
  return [...text.matchAll(/Target="([^"]*tables\/[^"]+)"/g)]
    .map((m) => "xl/tables/" + m[1].split("/").pop());
}

// Befuellt eine Excel-Vorlage im Speicher.
// blaetter: [{ name, kopfzeile, zeilen }] - zeilen ist eine Funktion, die
// die Kopftexte der Vorlage bekommt und die Zeilen liefert (Arrays in
// Spaltenreihenfolge: Zahl, Text oder "" fuer leer).
// Liefert einen ArrayBuffer, den Graph per PUT hochladen kann.
async function xlsxBefuellen(puffer, blaetter) {
  const zip = await JSZip.loadAsync(puffer);
  // Einmal lesen, von beiden Blatt-Arten gebraucht
  const sharedDatei = zip.file("xl/sharedStrings.xml");
  const shared = sharedDatei
    ? xlsxSharedStrings(await sharedDatei.async("string")) : [];
  for (const b of blaetter) {
    const pfad = await xlsxBlattPfad(zip, b.name);
    // Kennzahlen-Blatt: nur Zellen setzen, Zeilen und Formeln bleiben
    if (b.kennzahlen) {
      const k = xlsxKennzahlen(await zip.file(pfad).async("string"),
        shared, b.kennzahlen);
      if (!k.zeilen)
        throw new Error("Kennzahlen-Blatt: keine bekannte Beschriftung in "
          + "Spalte A gefunden");
      zip.file(pfad, k.xml);
      continue;
    }
    const tabellen = await xlsxTabellenPfade(zip, pfad);
    // Kopftexte kommen aus der Tabellendefinition, NICHT aus der Kopfzeile
    // des Blatts: dort stehen nur Verweise in xl/sharedStrings.xml. In
    // tableColumn steht der Text im Klartext.
    const namen = tabellen.length
      ? [...(await zip.file(tabellen[0]).async("string"))
          .matchAll(/<tableColumn[^>]*name="([^"]*)"/g)]
          .map((m) => m[1].replace(/&amp;/g, "&").replace(/&quot;/g, '"'))
      : [];
    const alt = await zip.file(pfad).async("string");
    const neu = xlsxBlatt(alt, b.kopfzeile, b.zeilen(namen));
    // <dimension> mitziehen: Excel liest daraus den belegten Bereich
    zip.file(pfad, neu.xml.replace(/<dimension ref="([A-Z]+\d+):([A-Z]+)\d+"\/>/,
      '<dimension ref="$1:$2' + neu.letzteZeile + '"/>'));
    for (const t of tabellen)
      zip.file(t, xlsxTabelle(await zip.file(t).async("string"),
        neu.letzteZeile));
  }
  // Formeln (die Quoten im Kennzahlen-Blatt) bleiben stehen; damit Excel
  // sie mit den neuen Zahlen rechnet, beim Oeffnen einmal alles neu
  // rechnen. Ohne das zeigte die Datei die zwischengespeicherten Altwerte.
  const wbPfad = "xl/workbook.xml";
  let wb = await zip.file(wbPfad).async("string");
  wb = wb.includes("<calcPr")
    ? wb.replace(/<calcPr[^>]*?\/>/, '<calcPr calcId="191029" fullCalcOnLoad="1"/>')
    : wb.replace("</workbook>", '<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>');
  zip.file(wbPfad, wb);
  return zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" });
}

// --- Kennzahlen-Blatt: einzelne Zellen setzen -------------------------
// Andere Schreibart als bei den Listen, und das mit Absicht: dort werden
// alle Datenzeilen neu gebaut, hier duerfen die Zeilen gerade NICHT
// angefasst werden - in Zeile 8 und 10 stehen Andreas Quotenformeln.
// Geschrieben werden nur die sechs gezaehlten Werte, je Monatsspalte eine
// Zelle. Wie schreibe_kennzahlen() am PC.
const KENNZAHL_LABELS = {
  marken: "Anzahl kontaktierter Marken",
  pitches: "Anzahl Pitches",
  followups: "Anzahl Follow-ups",
  antworten: "Antworten insgesamt",
  positiv: "Positive Antworten",
  nach_erstkontakt: "Antworten nach Erstkontakt",
};

// xl/sharedStrings.xml -> Array der Texte. Die Kopfzeile und die
// Beschriftungen in Spalte A stehen dort, im Blatt selbst steht nur der
// Index (t="s"). Beim Schreiben umgehen wir sharedStrings per inlineStr,
// beim LESEN fuehrt aber kein Weg daran vorbei.
function xlsxSharedStrings(xml) {
  return [...xml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((si) =>
    [...si[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join("")
      .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">"));
}

// Klartext einer Zelle, egal ob sharedString, inlineStr oder Zahl.
function xlsxZellText(xml, ref, shared) {
  const treffer = xml.match(new RegExp(
    '<c r="' + ref + '"([^>]*?)(?:/>|>([\\s\\S]*?)</c>)'));
  if (!treffer || !treffer[2]) return "";
  if (/t="s"/.test(treffer[1])) {
    const i = treffer[2].match(/<v>(\d+)<\/v>/);
    return i ? (shared[+i[1]] || "") : "";
  }
  const inline = treffer[2].match(/<t[^>]*>([\s\S]*?)<\/t>/);
  if (inline) return inline[1].replace(/&amp;/g, "&");
  const zahl = treffer[2].match(/<v>([\s\S]*?)<\/v>/);
  return zahl ? zahl[1] : "";
}

// Setzt eine einzelne Zelle und behaelt ihren Style. Fehlt die Zelle im
// XML, passiert nichts - besser eine Zahl fehlt, als dass die Datei
// kaputtgeht.
function xlsxZelleSetzen(xml, ref, wert) {
  const re = new RegExp('<c r="' + ref + '"([^>]*?)(?:/>|>[\\s\\S]*?</c>)');
  const treffer = xml.match(re);
  if (!treffer) return xml;
  const stil = treffer[1].match(/s="(\d+)"/);
  return xml.replace(re, xlsxZelle(ref, stil ? stil[1] : null, wert));
}

// "01.06. - 30.06.2026" -> { start: "01.06.2026", ende: "30.06.2026" }
// Das Jahr steht nur einmal, am Ende - es gilt fuer beide Daten.
function xlsxZeitraumKopf(text) {
  const zahlen = String(text || "").match(/\d+/g);
  if (!zahlen || zahlen.length < 5) return null;
  const jahr = zahlen[zahlen.length - 1];
  const zwei = (z) => String(z).padStart(2, "0");
  return { start: zwei(zahlen[0]) + "." + zwei(zahlen[1]) + "." + jahr,
           ende: zwei(zahlen[2]) + "." + zwei(zahlen[3]) + "." + jahr };
}

// Traegt die Kennzahlen ins Blatt. zeitraeume sind die aus snapshot.json
// (start/ende als "TT.MM.JJJJ", Werte fertig gerechnet unter .gesamt).
// Zeilen werden ueber die Beschriftung in Spalte A gesucht, nicht ueber
// feste Nummern - dieselbe Lehre wie am PC (30.08.: Zeilenversatz beim
// Umbau der Live-Datei).
function xlsxKennzahlen(xml, shared, zeitraeume) {
  const zeilen = {};
  for (let r = 4; r <= 40; r++) {
    const text = xlsxZellText(xml, "A" + r, shared).trim();
    for (const [schluessel, label] of Object.entries(KENNZAHL_LABELS))
      if (text === label) zeilen[schluessel] = r;
  }
  let neu = xml, spalten = 0;
  for (let c = 1; c < 30; c++) {
    const sp = spalteName(c);
    const kopf = xlsxZeitraumKopf(xlsxZellText(xml, sp + "3", shared));
    if (!kopf) continue;
    const z = zeitraeume.find((x) => x.start === kopf.start &&
                                     x.ende === kopf.ende);
    if (!z || !z.gesamt) continue;
    for (const [schluessel, zeile] of Object.entries(zeilen))
      neu = xlsxZelleSetzen(neu, sp + zeile, z.gesamt[schluessel] || 0);
    spalten += 1;
  }
  return { xml: neu, spalten, zeilen: Object.keys(zeilen).length };
}

// --- Spaltenzuordnung: Kopftext der Vorlage -> Feld im Datenstand ------
// Spiegel von _rating_spalte()/_pitch_spalte() in export_snapshot.py,
// inklusive Reihenfolge: "Brand" steckt auch in "Brandfit" und
// "Brand-Book", deshalb kommt es zuletzt. Unbekannte Spalten werden zu
// "extra:<Kopftext>" - dieselben Schluessel, die der Import vergibt.
// Damit landen Andreas "Paid Ad Aktivitaet" und "Adventskalender 2026"
// ohne Sonderfall wieder in ihrer eigenen Spalte.
function ratingSpalte(text) {
  const t = String(text || "").trim().toLowerCase();
  if (!t) return null;
  if (t.includes("book")) return "brandbook";
  if (t.includes("fit")) return "brandfit";
  if (t.includes("begeisterung")) return "begeisterung";
  if (t.includes("erfolg")) return "erfolgschance";
  if (t.includes("rating")) return "rating";
  if (t.includes("status")) return "status";
  if (t.includes("kategorie") || t.includes("nische")) return "kategorie";
  if (t.includes("notiz")) return "notizen";
  if (t.startsWith("brand")) return "name";
  return "extra:" + String(text).trim();
}

function pitchSpalte(text) {
  const t = String(text || "").trim().toLowerCase();
  if (!t) return null;
  if (t.startsWith("name")) return "name";
  if (t.includes("rating")) return "rating";
  if (t.includes("kategorie") || t.includes("nische")) return "kategorie";
  if (t.includes("status")) return "status";
  if (t.includes("kontakt")) return "letzter_kontakt";   // vor "datum"!
  if (t.includes("koop")) return "kooperation";          // vor "datum"!
  if (t.includes("follow") || t.includes("hler")) return "zaehler";
  if (t.includes("aktion"))
    return t.includes("datum") ? "datum_naechste_aktion" : "naechste_aktion";
  if (t.includes("dringlich")) return null;  // die App rechnet die Ampel live
  return "extra:" + String(text).trim();
}

// Eine Brand-Rating-Zeile in Spaltenreihenfolge. Marken ohne Rating-Zeile
// (neu aus Book/Pitchliste) bekommen vorbelegt, was der Datenstand weiss -
// gleiche Regel wie zeile_brandrating() im PC-Generator.
function xlsxRatingZeile(m, spalten) {
  const br = m.brandrating, p = m.pitchliste || {};
  return spalten.map((s) => {
    if (s === "name") return m.name;
    if (br) return br[s] === undefined || br[s] === null ? "" : br[s];
    if (s === "rating") return p.rating || "";
    if (s === "kategorie") return p.kategorie || "";
    if (s === "brandbook") return m.quelle ? "✔️" : "";
    return "";
  });
}

// Eine Pitchlisten-Zeile. Datumsfelder als Serienzahl (das Zellformat der
// Vorlage macht daraus die Anzeige), "Dringlichkeit" bekommt das feste
// Zeichen - die Farbe macht Andreas bedingte Formatierung.
function xlsxPitchZeile(m, spalten) {
  const p = m.pitchliste || {};
  return spalten.map(([s, kopf]) => {
    if (s === "name") return m.name;
    if (s === "letzter_kontakt" || s === "datum_naechste_aktion") {
      const serial = excelSerial(p[s]);
      return serial === null ? "" : serial;
    }
    if (s) return p[s] === undefined || p[s] === null ? "" : p[s];
    if (String(kopf).toLowerCase().includes("dringlich")) return "●";
    return "";
  });
}

// Name -> Sortierschluessel mit Umlaut-Faltung, identisch zu
// sortschluessel() in excel_generator.py. localeCompare("de") waere
// naheliegender, sortiert aber nach anderer Regel (ue = u statt ue = ue)
// - dann haetten App und PC-Generator bei jeder Umlaut-Marke eine andere
// Reihenfolge. Gefaltet wird wie im Namensschluessel seit v74.
function xlsxSortSchluessel(name) {
  return String(name).toLowerCase().replace(/ä/g, "ae")
    .replace(/ö/g, "oe").replace(/ü/g, "ue")
    .replace(/ß/g, "ss");
}

// Sortierung wie im PC-Generator: Rating alphabetisch, Pitchliste nach
// Rating und dann Name. Andreas urspruengliche Zeilenreihenfolge steht
// nicht im Datenstand, es braucht also eine feste Regel.
function xlsxSortiertRating(marken) {
  const key = (m) => xlsxSortSchluessel(m.name);
  return [...marken].sort((a, b) =>
    key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);
}

// Rating kommt aus der PITCHLISTE, nicht aus dem Brandrating - sonst
// weicht die Reihenfolge vom PC-Generator ab. Leeres Rating ganz nach
// hinten ("~" liegt hinter allen Buchstaben).
// Trenner MUSS die Escape-Sequenz "\x00" bleiben und darf nie wieder als
// rohes NUL-Byte im Quelltext stehen (v118, 12.09.): ein einziges NUL macht
// app.js fuer Git zu einer BINAERDATEI. Dann greift "* text=auto eol=lf" aus
// .gitattributes nicht mehr - der Datei-Inhalt pendelte monatelang
// unbemerkt zwischen CRLF und LF, obwohl CRLF laut Projektregel die
// JS-Selbsttests lahmlegt (04.09. genau so passiert). Zur Laufzeit ist die
// Escape-Sequenz identisch, geprueft: charCodeAt === 0.
function xlsxSortiertPitch(marken) {
  const key = (m) => [String(m.pitchliste.rating || "~").trim(),
                      xlsxSortSchluessel(m.name)].join("\x00");
  return marken.filter((m) => m.pitchliste)
    .sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
}

// --- Ordner: Vorlage und Export liegen NEBEN dem Datenbank-Ordner -------
//   /UGC/App/Datenbank   <- Datenbank-Ordner (Geraete-Einstellung)
//   /UGC/App/Vorlage     <- die .xlsm-Vorlage
//   /UGC/App/Export      <- hierhin schreibt die App
// Genau die Struktur, die der PC-Generator seit 05.09. benutzt. Deshalb
// keine zweite Einstellung: wer den Datenbank-Ordner richtig gesetzt hat,
// trifft auch die anderen beiden. Graph legt fehlende Ordner beim PUT
// NICHT an - fehlt "Export", meldet die App das als Fehler.
// Standardmaessig die NACHBARN des Datenbank-Ordners - bei Tobias stimmt
// das, bei Andrea nicht (Tobias, 24.09.: "den Pfad gibt es bei Andrea
// nicht"). Deshalb seit v158 einzeln waehlbar, mit derselben Bedienung wie
// die drei anderen Pfade. Leerer Eintrag = weiter der Nachbar, damit ein
// Geraet ohne Einstellung sich verhaelt wie bisher.
// v178 (Backlog 48): Logfiles nach demselben Muster - leer = weiter der
// Nachbar "Logfiles" des Datenbank-Ordners, wie seit v103.
const EXCEL_PFAD_KEY = { Export: "exportPfad", Vorlage: "vorlagePfad",
                         Logfiles: "logPfad" };
const EXCEL_BASIS_STD = { Export: "/UGC/App/Export",
                          Vorlage: "/UGC/App/Vorlage",
                          Logfiles: "/UGC/App/Logfiles" };

function excelNachbar(unter) {
  const roh = String(einst[EXCEL_PFAD_KEY[unter]] || "").trim()
    .replace(/^\/+|\/+$/g, "");
  if (roh) return "/me/drive/root:/" + roh;
  return datenBasis().replace(/\/[^/]+$/, "") + "/" + unter;
}

// ================================================ Grundpfad (v179, Backlog 49)
// Tobias 27.09.: sechs Ordner einzeln zu waehlen kostet Zeit, sie liegen
// alle unter EINEM Grundpfad. Gewaehlt wird er einmal, daraus werden alle
// sechs Pfade VORGESCHLAGEN, geprueft und - nach "Übernehmen" - als volle
// Pfade gespeichert. Bewusst KEINE Live-Verknuepfung: die ~20 Lesestellen
// bleiben unveraendert, und bis zum Tippen verstellt sich nichts.
const PFAD_ORDNER = [
  // [Einstellung, Anzeige, Unterordner unter dem Grundpfad]
  ["datenPfad", "Datenbank", "App/Datenbank"],
  ["bookPfad", "Brand-Books", "Brand-Books"],
  ["sicherungsPfad", "Sicherungen", "App/Backups"],
  ["vorlagePfad", "Excel-Vorlage", "App/Vorlage"],
  ["exportPfad", "Excel-Export", "App/Export"],
  ["logPfad", "Logfiles", "App/Logfiles"],
];

function pfadNorm(p) {
  return String(p == null ? "" : p).trim().replace(/\\/g, "/")
    .replace(/\/{2,}/g, "/").replace(/^\/+|\/+$/g, "");
}

// Der Pfad, den die App JETZT tatsaechlich benutzt - auch wenn die
// Einstellung leer ist (dann Standard bzw. Nachbar der Datenbank).
function pfadEffektiv(schluessel) {
  const voll = { datenPfad: datenBasis, bookPfad: bookBasis,
    sicherungsPfad: sicherungBasis, vorlagePfad: () => excelNachbar("Vorlage"),
    exportPfad: () => excelNachbar("Export"), logPfad: logBasis }[schluessel]();
  return pfadNorm(voll.split("root:")[1]);
}

function grundVorschlag(grund) {
  const g = pfadNorm(grund);
  return PFAD_ORDNER.map(([schluessel, titel, unter]) => ({
    schluessel, titel, bisher: pfadEffektiv(schluessel),
    vorschlag: pfadNorm((g ? g + "/" : "") + unter) }));
}

// ALLE sechs festschreiben (Codex 27.09.): ✓ bekommt den Vorschlag, alles
// andere den Pfad, den es heute TATSAECHLICH nutzt. Sonst wanderten leere
// Einstellungen (Vorlage, Export, Logfiles haengen am Datenbank-Ordner)
// bei einer Teiluebernahme unbemerkt mit.
function grundNeueEinst(liste, status) {
  const neu = {};
  liste.forEach((p, i) => { neu[p.schluessel] = status[i] === "ok" ? p.vorschlag : p.bisher; });
  return neu;
}

// Gibt es den Ordner? Die Datenbank zaehlt nur MIT datenstand.json - ein
// leerer Ordner ist kein Arbeitsstand (Codex 27.09.).
// "ok" | "fehlt" | "leer" | "?" (Netz, Rechte, Drosselung)
async function ordnerStatus(pfad, brauchtDatei) {
  const r = await OD.graphRoh("/me/drive/root:/" + pfadNorm(pfad) +
    ":/children?$select=name&$top=999");
  if (!r) return "?";
  if (r.status === 404) return "fehlt";
  if (!r.ok) return "?";
  if (!brauchtDatei) return "ok";
  let namen = [];
  try { namen = (((await r.json()).value) || []).map((x) => String(x.name)); }
  catch (_) { return "?"; }
  return namen.includes(brauchtDatei) ? "ok" : "leer";
}

// DER Weg, Pfade zu aendern - fuer Grundpfad UND die einzelnen Knoepfe
// "Pfad Datenbank" / "Pfad Brand-Books" (Codex: alle Wege dieselbe Sperre).
//
// Datenbank-Wechsel ist der gefaehrliche (am 27.09. im Code nachgewiesen,
// betraf schon den alten Knopf): im Speicher und in der GERAETEKOPIE liegt
// der Stand des ALTEN Ordners. Nach einem Neustart nimmt datenstandLaden()
// den neueren von OneDrive und Geraet - und schriebe die Geraetekopie still
// in den NEUEN Ordner. Deshalb: nur mit leerer Warteliste und ohne "Nur auf
// diesem Geraet", laufendes Speichern abwarten, Geraetekopie leeren (der
// Stand liegt sicher im alten Ordner), dann neu laden.
//
// Brand-Books-Wechsel: wartende Word-Eintraege liefen sonst ins neue Book.
//
// Rueckgabe: "ok" | "neu-laden" | "warteliste" | "nur-geraet" |
//            "abgebrochen" | "speicher" | "geraet-kopie"
async function pfadeUebernehmen(neu) {
  const wirksam = (k, std) => (k in neu ? (pfadNorm(neu[k]) || pfadNorm(std)) : null);
  const datenNeu = wirksam("datenPfad", DATEN_BASIS_STD);
  const bookNeu = wirksam("bookPfad", BOOK_BASIS_STD);
  const datenWechsel = datenNeu !== null && datenNeu !== pfadEffektiv("datenPfad");
  const bookWechsel = bookNeu !== null && bookNeu !== pfadEffektiv("bookPfad");
  if ((datenWechsel || bookWechsel) &&
      ((datenstand && datenstand.ausstehend) || []).length) return "warteliste";
  if (datenWechsel && einst.cloudFehlt) return "nur-geraet";
  // Liegt im neuen Ordner ueberhaupt ein Datenstand? Sonst startet die App
  // dort leer (Großtest: eine Ebene zu hoch gewaehlt). Nur ein Hinweis in
  // der Rueckfrage - ein neuer, leerer Ordner kann ja gewollt sein. Offline
  // (null) wird nichts behauptet.
  let ohneStand = false;
  if (datenWechsel && typeof OD !== "undefined") {
    const p = await OD.graphRoh("/me/drive/root:/" + datenNeu +   // wie datenBasis(), fetch kodiert
                                "/datenstand.json");
    ohneStand = Boolean(p && p.status === 404);
  }
  if (datenWechsel && !confirm("Datenbank-Ordner wechseln?\n\nDie App lädt " +
      "danach neu und liest nur noch aus\n/" + datenNeu +
      (ohneStand ? "\n\n⚠ In diesem Ordner liegt KEINE datenstand.json — " +
                   "die App startet dort leer. Richtiger Ordner?" : "")))
    return "abgebrochen";
  // Erst die KOPIE speichern: scheitert localStorage, bleibt einst wie es war.
  const speichern = () => {
    const kopie = Object.assign({}, einst, neu);
    try { localStorage.setItem(EINST_KEY, JSON.stringify(kopie)); }
    catch (_) { return false; }
    Object.assign(einst, neu);
    return true;
  };
  if (!datenWechsel) return speichern() ? "ok" : "speicher";
  // Der ganze Wechsel laeuft IN der Speicher-Kette: laufende Schreibvorgaenge
  // ins alte Ziel sind vorher fertig. Danach bleibt die Kette bis zum
  // Neuladen ZU - ein spaeter eingereihtes Speichern schriebe sonst den
  // alten Stand schon in den neuen Ordner (einst zeigt ja bereits dorthin).
  // Dritter IndexedDB-Schreiber neben datenstandLaden (Wache: test_v128).
  return new Promise((antwort) => {
    persistKettenLauf(async () => {
      // Sperren HIER nochmal (Codex 27.09., Diff-Review v179): ein Speichern,
      // das VOR uns in der Kette lief, kann inzwischen gescheitert sein
      // ("Nur auf diesem Geraet") oder einen Word-Auftrag angelegt haben.
      if (((datenstand && datenstand.ausstehend) || []).length) {
        antwort("warteliste"); return;
      }
      if (einst.cloudFehlt) { antwort("nur-geraet"); return; }
      // Alte Geraetekopie merken: scheitert gleich das Speichern der
      // Einstellung, kommt sie zurueck - sonst waere sie weg, obwohl
      // "nicht umgestellt" gemeldet wird (Codex 27.09.).
      let alt;
      try { alt = await idbLies("datenstand"); } catch (_) { alt = undefined; }
      try { await idbSchreib("datenstand", null); }
      catch (_) { antwort("geraet-kopie"); return; }
      if (!speichern()) {
        if (alt) await idbSchreib("datenstand", alt).catch(() => {});
        antwort("speicher"); return;
      }
      antwort("neu-laden");
      location.reload();
      await new Promise(() => {});      // Kette bleibt zu bis zum Neuladen
    });
  });
}

function pfadWechselText(erg) {
  return {
    "ok": "✓ Übernommen.",
    "neu-laden": "✓ Umgestellt — die App lädt neu …",
    "warteliste": "✗ Nicht umgestellt: In der Warteliste stehen noch Einträge " +
      "fürs Word. Erst abarbeiten lassen, dann nochmal.",
    "nur-geraet": "✗ Nicht umgestellt: Der letzte Stand liegt nur auf diesem " +
      "Gerät. Erst mit OneDrive abgleichen, dann nochmal.",
    "abgebrochen": "Nichts geändert.",
    "speicher": "✗ Nicht umgestellt: Einstellung ließ sich nicht speichern.",
    "geraet-kopie": "✗ Nicht umgestellt: Gerätekopie ließ sich nicht leeren.",
  }[erg] || String(erg);
}

const ORDNER_STATUS_TEXT = { fehlt: "Ordner nicht gefunden",
  leer: "keine datenstand.json darin", "?": "nicht prüfbar (Netz?)" };

// Der Abschnitt im Reiter OneDrive.
function grundpfadAbschnitt() {
  const koerper = el("div");
  const stand = el("div", "stand", einst.grundPfad
    ? "Zuletzt gewählt: /" + einst.grundPfad : "Noch kein Grundpfad gewählt.");
  let lauf = 0;   // Pruefkennung: ein veraltetes Ergebnis darf nichts anzeigen
  const normal = () => {
    koerper.innerHTML = "";
    const w = el("button", "chip haupt", "📁 Grundpfad wählen");
    w.onclick = () => {
      if (typeof OD === "undefined" || !OD.konto()) {
        stand.textContent = "Zum Auswählen erst bei OneDrive anmelden."; return;
      }
      koerper.innerHTML = "";
      ordnerBrowser(koerper, pfadNorm(einst.grundPfad).split("/").filter(Boolean),
        (pfad) => { vorschau(pfad); }, normal);
    };
    const z = el("div", "chips");
    z.append(w);
    koerper.append(z);
  };
  const vorschau = async (grund) => {
    const meinLauf = ++lauf;
    koerper.innerHTML = "";
    koerper.append(el("div", "stand", "Prüfe die Ordner unter /" + pfadNorm(grund) + " …"));
    const liste = grundVorschlag(grund);
    const status = await Promise.all(liste.map((p) =>
      ordnerStatus(p.vorschlag, p.schluessel === "datenPfad" ? "datenstand.json" : "")
        .catch(() => "?")));
    if (meinLauf !== lauf) return;
    koerper.innerHTML = "";
    liste.forEach((p, i) => koerper.append(el("div", "kontext", status[i] === "ok"
      ? "✓ " + p.titel + ": /" + p.vorschlag
      : "✗ " + p.titel + ": bleibt /" + p.bisher + " — " +
        ORDNER_STATUS_TEXT[status[i]] + ", bitte einzeln wählen")));
    const neu = Object.assign(grundNeueEinst(liste, status), { grundPfad: pfadNorm(grund) });
    const los = el("button", "chip haupt", "Übernehmen");
    const ab = el("button", "chip", "Abbrechen");
    los.disabled = !status.includes("ok");
    ab.onclick = () => { lauf++; normal(); };
    los.onclick = async () => {
      los.disabled = ab.disabled = true;      // kein Doppelklick
      const erg = await pfadeUebernehmen(neu);
      stand.textContent = pfadWechselText(erg);
      if (erg === "ok") { lauf++; sheetEinstellungen(); return; }  // Pfade neu anzeigen
      if (erg !== "neu-laden") { los.disabled = ab.disabled = false; }
    };
    const z = el("div", "chips");
    z.append(los, ab);
    koerper.append(z);
  };
  normal();
  return abschnitt("Grundpfad", koerper, stand, erklaerung("Grundpfad",
    "Einmal den gemeinsamen Ordner wählen (z. B. /Apps/Cockpit/Testdaten/UGC). " +
    "Die App schlägt daraus alle sechs Ordner vor, prüft sie und übernimmt nur, " +
    "was es gibt. Danach lässt sich jeder Ordner unten einzeln ändern. " +
    "Gilt nur für dieses Gerät."));
}

// Ordner erreichbar? Bei der Vorlage reicht das nicht - ohne .xlsm darin
// scheitert "Excel erzeugen" trotz gruenem Ordner (Lehre aus pruefeCockpit).
async function pruefeExcelOrdner(unter) {
  const r = await OD.graphRoh(excelNachbar(unter) + ":/children?$select=name");
  if (!r) return "✗ Kein Zugriff aufs Konto — ab- und neu anmelden.";
  if (!r.ok) return graphFehlerText(r.status,
    "✗ Ordner nicht gefunden — hier wird NICHTS abgelegt.");
  const namen = (((await r.json()).value) || []).map((x) => String(x.name));
  if (unter === "Vorlage") {
    const v = namen.filter((x) => /\.xls[xm]$/i.test(x));
    return v.length
      ? "✓ Ordner erreichbar · Vorlage da (" + v[0] + ")"
      : "✓ Ordner erreichbar · ⚠ keine .xlsm darin — "
        + "„Excel erzeugen“ scheitert";
  }
  return "✓ Ordner erreichbar · " + namen.length + " Datei(en) darin";
}

// "Brand-Uebersicht Update Template.xlsm" + "2026-09-06"
//   -> "Brand-Uebersicht Update 2026-09-06.xlsm"
//
// Stamm und Endung getrennt behandeln: entfernt man "Template" mitten im
// Namen, bleibt sonst ein Leerzeichen stehen und der Name bekommt zwei
// davon - "Update  2026-09-06.xlsm". Gefunden am 06.09., weil dieselbe
// Excel danach doppelt im Export-Ordner lag, einmal vom PC und einmal von
// der App. Gleiche Regel wie frische_kopie() in excel_generator.py; laufen
// die beiden auseinander, entstehen wieder zwei Dateien.
function xlsxExportName(vorlageName, datum) {
  const punkt = vorlageName.lastIndexOf(".");
  const stamm = (punkt < 0 ? vorlageName : vorlageName.slice(0, punkt))
    .replace(/ ?Template ?/i, " ").replace(/\s+/g, " ").trim();
  return stamm + " " + datum + (punkt < 0 ? "" : vorlageName.slice(punkt));
}

// Erzeugt die Excel aus der Vorlage und legt sie in den Export-Ordner.
// Liefert einen Text fuer die Anzeige - jeder Fehler wird benannt, nichts
// wird still geschluckt (die Lehre aus v70/v71/v75).
async function excelErzeugen() {
  if (!datenstand || !datenstand.marken || !datenstand.marken.length)
    return "Kein Datenstand geladen.";
  if (typeof JSZip === "undefined") return "jszip.min.js fehlt.";
  const ordner = await OD.graphRoh(excelNachbar("Vorlage") + ":/children");
  if (!ordner) return "Nicht angemeldet.";
  if (!ordner.ok)
    return "Vorlage-Ordner nicht gefunden (HTTP " + ordner.status + "): " +
      excelNachbar("Vorlage").split("root:")[1];
  const liste = (await ordner.json()).value || [];
  const vorlage = liste.filter((f) => /\.xls[xm]$/i.test(f.name) &&
    !f.name.startsWith("~$")).sort((a, b) => a.name.localeCompare(b.name))[0];
  if (!vorlage) return "Keine Excel im Vorlage-Ordner.";

  const datei = await OD.graphRoh(
    excelNachbar("Vorlage") + "/" + vorlage.name + ":/content");
  if (!datei || !datei.ok) return "Vorlage nicht lesbar.";

  const marken = datenstand.marken;
  let inhalt;
  try {
    inhalt = await xlsxBefuellen(await datei.arrayBuffer(), [
      { name: "Brand Rating", kopfzeile: 3,
        // Filter wie in renderBrandrating(): von Hand angelegte Kunden
        // (v188) haben kein Brandrating und gehoeren nicht in dieses Blatt.
        zeilen: (namen) => xlsxSortiertRating(marken.filter((m) => m.brandrating)).map(
          (m) => xlsxRatingZeile(m, namen.map(ratingSpalte))) },
      { name: "Pitchliste", kopfzeile: 3,
        zeilen: (namen) => xlsxSortiertPitch(marken).map(
          (m) => xlsxPitchZeile(m, namen.map((k) => [pitchSpalte(k), k]))) },
      // Zahlen kommen fertig gerechnet aus dem Snapshot - die App rechnet
      // sie fuers Dashboard ohnehin. Ohne Snapshot bleibt das Blatt wie
      // es ist, statt Nullen hineinzuschreiben.
      ...(snap && snap.zeitraeume
        ? [{ name: "Kennzahlen", kennzahlen: snap.zeitraeume }] : []),
    ]);
  } catch (fehler) {
    return "Vorlage passt nicht: " + fehler.message;
  }

  // Gleicher Tag = gleicher Name = wird ersetzt. Sonst sammeln sich bei
  // jedem Probelauf Dateien an. Gleiche Regel wie im PC-Generator.
  const name = xlsxExportName(vorlage.name, lokalIso().slice(0, 10));
  const hoch = await OD.graphRoh(
    excelNachbar("Export") + "/" + name +
      ":/content?@microsoft.graph.conflictBehavior=replace",
    { method: "PUT", body: inhalt,
      headers: { "Content-Type": XLSM_TYP } });
  if (!hoch) return "Nicht angemeldet.";
  if (!hoch.ok)
    return hoch.status === 404
      ? "Export-Ordner fehlt: " + excelNachbar("Export").split("root:")[1] +
        " (Graph legt Ordner nicht selbst an)"
      : "Hochladen fehlgeschlagen (HTTP " + hoch.status + ").";
  return "✓ " + excelNachbar("Export").split("root:")[1] + "/" + name +
    " — " + marken.filter((m) => m.brandrating).length + " Marken, " +   // wie im Blatt (Großtest)
    xlsxSortiertPitch(marken).length + " auf der Pitchliste";
}

// ------------------------------------- Pitch-Historie ins Book (Phase 6)
// Punkt 4 des Brand-Books ist eine Tabelle "Datum | Aktion" mit drei
// Leerzeilen. Jedes erledigte Ereignis (Pitch, Neuer Pitch, Follow up 1-3)
// wandert sofort dorthin - Andrea soll das Book nicht doppelt pflegen.
// ponytail: XML per RegExp statt DOMParser - die document.xml ist ein
// String, den wir nur an einer Stelle anfassen. Grenze: eine TABELLE IN
// EINER TABELLE wuerde das nicht-gierige <w:tbl>…</w:tbl> falsch schneiden.
// Kommt das je vor, auf DOMParser umstellen.

// Sichtbarer Text eines XML-Stuecks (alle <w:t>-Inhalte).
// Entitaeten MUESSEN zurueckuebersetzt werden: in der Datei steht
// "Pitch &amp; Co", sichtbar ist "Pitch & Co". Ohne das fand die
// Rueckgaengig-Suche einen Eintrag mit kaufmaennischem Und nie wieder
// (gefunden 02.09. beim Test gegen ein echtes Brand-Book - der Selbsttest
// mit nachgebauter XML hatte es nicht gezeigt, weil dort kein & vorkam).
// "&amp;" zuletzt aufloesen, sonst wuerde aus "&amp;lt;" ein "<".
//
// trenner (v121): normalerweise " ", weil wordText ueber ganze ZEILEN
// laeuft und die Zellen darin getrennt gehoeren ("06.09.2026 Follow Up 2").
// Innerhalb EINES Absatzes ist derselbe Trenner falsch: Word zerlegt einen
// Wert gern in mehrere Runs (Rechtschreibpruefung, rsid-Wechsel, ein
// kaufmaennisches Und), und aus "info@beispiel.de" wird dann
// "info @ beispiel.de". Gemessen am echten Bestand: 17 von 541 Wertzellen.
// Deshalb wordText(absatz, "") fuer Werte - das ist genau das, was
// python-docx (und damit ugc_core) liefert.
// fromCodePoint statt fromCharCode (Backlog 32, Fall 5): ein Emoji ab
// U+10000 als Entitaet kam sonst als falsches Zeichen an. Ungueltige
// Nummern bleiben stehen, wie sie sind - fromCodePoint wuerde dort werfen.
// Am 30.09. im Bestand: 11 Books mit Emoji, alle roh, keins als Entitaet.
function wordText(s, trenner) {
  const zeichen = (m, n) => (n > 0 && n <= 0x10FFFF && (n < 0xD800 || n > 0xDFFF)
    ? String.fromCodePoint(n) : m);
  return (String(s).match(/<w:t[^>]*>[^<]*<\/w:t>/g) || [])
    .map((t) => t.replace(/<[^>]+>/g, ""))
    .join(trenner === undefined ? " " : trenner)
    .replace(/&#(\d+);/g, (m, n) => zeichen(m, Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (m, n) => zeichen(m, parseInt(n, 16)))
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

// Zelle mit neuem Text, Formatierung der Vorlage behalten: Zellen-
// Eigenschaften (tcPr), Absatz-Eigenschaften (pPr) und die Zeichen-
// Formatierung (rPr) des ersten echten Runs werden uebernommen.
//
// null = NICHT schreiben (Backlog 32, Fall 3). Die Zelle wird komplett neu
// gebaut; Bild, Textmarke, Kommentar, Feld, Inhaltssteuerelement oder eine
// Tabelle darin waeren danach still weg. Dann lieber "Handarbeit". Am
// 30.09. im Bestand (71 Books): 0 solche Zellen.
// Ein HYPERLINK sperrt bewusst nicht: 13 Wertzellen in 12 Books (E-Mail,
// Website, Social Media) haben einen. Aendert Andrea die Adresse, MUSS der
// alte Link weg - er zeigte sonst weiter auf die alte. Mitgenommen wird
// nur seine Formatvorlage nicht: sonst sieht der neue Text blau und
// unterstrichen aus, ohne klickbar zu sein (6 der 13 Zellen).
// Ausnahme Textmarke "_GoBack": die setzt Word beim Speichern selbst an die
// zuletzt bearbeitete Stelle. Sie zu verlieren ist harmlos; sie zu sperren
// machte jede Zelle, die Andrea zuletzt im Word angefasst hat, zur Handarbeit.
// `kopf`: der Teil der Zelle, der tatsaechlich neu gebaut wird - daraus
// kommen Pruefung UND Formatierung. Nur zelleErsteZeileSetzen() schraenkt
// ihn ein: dort bleiben die Folgeabsaetze Zeichen fuer Zeichen stehen,
// duerfen nicht sperren und ihre Absatzformatierung nicht an Zeile 1
// vererben (Codex 30.09., zwei Runden; am Bestand 4/4 Zellen gleich).
function zelleSetzen(tc, text, kopf = tc) {
  if (/<w:(drawing|pict|object|commentRangeStart|commentReference|fldChar|fldSimple|sdt|tbl)[\s>\/]/
      .test(kopf) ||
      /<w:bookmarkStart\b(?![^>]*w:name="_GoBack")/.test(kopf)) return null;
  const tcPr = (tc.match(/<w:tcPr>[\s\S]*?<\/w:tcPr>/) || [""])[0];
  const pPr = (kopf.match(/<w:pPr>[\s\S]*?<\/w:pPr>/) || [""])[0];
  // rPr erst NACH dem pPr suchen - im pPr steckt das rPr der Absatzmarke,
  // nicht das des Textes.
  const rest = pPr ? kopf.slice(kopf.indexOf(pPr) + pPr.length) : kopf;
  const rPr = (rest.match(/<w:rPr>[\s\S]*?<\/w:rPr>/) || [""])[0]
    .replace(/<w:rStyle w:val="Hyperlink"\/>/, "");
  return "<w:tc>" + tcPr + "<w:p>" + pPr + "<w:r>" + rPr +
    '<w:t xml:space="preserve">' + xmlText(text) + "</w:t></w:r></w:p></w:tc>";
}

// Wie zelleSetzen, aber WEITERE Absaetze der Zelle bleiben stehen.
//
// Warum das noetig ist: ugc_core.extract_kerninfos liest je Zelle nur die
// ERSTE Zeile (Briefing Abschnitt 7). Die App kennt Zeile 2 also gar nicht
// - ein zelleSetzen() wuerde sie beim Nachziehen still wegwerfen. Bei
// "Social Media" stehen bei Andrea durchaus zwei Links untereinander.
//
// <w:br/> INNERHALB des ersten Absatzes laesst sich so nicht retten: dort
// sind beide Zeilen ein Absatz, und die Formatierung eines einzelnen
// Umbruchs nachzubauen waere mehr Code als der ganze Fix. In dem Fall wird
// NICHT geschrieben (null) - der Aufrufer meldet es als Handarbeit.
// Lieber eine Meldung als eine verlorene Zeile in Andreas Word.
// Was in Zeile 1 der Zelle steht - und zwar so, wie ugc_core es liest:
// Runs ohne Trenner, nur der erste Absatz, getrimmt. Das ist die einzige
// richtige Vergleichsgrundlage fuer "steht schon so da".
//
// Zwei Fallen stecken hier drin, beide am echten Bestand gemessen:
//   * wordText(zelle) haengt ALLE Absaetze aneinander - bei einer Zelle mit
//     zwei E-Mail-Adressen kaeme "info@x.de together@x.de" heraus, was nie
//     einem App-Wert gleicht.
//   * wordText(..., " ") setzt zwischen Runs ein Leerzeichen - aus
//     "info@beispiel.de" wird "info @ beispiel.de".
// Zusammen betrafen die beiden 16 von 60 Books: die App haette dort bei
// JEDEM Speichern hochgeladen, ohne etwas zu aendern.
// Auch der leere Absatz in Kurzform <w:p/> zaehlt als Absatz (Codex 30.09.):
// sonst galt der ZWEITE Absatz als erster und wurde ueberschrieben.
function ersteZeileText(tc) {
  const erster = (String(tc).match(/<w:p\b[^>]*\/>|<w:p\b[^>]*>[\s\S]*?<\/w:p>/) || [tc])[0];
  return wordText(erster, "").trim();
}

function zelleErsteZeileSetzen(tc, text) {
  const absaetze = tc.match(/<w:p\b[^>]*\/>|<w:p\b[^>]*>[\s\S]*?<\/w:p>/g) || [];
  // <w:cr/> ist der zweite Umbruch, den Word kennt (Backlog 32, Fall 1).
  // Er verhaelt sich hier genau wie <w:br/>: beide Zeilen stehen in EINEM
  // Absatz. Ohne ihn mitzupruefen haette zelleSetzen() alles hinter dem
  // Umbruch weggeworfen - im echten Bestand am 17.09. 0 Treffer, aber das
  // gilt nur, bis Andrea die Zelle einmal mit Strg+Enter umbricht.
  if (/<w:(br|cr)[ />]/.test(absaetze[0] || tc)) return null;
  // Die Folgeabsaetze werden unten unveraendert wieder angehaengt. Das ist nur
  // dann verlustfrei, wenn hinter Absatz 1 WIRKLICH nur diese Absaetze stehen
  // - ein Textfeld (Absatz im Absatz) oder eine Tabelle zwischen zwei
  // Absaetzen fiele sonst still heraus. Am 30.09.: 4 Zellen mit mehreren
  // Absaetzen, alle sauber. Gebaut und geprueft wird dann nur der Kopf.
  let kopf = tc;
  if (absaetze.length >= 2) {
    const ab = tc.indexOf(absaetze[1], tc.indexOf(absaetze[0]) + absaetze[0].length);
    if (tc.slice(ab, -"</w:tc>".length) !== absaetze.slice(1).join("")) return null;
    kopf = tc.slice(0, ab);
  }
  const eins = zelleSetzen(tc, text, kopf);
  if (!eins) return null;                         // Backlog 32, Fall 3
  return absaetze.length < 2 ? eins
    : eins.slice(0, -"</w:tc>".length) + absaetze.slice(1).join("") + "</w:tc>";
}

// Neue Zeile aus einer Vorlagen-Zeile bauen (Spalte 1 Datum, 2 Aktion,
// weitere Spalten unveraendert - Andreas Template hat genau zwei).
// null bei einem Inhaltssteuerelement UM eine Zelle (Codex 30.09.): die
// Zeile wird aus trPr + Zellen neu gebaut, das <w:sdt> fiele weg. Ebenso
// bei verbundenen Zellen (gridSpan/vMerge): dann ist "Zelle 2" nicht mehr
// die Spalte "Aktion". Gleiche Wache in antwortZeileBauen.
// Am 30.09. im Bestand: je 0.
function zeileBauen(vorlage, datum, aktion) {
  if (/<w:(sdt|gridSpan|vMerge)[\s>\/]/.test(vorlage)) return null;
  const trPr = (vorlage.match(/<w:trPr>[\s\S]*?<\/w:trPr>/) || [""])[0];
  const zellen = vorlage.match(/<w:tc>[\s\S]*?<\/w:tc>/g) || [];
  if (zellen.length < 2) return null;
  const a = zelleSetzen(zellen[0], datum), b = zelleSetzen(zellen[1], aktion);
  if (a === null || b === null) return null;      // Backlog 32, Fall 3
  return "<w:tr>" + trPr + a + b + zellen.slice(2).join("") + "</w:tr>";
}

// Ereignis in die Historien-Tabelle eintragen (entfernen=true: wieder
// leeren, fuer den Rueckgaengig-Knopf). Gibt die neue XML zurueck oder
// null, wenn die Tabelle nicht gefunden wurde - dann bleibt das Book
// unangetastet, statt es kaputtzuschreiben.
// Freie Leerzeile zuerst fuellen; ist die Tabelle voll, wird eine Zeile
// ANGEHAENGT (Andreas Vorgabe: Zeilen automatisch nachwachsen lassen).
function historieXml(xml, datum, aktion, entfernen) {
  const tabellen = xml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g) || [];
  // Die richtige Tabelle erkennt man an ihrer Kopfzeile, nicht an der
  // Position - die Kerninfos-Tabelle beginnt mit "Name".
  const tbl = tabellen.find((t) => {
    const kopf = wordText((t.match(/<w:tr[\s>][\s\S]*?<\/w:tr>/) || [""])[0])
      .toLowerCase();
    return kopf.includes("datum") && kopf.includes("aktion");
  });
  // Tabelle IN der Tabelle (Backlog 32, Fall 2): die nicht-gierigen Muster
  // endeten am inneren </w:tbl> bzw. </w:tc> - zerschnittenes XML. Dann gar
  // nicht schreiben. Gleiche Wache in antwortXml und kerninfosXml.
  // Am 30.09. im Bestand (71 Books): 0.
  if (!tbl || /<w:tbl[\s>]/.test(tbl.slice(1))) return null;
  const zeilen = tbl.match(/<w:tr[\s>][\s\S]*?<\/w:tr>/g) || [];
  if (zeilen.length < 2) return null;
  let tblNeu;
  if (entfernen) {
    // Letzten passenden Eintrag leeren (die Zeile bleibt als Leerzeile
    // stehen - harmlos, und Word muss keine Zeile verlieren).
    //
    // ACHTUNG, hier wird EXAKT verglichen - anders als beim Anhaengen,
    // das seit v88 ueber historieSchluessel() normalisiert. Das ist
    // Absicht und kein vergessener Fall:
    // Andrea traegt Aktionen von Hand ein und schreibt "Follow Up",
    // die App schreibt "Follow up". Wuerde hier normalisiert verglichen,
    // loeschte ein Rueckgaengig in der App IHRE handgeschriebene Zeile
    // mit - die App darf aber nur zuruecknehmen, was sie selbst
    // geschrieben hat. Findet sie ihre Zeile nicht, sagt sie das
    // (bookHistorieMelden) statt auf gut Glueck etwas zu leeren.
    // Wer das hier "zur Konsistenz" normalisiert, baut genau den
    // Datenverlust ein, den v88 verhindern sollte.
    const i = zeilen.map(wordText).reduce((tr, t, j) =>
      (j > 0 && t.includes(datum) && t.includes(aktion) ? j : tr), -1);
    if (i < 0) return null;
    const leer = zeileBauen(zeilen[i], "", "");
    if (!leer) return null;
    tblNeu = tbl.replace(zeilen[i], () => leer);
  } else {
    // Steht der Eintrag schon da? Dann NICHT noch einmal anhaengen (v88).
    // Andrea traegt Aktionen auch von Hand ins Book ein; erledigt man
    // dieselbe Aktion danach in der App, stand sie zweimal drin - und
    // beide Seiten zaehlten sie doppelt (Befund 06.09.: "Coffeecycle
    // Hamburg", "Nuts and Golden"). Verglichen wird normalisiert, sonst
    // rutscht "Follow Up 2" neben "Follow up 2".
    // Beide Seiten als EIN Schluessel bilden: wordText(z) liefert die Zelle
    // "06.09.2026 Follow Up 2" am Stueck, deshalb hier auch Datum und
    // Aktion zusammen - sonst stuende links ein Trenner und rechts keiner.
    const suche = historieSchluessel(datum + " " + aktion);
    const schon = zeilen.some((z, j) =>
      j > 0 && historieSchluessel(wordText(z)) === suche);
    if (schon) return "dublette";
    const leer = zeilen.findIndex((z, j) => j > 0 && !wordText(z).trim());
    // Vorlage ist die Zeile, die ERSETZT wird - nur so sehen die Wachen in
    // zeileBauen, was verloren ginge (Codex 30.09.: eine Leerzeile ohne Text,
    // aber mit Bild galt als leer, geprueft wurde die letzte Zeile). Am
    // 30.09. hatten Leerzeile und letzte Zeile in 108 von 108 Tabellen
    // dasselbe Format - sichtbar aendert sich nichts.
    const neu = zeileBauen(zeilen[leer > 0 ? leer : zeilen.length - 1], datum, aktion);
    if (!neu) return null;
    tblNeu = leer > 0
      ? tbl.replace(zeilen[leer], () => neu)
      : tbl.slice(0, -"</w:tbl>".length) + neu + "</w:tbl>";
  }
  // Funktions-Ersatz: sonst wuerde ein "$&" im Word-Text (oder in einem
  // Aktionsnamen) als Rueckverweis-Muster interpretiert.
  return xml.replace(tbl, () => tblNeu);
}

// ------------------------- Antwort ins Book (Baustein 2, Release 3, v132)
// Traegt eine Brandantwort in die Antwort-Tabelle ein. v234: nur in die
// NEUE Tabelle (Datum | Gespraech | Interesse | Absage | Bemerkung); eine
// alte (Datum | Positiv | Negativ | Bemerkung) bleibt unangetastet
// ("alte-tabelle", Warteliste). Der Absatz unten stammt aus v132 (vier
// Spalten), das Prinzip "alle Zellen setzen" gilt fuer die fuenf genauso.
//
// Warum eine eigene Funktion statt historieXml mit einem Schalter:
// zeileBauen() setzt genau ZWEI Zellen und kopiert alles ab Zelle 3
// unveraendert aus der Vorlagenzeile mit. An einer vierspaltigen Tabelle
// waeren das Negativ und Bemerkung der VORLAGE - Andreas Text in einer
// fremden Zeile. Am Bestand gemessen (17.09., 64 Books): heute ist die
// letzte Zeile in 64 von 64 leer, wir kaemen damit durch. Nach der ersten
// App-Schreibung nicht mehr. Deshalb werden hier alle vier Zellen gesetzt.
//
// KEIN entfernen-Zweig, anders als historieXml. Zwei Gruende:
//   1. rueckgaengig() vergleicht ev[last].aktion gegen la.aktion; ein
//      Antwort-Ereignis hat aktion:"" - der Weg wird nie betreten
//      (Codex-Fund, nachgemessen 16.09.).
//   2. Andrea schreibt den ausfuehrlichen Text ueber "Brandbook oeffnen"
//      NACHTRAEGLICH in die Bemerkungsspalte. Ein Leeren der Zeile naehme
//      ihn mit - genau der Datenverlust, den v88 verhindern sollte.
// Wird "Antwort zuruecknehmen" gewuenscht, ist das ein eigener Auftrag mit
// eigener Frage: was passiert mit ihrem Text?

// Gegenstueck zu ugc_core._ist_antwort_tabelle - Kopfzelle 0 "Datum",
// Kopfzelle 1 "Positiv". ZELLENWEISE, nicht ueber den Zeilentext: die
// Historien-Tabelle beginnt ebenfalls mit "Datum", und ein Book, in dem
// irgendwo "positiv" im Kopf steht, wuerde sonst dort landen.
// Aendert sich die Regel, muss sie in ugc_core.py mitwandern - JS kann
// Python nicht importieren, das sind zwei Implementierungen derselben Regel.
// v234: zwei Formen (Bauplan Antwortarten 3). Alt "Datum | Positiv |
// Negativ | Bemerkung", neu "Datum | Gespräch | Interesse | Absage |
// Bemerkung" (Kopfzelle 1 enthaelt "gespr"). Hat ein Book BEIDE, gilt nur die
// neue (Codex R1 Fund 10). Rueckgabe {tbl, form: "alt" | "neu"} oder null.
function antwortTabelle(xml) {
  const alle = String(xml).match(/<w:tbl>[\s\S]*?<\/w:tbl>/g) || [];
  const kopfHat = (t, wort) => {
    const kopf = wordZellen(wordZeilen(t)[0] || "");
    return kopf.length >= 2 &&
      wordText(kopf[0]).toLowerCase().includes("datum") &&
      wordText(kopf[1]).toLowerCase().includes(wort);
  };
  const neu = alle.find((t) => kopfHat(t, "gespr"));
  if (neu) return { tbl: neu, form: "neu" };
  const alt = alle.find((t) => kopfHat(t, "positiv"));
  return alt ? { tbl: alt, form: "alt" } : null;
}

// Zeilenumbrueche raus, Raender weg. NICHT kosmetisch:
// Ein rohes Umbruchzeichen in <w:t> ist in OOXML KEIN Zeilenumbruch.
// Gemessen 17.09. an einer Book-Kopie: ugc_core liest es als Umbruch
// zurueck, Word zeigt EINE Zeile. App und PC-Import waeren sich einig,
// Andreas Bildschirm saehe etwas anderes - eine stille Abweichung wie die,
// die vom 06.09. bis v121 unentdeckt lief.
// Ein echter Umbruch braucht <w:br/>; das lohnt erst, wenn Andrea ihn
// verlangt - fuer den kurzen Satz in der App ist eine Zeile die Vorgabe
// (Workflow Brandantwort: "der kurze Satz in der App, der lange Text im
// Brandbook"). Bis dahin ist zusammenziehen ehrlicher als so tun als ob.
// ponytail: Umbruch wird zu Leerzeichen; <w:br/> nachruesten, falls Andrea
// mehrzeilige App-Bemerkungen will.
function antwortZelltext(s) {
  return String(s == null ? "" : s).replace(/\s*[\r\n]+\s*/g, " ").trim();
}

// Neue Antwort-Zeile aus einer Vorlagen-Zeile: alle Zellen aus `werte`
// werden gesetzt (alte Tabelle 4, neue 5 - die Mindestzahl je Form), weitere
// Spalten (gibt es in keinem Book, aber kostenlos) bleiben stehen.
// `null` in werte[i] heisst: DIESE Zelle nicht anfassen, die der Vorlage
// bleibt wie sie ist. Gebraucht beim Korrigieren, wo Andreas nachgetragener
// Bemerkungstext stehen bleiben muss (siehe antwortXml).
function antwortZeileBauen(vorlage, werte) {
  if (/<w:(sdt|gridSpan|vMerge)[\s>\/]/.test(vorlage)) return null; // wie zeileBauen
  const trPr = (vorlage.match(/<w:trPr>[\s\S]*?<\/w:trPr>/) || [""])[0];
  const zellen = wordZellen(vorlage);
  const k = Math.max(4, werte.length);
  if (zellen.length < k) return null;
  const neu = zellen.slice(0, k).map((z, i) => werte[i] === null
    ? z : zelleSetzen(z, antwortZelltext(werte[i])));
  if (neu.includes(null)) return null;            // Backlog 32, Fall 3
  return "<w:tr>" + trPr + neu.join("") + zellen.slice(k).join("") + "</w:tr>";
}

// Gibt die neue XML zurueck, "dublette" (steht schon da), "alte-tabelle"
// (v234, N3: das Book hat nur die alte Positiv/Negativ-Tabelle - es bleibt
// unangetastet, die Antwort wartet) oder null (Tabelle/Zeile nicht gefunden)
// - dann bleibt das Book unangetastet, statt es kaputtzuschreiben.
// `zellen` = {g, i, a} fertig aus antwortZellen() (Codex R1 Fund 6).
function antwortXml(xml, datum, zellen, bemerkung) {
  const t = antwortTabelle(xml);
  if (!t) return null;
  if (t.form === "alt") return "alte-tabelle";
  const tbl = t.tbl;
  if (/<w:tbl[\s>]/.test(tbl.slice(1))) return null;  // Backlog 32, Fall 2
  const zeilen = wordZeilen(tbl);
  if (zeilen.length < 2) return null;
  const z = zellen || {};
  const soll = belegungText({ g: !!z.g, i: !!z.i, a: !!z.a });
  const nurDatum = historieSchluessel(datum);
  // Steht die Antwort schon da? Verglichen werden Datum und die BELEGUNG der
  // drei Spalten (Codex R1 Fund 7) - die Bemerkung bleibt bewusst draussen
  // (Tobias, 17.09.): Andrea ergaenzt den langen Text nachtraeglich im Word.
  // Das DATUM ist der Anker (Fund 9): Identitaet = Marke + Datum. Stehen zwei
  // Zeilen am selben Datum (Bestand 17.09.: 0), gilt die ERSTE - "Daten
  // pruefen" meldet den Doppeltag (bestandBefunde, antwort-doppelt).
  let treffer = -1;
  for (let j = 1; j < zeilen.length; j++) {
    const c = wordZellen(zeilen[j]);
    if (c.length < 2) continue;
    if (historieSchluessel(wordText(c[0])) !== nurDatum) continue;
    // Nur "x"/"X" ist ein Kreuz - wie der Leser (bookLesen), sonst waere
    // "ja" im Book hier belegt und dort leer (Opus-Pruefung 25.11., F2).
    const kreuz = (z) => wordText(z || "").trim().toUpperCase() === "X";
    const ist = belegungText({ g: kreuz(c[1]), i: kreuz(c[2]), a: kreuz(c[3]) });
    if (ist === soll) {
      // Nachtrag der Bemerkung ist keine Dublette (Codex-Befund 17.09.)
      const bemImBook = wordText(c[4] || "").trim();
      if (bemImBook || !String(bemerkung == null ? "" : bemerkung).trim()) {
        return "dublette";
      }
    }
    treffer = j;
    break;
  }
  const werte = [datum, z.g || "", z.i || "", z.a || "", bemerkung];
  let tblNeu;
  if (treffer > 0) {
    // Korrektur derselben Zeile. Bemerkung nur, wenn die Zelle im Book leer
    // ist - Book-Text gewinnt (v88/v121, unveraendert).
    const alt = wordZellen(zeilen[treffer]);
    if (wordText(alt[4] || "").trim()) werte[4] = null;
    const neu = antwortZeileBauen(zeilen[treffer], werte);
    if (!neu) return null;
    tblNeu = tbl.replace(zeilen[treffer], () => neu);
  } else {
    const leer = zeilen.findIndex((zz, j) => j > 0 && !wordText(zz).trim());
    // Vorlage = die ersetzte Zeile, wie in historieXml (Codex 30.09.).
    const neu = antwortZeileBauen(zeilen[leer > 0 ? leer : zeilen.length - 1], werte);
    if (!neu) return null;
    tblNeu = leer > 0
      ? tbl.replace(zeilen[leer], () => neu)
      : tbl.slice(0, -"</w:tbl>".length) + neu + "</w:tbl>";
  }
  // Funktions-Ersatz wie bei historieXml: ein "$&" in Andreas Bemerkung
  // waere sonst ein Rueckverweis-Muster.
  return xml.replace(tbl, () => tblNeu);
}

// ------------------------------------- Kerninfos ins Book (Fix B, v121)
// Aendert Andrea in der App ein Feld, das AUCH in der Kerninfos-Tabelle des
// Brand-Books steht, wird es dort nachgezogen. Bis v120 passierte das nie:
// beim Rating-Wechsel wanderte nur die DATEI in den neuen Ordner
// (bookVerschieben), ihr Inhalt blieb auf dem Stand vom Erstellungstag.
// App sagt A, Word sagt B, der Ordner heisst "A Brands". "Daten pruefen"
// (v105) FINDET das seit dem 06.09., abstellen konnte es niemand.
//
// Dieselbe Mechanik wie historieXml, nur die andere Tabelle - und mit drei
// Regeln, die es dort nicht braucht:
//
//   1. LEER ueberschreibt NIE. Der App-Stand kommt aus dem letzten
//      PC-Import und kann ein Feld schlicht noch nicht kennen; leer heisst
//      "weiss ich nicht", nicht "loesch das". Ein Ansprechpartner, der nur
//      im Word steht, waere sonst nach dem ersten Rating-Wechsel weg.
//   2. GLEICHER Wert = kein Schreibvorgang. Ohne das laedt jedes Speichern
//      das Book hoch, ohne etwas zu aendern - ein Risiko ohne Nutzen.
//   3. Fremde Zeilen bleiben stehen. Eine Marke hat "Whatsapp" in der
//      Tabelle; was nicht in `werte` steht, wird nicht angefasst.
//
// Gefunden wird die Tabelle wie in ugc_core.extract_kerninfos und
// template_platzhalter.py: ueber die erste Zelle, nicht ueber die Position.
// Verglichen wird ueber historieSchluessel() - "Rating (A-D):",
// "rating (A-D)" und das mit Halbgeviertstrich getippte "Rating (A–D)"
// sind derselbe Schluessel.
//
// Rueckgabe: { xml, geaendert: [Label], handarbeit: [Label] } - oder null,
// wenn die Tabelle fehlt. null heisst "Andrea muss ran", NICHT "schreib
// trotzdem irgendwas".
function wordZeilen(x) {
  return String(x).match(/<w:tr[\s>][\s\S]*?<\/w:tr>/g) || [];
}

function wordZellen(x) {
  return String(x).match(/<w:tc>[\s\S]*?<\/w:tc>/g) || [];
}

// Die Kerninfos-Tabelle eines Dokuments, oder null.
//
// Eigene Funktion, damit die Bestandsprobe (tests/probe_echte_books.js)
// GENAU DIESE Erkennung benutzt statt einer nachgebauten. Eine Probe, die
// nach einer anderen Regel sucht als die App, prueft irgendwann etwas
// anderes als das, was ausgeliefert wird.
function kerninfosTabelle(xml) {
  return (String(xml).match(/<w:tbl>[\s\S]*?<\/w:tbl>/g) || []).find((t) => {
    const erste = wordZellen(wordZeilen(t)[0] || "");
    return erste.length >= 2 &&
      historieSchluessel(wordText(erste[0])) === "name";
  }) || null;
}

function kerninfosXml(xml, werte) {
  const tbl = kerninfosTabelle(xml);
  if (!tbl || /<w:tbl[\s>]/.test(tbl.slice(1))) return null;  // Backlog 32, Fall 2
  // Nur nicht-leere Werte, auf den Vergleichsschluessel gezogen (Regel 1).
  const gesucht = new Map();
  for (const [label, wert] of Object.entries(werte)) {
    const w = String(wert == null ? "" : wert).trim();
    if (w) gesucht.set(historieSchluessel(label), [label, w]);
  }
  let tblNeu = tbl;
  const geaendert = [], handarbeit = [];
  for (const z of wordZeilen(tbl)) {
    const zellen = wordZellen(z);
    if (zellen.length < 2) continue;
    const treffer = gesucht.get(historieSchluessel(wordText(zellen[0])));
    if (!treffer) continue;                       // fremde Zeile (Regel 3)
    const [label, wert] = treffer;
    if (ersteZeileText(zellen[1]) === wert) continue;         // Regel 2
    const zelleNeu = zelleErsteZeileSetzen(zellen[1], wert);
    if (!zelleNeu) { handarbeit.push(label); continue; }
    // Die Wertzelle ueber ihre POSITION ersetzen, nicht per Suche (Backlog
    // 32, Fall 4): sieht die Labelzelle XML-gleich aus, traf ein
    // z.replace(zellen[1]) die Labelzelle. Am 30.09. im Bestand: 0.
    // Funktions-Ersatz beim Tabellen-Ersatz: ein "$&" im Wert (kommt in
    // Instagram-Links vor) wuerde sonst als Rueckverweis gelesen und den
    // gefundenen Text einsetzen statt den Wert.
    const pos = z.indexOf(zellen[1], z.indexOf(zellen[0]) + zellen[0].length);
    const zNeu = z.slice(0, pos) + zelleNeu + z.slice(pos + zellen[1].length);
    tblNeu = tblNeu.replace(z, () => zNeu);
    geaendert.push(label);
  }
  return { xml: geaendert.length ? xml.replace(tbl, () => tblNeu) : xml,
           geaendert, handarbeit };
}

// ------------------------------------------------ Datenlogging (v103)
//
// Am 10.09. haben wir einen Abend damit verbracht, aus Andreas Saetzen zu
// erraten, was die App getan hat ("ne der frisst es nicht"). Die Antwort
// stand die ganze Zeit im Graph-Fehlercode - den hat der alte Code mit
// catch(_) weggeworfen. Das hier stellt das ab.
//
// Drei Stufen, umschaltbar in den Einstellungen:
//   aus        nichts. Standard.
//   einfach    jeder OneDrive-Zugriff: Zeit, Marke, Aktion, Pfad, Methode,
//              HTTP-Status, GRAPH-FEHLERCODE, Versuch, Dauer.
//   erweitert  zusaetzlich SOLL/IST: was wollten wir schreiben, was stand
//              schon da, welche Schutzregel hat gegriffen.
//
// Gedacht als Werkzeug auf Zeit: laufen lassen, bis die Fehler weg sind,
// danach wieder auf "aus".
const LOG_STUFEN = [["", "aus"], ["einfach", "einfach"],
                    ["erweitert", "erweitert"]];

function logStufe() { return einst.logStufe || ""; }

// Geschwisterordner der Datenbank: /UGC/App/Datenbank -> /UGC/App/Logfiles
// Seit v178 waehlbar (Backlog 48, einst.logPfad; leer = wie bisher).
// Bewusst NICHT ueber excelNachbar(): logBasis() wird in Tests und im
// Generator einzeln herausgeschnitten, und drei Zeilen sind billiger als
// eine neue Abhaengigkeit dort. Ergebnis ist dasselbe.
// ponytail: ein Pfadwechsel MITTEN in der Sitzung schreibt den ganzen
// Puffer in die neue Datei (lag dort schon eine Datei von heute, wird sie
// ersetzt). Nur Diagnose-Log; ab dem naechsten Start sauber getrennt.
function logBasis() {
  const roh = String(einst.logPfad || "").trim().replace(/^\/+|\/+$/g, "");
  if (roh) return "/me/drive/root:/" + roh;
  return datenBasis().replace(/\/[^/]+$/, "/Logfiles");
}

// EINE Datei je Tag UND GERAET. Andrea arbeitet mit Handy und PC; teilten
// sie sich eine Datei, muesste jeder Schreibvorgang lesen-aendern-schreiben
// machen - und wir haetten im Diagnosewerkzeug genau das Sync-Problem, das
// wir damit suchen. Getrennte Dateien brauchen keinen Abgleich.
function logGeraet() {
  if (!einst.geraetName) {
    const ua = navigator.userAgent || "";
    const art = /Android|iPhone|iPad/i.test(ua) ? "Handy"
      : /Windows|Macintosh|Linux/i.test(ua) ? "PC" : "Geraet";
    // Zufallsanhaengsel, damit zwei Handys sich nicht dieselbe Datei teilen.
    einst.geraetName = art + "-" + Math.random().toString(36).slice(2, 6);
    localStorage.setItem(EINST_KEY, JSON.stringify(einst));
  }
  return einst.geraetName;
}

function logDatei() {
  return logBasis() + "/" + lokalIso().slice(0, 10) + " " + logGeraet() + ".jsonl";
}

let logPuffer = [];
let logGeladen = false;      // Tagesdatei in dieser Sitzung schon geholt?
let logSchreibt = false;
// Wie viele Zeilen aus dem Puffer schon IN der Datei stehen (v106).
// Bis v105 wurde der Puffer nach dem Sichern geleert - und weil jeder
// Schreibvorgang die Datei mit conflictBehavior=replace ersetzt, loeschte
// die ZWEITE Sicherung einer Sitzung alles, was die erste geschrieben
// hatte. Nachgemessen am 11.09.: von 45 Zeilen ueberlebten 25, die ersten
// 20 waren weg - ausgerechnet im Werkzeug, mit dem wir Fehler suchen.
// ponytail: der Puffer haelt jetzt die ganze Sitzung im Speicher und jede
// Sicherung schreibt die Datei neu. Bei ~300 Byte je Zeile sind das auch
// nach 10.000 Ereignissen erst 3 MB - fuer ein Werkzeug auf Zeit in
// Ordnung. Wird es je zu viel: Dateien je Stunde statt je Tag.
let logGesichert = 0;

// Nur bei "erweitert" mitschreiben. Als Streuung gedacht:
//   logZeile("book-schreiben", { ..., ...logMehr({ soll, ist }) })
function logMehr(daten) {
  return logStufe() === "erweitert" ? daten : {};
}

function logZeile(art, daten) {
  if (!logStufe()) return;
  try {
    logPuffer.push(JSON.stringify({ z: lokalIso(), art, ...daten }));
  } catch (_) {
    // Nie werfen (zirkulaere Daten o.ae.) - aber auch nicht mehr schweigen
    // (Backlog 3). Bis 17.09. stand hier ein blankes `return;`: der Logger
    // war damit blind fuer seine EIGENEN Aussetzer. Wer spaeter im Protokoll
    // nach einem Vorgang sucht, der nie angekommen ist, sucht dann an der
    // falschen Stelle.
    //
    // GENAU EINMAL je Sitzung. Steckt der Fehler in einer Schleife, wuerde
    // jede Wiederholung denselben Eintrag schreiben und den Puffer fluten -
    // das Gegenteil dessen, wofuer das Protokoll da ist.
    //
    // Der Merker haengt an der Funktion statt an einer Modul-Variablen:
    // drei Testdateien schneiden logZeile() heraus und eval-en sie einzeln;
    // eine neue Variable daneben muesste in jeder davon nachgetragen werden.
    if (!logZeile.eigenerFehler) {
      logZeile.eigenerFehler = true;
      try {
        logPuffer.push(JSON.stringify(
          { z: lokalIso(), art: "log-fehler", betraf: String(art) }));
      } catch (_) { /* dann eben nicht - hier ist wirklich Schluss */ }
    }
    return;
  }
  // Nach 40 NEUEN Zeilen sichern, nicht nach 40 im Puffer. Seit v106
  // bleibt der Puffer stehen; ein Vergleich gegen die Gesamtlaenge wuerde
  // ab der ersten Sicherung bei JEDER weiteren Zeile erneut ausloesen.
  if (logPuffer.length - logGesichert >= 40) logSichern();
}

// Graph legt seinen Grund in den Antwortkoerper - "resourceLocked",
// "resourceModified", "activityLimitReached", "itemNotFound". Genau das
// Feld, das uns heute gefehlt hat. clone() weil der Aufrufer den Koerper
// noch braucht.
async function logFehlerCode(antwort) {
  // Bei ausgeschaltetem Logging gar nicht erst in den Koerper schauen -
  // der Aufrufer baut sein Objekt trotzdem, das soll nichts kosten.
  if (!logStufe()) return "";
  if (!antwort) return "keine-antwort";
  if (antwort.ok) return "";
  try {
    const j = JSON.parse(await antwort.clone().text());
    return (j && j.error && j.error.code) || "";
  } catch (_) { return ""; }
}

// Graph legt fehlende Ordner beim PUT NICHT an, ein 404 ist endgueltig
// (dieselbe Falle wie beim Datenbank-Ordner, Vorfall 04.09.). Also einmal
// anlegen und den Schreibvorgang wiederholen.
async function logOrdnerAnlegen() {
  const teile = logBasis().split("/");
  const name = teile.pop();
  const r = await OD.graphRoh(teile.join("/") + ":/children", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, folder: {},
      "@microsoft.graph.conflictBehavior": "replace" }) });
  return !!(r && r.ok);
}

// Die ganze Tagesdatei neu schreiben statt anzuhaengen. Klingt verschwender-
// isch, ist aber der einfachste sichere Weg: die Datei gehoert genau EINEM
// Geraet an EINEM Tag, es gibt also nichts zusammenzufuehren.
// ponytail: bei sehr vielen Zeilen wird der PUT gross - dann auf eine Datei
// je Stunde umstellen. Bei Andreas Klickzahl kein Thema.
async function logSichern() {
  // Nichts Neues seit der letzten Sicherung? Dann auch nicht schreiben.
  // Seit v106 bleibt der Puffer stehen, ein Test auf "leer" traefe nie mehr
  // zu - die App wuerde bei jedem Anlass dieselbe Datei erneut hochladen.
  if (!logStufe() || logSchreibt || logPuffer.length <= logGesichert) return;
  if (typeof OD === "undefined" || !OD.konto()) return;
  logSchreibt = true;
  try {
    const datei = logDatei();
    // Beim ersten Sichern der Sitzung anhaengen statt ersetzen: sonst
    // wuerde ein App-Neustart alles ueberschreiben, was heute schon
    // dasteht - und ausgerechnet der Absturz waere nicht mehr belegt.
    // "Geladen" erst, wenn das Lesen geklappt hat ODER die Datei sicher
    // fehlt (404). Vorher galt ein Funkloch beim ersten Versuch als
    // "geladen", und der naechste Upload ersetzte das Tageslog (Großtest,
    // Codex A1-F6). Bei anderem Fehler: dieses Mal gar nicht schreiben.
    if (!logGeladen) {
      const r = await OD.graphRoh(datei + ":/content");
      if (r && r.ok) {
        const alt = (await r.text()).trim();
        if (alt) {
          const zeilen = alt.split("\n");
          logPuffer = zeilen.concat(logPuffer);
          logGesichert = zeilen.length;   // die stehen schon in der Datei
        }
        logGeladen = true;
      } else if (r && r.status === 404) {
        logGeladen = true;
      } else {
        return;
      }
    }
    const ziel = datei + ":/content?@microsoft.graph.conflictBehavior=replace";
    // Zeilenzahl VOR dem Senden merken: was waehrend des Uploads dazukommt,
    // ist noch nicht in der Datei (Codex A1-F5).
    const gesendet = logPuffer.length;
    const senden = () => OD.graphRoh(ziel, {
      method: "PUT", body: logPuffer.slice(0, gesendet).join("\n") + "\n",
      headers: { "Content-Type": "text/plain" } });
    let put = await senden();
    if (put && put.status === 404 && await logOrdnerAnlegen()) put = await senden();
    // NICHT leeren (v106): die naechste Sicherung ersetzt die Datei und
    // naehme sonst alles frueher Geschriebene mit. Gemerkt wird
    // stattdessen, wie weit die Datei reicht.
    if (put && put.ok) logGesichert = gesendet;
  } catch (_) {
    // Logging darf die App NIE stoeren. Geht es nicht, bleibt der Puffer
    // stehen und der naechste Versuch nimmt ihn mit.
  } finally { logSchreibt = false; }
}

// Beim Verlassen der App sichern. Auf Android ist das oft das Letzte, was
// noch laeuft, bevor der Browser die Seite einfriert.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") logSichern();
});

// ---------------------------------------------------------------- v103
// Was die Antwort auf einen Book-Zugriff bedeutet.
//
// Ausgangslage 10.09. (Andrea): sie MUSS das Book in Word offen haben, um
// den formatierten Pitch herauszukopieren - sonst ist die Formatierung in
// der Mail unbrauchbar. Eine Sperre ist damit der NORMALFALL im Moment des
// Abhakens, nicht der Unfall. Zwei Folgen:
//
//   1. "Word schliessen, dann noch einmal antippen" ist ein Rat, den ihr
//      Arbeitsablauf verbietet. Er hat sie einen ganzen Abend gekostet.
//   2. erledigtZurueck() aus v102 - das Zuruecknehmen bei Sperre - wirft
//      echte Arbeit weg. Es war richtig, solange "gesperrt" ein seltener
//      Unfall war. Ersetzt durch die Outbox weiter unten.
//
// Vier Ausgaenge statt drei:
//   ok            steht im Book
//   dublette      stand schon drin
//   wartet        geht von allein weg - Sperre, Drosselung, Netz, 5xx
//   braucht-dich  wird von allein nichts - Book weg oder Anker fehlt
// v177 (Backlog 43, Geraetetest 26.09.): Word am Handy haelt die Sperre,
// solange das Dokument dort offen ist - Wegwischen reicht nicht, bis zu
// 30 Minuten. "Belegt" allein liess Andrea raten, warum. Der Status (423
// oder Netz) kommt hier nicht mehr an - schreibStatus() fasst beides zu
// "wartet" zusammen -, deshalb ein Tipp statt einer Behauptung.
const BOOK_BELEGT_TIPP = " Falls es in Word offen ist: dort oben links " +
  "schließen, nicht nur wegwischen.";

function schreibStatus(antwort) {
  if (!antwort) return "wartet";                 // kein Netz, kein Token
  if (antwort.ok) return "ok";
  if (antwort.status === 404) return "braucht-dich";
  // 423 Sperre - 429 Drosselung - 409 "zwischenzeitlich geaendert" - 5xx.
  //
  // 409 stand bis v102 zusammen mit 423 auf "gesperrt" und meldete "das
  // Brand-Book ist gerade in Word geoeffnet". 409 hat mit Word aber nichts
  // zu tun: bei conflictBehavior=replace heisst es, dass die Datei sich
  // zwischen Lesen und Schreiben geaendert hat. Die Falschmeldung schickte
  // Andrea auf die Suche nach einem Word, das nie offen war ("es ist keine
  // fucking word instanz offen, das Cockpit spinnt gerade total", 10.09.).
  //
  // 412 kam mit If-Match dazu (v123, Backlog 24.1): "die Datei hat sich
  // zwischen eTag-Lesen und Schreiben geaendert" - also genau der Fall, vor
  // dem If-Match schuetzen soll. Als "wartet" eingestuft, weil die
  // Wiederholung in bookHistorie()/bookKerninfos() den GANZEN Durchgang
  // neu faehrt: frischer eTag, frischer Inhalt, Aenderung neu angewendet.
  // Genau das beschreibt der Kommentar ueber bookHistorie() seit v102 -
  // bisher fehlte nur der Ausloeser dafuer.
  if (antwort.status === 423 || antwort.status === 429 ||
      antwort.status === 409 || antwort.status === 412 ||
      antwort.status >= 500) return "wartet";
  return "braucht-dich";
}

// ------------------------------------ If-Match beim Book-PUT (v123, 24.1)
// Ein eTag von Microsoft Graph steht immer in Anfuehrungszeichen, schwache
// eTags zusaetzlich mit W/ davor. Genau daran unterscheidet der Aufrufer
// einen echten eTag von einem Status-Wort (Audit A4) - siehe bookETagLesen().
const ETAG_MUSTER = /^(W\/)?"/;

// Seit v121 gibt es ZWEI Schreiber auf denselben .docx: die App und Andreas
// Word. Der Rundlauf GET -> aendern -> PUT lief bisher ohne jede
// Versionspruefung, und conflictBehavior=replace fragt nicht nach. Speichert
// sie waehrenddessen in Word, ist ihre Aenderung weg - nicht nur in den
// Kerninfos, sondern im GANZEN Dokument, weil die App die komplette Datei
// hochlaedt.
//
// Der eTag kommt NUR aus einem Metadaten-Abruf, nie aus ":/content": darauf
// antwortet Graph mit einer 302 auf eine Download-URL, fetch folgt ihr, und
// das ETag der Endantwort gehoert dem Storage-Blob statt der Datei.
//
// REIHENFOLGE ist der Kern: erst den eTag holen, DANN den Inhalt lesen.
// Andersherum waere die Absicherung wertlos - man haette alten Inhalt mit
// neuem eTag in der Hand und wuerde Andreas Aenderung sauber ueberschreiben,
// mit gueltigem If-Match und ohne jede Fehlermeldung.
//
// Rueckgabe: der eTag als String - oder ein Status-String fuer den Aufrufer,
// der ihn unveraendert durchreicht. Ohne eTag wird NICHT geschrieben.
//
// WIE der Aufrufer die beiden auseinanderhaelt (Audit A4, 17.09.): am
// Anfuehrungszeichen. Ein eTag von Graph steht IMMER in Anfuehrungszeichen -
// "{GUID},3" oder W/"..." -, schreibStatus() liefert dagegen nackte Woerter
// ("wartet", "braucht-dich"). Bis 17.09. stand an den drei Aufrufstellen
// `typeof etag !== "string"`, und das konnte NIE zutreffen: diese Funktion
// gibt in jedem Fall einen String zurueck. Ein Status wanderte dadurch als
// If-Match-Header mit, der Server antwortete 412, und der Auftrag wiederholte
// sich endlos - ohne Knopf, mit dem Andrea ihn haette abhaken koennen.
// ponytail: Der erste 404 gilt als "wartet", nicht als "Book weg" (24.2,
// v157). Ein Verschieben (Rating-Wechsel) aendert den Pfad, und ein
// Schreibauftrag, der schon laeuft, adressiert noch den alten. Graph
// antwortet dann 404, obwohl die Datei existiert - nur woanders.
//
// AM 23.09. BEI ANDREA EINGETRETEN, aus ihren Logfiles rekonstruiert:
// 12:23:34 Schreiben -> 423 (Word offen), 12:23:37 Wiederholung -> 404,
// Auftrag auf "braucht-dich". Ursache war der Rating-Wechsel B -> D
// derselben Marke. Sie hat die Zeile danach von Hand ins Word getippt.
//
// bookKerninfosEinmal() hatte diese Toleranz schon (v121); die beiden
// anderen Schreibwege nicht. Sie gehoert hierher statt dreimal daneben:
// alle drei holen ihren eTag ueber diese Funktion.
//
// Ab dem ZWEITEN Versuch gilt 404 wieder als "Book weg" - sonst wuerde
// ein wirklich geloeschtes Book ewig im Kreis laufen, statt Andrea zu
// fragen.
async function bookETagLesen(m, grund) {
  // v176: ein unzulaessiger Name kann kein Book haben - "kein-book" nimmt
  // den Auftrag aus der Outbox, statt ihn ewig kreisen zu lassen.
  if (!bookNameOk(m.name)) return "kein-book";
  const meta = await OD.graphRoh(bookPfad(m) + "?$select=eTag");
  logZeile("book-etag", { ...grund, methode: "GET",
    status: meta ? meta.status : 0, code: await logFehlerCode(meta) });
  if (!meta) return "wartet";
  // Siehe den Block ueber der Funktion: erster 404 = Pfad veraltet, nicht
  // Book weg. `grund.versuch` zaehlt die Wiederholungen des AUFRUFERS.
  if (meta.status === 404 && (grund.versuch || 1) <= 1) return "wartet";
  if (!meta.ok) return schreibStatus(meta);
  const j = await meta.json().catch(() => null);
  const etag = j && j.eTag;
  // Kein eTag = keine Absicherung. Dann lieber gar nicht schreiben und es
  // spaeter nochmal versuchen, als blind ueber Andreas Arbeit zu buegeln.
  // "Kein eTag" heisst auch: etwas, das nicht wie ein eTag aussieht. Sonst
  // gaebe diese Funktion einen Wert heraus, den der Aufrufer fuer einen
  // Status halten muesste - und dann passiert gar nichts, still.
  return ETAG_MUSTER.test(String(etag || "")) ? String(etag) : "wartet";
}

const pause = (ms) => new Promise((fertig) => setTimeout(fertig, ms));

// Drei Wiederholungen mit festem Abstand. Deckt den OneDrive-Sync-Lock ab,
// der noch ein paar Sekunden steht, nachdem Word geschlossen wurde. Eine
// echte Word-Sitzung ueberlebt das nicht - dafuer ist die Outbox da.
// ponytail: fester Abstand statt Exponential mit Jitter. Jitter schuetzt
// vor dem gleichzeitigen Ansturm vieler Clients; hier tippt eine Person.
const BOOK_WARTEN_MS = [2000, 5000, 15000];

// Beschriftung eines Kerninfos-Auftrags in der Warteliste (v121). Steht
// dort, wo bei einem Historien-Eintrag die Aktion steht ("Follow up 2") -
// damit zeigt wartelisteZeile() beide Arten ohne eine Zeile Sonderfall.
const KERNINFOS_AKTION = "Kerninfos ins Book";

// EIN Durchgang: lesen, aendern, schreiben.
async function bookHistorieEinmal(m, datum, aktion, entfernen, versuch) {
  const pfad = bookPfad(m);
  const t0 = Date.now();
  const grund = { marke: m.name, aktion, datum, entfernen: !!entfernen,
                  pfad, versuch: versuch || 1 };
  try {
    const etag = await bookETagLesen(m, grund);
    if (!ETAG_MUSTER.test(etag)) return etag;    // Status statt eTag (A4)
    const r = await OD.graphRoh(pfad + ":/content");
    logZeile("book-lesen", { ...grund, methode: "GET",
      status: r ? r.status : 0, code: await logFehlerCode(r),
      ms: Date.now() - t0 });
    // Bis v102 lief JEDER Lesefehler hier als "kein-book" heraus - und
    // "kein-book" hatte in bookHistorieMelden() keinen Zweig, also passierte
    // GAR NICHTS: kein Banner, kein Nachtrag, nichts. Der Datenstand hatte
    // das Ereignis, das Word nicht, und Andrea sah keinerlei Hinweis. Genau
    // dieses stille Auseinanderlaufen steckte hinter den zehn Marken, die
    // sie am 10.09. gemeldet hat. "kein-book" heisst jetzt nur noch: die
    // Datei gibt es wirklich nicht. Alles andere ist "wartet".
    if (!r) return "wartet";
    if (!r.ok) return schreibStatus(r);
    const zip = await JSZip.loadAsync(await r.arrayBuffer());
    const d = zip.file("word/document.xml");
    if (!d) { logZeile("book-abbruch", { ...grund, warum: "keine document.xml" });
             return "braucht-dich"; }
    const xml = historieXml(await d.async("string"), datum, aktion, entfernen);
    if (xml === "dublette") {                     // steht schon im Book
      // Der haeufigste gute Ausgang: Andrea hat es von Hand eingetragen.
      logZeile("book-dublette", { ...grund,
        ...logMehr({ soll: datum + " " + aktion, ist: "stand schon da" }) });
      return "dublette";
    }
    if (!xml) {                                   // Anker/Tabelle fehlt
      logZeile("book-abbruch", { ...grund, warum: entfernen
        ? "Zeile nicht gefunden" : "Historien-Tabelle nicht gefunden" });
      return "braucht-dich";
    }
    zip.file("word/document.xml", xml);
    const put = await OD.graphRoh(
      pfad + ":/content?@microsoft.graph.conflictBehavior=replace",
      { method: "PUT",
        body: await zip.generateAsync(
          { type: "arraybuffer", compression: "DEFLATE" }),
        headers: { "Content-Type": DOCX_TYP, "If-Match": etag } });
    logZeile("book-schreiben", { ...grund, methode: "PUT",
      status: put ? put.status : 0, code: await logFehlerCode(put),
      ms: Date.now() - t0, ergebnis: schreibStatus(put),
      ...logMehr({ soll: datum + " " + aktion, bytes: xml.length }) });
    return schreibStatus(put);
  } catch (fehler) {
    logZeile("book-ausnahme", { ...grund, warum: String(fehler),
      ms: Date.now() - t0 });
    // Netzabbruch mitten im Rundlauf. NICHT wegwerfen - Andrea hat ihr
    // Follow-up gemacht, der Eintrag gehoert in die Warteschlange.
    return "wartet";
  }
}

// Mit Wiederholung. Wiederholt wird der GANZE Durchgang, nicht nur der
// PUT: nach einer Sperre kann Andrea in Word gespeichert haben, und ein
// zweiter Versuch mit dem alten Dokumentinhalt wuerde ihre Aenderung
// ueberschreiben (conflictBehavior=replace fragt nicht nach).
async function bookHistorie(m, datum, aktion, entfernen) {
  // "kein-book" heisst NUR: die Marke hat gar keins. Das ist ein Dauerzustand
  // und darf in der Outbox als erledigt gelten. Nicht angemeldet oder JSZip
  // noch nicht geladen ist dagegen VORUEBERGEHEND und bekommt einen eigenen
  // Rueckgabewert - sonst loescht outboxAbarbeiten() den wartenden Auftrag
  // und zaehlt ihn als getan, ohne dass je etwas ins Book geschrieben wurde.
  // Gefunden von Codex am 13.09. als zweite Instanz; galt fuer beide Wege.
  if (!m.brandrating || !m.brandrating.brandbook) return "kein-book";
  if (typeof OD === "undefined" || !OD.konto() ||
      typeof JSZip === "undefined") return "nicht-bereit";
  for (let i = 0; ; i++) {
    const s = await bookHistorieEinmal(m, datum, aktion, entfernen, i + 1);
    if (s !== "wartet" || i >= BOOK_WARTEN_MS.length) { logSichern(); return s; }
    await pause(BOOK_WARTEN_MS[i]);
  }
}

// ------------------------- Antwort ins Book schreiben (Release 3, v132)
// Aufbau Zeile fuer Zeile wie bookHistorieEinmal - absichtlich, nicht aus
// Bequemlichkeit: derselbe Lesefehler-Zweig, dieselben Rueckgabewerte,
// dieselbe Warteschlange. Eine zweite, leicht andere Fehlerbehandlung am
// selben Dateityp waere die Stelle, an der die naechste stille Abweichung
// entsteht (Begruendung von v121, gilt hier unveraendert).

// Beschriftung in der Warteliste - steht dort, wo bei einem
// Historien-Eintrag die Aktion steht ("Follow up 2"). Damit zeigt
// wartelisteZeile() alle drei Arten ohne eine Zeile Sonderfall.
// v234: Beschriftung nach Art ("Antwort Gespräch" ...). Nur Text, nicht im
// Outbox-Schluessel (der ist Marke + Datum). Altaufrufer mit Boolean:
// true -> Gespraech, false -> Absage.
function antwortAktion(art) {
  if (art === true) art = "gespraech";
  else if (art === false) art = "absage";
  return { gespraech: "Antwort Gespräch", interesse: "Antwort Interesse",
           absage: "Antwort Absage" }[art] || "Antwort ohne Bewertung";
}
// Art aus fertigen Zellen {g, i, a} (fuer Beschriftung und Log).
function zellenArt(z) {
  const n = (z.g ? 1 : 0) + (z.i ? 1 : 0) + (z.a ? 1 : 0);
  if (n !== 1) return "";
  return z.g ? "gespraech" : z.i ? "interesse" : "absage";
}

// Banner "alte Antwort-Tabelle" (N3, Codex R1 Fund 5): einmal je Marke und
// Sitzung, nicht bei jedem Outbox-Lauf.
const alteTabelleGemeldet = new Set();
function alteTabelleMelden(m) {
  const k = schluessel(m.name);
  if (alteTabelleGemeldet.has(k)) return false;
  alteTabelleGemeldet.add(k);
  banner("Das Brand-Book von „" + m.name + "“ hat noch die alte " +
    "Antwort-Tabelle (Positiv/Negativ). Die Antwort ist in der App " +
    "gespeichert und wartet. Bitte im Book die Tabelle auf Gespräch · " +
    "Interesse · Absage umstellen, dann trägt die App sie nach.");
  return true;
}

// v234: `daten` = Outbox-Nutzlast {positiv, negativ, bemerkung} (Wort-
// Kodierung oder Altform). Die Zellen macht antwortZellen() - EINE Stelle,
// auch fuer Wiederholungen aus der Outbox (Codex R1 Fund 6).
async function bookAntwortEinmal(m, datum, daten, versuch) {
  const pfad = bookPfad(m);
  const t0 = Date.now();
  const zellen = antwortZellen(m, datum, daten);
  const bemerkung = (daten && daten.bemerkung) || "";
  const aktion = antwortAktion(zellenArt(zellen));
  const grund = { marke: m.name, aktion, datum, entfernen: false,
                  pfad, versuch: versuch || 1 };
  // Keine einzige Spalte belegt: eine LEERE Antwort-Zeile ins Book zu
  // schreiben waere schlimmer als warten (Altnutzlast {false,false}).
  if (!zellen.g && !zellen.i && !zellen.a) {
    logZeile("book-abbruch", { ...grund, warum: "Antwort ohne Art" });
    return "braucht-dich";
  }
  try {
    const etag = await bookETagLesen(m, grund);
    if (!ETAG_MUSTER.test(etag)) return etag;    // Status statt eTag (A4)
    const r = await OD.graphRoh(pfad + ":/content");
    logZeile("book-lesen", { ...grund, methode: "GET",
      status: r ? r.status : 0, code: await logFehlerCode(r),
      ms: Date.now() - t0 });
    // Wie bei der Historie: nur eine wirklich fehlende Datei ist
    // "kein-book", alles andere wartet. Ein Lesefehler, der als
    // "kein-book" durchrutscht, verschwindet spurlos (Befund v102).
    if (!r) return "wartet";
    if (!r.ok) return schreibStatus(r);
    const zip = await JSZip.loadAsync(await r.arrayBuffer());
    const d = zip.file("word/document.xml");
    if (!d) { logZeile("book-abbruch", { ...grund, warum: "keine document.xml" });
             return "braucht-dich"; }
    // v234: die drei Zellen kommen aus antwortZellen() (oben), jede Spalte
    // fuer sich - nichts wird aus einer anderen abgeleitet (Audit 17.09.:
    // {positiv:false, negativ:false} ging sonst als negativ ins Book).
    const xml = antwortXml(await d.async("string"), datum, zellen, bemerkung);
    if (xml === "alte-tabelle") {                 // N3: Book bleibt unangetastet
      logZeile("book-abbruch", { ...grund, warum: "alte Antwort-Tabelle" });
      return "alte-tabelle";
    }
    if (xml === "dublette") {                     // steht schon im Book
      logZeile("book-dublette", { ...grund,
        ...logMehr({ soll: datum + " " + aktion, ist: "stand schon da" }) });
      return "dublette";
    }
    if (!xml) {                                   // Tabelle/Zeile fehlt
      logZeile("book-abbruch", { ...grund,
        warum: "Antwort-Tabelle nicht gefunden" });
      return "braucht-dich";
    }
    zip.file("word/document.xml", xml);
    const put = await OD.graphRoh(
      pfad + ":/content?@microsoft.graph.conflictBehavior=replace",
      { method: "PUT",
        body: await zip.generateAsync(
          { type: "arraybuffer", compression: "DEFLATE" }),
        headers: { "Content-Type": DOCX_TYP, "If-Match": etag } });
    logZeile("book-schreiben", { ...grund, methode: "PUT",
      status: put ? put.status : 0, code: await logFehlerCode(put),
      ms: Date.now() - t0, ergebnis: schreibStatus(put),
      ...logMehr({ soll: datum + " " + aktion, bytes: xml.length }) });
    return schreibStatus(put);
  } catch (fehler) {
    logZeile("book-ausnahme", { ...grund, warum: String(fehler),
      ms: Date.now() - t0 });
    // Netzabbruch mitten im Rundlauf. NICHT wegwerfen - Andrea hat ihre
    // Antwort eingetragen, der Eintrag gehoert in die Warteschlange.
    return "wartet";
  }
}

// Mit Wiederholung. Wiederholt wird der GANZE Durchgang, nicht nur der PUT:
// nach einer Sperre kann Andrea in Word gespeichert haben, und ein zweiter
// Versuch mit dem alten Dokumentinhalt wuerde ihre Aenderung ueberschreiben
// (conflictBehavior=replace fragt nicht nach).
async function bookAntwort(m, datum, daten) {
  if (!m.brandrating || !m.brandrating.brandbook) return "kein-book";
  if (typeof OD === "undefined" || !OD.konto() ||
      typeof JSZip === "undefined") return "nicht-bereit";
  for (let i = 0; ; i++) {
    const s = await bookAntwortEinmal(m, datum, daten, i + 1);
    if (s !== "wartet" || i >= BOOK_WARTEN_MS.length) { logSichern(); return s; }
    await pause(BOOK_WARTEN_MS[i]);
  }
}

// Schreiben und nur dann etwas sagen, wenn es etwas zu sagen gibt.
// Laeuft NEBEN dem Speichern (kein await): das Antwort-Fenster soll nicht
// auf einen Word-Upload warten - genauso wie beim Erledigt-Knopf.
// v234: bekommt das Antwort-Ereignis. Nutzlast = TEXT (Wort-Kodierung wie
// im Ereignis), nicht mehr Boolean - die Altform liest antwortZellen() noch.
function bookAntwortMelden(m, datum, ereignis) {
  const e = ereignis || {};
  const daten = { positiv: String(e.positiv || ""), negativ: String(e.negativ || ""),
                  bemerkung: e.bemerkung || "" };
  const aktion = antwortAktion(antwortArt(e, m));
  const k = outboxSchluessel(m, datum, aktion, false, "antwort");
  // A5-Fix (22.09.): Der Nachholauftrag entsteht HIER - VOR dem ersten
  // Netzzugriff - und nicht mehr nur im Fehlerzweig. Vorher galt: stirbt
  // die App zwischen Speichern und Word-PUT, ueberspringt sie den
  // Fehlerzweig, und es gab kein Ereignis, das den Nachtrag ausloest.
  // Datenstand und Word liefen dauerhaft auseinander, unbemerkt
  // (A5/24.6, 9 von 9 Laeufen belegt).
  //
  // "laeuft" statt "wartet": outboxAbarbeiten() greift nur "wartet" auf,
  // waehrend dieser Vorgang schreibt, soll kein zweiter Schreiber auf
  // dieselbe Zeile los. Beim naechsten App-Start wird daraus "wartet"
  // (datenstandLaden) - genau das ist der Nachholauftrag nach einem Tod.
  //
  // outboxAufnehmen() persistiert selbst. Weil der Aufrufer seine
  // Aenderung vorher synchron in denselben Datenstand geschrieben hat,
  // traegt EIN Schreibvorgang beides.
  const rev = outboxAufnehmen(m, datum, aktion, false, "laeuft",
                              "antwort", daten);
  bookImFlugKettig(m, async () => {
    // Erst den eigenen Stand sichern, dann ins Word (A11, 22.09.):
    // sonst kann die Zeile im Book stehen, waehrend die App nichts davon
    // weiss. Kostet keinen zusaetzlichen Schreibvorgang.
    await persistRuhe();
    const s = await bookAntwort(m, datum, daten);
    if (s === "ok") {
      outboxWeg(k, rev);
      banner("Antwort auch in die Antwort-Tabelle im Brand-Book eingetragen.");
      outboxAbarbeiten();        // Book war frei - Rest gleich mitnehmen
    } else if (s === "dublette") {
      // Bewusst gemeldet statt still uebergangen: Andrea soll wissen, dass
      // ihr Klick nichts geschrieben hat - und warum. Der haeufigste gute
      // Ausgang ist, dass sie die Zeile selbst ins Word getippt hat.
      outboxWeg(k, rev);
      banner("Die Antwort vom " + datum + " stand schon im Brand-Book — " +
        "nicht doppelt eingetragen.");
    } else if (s === "wartet" || s === "nicht-bereit") {
      // Es wird NICHTS zurueckgenommen (Kern von v103). Die Antwort steht
      // im Datenstand und wartet auf ihren Weg ins Book.
      outboxFehler(m, datum, aktion, false, "wartet", "antwort", daten, rev);
      banner(s === "nicht-bereit"
        ? "Antwort ist eingetragen. Keine Verbindung zum Brand-Book — "
          + "wird nachgetragen, sobald du wieder angemeldet bist."
        : "Antwort ist eingetragen. Das Brand-Book ist gerade belegt — "
          + "wird automatisch nachgetragen." + BOOK_BELEGT_TIPP);
    } else if (s === "alte-tabelle") {
      // N3 / Codex R1 Fund 5: eigener Zustand, wird bei jedem Lauf neu
      // versucht. Nichts im alten Book, Banner einmal je Marke und Sitzung.
      outboxFehler(m, datum, aktion, false, "alte-tabelle", "antwort", daten, rev);
      alteTabelleMelden(m);
    } else if (s === "braucht-dich") {
      outboxFehler(m, datum, aktion, false, "braucht-dich", "antwort", daten, rev);
      if (wartelisteZeigen()) return;
      banner("Brand-Book konnte nicht nachgetragen werden — " +
             "die Antwort-Tabelle dort bitte von Hand ergänzen.");
    } else if (s === "kein-book") {
      outboxWeg(k, rev);   // kein Book, kein Auftrag (A5-Fix, 22.09.)
    }
  });
}

// ------------------------------- Kerninfos-Tabelle schreiben (Fix B, v121)
// Aufbau Zeile fuer Zeile wie bookHistorieEinmal - absichtlich, nicht aus
// Bequemlichkeit: derselbe Lesefehler-Zweig, dieselben Rueckgabewerte,
// dieselbe Warteschlange. Eine zweite, leicht andere Fehlerbehandlung am
// selben Dateityp waere die Stelle, an der die naechste stille Abweichung
// entsteht.
//
// Ein Zustand mehr als bei der Historie: "gleich" - im Book steht schon
// alles richtig, es gibt nichts hochzuladen.
async function bookKerninfosEinmal(m, versuch) {
  const pfad = bookPfad(m);
  const t0 = Date.now();
  // "Name" schreibt seit C4 (27.09.) mit: markeUmbenennen() benennt die
  // Datei zuerst um und ruft erst DANN hierher - Datei und Feld tragen also
  // denselben Namen. Bis dahin blieb "Name" draussen, weil ein Book mit
  // anderem Namen als auf der Datei schlimmer ist als eins mit altem.
  const werte = bookWerte(m);
  const grund = { marke: m.name, aktion: KERNINFOS_AKTION, pfad,
                  versuch: versuch || 1 };
  try {
    const etag = await bookETagLesen(m, grund);
    if (!ETAG_MUSTER.test(etag)) return etag;    // Status statt eTag (A4)
    const r = await OD.graphRoh(pfad + ":/content");
    logZeile("kerninfos-lesen", { ...grund, methode: "GET",
      status: r ? r.status : 0, code: await logFehlerCode(r),
      ms: Date.now() - t0 });
    if (!r) return "wartet";
    // 404 beim ERSTEN Versuch heisst hier nicht zwingend "Book weg":
    // geschrieben wird direkt nach bookVerschieben(), und Graph braucht
    // nach einem Verschieben manchmal einen Moment, bis die Datei unter
    // dem neuen Pfad auftaucht. Ab dem zweiten Versuch gilt 404 wie
    // ueberall sonst.
    if (r.status === 404 && (versuch || 1) <= 1) return "wartet";
    if (!r.ok) return schreibStatus(r);
    const zip = await JSZip.loadAsync(await r.arrayBuffer());
    const d = zip.file("word/document.xml");
    if (!d) {
      logZeile("kerninfos-abbruch", { ...grund, warum: "keine document.xml" });
      return "braucht-dich";
    }
    const erg = kerninfosXml(await d.async("string"), werte);
    if (!erg) {
      logZeile("kerninfos-abbruch", { ...grund,
        warum: "Kerninfos-Tabelle nicht gefunden" });
      return "braucht-dich";
    }
    if (!erg.geaendert.length) {
      // KEIN Upload ohne Aenderung. Ein PUT, der nichts aendert, ist ein
      // Schreibzugriff auf Andreas Word ohne jeden Gegenwert - und jeder
      // Schreibzugriff kann schiefgehen.
      logZeile("kerninfos-gleich", { ...grund,
        ...logMehr({ handarbeit: erg.handarbeit.join(", ") }) });
      return erg.handarbeit.length ? "braucht-dich" : "gleich";
    }
    zip.file("word/document.xml", erg.xml);
    const put = await OD.graphRoh(
      pfad + ":/content?@microsoft.graph.conflictBehavior=replace",
      { method: "PUT",
        body: await zip.generateAsync(
          { type: "arraybuffer", compression: "DEFLATE" }),
        headers: { "Content-Type": DOCX_TYP, "If-Match": etag } });
    logZeile("kerninfos-schreiben", { ...grund, methode: "PUT",
      status: put ? put.status : 0, code: await logFehlerCode(put),
      ms: Date.now() - t0, ergebnis: schreibStatus(put),
      ...logMehr({ soll: erg.geaendert.join(", "),
                   handarbeit: erg.handarbeit.join(", "),
                   bytes: erg.xml.length }) });
    const s = schreibStatus(put);
    // Geschrieben ist geschrieben - aber wenn eine Zelle stehen bleiben
    // musste, ist das Book eben NICHT auf Stand. Dann lieber in die
    // Warteliste unter "Braucht dich", als Erfolg zu melden.
    return s === "ok" && erg.handarbeit.length ? "braucht-dich" : s;
  } catch (fehler) {
    logZeile("kerninfos-ausnahme", { ...grund, warum: String(fehler),
      ms: Date.now() - t0 });
    return "wartet";
  }
}

// Mit Wiederholung, wie bookHistorie - und mit dem Spiegel-Nachzug.
//
// Warum der Spiegel HIER gepflegt wird und nicht beim Aufrufer: es gibt
// zwei Aufrufer (Klick und Nacharbeit aus der Warteschlange). Stuende es
// dort, muesste es zweimal stehen - und beim naechsten Aufrufer wieder.
// Die Funktion, die weiss, dass die Datei jetzt stimmt, zieht ihn nach.
async function bookKerninfos(m) {
  // "kein-book" heisst NUR: die Marke hat gar keins. Das ist ein Dauerzustand
  // und darf in der Outbox als erledigt gelten. Nicht angemeldet oder JSZip
  // noch nicht geladen ist dagegen VORUEBERGEHEND und bekommt einen eigenen
  // Rueckgabewert - sonst loescht outboxAbarbeiten() den wartenden Auftrag
  // und zaehlt ihn als getan, ohne dass je etwas ins Book geschrieben wurde.
  // Gefunden von Codex am 13.09. als zweite Instanz; galt fuer beide Wege.
  if (!m.brandrating || !m.brandrating.brandbook) return "kein-book";
  if (typeof OD === "undefined" || !OD.konto() ||
      typeof JSZip === "undefined") return "nicht-bereit";
  for (let i = 0; ; i++) {
    const s = await bookKerninfosEinmal(m, i + 1);
    if (s === "wartet" && i < BOOK_WARTEN_MS.length) {
      await pause(BOOK_WARTEN_MS[i]);
      continue;
    }
    logSichern();
    // Im Book steht jetzt, was der Datenstand sagt - m.kerninfos darf
    // mitziehen. Ohne das meldet "Daten pruefen" weiter rot, obwohl nichts
    // mehr falsch ist: die Pruefung vergleicht den PC-Import-Spiegel, nicht
    // die Datei (Abend vom 07.09.).
    if ((s === "ok" || s === "gleich") && kerninfosNachziehen(m)) {
      listeVeraltet = true;
      datenstandPersistieren();
    }
    return s;
  }
}

// Nachziehen und nur dann etwas sagen, wenn es etwas zu sagen gibt.
// Laeuft NEBEN dem Speichern (kein await): der Speichern-Knopf soll nicht
// auf einen Word-Upload warten - genauso wie beim Erledigt-Knopf.
function bookKerninfosMelden(m) {
  // A5-Fix (22.09.): Der Nachholauftrag entsteht HIER - VOR dem ersten
  // Netzzugriff - und nicht mehr nur im Fehlerzweig. Vorher galt: stirbt
  // die App zwischen Speichern und Word-PUT, ueberspringt sie den
  // Fehlerzweig, und es gab kein Ereignis, das den Nachtrag ausloest.
  // Datenstand und Word liefen dauerhaft auseinander, unbemerkt
  // (A5/24.6, 9 von 9 Laeufen belegt).
  //
  // "laeuft" statt "wartet": outboxAbarbeiten() greift nur "wartet" auf,
  // waehrend dieser Vorgang schreibt, soll kein zweiter Schreiber auf
  // dieselbe Zeile los. Beim naechsten App-Start wird daraus "wartet"
  // (datenstandLaden) - genau das ist der Nachholauftrag nach einem Tod.
  //
  // outboxAufnehmen() persistiert selbst. Weil der Aufrufer seine
  // Aenderung vorher synchron in denselben Datenstand geschrieben hat,
  // traegt EIN Schreibvorgang beides.
  const k = outboxSchluessel(m, "", KERNINFOS_AKTION, false, "kerninfos");
  const rev = outboxAufnehmen(m, deDatum(isoInTagen(0)), KERNINFOS_AKTION,
                              false, "laeuft", "kerninfos");
  bookImFlugKettig(m, async () => {
    // Erst den eigenen Stand sichern, dann ins Word (A11, 22.09.):
    // sonst kann die Zeile im Book stehen, waehrend die App nichts davon
    // weiss. Kostet keinen zusaetzlichen Schreibvorgang.
    await persistRuhe();
    const s = await bookKerninfos(m);
    if (s === "ok") {
      outboxWeg(k, rev);
      banner("Änderung auch im Brand-Book nachgetragen.");
      outboxAbarbeiten();          // Book war frei - Rest gleich mitnehmen
    } else if (s === "gleich") {
      outboxWeg(k, rev);           // im Book stand es schon richtig
    } else if (s === "wartet" || s === "nicht-bereit") {
      // Beide Male gilt: nichts zurueckrollen, der Auftrag wartet. `grund`
      // ist bewusst "wartet" - das ist der Wert, den outboxAbarbeiten()
      // aufgreift.
      outboxFehler(m, deDatum(isoInTagen(0)), KERNINFOS_AKTION, false,
                   "wartet", "kerninfos", undefined, rev);
      banner(s === "wartet"
        ? "Gespeichert. Das Brand-Book ist gerade belegt — " +
          "die Änderung wird automatisch nachgetragen." + BOOK_BELEGT_TIPP
        : "Gespeichert. Keine Verbindung zum Brand-Book — die Änderung " +
          "wird nachgetragen, sobald du wieder angemeldet bist.");
    } else if (s === "braucht-dich") {
      outboxFehler(m, deDatum(isoInTagen(0)), KERNINFOS_AKTION, false,
                   "braucht-dich", "kerninfos", undefined, rev);
      if (wartelisteZeigen()) return;
      banner("Brand-Book konnte nicht nachgetragen werden — " +
             "die Kerninfos dort bitte von Hand ändern.");
    } else if (s === "kein-book") {
      outboxWeg(k, rev);   // kein Book, kein Auftrag (A5-Fix, 22.09.)
    }
  });
}

// ------------------------------------------------------- Outbox (v103)
//
// Was nicht ins Book kam, wird gemerkt statt zurueckgerollt, und die App
// traegt es spaeter von allein nach. Aus einem Fehler wird ein Termin.
//
// Sie liegt IM Datenstand, nicht im Speicher: sonst waere sie beim ersten
// Schliessen der App weg - und Andrea schliesst die App, um Word zu oeffnen.
function outbox() {
  // Ohne Datenstand (Erststart, leerer Ordner) gibt es nichts abzuarbeiten -
  // vorher TypeError beim Verbinden und bei "Warteliste öffnen" (Großtest).
  // Schreibende Aufrufer erreichen diese Stelle nur mit einer Marke, also
  // nie ohne Datenstand.
  if (!datenstand) return [];
  if (!datenstand.ausstehend) datenstand.ausstehend = [];
  return datenstand.ausstehend;
}

// art: undefined/"historie" = ein Ereignis (Pitch, Follow up, Ruecknahme)
//      "kerninfos"           = "bring die Kerninfos-Tabelle auf Stand" (v121)
//
// Fuer Kerninfos gehen Datum und Aktion BEWUSST nicht in den Schluessel
// ein: es gibt genau EINEN offenen Auftrag je Marke. Ein Feld-Update ist
// idempotent ("setze auf den aktuellen Stand"), anders als ein Ereignis,
// das sich anhaeuft. Zwei Eintraege waeren zweimal dieselbe Arbeit - und
// der aeltere wuerde beim Abarbeiten nichts Aelteres schreiben, sondern
// nur ein zweites Mal hochladen.
// Fuer eine Antwort geht die BEMERKUNG bewusst nicht in den Schluessel ein,
// nur Marke und Datum: es gibt hoechstens eine Antwort je Marke und Tag
// (am Bestand gemessen 17.09.: 21 Antworten, kein einziger Doppeltag).
// Traegt Andrea am selben Tag eine Korrektur nach, soll sie denselben
// Auftrag aktualisieren statt einen zweiten anzulegen - sonst stuenden
// beide Fassungen nacheinander in ihrem Word.
function outboxSchluessel(m, datum, aktion, entfernen, art) {
  if (art === "kerninfos") return schluessel(m.name) + "|kerninfos";
  if (art === "antwort") return schluessel(m.name) + "|antwort|" + datum;
  return [schluessel(m.name), datum, aktion, entfernen ? "weg" : "hin"].join("|");
}

// grund: "wartet" (still weiterversuchen) | "braucht-dich" (Andrea muss ran)
// art:   siehe outboxSchluessel
// `daten` (nur bei art "antwort"): positiv/negativ/bemerkung. Ein Ereignis
// ist durch Datum und Aktion vollstaendig beschrieben, eine Antwort nicht -
// ohne diese Nutzlast wuesste outboxAbarbeiten() spaeter nicht, WAS es
// nachzutragen hat.
function outboxAufnehmen(m, datum, aktion, entfernen, grund, art, daten) {
  const k = outboxSchluessel(m, datum, aktion, entfernen, art);
  // Schreiben-dann-Entfernen ist zusammen ein Nichts (v107).
  //
  // Die Warteschlange kennt keine Reihenfolge zwischen einem Eintrag und
  // seiner Ruecknahme: beide standen drin und wurden unabhaengig
  // abgearbeitet. Lief das Entfernen zuerst, fand es die nie geschriebene
  // Zeile nicht (-> "braucht-dich"), und DANACH trug der urspruengliche
  // Schreibvorgang sie doch noch ins Word ein. Andrea hatte
  // zurueckgenommen, im Book stand es trotzdem - und die Kennzahlen
  // kommen aus den Books.
  //
  // Gefunden 11.09., Athena --seed 42 --sperrquote 75: Athena_08
  // ("Follow up 2", 08.09.) und Athena_11 ("Follow up 1", 31.08.).
  //
  // Verglichen wird EXAKT (Marke, Datum, Aktion) - ein groeberes Muster
  // naehme Andrea Auftraege weg, die sie erledigt haben will. Dieselbe
  // Falle wie bei der Aufraeumregel in v105.
  if (entfernen) {
    const hin = outboxSchluessel(m, datum, aktion, false);
    // "laeuft" wird hier NICHT gestrichen (A5-Fix, 22.09.). Seit der
    // Schreibauftrag VORHER angelegt wird, steht er auch waehrend eines
    // ganz normal laufenden Uploads in der Liste - die Paarstreichung
    // wuerde dann einen Vorgang aufheben, der gerade schreibt. Ergebnis
    // waere: Zeile im Word, kein Auftrag, niemand raeumt sie weg. Genau
    // der Schaden, den A5 beschreibt, nur an anderer Stelle.
    // Stattdessen bleiben beide stehen; die Warteliste haelt die
    // Reihenfolge (hin wurde zuerst eingereiht), und das Entfernen laeuft
    // hinter dem Schreiben her.
    const laeuft = outbox().some((e) => e.k === hin && e.grund === "laeuft");
    if (!laeuft && outbox().some((e) => e.k === hin)) {
      logZeile("warteliste-aufgehoben", { marke: m.name, aktion, datum,
        warum: "Ruecknahme traf den noch offenen Schreibvorgang" });
      outboxWeg(hin);          // persistiert bereits
      return;                  // ... und das Entfernen kommt gar nicht rein
    }
  }
  const da = outbox().find((e) => e.k === k);
  // da.datum mitziehen: bei einem Historien-Eintrag steckt das Datum im
  // Schluessel und aendert sich nie - bei einem Kerninfos-Auftrag zeigt die
  // Warteliste sonst den Tag der ERSTEN Aenderung statt der letzten.
  // da.daten mitziehen wie da.datum: korrigiert Andrea ihre Antwort am
  // selben Tag, soll der wartende Auftrag den NEUEN Stand tragen, nicht
  // den ersten.
  // da.aktion MITZIEHEN (Codex-Befund, nachgemessen 17.09.): bei einer
  // Korrektur von positiv auf negativ blieb die Beschriftung stehen, und
  // die Warteliste zeigte "Antwort positiv", waehrend die Nutzlast laengst
  // negativ war - also genau das Gegenteil des ausstehenden Auftrags.
  // `rev` zaehlt die FASSUNGEN eines Auftrags, nicht die Versuche
  // (A5-Fix, 22.09.). Bei Antwort und Kerninfos bleibt der Schluessel
  // gleich, waehrend sich die Nutzlast aendert: korrigiert Andrea ihre
  // Antwort, waehrend der erste Upload noch laeuft, wuerde dessen Erfolg
  // sonst mit outboxWeg(k) den NEUEN Auftrag loeschen - und stirbt die App
  // vor dessen Upload, ist die Korrektur weg. Wer abschliesst, nennt
  // deshalb die Fassung, die er bearbeitet hat.
  //
  // `rev` ist EINDEUTIG je Fassung, nicht 1, 2, 3 je Eintrag (C6, 03.10.).
  // Mit Zaehler ab 1 bekam ein Eintrag, der waehrend eines Uploads
  // gestrichen und unter demselben Schluessel neu angelegt wurde, wieder
  // rev 1 - und der Erfolg des ALTEN Uploads raeumte ihn mit
  // outboxWeg(k, 1) weg: Andreas neue Eingabe nie im Word, keine Meldung.
  // Verglichen wird nur auf Gleichheit, eine Reihenfolge braucht es nicht.
  // Alteintraege ohne rev gelten weiter als 1; den Wert vergibt hier keiner.
  const rev = Date.now() + Math.random();
  //
  // versuche wird beim Uebergang laeuft -> Fehlergrund NICHT erhoeht: das
  // ist derselbe Versuch, nur sein Ausgang. Sonst stuende nach einem
  // einzigen Anlauf "2 Versuche" in der Warteliste.
  if (da) { if (da.grund !== "laeuft") da.versuche = (da.versuche || 1) + 1;
            da.rev = rev; da.grund = grund;
            da.datum = datum; da.aktion = aktion;
            if (daten) da.daten = daten; }
  else outbox().push({ k, marke: m.name, datum, aktion,
                       entfernen: !!entfernen, art, seit: lokalIso(),
                       versuche: 1, rev, grund,
                       ...(daten ? { daten } : {}) });
  logZeile("warteliste-auf", { marke: m.name, aktion, datum,
    entfernen: !!entfernen, grund, versuche: (da && da.versuche) || 1 });
  datenstandPersistieren();
  // Der Aufrufer braucht die Fassung, um sie spaeter abzuschliessen.
  return rev;
}

// Fehlerausgang eines Uploads (Etappe 0, K7, 20.11.). Der Melder kennt nur
// SEINE Fassung (rev). Hat Andrea waehrend des Uploads nachgebessert, steht
// unter demselben Schluessel schon eine neuere Fassung ("laeuft", mit neuer
// Nutzlast). outboxAufnehmen() wuerde sie mit den ALTEN Daten und dem alten
// Ausgang ueberschreiben - die Korrektur kaeme nie ins Word. Darum: fremde
// Fassung -> stehen lassen, sie schliesst ihr eigener Lauf ab. Eigene Fassung
// oder Eintrag weg -> wie bisher. Gleiche Regel wie outboxWeg(k, rev).
function outboxFehler(m, datum, aktion, entfernen, grund, art, daten, rev) {
  const k = outboxSchluessel(m, datum, aktion, entfernen, art);
  const da = outbox().find((e) => e.k === k);
  if (da && rev !== undefined && (da.rev || 1) !== rev) {
    logZeile("warteliste-behalten", { eintrag: da,
      warum: "neuere Fassung unterwegs, Fehler gehoerte zu rev " + rev });
    return da.rev;
  }
  return outboxAufnehmen(m, datum, aktion, entfernen, grund, art, daten);
}

// rev (optional): nur diese Fassung entfernen. Hat Andrea waehrend des
// Uploads nachgebessert, steht unter demselben Schluessel ein neuerer
// Auftrag - der bleibt dann stehen und wird regulaer nachgetragen.
// Ohne rev (Abhaken von Hand) wird entfernt, was da ist.
function outboxWeg(k, rev) {
  const i = outbox().findIndex((e) => e.k === k);
  if (i >= 0 && rev !== undefined && (outbox()[i].rev || 1) !== rev) {
    logZeile("warteliste-behalten", { eintrag: outbox()[i],
      warum: "neuere Fassung, abgeschlossen wurde rev " + rev });
    return;
  }
  if (i >= 0) {
    logZeile("warteliste-ab", { eintrag: outbox()[i] });
    outbox().splice(i, 1);
    datenstandPersistieren();
  }
}

// Nacharbeiten. Laeuft bei der Rueckkehr in die App - also genau dann,
// wenn Andrea aus Word zurueckkommt und die Sperre gefallen ist.
// Nur "wartet"-Eintraege; "braucht-dich" wird nicht endlos wiederholt.
let outboxLaeuft = false;
// Einmal je App-Sitzung mahnen, nicht bei jeder Rueckkehr - sonst
// wird aus der Meldung Rauschen und Andrea liest sie nicht mehr.
let outboxGemahnt = false;
async function outboxAbarbeiten(still) {
  if (outboxLaeuft) return 0;
  // v234: "alte-tabelle" wird wie "wartet" bei jedem Lauf neu versucht
  // (Codex R1 Fund 5) - stellt Andrea das Book um, kommt die Antwort rein.
  const offen = outbox().filter((e) => e.grund === "wartet" || e.grund === "alte-tabelle");
  if (!offen.length) return 0;
  outboxLaeuft = true;
  let fertig = 0;
  try {
    for (const e of offen) {
      const m = markeZuName(e.marke);
      if (!m) { outboxWeg(e.k); continue; }   // Marke inzwischen geloescht
      // Die Fassung VOR dem await festhalten (A6-Fix, 23.09.). `e` ist
      // dasselbe Objekt wie in der Liste - outboxAufnehmen() mutiert den
      // vorhandenen Eintrag, eine Korrektur waehrend des Uploads erhoeht
      // also auch e.rev. Wer erst unten `e.rev` liest, vergleicht die
      // neue Fassung mit sich selbst und loescht genau die Korrektur, die
      // der rev-Schutz aus v152 bewahren sollte. Gemessen am 23.09.;
      // test_v153.js haelt den Fall fest.
      // `|| 1` fuer Auftraege aus einem Datenstand vor v152: ohne rev
      // wuerde outboxWeg() bedingungslos loeschen, also wieder ungeschuetzt.
      // Seit C6 (03.10.) ist rev je Fassung eindeutig - das schuetzt
      // auch gegen Streichen-und-Neuanlegen, nicht nur gegen Mutation.
      const rev = e.rev || 1;
      // Durch DIESELBE Kette wie ein Klick (v107): lief die Nacharbeit
      // daneben, konnte ein Retry genau dann ins Book schreiben, wenn
      // outboxAufnehmen() das Paar gerade strich - Zeile im Word,
      // Warteliste leer. Gleicher Schaden, nur seltener.
      // Abzweig nach Art (v121). OHNE ihn liefe ein Kerninfos-Auftrag durch
      // bookHistorie() und schriebe "Kerninfos ins Book" als ZEILE in
      // Andreas Pitch-Historie - ein erfundenes Ereignis, und die
      // Kennzahlen kommen aus den Books. Alte Eintraege ohne `art` sind
      // Historien-Eintraege; deshalb wird auf "kerninfos" geprueft und
      // nicht auf das Fehlen.
      const s = await bookKettig(m, () => {
        // `offen` ist ein SCHNAPPSCHUSS von vor der Schleife. Waehrend wir
        // auf eine andere Marke warten, kann Andrea genau diesen Auftrag
        // zurueckgenommen haben - outboxAufnehmen() streicht das Paar dann
        // aus der echten Liste (v107-Regel), unser `e` weiss davon nichts.
        // Ohne diese Pruefung schriebe die Nacharbeit die Zeile wieder ins
        // Word, die Andrea gerade entfernt hat: Zeile im Book, Warteliste
        // leer - derselbe Schaden, den v107 schon einmal behoben hat, nur
        // ueber den Schnappschuss statt ueber die Verschraenkung.
        // Die Pruefung steht IN der Kette, nicht davor: zwischen Einreihen
        // und Ausfuehren liegt die Wartezeit, in der die Ruecknahme passiert.
        // Gefunden von Codex als zweite Instanz, 13.09.
        if (!outbox().some((x) => x.k === e.k)) return "zurueckgenommen";
        if (e.art === "kerninfos") return bookKerninfos(m);
        if (e.art === "antwort") {
          // Ohne Nutzlast NICHT schreiben. Ein Auftrag ohne `daten` kann
          // nur aus einem aelteren Datenstand stammen; blind ausgefuehrt
          // schriebe er eine LEERE Antwort-Zeile in Andreas Book - und die
          // Kennzahlen kommen aus den Books.
          if (!e.daten) return "braucht-dich";
          return bookAntwort(m, e.datum, e.daten);
        }
        return bookHistorie(m, e.datum, e.aktion, e.entfernen);
      });
      // Schon aus der Liste - nichts geschrieben, nichts zu loeschen,
      // nichts anzurechnen.
      if (s === "zurueckgenommen") continue;
      if (s === "ok" || s === "dublette" || s === "kein-book" ||
          s === "gleich") {
        // e ist ein Schnappschuss von vor der Schleife: hat Andrea
        // waehrenddessen nachgebessert, steht unter demselben Schluessel
        // eine neuere Fassung. Die bleibt stehen (A5-Fix, 22.09.) - dafuer
        // muss `rev` von OBEN kommen, nicht aus e (A6-Fix, 23.09.).
        outboxWeg(e.k, rev); fertig++;
      } else if (s === "nicht-bereit") {
        // Nicht angemeldet: an diesem Eintrag ist nichts passiert, und am
        // Rest der Schlange wird genauso nichts passieren. Abbrechen statt
        // durchlaufen - und `grund` BLEIBT "wartet", sonst holt der
        // naechste Lauf den Eintrag nie wieder (Filter oben).
        break;
      } else if ((e.rev || 1) === rev) {
        // Nur die Fassung abstempeln, die dieser Versuch auch bearbeitet
        // hat (Review-Fund 23.09., derselbe Bau wie A6 - nur ueber `grund`
        // statt ueber `rev`). Kam waehrend des Uploads eine Korrektur
        // herein, steht dort wieder "wartet"; ein spaetes "braucht-dich"
        // des ALTEN Versuchs haette sie aus dem Filter von
        // outboxAbarbeiten() gekippt - die Korrektur waere nie wieder von
        // selbst nachgetragen worden, ohne jede Meldung.
        // Alte Tabelle, die alte Tabelle bleibt (Fund b, 25.11.): kein
        // Versuch zaehlen und nicht speichern - sonst schreibt jeder Start
        // den Datenstand nur fuer einen Zaehler, der nichts aussagt.
        if (s === "alte-tabelle") alteTabelleMelden(m);
        if (!(s === "alte-tabelle" && e.grund === "alte-tabelle")) {
          e.versuche = (e.versuche || 1) + 1;
          e.grund = s;                        // ggf. jetzt "braucht-dich"
          datenstandPersistieren();
        }
      }
    }
  } finally { outboxLaeuft = false; }
  if (fertig && !still) {
    banner(fertig === 1
      ? "Ein wartender Eintrag wurde ins Brand-Book nachgetragen."
      : fertig + " wartende Einträge wurden ins Brand-Book nachgetragen.");
    listeVeraltet = true;
  }
  // Eskalation: Wiederholen allein ist kein Fortschritt. Ein Eintrag,
  // der einen Tag lang nicht durchkommt, hat meist einen Grund, den
  // nur Andrea kennt (Book umbenannt, in Word offen gelassen, Ordner
  // verschoben). Ohne diese Meldung liefe er still weiter im Kreis.
  if (!outboxGemahnt) {
    const lange = outbox().filter(
      (e) => wartelisteAlterStd(e) >= OUTBOX_MAHNUNG_STD);
    if (lange.length) {
      outboxGemahnt = true;
      if (!wartelisteZeigen())
        banner(lange.length === 1
          ? "Ein Eintrag wartet seit über einem Tag aufs Brand-Book."
          : lange.length + " Einträge warten seit über einem Tag "
            + "aufs Brand-Book.");
    }
  }
  return fertig;
}

// ---------------------------------------------------- Warteliste (v103)
//
// Sichtbar machen, was noch nicht im Brand-Book steht. Banner sind nach
// vier Sekunden weg - wenn ein Eintrag Andreas Zutun braucht, muss sie ihn
// wiederfinden koennen.
//
// WANN sich das Fenster von allein oeffnet, ist die entscheidende Frage:
// bei Andrea ist "Book belegt" der Normalfall, nicht die Ausnahme (sie MUSS
// Word offen haben, um den Pitch zu kopieren). Ein Fenster bei jeder Sperre
// spraenge bei JEDEM Klick auf. Deshalb:
//
//   wartet        nur ein Banner. Das erledigt sich von allein.
//   braucht-dich  Fenster auf. Von allein wird das nichts.
function wartelisteDatum(iso) {
  const t = String(iso || "").slice(0, 10).split("-");
  return t.length === 3 ? `${t[2]}.${t[1]}.${t[0]}` : "?";
}

// Wie lange ein Eintrag still warten darf, bevor er gemeldet wird.
// Ohne diese Grenze koennte einer wochenlang im Kreis laufen, ohne dass es
// jemandem auffaellt - die Wiederholung allein ist kein Fortschritt.
const OUTBOX_MAHNUNG_STD = 24;

function wartelisteAlterStd(e) {
  const t = Date.parse(String(e.seit || ""));
  return isNaN(t) ? 0 : (Date.now() - t) / 3600000;
}

// abhaken=true nur im Abschnitt "Braucht dich". Im Abschnitt "Wartet" waere
// der Knopf gefaehrlich: dort wuerde Andrea einen Eintrag wegwerfen, der von
// allein durchgegangen waere - genau das stille Auseinanderlaufen, das v103
// abstellt.
function wartelisteZeile(e, abhaken) {
  const d = el("div", "block");
  d.append(el("div", "abschnitt",
    `${e.marke} — ${e.entfernen ? "entfernen: " : ""}${e.aktion}`));
  const alt = wartelisteAlterStd(e);
  d.append(el("div", "stand",
    `${e.datum} · seit ${wartelisteDatum(e.seit)} · ` +
    `${e.versuche} Versuch${e.versuche === 1 ? "" : "e"}` +
    (alt >= OUTBOX_MAHNUNG_STD ? ` · ⚠ wartet seit über ${Math.floor(alt / 24)} Tag(en)` : "")));
  // v234 (N3): warum er wartet - die alte Antwort-Tabelle im Book
  if (e.grund === "alte-tabelle") d.append(el("div", "stand",
    "Wartet auf die neue Antwort-Tabelle (Gespräch · Interesse · Absage) im Brand-Book."));
  if (abhaken) {
    const knoepfe = el("div", "chips");
    // Die einzige Aussage, die Andrea hier ehrlich treffen kann: nicht
    // "ist erledigt", sondern "ich habe es selbst ins Word geschrieben".
    // Die App kann das nicht sehen - ohne diesen Knopf bliebe der Eintrag
    // fuer immer stehen.
    // Ein LOESCH-Auftrag (e.entfernen) verlangt das Gegenteil (Großtest,
    // Codex F4-F2): vorher stand auch dort "im Word eingetragen" / "steht im
    // Brand-Book" - wer der Anleitung folgte, bestaetigte genau verkehrt.
    const weg = el("button", "chip", e.entfernen
      ? "Hab ich im Word gelöscht" : "Hab ich im Word eingetragen");
    weg.onclick = () => {
      if (!confirm(`„${e.aktion}“ vom ${e.datum} bei „${e.marke}“` +
          "\naus der Warteliste nehmen?\n\n" +
          (e.entfernen
            ? "Nur bestätigen, wenn die Zeile im Brand-Book NICHT mehr steht. "
            : "Nur bestätigen, wenn die Zeile wirklich im Brand-Book steht. ") +
          "Die App kann das nicht nachprüfen.")) return;
      outboxWeg(e.k);
      sheetWarteliste();
    };
    knoepfe.append(weg);
    d.append(knoepfe);
  }
  return d;
}

function sheetWarteliste() {
  const alle = outbox();
  const dringend = alle.filter((e) => e.grund === "braucht-dich");
  const laufend = alle.filter((e) => e.grund === "laeuft");
  const wartend = alle.filter((e) =>
    e.grund !== "braucht-dich" && e.grund !== "laeuft");
  const wrap = el("div");

  if (!alle.length) {
    wrap.append(abschnitt("Nichts offen",
      el("div", "stand",
        "Alle Einträge stehen im Brand-Book. Hier taucht nur auf, was noch "
        + "nicht angekommen ist.")));
  }
  if (dringend.length) {
    wrap.append(abschnitt("Braucht dich",
      el("div", "stand", dringend.some((e) => e.entfernen)
        ? "Bitte im Word von Hand eintragen bzw. (bei „entfernen:“) löschen "
          + "und hier abhaken."
        : "Bitte im Word von Hand eintragen und hier abhaken."),
      erklaerung("Braucht dich", "Das trägt sich nicht von allein nach — "
        + "meistens fehlt das Brand-Book oder die Pitch-Historie-Tabelle darin."),
      ...dringend.map((e) => wartelisteZeile(e, true))));
  }
  // Eigener Abschnitt, nicht unter "Wartet" (A5-Fix, 22.09.): diese
  // Eintraege sind KEIN Rueckstand, sie werden gerade geschrieben. Unter
  // der Ueberschrift "Das Brand-Book ist in Word geoeffnet" stuende bei
  // jedem normalen Klick fuer zwei Netz-Runden eine falsche Erklaerung.
  if (laufend.length) {
    wrap.append(abschnitt("Wird gerade übertragen",
      el("div", "stand",
        "Diese Einträge sind gerade auf dem Weg ins Brand-Book. Wenn die "
        + "App dabei geschlossen wird, holt sie es beim nächsten Öffnen "
        + "automatisch nach."),
      ...laufend.map((e) => wartelisteZeile(e, false))));
  }
  if (wartend.length) {
    const nachtragen = el("button", "chip", "Jetzt nachtragen");
    nachtragen.onclick = async () => {
      // Backlog 18 (v174): Laeuft schon ein automatischer Durchlauf, gab
      // outboxAbarbeiten() bisher wortlos 0 zurueck - der Knopf tat nichts
      // und sagte nichts. Andrea drueckt dann ein zweites Mal.
      //
      // Der Guard sitzt HIER und nicht in outboxAbarbeiten(): dessen
      // Rueckgabewert 0 heisst dreierlei ("laeuft schon", "nichts wartet",
      // "nichts geschafft"), und die uebrigen Aufrufer sind alle
      // Hintergrundlaeufe ohne await, denen der Unterschied egal ist. Nur
      // dieser eine Klick braucht eine Antwort - also bekommt nur er den
      // Guard, statt den Rueckgabewert fuer alle umzubauen.
      if (outboxLaeuft) {
        banner("Die App trägt gerade schon nach — einen Moment. " +
          "Nichts geht verloren.");
        return;
      }
      nachtragen.disabled = true;
      await outboxAbarbeiten(true);
      sheetWarteliste();
    };
    const zeile = el("div", "chips");
    zeile.append(nachtragen);
    // Fund a (25.11.): warten ALLE nur auf die neue Antwort-Tabelle, passt
    // "in Word geoeffnet" nicht. Gemischt: der Satz je Zeile erklaert es.
    const nurAlteTabelle = wartend.every((e) => e.grund === "alte-tabelle");
    wrap.append(abschnitt("Wartet aufs Brand-Book",
      el("div", "stand", nurAlteTabelle
        ? "Im Brand-Book steht noch die alte Antwort-Tabelle (Positiv/Negativ). "
          + "Die App trägt es automatisch nach, sobald dort die neue Tabelle "
          + "(Gespräch · Interesse · Absage) steht. Nichts geht verloren."
        : "Das Brand-Book ist gerade in Word geöffnet oder nicht erreichbar. "
        + "Die App trägt es automatisch nach, sobald es frei ist — beim "
        + "nächsten Wechsel zurück in die App. Nichts geht verloren."
        + BOOK_BELEGT_TIPP),
      zeile, ...wartend.map((e) => wartelisteZeile(e, false))));
  }
  sheetOeffnen("Warteliste", wrap);
}

// Fenster nur aufmachen, wenn gerade kein anderes Sheet offen ist.
// sheetOeffnen() raeumt das vorhandene weg - mitten in einem Formular waere
// das genau der Griff, den v95 fuer render() schon unterbunden hat.
function wartelisteZeigen() {
  if (document.getElementById("schleier")) return false;
  sheetWarteliste();
  return true;
}

// Eine Warteschlange JE BOOK-DATEI (v96). bookHistorie() macht Lesen ->
// Aendern -> Schreiben; ueberlappen zwei Aufrufe, lesen beide denselben
// Ausgangsstand und der letzte Schreiber gewinnt.
//
// Das ist kein Randfall: "Erledigt" zeichnet das Sheet an Ort und Stelle neu
// und blendet "Rueckgaengig" direkt darunter ein - zwei Taps im Abstand von
// einer Sekunde, ohne den Bildschirm zu verlassen. Auf Andreas Mobilnetz
// dauert ein docx-Rundlauf laenger als das. Dann suchte das Entfernen die
// Zeile in einer Datei, in der sie noch gar nicht stand, meldete
// "bitte von Hand entfernen" - und der erste Upload schrieb sie hinterher
// doch hinein. Datenstand richtig, Word mit Geisterzeile, und der naechste
// PC-Import holte das zurueckgenommene Ereignis wieder herein.
// Gefunden im Athena-Lauf 08.09.: von vier Ereignissen blieb eines im Book.
//
// Kein Lock, nur eine Kette: der Klick wird weiterhin SOFORT quittiert
// (kein await), die Schreibvorgaenge laufen nur nicht mehr gleichzeitig.
// Gekettet wird pro Pfad, nicht global - zwei verschiedene Marken sollen
// sich nicht gegenseitig ausbremsen.
const bookKette = new Map();

// Der EINZIGE Weg, an einer Marke am Book zu schreiben. Klicks
// (bookHistorieMelden) und Nacharbeit (outboxAbarbeiten) laufen beide
// hier durch, sonst haelt die Kette nur die Haelfte zusammen.
//
// Geschluesselt auf den MARKENNAMEN, nicht auf bookPfad(). Zwei Gruende:
//   1. bookPfad() liest m.brandrating.rating und knallt bei einer Marke,
//      die nur in der Pitchliste steht und kein Brandrating hat - Andreas
//      "Onelife" ist genau so eine. Die Schutzpruefung dagegen sitzt in
//      bookHistorie(); ein bookPfad() DAVOR springt ueber sie hinweg.
//      (Gefunden 08.09. beim Gegenlesen von v96, vor dem Ausliefern.)
//   2. Der Pfad aendert sich beim Rating-Wechsel, die Marke nicht. Auf den
//      Pfad geschluesselt wuerde die Kette dabei aufreissen und genau die
//      zwei Schreibvorgaenge entkoppeln, die sie zusammenhalten soll.
//
// .catch: ein Fehlschlag darf die Kette nicht abreissen lassen, sonst
// wuerde jeder weitere Schreibvorgang auf diese Marke still verschluckt.
function bookKettig(m, tun) {
  const kette = schluessel(m.name);
  const lauf = (bookKette.get(kette) || Promise.resolve()).then(tun);
  bookKette.set(kette, lauf.catch(() => {}));
  return lauf;
}

// Markenname -> Anzahl laufender KLICK-Schreibvorgaenge. Gezaehlt, nicht
// nur gesetzt: ein Erledigt-Klick und ein Kerninfos-Nachzug koennen auf
// derselben Marke gleichzeitig unterwegs sein, und der erste, der fertig
// wird, darf den zweiten nicht abmelden.
//
// Nur fuer die DIREKTEN Wege (Klick). Die Nacharbeit in outboxAbarbeiten()
// braucht das nicht: dort steht der Auftrag bereits in der Warteliste und
// wird von Guard 4 ohnehin gesehen.
const bookImFlug = new Map();

function bookImFlugKettig(m, tun) {
  const k = schluessel(m.name);
  bookImFlug.set(k, (bookImFlug.get(k) || 0) + 1);
  // Der Merker faellt, sobald der Word-Vorgang durch ist - egal ob er
  // geklappt hat. Beim Fehlschlag uebernimmt die Warteliste (outboxAufnehmen
  // in den Fehlerzweigen), und ab da sieht Guard 4 den Auftrag regulaer.
  const ab = () => {
    const n = (bookImFlug.get(k) || 1) - 1;
    if (n > 0) bookImFlug.set(k, n); else bookImFlug.delete(k);
  };
  const lauf = bookKettig(m, tun);
  lauf.then(ab, ab);   // kein .finally: diese Datei bleibt bewusst konservativ
  return lauf;
}

// Ereignis nachtragen und nur dann etwas sagen, wenn es etwas zu sagen
// gibt. Laeuft absichtlich NEBEN dem Speichern (kein await): der Erledigt-
// Knopf soll nicht auf den Word-Upload warten.
function bookHistorieMelden(m, datum, aktion, entfernen) {
  // A5-Fix (22.09.): Der Nachholauftrag entsteht HIER - VOR dem ersten
  // Netzzugriff - und nicht mehr nur im Fehlerzweig. Vorher galt: stirbt
  // die App zwischen Speichern und Word-PUT, ueberspringt sie den
  // Fehlerzweig, und es gab kein Ereignis, das den Nachtrag ausloest.
  // Datenstand und Word liefen dauerhaft auseinander, unbemerkt
  // (A5/24.6, 9 von 9 Laeufen belegt).
  //
  // "laeuft" statt "wartet": outboxAbarbeiten() greift nur "wartet" auf,
  // waehrend dieser Vorgang schreibt, soll kein zweiter Schreiber auf
  // dieselbe Zeile los. Beim naechsten App-Start wird daraus "wartet"
  // (datenstandLaden) - genau das ist der Nachholauftrag nach einem Tod.
  //
  // outboxAufnehmen() persistiert selbst. Weil der Aufrufer seine
  // Aenderung vorher synchron in denselben Datenstand geschrieben hat,
  // traegt EIN Schreibvorgang beides.
  const k = outboxSchluessel(m, datum, aktion, entfernen);
  const rev = outboxAufnehmen(m, datum, aktion, entfernen, "laeuft");
  bookImFlugKettig(m, async () => {
    // Erst den eigenen Stand sichern, dann ins Word (A11, 22.09.):
    // sonst kann die Zeile im Book stehen, waehrend die App nichts davon
    // weiss. Kostet keinen zusaetzlichen Schreibvorgang.
    await persistRuhe();
    const s = await bookHistorie(m, datum, aktion, entfernen);
    if (s === "ok") {
      outboxWeg(k, rev);
      banner(entfernen
        ? "„" + aktion + "“ auch im Brand-Book wieder entfernt."
        : "„" + aktion + "“ auch in die Pitch-Historie im Brand-Book eingetragen.");
      // Das Book war frei - guter Moment, den Rest der Warteschlange
      // gleich mit abzuarbeiten.
      outboxAbarbeiten();
    } else if (s === "dublette") {
      // Bewusst gemeldet statt still uebergangen: der Nutzer soll wissen,
      // dass sein Klick nichts geschrieben hat - und warum.
      outboxWeg(k, rev);
      banner("„" + aktion + "“ stand am " + datum + " schon im Brand-Book — " +
        "nicht doppelt eingetragen.");
    } else if (s === "wartet" || s === "nicht-bereit") {
      // Kern von v103: es wird NICHTS zurueckgenommen. Der Eintrag steht im
      // Datenstand und wartet auf seinen Weg ins Book. Andrea muss nichts
      // von Hand machen und nichts noch einmal antippen.
      outboxFehler(m, datum, aktion, entfernen, "wartet", undefined, undefined, rev);
      banner(s === "nicht-bereit"
        ? "„" + aktion + "“ ist eingetragen. Keine Verbindung zum Brand-Book — "
          + "wird nachgetragen, sobald du wieder angemeldet bist."
        : entfernen
        ? "„" + aktion + "“ wird aus dem Brand-Book entfernt, sobald es frei ist."
        : "„" + aktion + "“ ist eingetragen. Das Brand-Book ist gerade belegt — "
          + "wird automatisch nachgetragen." + BOOK_BELEGT_TIPP);
    } else if (s === "braucht-dich") {
      // Von allein wird das nichts: Book geloescht, umbenannt, oder die
      // erwartete Tabelle fehlt (Andreas handgepflegte Books).
      // Richtungsabhaengig (v88): beim Entfernen "ergaenzen" zu sagen war
      // genau verkehrt herum.
      outboxFehler(m, datum, aktion, entfernen, "braucht-dich", undefined, undefined, rev);
      // Fenster auf, wenn moeglich - sonst haette sie genau einen
      // Banner lang Zeit, das mitzubekommen.
      if (wartelisteZeigen()) return;
      banner(entfernen
        ? "„" + aktion + "“ wurde im Brand-Book nicht gefunden — " +
          "dort bitte von Hand entfernen."
        : "Brand-Book konnte nicht nachgetragen werden — " +
          "die Pitch-Historie dort bitte von Hand ergänzen.");
    } else if (s === "kein-book") {
      // Die Marke hat gar kein Book. Weiter still - das ist ein normaler
      // Zustand, kein Fehler. Der Vorab-Auftrag muss aber weg, sonst
      // stuende er fuer immer in der Warteliste (A5-Fix, 22.09.).
      outboxWeg(k, rev);
    }
  });
}

// Template nach Rating kopieren (A bzw. B-C; D = Archiv, kein Template).
// GET + PUT statt Graph-copy: copy antwortet asynchron (202 + Monitor-URL),
// die Templates sind winzig. conflictBehavior=fail: ein vorhandenes Book
// (womoeglich handgeschrieben!) wird NIE ueberschrieben.
// Rueckgabe "neu-leer": Book liegt in OneDrive, aber das Befuellen ging
// schief - lieber ein leeres Book + ehrliche Meldung als gar keins.
// ersetzen=true ("Book aktualisieren"): conflictBehavior=replace statt fail,
// also bewusstes Ueberschreiben. Der Aufrufer stellt sicher, dass das nur
// vor Stufe 2 passiert, wo im Book noch nichts von Hand drinsteht.
// Book in den Ordner des neuen Ratings schieben (v92).
// Graph-PATCH auf parentReference - kein Download/Upload, die Datei-ID
// bleibt und damit auch Andreas Freigaben und Versionsverlauf.
//
// Warum das sein MUSS und nicht nur nett ist: bookPfad() rechnet den
// Ordner aus `bookordner || rating`. Bei Andreas gewachsenen Books ist
// bookordner nicht gesetzt - ein Rating-Wechsel liess den berechneten
// Pfad also mitwandern, die Datei aber nicht. Danach fanden "Book
// oeffnen", "aktualisieren" und "loeschen" nichts mehr, ohne jede
// Meldung. Genau so ist "Besser im Glas" entstanden (gefunden 06.09.).
// "D Brands" mit D1, D2 und D3 anlegen, soweit sie fehlen. 409 = gibt es schon.
// conflictBehavior "fail": ein vorhandener Ordner wird NIE ersetzt.
async function dOrdnerAnlegen() {
  for (const [eltern, name] of [["", "D Brands"], ["/D Brands", "D1"], ["/D Brands", "D2"], ["/D Brands", "D3"]]) {
    const r = await OD.graphRoh(bookBasis() + eltern + ":/children", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, folder: {}, "@microsoft.graph.conflictBehavior": "fail" }) });
    if (!r) return "offline";
    if (!r.ok && r.status !== 409) return "fehler";
  }
  return "";
}
async function bookVerschieben(m, vonOrdner, nachOrdner) {
  if (String(vonOrdner) === String(nachOrdner)) return "gleich";
  if (!bookNameOk(m.name)) return "fehler";             // v176, s. bookNameOk
  const ordnerFehler = /^D[1-3]$/.test(nachOrdner) ? await dOrdnerAnlegen() : "";
  if (ordnerFehler) return ordnerFehler;
  const datei = bookDateiPfad(vonOrdner, m.name);
  const zielPfad = "/drive/root:" + bookBasis().split("root:")[1] +
    "/" + bookOrdnerName(nachOrdner);
  const r = await OD.graphRoh(datei, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ parentReference: { path: zielPfad } }),
  });
  if (!r) return "offline";
  // Ein Verschieben erhoeht bei OneDrive auch den cTag (nachgemessen
  // 14.09.). Bis v153 wurde deshalb hier der Waechter-Merker nachgezogen,
  // sonst meldete er nach JEDEM Rating-Wechsel "in Word geaendert".
  //
  // Seit v154 gibt es diesen Merker nicht mehr: die Marke gilt nach dem
  // Verschieben als "noch nicht gelesen", bis der naechste Import sie
  // geholt hat. Das ist bewusst die teurere, aber ehrliche Richtung - die
  // App behauptet nie, einen Stand gelesen zu haben, den sie nicht kennt.
  // Preis ist ein Download je Rating-Wechsel. Siehe den Block bei der
  // entfallenen Merker-Verwaltung.
  return r.ok ? "verschoben" : r.status === 404 ? "nicht gefunden" : "fehler";
}

// Großtest 04.10., Befund 1: Hat die Marke schon Ereignisse ("Daten pruefen
// -> Brand-Book erstellen", weil das Book fehlte, oder "Book aktualisieren"),
// stand im frischen Book nur die leere Vorlage - der naechste Import hielt
// das fuer "Andrea hat alles geloescht" und setzte die Ereignisse auf 0.
// Deshalb die Historie DIREKT ins neue Dokument, vor dem Upload: eine Datei,
// ein Schreibvorgang. NICHT ueber die Warteliste (erste Fassung): deren
// Antwort-Schluessel ist Marke+Datum, zwei Antworten am selben Tag fielen
// dort zu einer zusammen - Asam Beauty hat genau das (Serie D, 15.09.).
// Antworten werden deshalb ANGEHAENGT, nicht wie in antwortXml ueber das
// Datum zusammengelegt. Pitch/Follow-up laufen ueber historieXml.
async function historieInsNeueBook(puffer, m) {
  const ev = (m.events || []).filter((e) => e && e.datum);
  if (!ev.length) return puffer;
  const zip = await JSZip.loadAsync(puffer);
  const datei = zip.file("word/document.xml");
  if (!datei) return puffer;
  let xml = await datei.async("string"), fehlt = 0;
  for (const e of ev) {
    if (e.typ === "Antwort") {
      const t = antwortTabelle(xml);
      const tbl = t && t.tbl;
      if (!tbl || /<w:tbl[\s>]/.test(tbl.slice(1))) { fehlt++; continue; }
      const zeilen = wordZeilen(tbl);
      if (zeilen.length < 2) { fehlt++; continue; }
      const leer = zeilen.findIndex((z, j) => j > 0 && !wordText(z).trim());
      // v234: derselbe Uebersetzer wie beim Schreiben (antwortZellen).
      // Hat die Vorlage noch die ALTE Tabelle, passt eine Antwort mit Wort
      // (Gespraech/Interesse) nicht hinein: als "X" gelesen wuerde sie beim
      // naechsten Import zur Aenderung - also wie jede unpassende Zeile
      // "fehlt", das Book wird nicht hochgeladen.
      const zz = antwortZellen(m, e.datum, e);
      let werte;
      // Alte Tabelle: Positiv-Spalte direkt gegen "X", NICHT istAltX() - das
      // schliesst X/X (Pruefzustand) aus, die alte Tabelle kann ihn aber
      // genauso darstellen (Codex R2 Fund 12).
      const posX = String(e.positiv || "").trim().toUpperCase() === "X";
      if (t.form === "neu") werte = [e.datum, zz.g, zz.i, zz.a, e.bemerkung || ""];
      else if (!posX && String(e.positiv || "").trim()) { fehlt++; continue; }
      else werte = [e.datum, posX ? "X" : "",    // nur x/X (25.11., K1)
                    String(e.negativ || "").trim().toUpperCase() === "X" ? "X" : "",
                    e.bemerkung || ""];
      const neu = antwortZeileBauen(zeilen[leer > 0 ? leer : zeilen.length - 1], werte);
      if (!neu) { fehlt++; continue; }
      const tblNeu = leer > 0 ? tbl.replace(zeilen[leer], () => neu)
        : tbl.slice(0, -"</w:tbl>".length) + neu + "</w:tbl>";
      xml = xml.replace(tbl, () => tblNeu);
    } else {
      const r = historieXml(xml, e.datum, e.aktion);
      if (r === "dublette") continue;
      if (!r) { fehlt++; continue; }
      xml = r;
    }
  }
  // Passt die Vorlage nicht (sollte bei den zwei Templates nie sein): GAR
  // NICHT hochladen. Eine TEILWEISE gefuellte Historie wuerde der naechste
  // Import fuer vollstaendig halten und die fehlenden Ereignisse loeschen
  // (Codex, Diff-Review Runde 3). Der Aufrufer bricht ab.
  if (fehlt) {
    logZeile("book-historie-unvollstaendig", { marke: m.name, fehlt });
    throw new Error(fehlt + " Eintrag/Einträge der Historie passen nicht in die Vorlage");
  }
  zip.file("word/document.xml", xml);
  return zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" });
}

async function bookErzeugen(m, ersetzen) {
  if (!bookNameOk(m.name)) { banner(BOOK_NAME_HINWEIS); return "fehler"; }
  const tplName = String(m.brandrating.rating).trim() === "A"
    ? "Template Brand-Book A Brand.docx"
    : "Template Brand-Book B-C Brand.docx";
  const tpl = await OD.graphRoh(`${bookBasis()}/${tplName}:/content`);
  if (!tpl || !tpl.ok) return "fehler";
  let inhalt = await tpl.arrayBuffer(), gefuellt = true;
  try {
    if (typeof JSZip === "undefined") throw new Error("jszip.min.js fehlt");
    inhalt = await docxBefuellen(inhalt, bookWerte(m));
  } catch (_) {
    gefuellt = false; // Original-Template hochladen, Platzhalter bleiben drin
  }
  // Historie getrennt vom Befuellen: scheitert SIE, wird nichts hochgeladen -
  // auch nicht bei "Book aktualisieren" (replace). Ein Book ohne die Historie
  // der Marke loescht sie beim naechsten Import (Codex, Diff-Review Runde 3).
  if ((m.events || []).length) {
    try {
      if (typeof JSZip === "undefined") throw new Error("jszip.min.js fehlt");
      inhalt = await historieInsNeueBook(inhalt, m);
    } catch (fehler) {
      banner("⚠ Brand-Book NICHT angelegt — die Historie ließ sich nicht "
             + "eintragen (" + fehler.message + "). Bitte Tobias Bescheid geben.");
      return "fehler";
    }
  }
  const neu = await OD.graphRoh(
    bookPfad(m) + ":/content?@microsoft.graph.conflictBehavior=" +
      (ersetzen ? "replace" : "fail"),
    { method: "PUT", body: inhalt,
      headers: { "Content-Type": DOCX_TYP } });
  const erg = !neu ? "fehler" : neu.status === 409 ? "existiert"
       : neu.ok ? (gefuellt ? "neu" : "neu-leer") : "fehler";
  return erg;
}

// Datenteil Stufe 1 (pur, testbar in test_kadenz.js): NUR der Erledigt-
// Haken wie im Excel-Blatt - kein Pitchlisten-Eintrag mehr (seit v42,
// der kommt mit Stufe 2). Der Stand davor wandert nach letztesBook,
// damit Rückgängig ihn wiederherstellen kann.
// ordner: wo die Datei liegt, falls nicht im Rating-Ordner (v191: ein schon
// vorhandenes Book in "Kundenaufträge", gefunden von "Daten pruefen").
function bookErstelltDaten(m, bookNeu, jetzt, ordner) {
  datenstand.letztesBook = { name: m.name, zeit: jetzt, stufe: 1, bookNeu,
    vorher: m.brandrating.brandbook || "" };
  m.brandrating.brandbook = "✔️";
  logZeile("book-stufe1", { marke: m.name, ...logMehr({ bookNeu }) });
  // Ordner festhalten, in dem die Datei jetzt liegt - ein spaeteres
  // Rating-Update darf den Zugriff darauf nicht verlieren (siehe bookPfad)
  // bookOrdner(): genau dorthin hat bookErzeugen() geschrieben (bookPfad).
  m.bookordner = ordner || bookOrdner(m);
  // quelle mitsetzen (v127, gefunden 15.09. an Andreas echtem Stand):
  // Bis hierher fuellte NUR der PC-Import dieses Feld. Der Bestandswaechter
  // in "Daten pruefen" liest aber `haken && !m.quelle` als "es gibt keine
  // Datei" - also meldete die App jedes Book, das sie SELBST angelegt hatte,
  // als Abweichung, bis der naechste PC-Import lief. Am 15.09. waren das
  // fuenf Marken (Blaupunkt Smart Ring, Omoria, Renpho, Ultrahuman,
  // ringconn); die Dateien lagen alle sauber im OneDrive.
  //
  // Format ohne Endung wie beim Import ("Brand-Book Landpark") - so trifft
  // auch der kerninfos-Zugriff in markenFilter().
  m.quelle = "Brand-Book " + m.name;
  listeVeraltet = true;
}

// Datenteil Stufe 2 "Brand-Book befüllt": Pitchlisten-Eintrag OHNE
// Termin (Andreas Workflow Schritt 7: Startdatum vergibt Andrea manuell,
// erst dann laeuft die 5/5/10/90-Kadenz).
function bookBefuelltDaten(m, jetzt) {
  datenstand.letztesBook = { name: m.name, zeit: jetzt, stufe: 2,
    pitchNeu: !m.pitchliste };
  // Verwaiste Marke? Dann steht hier "haengt: false" - und genau das war
  // der Verlust vom 11.09. (v108). Ohne diese Zeile blieb er unbelegbar.
  logZeile("book-stufe2", { marke: m.name,
    ...logMehr({ haengt: (datenstand.marken || []).includes(m) }) });
  if (!m.pitchliste) {
    m.pitchliste = { rating: m.brandrating.rating,
      kategorie: m.brandrating.kategorie || "", status: "",
      letzter_kontakt: "", naechste_aktion: "Pitch",
      datum_naechste_aktion: "", zaehler: "0", kooperation: "",
      geaendert: jetzt, erstellt: jetzt };
  }
  listeVeraltet = true;
}

// Rückgängig (eine Ebene): Stufe 2 nimmt den Pitchlisten-Eintrag zurueck,
// Stufe 1 den Haken + das frisch kopierte Book. Graph-DELETE landet im
// OneDrive-Papierkorb - Books mit Inhalt werden nie hart geloescht.
async function bookRueckgaengig(m, lb) {
  logZeile("book-rueckgaengig", { marke: m.name, stufe: lb.stufe,
    ...logMehr({ haengt: (datenstand.marken || []).includes(m) }) });
  // Nur den AKTUELLEN Ruecknahmepunkt einloesen (Codex 26.09.) - ein
  // Knopf aus einem alten Sheet darf keinen neueren wegraeumen.
  if (datenstand.letztesBook !== lb) return false;
  if (lb.stufe === 2) {
    if (lb.pitchNeu) m.pitchliste = null;
  } else {
    if (lb.bookNeu) {
      // v176: erst BESTAETIGT loeschen, dann den Merker. Bis v175 lief das
      // DELETE ohne await - bei offenem Word blieb die Datei liegen,
      // waehrend die App sie vergass (Backlog 19).
      const fehler = await bookEntfernen(m);
      if (fehler) { banner(fehler); return false; }
      delete m.bookordner;
      delete m.quelle;          // Gegenstueck zu bookErstelltDaten (v127):
                                // ohne das behauptet die App weiter, es gebe
                                // eine Datei, die sie gerade geloescht hat
      // Der Waechter braucht hier nichts mehr: ohne Datei im Listing
      // meldet er die Marke gar nicht erst (v154).
    }
    m.brandrating.brandbook = lb.vorher;
    if (lb.pitchNeu) m.pitchliste = null; // Altformat vor v42 (eine Stufe)
  }
  // Nach dem Warten: nur den eigenen Punkt austragen - ist inzwischen ein
  // neuer entstanden, gehoert er einer anderen Aktion.
  if (datenstand.letztesBook === lb) delete datenstand.letztesBook;
  listeVeraltet = true;
  datenstandPersistieren();
  return true;
}

// Nach jeder App-Änderung: aufs Gerät (IndexedDB) + still nach OneDrive.
// Schlägt OneDrive fehl (offline), gleicht datenstandLaden() beim nächsten
// Laden mit Netz automatisch ab (Gerät neuer als Cloud → Rücksicherung).
//
// SERIALISIERT (v128, Backlog 5). Vorher konnten 23 Aufrufer gleichzeitig
// loslaufen; zwei PUTs unterwegs, und wenn die Antworten vertauscht
// ankommen, steht in der Cloud der ÄLTERE Stand - während das Gerät den
// neueren hat und beide sich für aktuell halten. Die Kette laesst immer nur
// einen Lauf zu. `.catch` davor: ein Fehlschlag darf die Kette nicht
// dauerhaft blockieren, sonst sichert die App nach dem ersten Offline-Moment
// nie wieder.
let persistKette = Promise.resolve();

// Jeder Schreiber auf datenstand.json muss hier durch - sonst ist es keine
// Serialisierung, sondern nur eine halbe. Zweiter Schreiber ist der
// Auto-Abgleich in datenstandLaden() ("Geraet neuer als Cloud"), der bis
// v127 ganz ohne await danebenherlief.
function persistKettenLauf(fn) {
  // Der Aufrufer bekommt SEINEN Lauf zurueck, die Kette bekommt eine
  // beruhigte Fassung davon. Ohne die Trennung (Codex 16.09., Fund 3) blieb
  // die Rejection des AKTUELLEN Laufs unbehandelt, wenn kein weiterer Aufruf
  // mehr kam - das vorgeschaltete .catch deckt nur den VORHERIGEN ab.
  const lauf = persistKette.catch(() => {}).then(fn);
  persistKette = lauf.catch(() => {});
  return lauf;
}

function datenstandPersistieren() {
  // v177: NICHT die Funktion direkt uebergeben. persistKettenLauf ruft
  // .then(fn) - fn bekaeme das Ergebnis des VORIGEN Laufs als Argument, und
  // seit v177 ist das erste Argument `still`: nach jedem erfolgreichen
  // Speichern waere Andreas "Eingetragen" verschwunden (Codex, Diff-Review).
  return persistKettenLauf(() => datenstandSchreibenEinmal(false));
}

// v177: Speichern fuer den Import - ohne "Eingetragen"-Banner. Bis v176
// kam es bei fast jeder Rueckkehr, weil jeder eigene Book-Schreibvorgang
// den cTag aendert und der Import nur den Merker nachzieht (S6-Szenario
// rueckkehr_serie). Pro Auftrag, nicht global: Andrea kann waehrenddessen
// selbst speichern und soll ihre Bestaetigung behalten (Codex).
function importSpeichern() {
  return persistKettenLauf(() => datenstandSchreibenEinmal(true));
}

// Warten, bis alles bereits Eingereihte durch ist - OHNE selbst zu
// schreiben (A11, 22.09.). Die Kette laeuft der Reihe nach; wer auf ihr
// aktuelles Ende wartet, weiss danach, dass jeder vorher angestossene
// Schreibvorgang fertig ist.
//
// Wozu: Die drei Melder legen ihren Nachholauftrag an und schreiben danach
// ins Word, ohne das lokale Speichern abzuwarten - Absicht, der Klick soll
// nicht am Upload haengen. Stirbt die App aber NACH dem Word-PUT und VOR
// dem lokalen Schreibvorgang, steht die Zeile im Word und die App weiss
// nichts davon (Gegenrichtung zu A5, benannt von GPT am 22.09.).
//
// Das Warten sitzt INNERHALB der Schreibkette, nicht vor dem Klick: die
// Nutzerin bekommt ihre Quittung weiterhin sofort, nur der Word-Upload
// stellt sich hinten an. Er braucht davor ohnehin zwei Netz-Runden - der
// lokale Weg schreibt in Millisekunden.
function persistRuhe() {
  return persistKette.catch(() => {});
}

// Backlog 33b (Tobias, 18.09.): *"Ich gehe mal davon aus, dass wenn wir Daten
// auf OneDrive schreiben, es eine Art Handshake gibt, wo Informationen
// getauscht werden. Das gleiche wie bei eTag und cTag."* Stimmt - MSAL haelt
// das angemeldete Konto ohnehin, wir haben es nur nie mitgeschrieben.
//
// Genommen wird die homeAccountId, NICHT die Mailadresse: sie ist stabil,
// auch wenn das Konto umbenannt wird. Der Name faehrt nur mit, damit die
// Warnung unten sagen kann, WESSEN Stand da angetippt wurde - "gehoert zu
// einem anderen Konto" ohne Namen laesst einen ratlos zurueck.
function kontoKennung() {
  const k = typeof OD !== "undefined" && OD.konto();
  return k ? { id: k.homeAccountId, name: k.username || k.name || "" } : null;
}

// Setzt den Stempel auf den GLOBALEN Datenstand, nicht auf eine Kopie.
// Zwei Aufrufer: der normale Schreibweg und "Jetzt sichern" - der geht an
// datenstandSchreibenEinmal() vorbei und haette sonst ungestempelt
// geschrieben. Ein Stempel, den nur einer der beiden Wege setzt, ist
// schlechter als keiner: dann heisst "kein Stempel" mal alt und mal fremd.
//
// NICHT angemeldet -> alter Stempel bleibt stehen. Die Daten gehoeren
// weiterhin dem, dem sie vorher gehoert haben; ihn hier zu loeschen wuerde
// die Herkunft vernichten, genau wenn man sie am noetigsten braucht.
// Gehoert ein geladener Datenstand zu einem FREMDEN Konto?
// Gibt das fremde Konto zurueck, sonst null. Eigene Funktion, damit die
// Entscheidung pruefbar ist - in backupLaden() steckt sie in einem
// Dateidialog-Callback und liesse sich nur ueber den Quelltext erahnen.
//
// null (= durchlassen) in drei Faellen, und alle drei mit Absicht:
//   1. nicht angemeldet       -> keine Vergleichsbasis. Eine Warnung, die
//                                nur "weiss nicht" heisst, erzieht zum
//                                Wegklicken.
//   2. Datei ohne Stempel     -> vom PC-Werkzeug geschrieben oder aelter
//                                als v135. Ein Abbruch wuerde hier JEDES
//                                heute existierende Backup entwerten.
//   3. gleiche Kennung        -> der Normalfall.
// Verglichen wird die homeAccountId, nicht der Name: der kann sich aendern,
// ohne dass es ein anderes Konto waere.
function kontoFremd(d) {
  const meins = kontoKennung();
  const dessen = d && d.konto && d.konto.id ? d.konto : null;
  if (!meins || !dessen) return null;
  return dessen.id === meins.id ? null : dessen;
}

function kontoStempeln() {
  const k = kontoKennung();
  if (k && datenstand) datenstand.konto = k;
}

// still (v177): nur das ERFOLGS-Banner entfaellt - fuer die Speicher-
// vorgaenge des Imports, der selbst berichtet. Jeder Fehlschlag bleibt laut.
async function datenstandSchreibenEinmal(still) {
  // Großtest 04.10., Befund 9: Dieses Geraet zeigt einen AELTEREN Stand als
  // OneDrive (der Geraetespeicher hatte ein Speichern abgelehnt, die App
  // wurde danach ohne OneDrive gestartet). Wuerde jetzt gespeichert, bekaeme
  // der alte Stand den neueren Stempel und ueberschriebe beim naechsten
  // Abgleich den neueren in OneDrive - der dort stehende Eintrag waere weg.
  // Deshalb nichts schreiben und laut sagen, bis OneDrive wieder erreichbar
  // ist (Tobias 04.10.: "Warnen + Eintragen sperren"). Kurzschluss: ohne
  // Merker wird datenstandQuelle gar nicht angefasst (Pruefstaende).
  if (geraetStandGesperrt()) {
    banner("⚠ NICHT gespeichert — auf diesem Gerät liegt ein älterer Stand "
      + "als in OneDrive. Bitte mit Internet die App neu öffnen, dann "
      + "erneut eintragen.");
    return false;
  }
  // EINE Referenz für beide Schreibwege (Backlog 5, Codex 11.09.). Vorher
  // stand hier zweimal die globale `datenstand`, mit einem `await`
  // dazwischen - taucht backupLaden() in diesem Fenster ein anderes Objekt
  // unter, bekommt das Geraet den alten und die Cloud den neuen Stand.
  // Zeitstempel ZUERST aufs globale Objekt - datenstandUebernehmen()
  // vergleicht dagegen und wuerde sonst einen fremden Stand durchlassen.
  datenstand.geaendert = stempelJetzt();   // v180: mit Millisekunden
  datenstand.geaendert_von = "Cockpit-App";
  kontoStempeln();
  // Dann eine KOPIE, nicht nur dieselbe Referenz (Codex 16.09., Fund 1):
  // `const` haelt die Referenz fest, nicht den Inhalt. Mutiert ein Aufrufer
  // das Objekt waehrend des Graph-PUT, hat IndexedDB laengst eine Kopie von
  // vorher - Geraet und Cloud liefen doch wieder auseinander. Der Klon ist
  // die einzige Art, "beide bekommen dasselbe" wirklich zu garantieren.
  //
  // JSON-Rundlauf statt structuredClone, aus zwei Gruenden:
  //  1. Es ist die EHRLICHERE Kopie. Der Datenstand geht als JSON raus und
  //     wird als JSON gespeichert - der Rundlauf klont genau das, was
  //     ankommt. structuredClone wuerde z.B. ein Date-Objekt als Date
  //     erhalten, im PUT stuende trotzdem ein String.
  //  2. structuredClone waere die EINZIGE moderne API in dieser Datei
  //     (nachgezaehlt 16.09.: kein ?., kein ??, kein replaceAll). Der Code
  //     ist bewusst konservativ - Andreas Geraet ist nicht ausgemessen.
  // ~100 KB, das kostet rund eine Millisekunde.
  const stand = JSON.parse(JSON.stringify(datenstand));
  // Was tatsächlich rausgeht (v108). Die Markenzahl ist der billigste
  // Hinweis auf einen Objekttausch: sie ändert sich, wenn ein anderer
  // Stand untergeschoben wurde.
  logZeile("stand-gespeichert", { marken: (stand.marken || []).length,
    ...logMehr({ geaendert: stand.geaendert,
                 sheet: Boolean(document.getElementById("schleier")) }) });
  // Ob das GERAET den Stand hat, muss man wissen - bisher wurde der Fehler
  // verschluckt und die App meldete trotzdem "gesichert auf Gerät"
  // (Codex 16.09., Fund 2; kein v128-Fehler, der stand vorher schon drin).
  let aufGeraet = true;
  try { await idbSchreib("datenstand", stand); } catch (_) { aufGeraet = false; }
  // v234 (Punkt 84): der EINE Schreibweg nach OneDrive (cloudStandSchreiben)
  const ok = typeof OD !== "undefined" && await cloudStandSchreiben(stand);
  // Befund 9: OneDrive hat ihn, das Geraet nicht -> Geraetestand ist ab jetzt
  // aelter. Merken (ueberlebt den Neustart), bis das Geraet wieder mitkommt.
  if (ok && !aufGeraet) einst.geraetVeraltet = stand.geaendert;
  else if (aufGeraet && einst.geraetVeraltet) delete einst.geraetVeraltet;
  if ((ok && !aufGeraet) || aufGeraet) {
    try { localStorage.setItem(EINST_KEY, JSON.stringify(einst)); } catch (_) {}
  }
  // Ehrlich melden (Tobias 04.09.): "folgt beim naechsten Abgleich" war eine
  // beruhigende Unwahrheit - fehlt der Ordner, folgt nie etwas. Andreas
  // Eintraege lagen wochenlang nur im Geraetespeicher.
  // Der Banner bleibt (sofortige Rueckmeldung), die KARTE ist das Gedaechtnis
  // dazu: vier Sekunden reichen nicht, das hat der 04.09. gezeigt.
  // v181 (Backlog 42, Stoerung 1): Steht die Karte "Nur auf diesem Geraet"
  // schon, wiederholt der STILLE Import-Speicher den gleichen Hinweis nicht
  // bei jeder Rueckkehr. Andreas eigenes Speichern bleibt immer laut, und
  // "NICHT gespeichert" (auch Geraet versagt) ebenfalls.
  const karteStandSchon = Boolean(einst.cloudFehlt);
  wolkeMerken(ok);
  // Ehrlich melden (Tobias 04.09.) - jetzt auch für den Fall, dass der
  // GERÄTESPEICHER versagt hat. "Nur auf dem Gerät" war dann eine
  // beruhigende Unwahrheit: in Wahrheit lag der Eintrag NIRGENDWO.
  if (!(still && ok && aufGeraet) &&
      !(still && !ok && aufGeraet && karteStandSchon)) banner(ok && aufGeraet
    ? "Eingetragen — gesichert auf Gerät + OneDrive."
    : ok ? "⚠ Nur in OneDrive! Gerätespeicher hat abgelehnt — "
           + "bei schlechtem Netz kann der Eintrag fehlen."
    : aufGeraet && (konfliktOffen || fremderStand)
      ? "⚠ Nur auf dem Gerät gespeichert, bis entschieden ist, welcher Stand gilt."
    : aufGeraet ? "⚠ Nur auf dem Gerät! OneDrive-Ordner nicht erreichbar — "
                  + "Datenbank-Ordner in den Einstellungen prüfen."
    : "⚠ NICHT gespeichert — weder auf dem Gerät noch in OneDrive. "
      + "Bitte den Eintrag merken und die App neu laden.");
  // Ehrliche Rueckmeldung fuer Aufrufer, die auf dem Erfolg AUFBAUEN
  // (S5b, 20.09.). Bis dahin gab die Funktion nichts zurueck - der
  // Import haette seinen Merker auch nach einem gescheiterten Speichern
  // gesetzt und das Book als erledigt abgehakt. Codex hatte genau davor
  // gewarnt: "await datenstandPersistieren() muss bestaetigten Erfolg
  // bedeuten".
  //
  // Gemeldet wird `ok`, also ONEDRIVE - nicht der Geraetespeicher. Der
  // Merker behauptet "diese Fassung ist importiert"; das gilt nur, wenn
  // der Datenstand dort liegt, wo ihn alle lesen. Nur-auf-dem-Geraet
  // waere eine Behauptung ueber einen Stand, den sonst niemand sieht.
  return ok;
}

// IndexedDB-Minimum: eine DB "cockpit", ein Key-Value-Store "kv".
// ponytail: kein Schema je Marke - der ganze Datenstand ist ein Eintrag
// (~100 KB). Aufteilen erst, wenn Einzel-Updates in Phase 5 wehtun.
function idb() {
  return new Promise((ok, nein) => {
    const req = indexedDB.open("cockpit", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("kv");
    req.onsuccess = () => ok(req.result);
    req.onerror = () => nein(req.error);
  });
}
function idbLies(schluessel) {
  return idb().then((db) => new Promise((ok, nein) => {
    const req = db.transaction("kv").objectStore("kv").get(schluessel);
    req.onsuccess = () => ok(req.result);
    req.onerror = () => nein(req.error);
  }));
}
function idbSchreib(schluessel, wert) {
  return idb().then((db) => new Promise((ok, nein) => {
    const tx = db.transaction("kv", "readwrite");
    tx.objectStore("kv").put(wert, schluessel);
    tx.oncomplete = () => ok();
    tx.onerror = () => nein(tx.error);
  }));
}

// Drei Quellen, die neueste gewinnt (Feld "geaendert"):
// Heimnetz (daten/datenstand.json), OneDrive (Graph), Geraet (IndexedDB).
// Frisches von aussen wird aufs Geraet gesichert - so uebersteht der
// Stand Funkloecher und (mit persistentem Speicher) auch Neustarts.
// Der Tausch des globalen datenstand-Objekts - die gefährlichste Zuweisung
// der App. Ein offenes Sheet hält seine Marke per Closure aus dem ALTEN
// Objekt; wird hier getauscht, verändert der nächste Klick eine verwaiste
// Marke, und datenstandPersistieren() schreibt sie nicht mit.
//
// v95 (07.09.) hatte die Prüfung am ANFANG von abgleichBeiRueckkehr().
// Das deckt den Fall nicht ab, dass das Sheet ERST WÄHREND des Ladens
// aufgeht - laden() hängt am Netz, das Fenster ist sekundenlang offen.
// Am 11.09. um 16:25 (Brand "54321") genau so passiert: Erfolgsmeldung aus
// dem neuen Objekt, Pitchlisten-Eintrag in der verwaisten Marke, beim
// Speichern verloren. Deshalb steht die Prüfung jetzt UNMITTELBAR vor der
// Zuweisung - hinter jedem await und damit für ALLE Aufrufer zugleich
// (abgleichBeiRueckkehr, Start). Test: tests/test_v108.js
// ---------------------------------- Markenverlust beim Laden (v136)
// Der Zeitstempel entscheidet, welcher Stand gewinnt - er sagt aber nichts
// darueber, ob der Gewinner auch ALLES enthaelt. Ein Stand, der zwei Marken
// weniger kennt, aber zehn Minuten juenger ist, hat die beiden bisher still
// geschluckt. Ab v136 wird in genau diesem Fall gefragt.
//
// Ausloeser ist bewusst eng (Tobias 18.09.): NUR fehlende Marken, kein
// Schwellwert, kein "irgendein Unterschied". Zwei Staende mit denselben
// Marken, aber verschiedenen Ereignissen, werden NICHT erkannt - das ist die
// bekannte Luecke, kein Versehen. Es wird auch nicht gemerged.
//
// v180 (Backlog 52, Tobias 27.09.): EIN zweiter Ausloeser - GLEICHER Stempel,
// ANDERER Inhalt. Dann hat der Zeitstempel gar nichts entschieden, sondern
// die zufaellige Reihenfolge der Quellen (OneDrive vor Geraet), und die
// verlorene Fassung war die neuere. Mit Millisekunden-Stempeln (stempelJetzt)
// kommt das praktisch nur noch bei Staenden von vor v180 vor. Bewusst
// Frage statt stiller Regel - Tobias: "ja, user fragen".
function gleichstandAnders(a, b) {
  return Boolean(a && b) && String(a.geaendert || "") === String(b.geaendert || "")
    && JSON.stringify(a) !== JSON.stringify(b);
}

// Welche Marken stehen in beiden, aber mit anderem Inhalt? Nur fuer den
// Fragetext - "Kena, Onelife" hilft beim Entscheiden, "irgendwas" nicht.
function markenAnders(a, b) {
  const dort = new Map(((b && b.marken) || []).map((m) => [schluessel(m.name), m]));
  return ((a && a.marken) || []).filter((m) => {
    const x = dort.get(schluessel(m.name));
    return x && JSON.stringify(x) !== JSON.stringify(m);
  }).map((m) => m.name);
}

// Welche Marken hat `b`, die `a` nicht hat? Zurueck kommen NAMEN, nicht
// Schluessel: die Frage muss lesbar sein ("Kena, Onelife"). Verglichen wird
// ueber schluessel() wie ueberall sonst - sonst ist "MyMüsli" eine andere
// Marke als "myMuesli".
function markenFehlen(a, b) {
  const hat = new Set(((a && a.marken) || []).map((m) => schluessel(m.name)));
  return ((b && b.marken) || []).map((m) => m.name)
    .filter((n) => !hat.has(schluessel(n)));
}

// Gibt es unter den Verlierern einen, der dem Gewinner Marken voraus hat?
// Rein (Liste rein, Befund raus), damit test_v136.js das ohne OneDrive und
// ohne DOM pruefen kann.
//
// `verworfen` ist die Liste der Stempel, die schon einmal bewusst abgelehnt
// wurden (einst.standVerworfen). Ohne sie faengt die Frage an zu pingpongen:
// waehlt sie den aelteren Stand, wird der neu gestempelt und gewinnt - und
// der eben verworfene taucht beim naechsten Laden als Verlierer mit eigenen
// Marken wieder auf. Der Stempel ist der richtige Schluessel, nicht der
// Dateiname: aendert sich der Stand wirklich, hat er einen neuen und die
// Frage kommt von selbst zurueck.
//
// ponytail: es wird nur EIN Verlierer zurueckgegeben (der mit den meisten
// fehlenden Marken), nicht alle. Zwei Fragen beim Start hintereinander sind
// schlimmer als zwei Starts - der naechste Ladevorgang fragt nach dem
// naechsten. Erst aufbohren, wenn drei Quellen wirklich dreifach auseinander
// laufen.
function verlustKandidat(kandidaten, verworfen) {
  const weg = new Set(verworfen || []);
  const gewinner = kandidaten && kandidaten[0];
  if (!gewinner) return null;
  const alle = [];
  for (const paar of kandidaten.slice(1)) {
    if (weg.has(String(paar[0].geaendert || ""))) continue;
    // v228: Marken UND ganze Wochen des Wochenplans (Bauplan Wochenplan).
    const fehlt = standFehlt(gewinner[0], paar[0]);
    if (fehlt.length) alle.push({ verlierer: paar, fehlt: fehlt });
    else if (gleichstandAnders(gewinner[0], paar[0]))   // v180, Backlog 52
      alle.push({ verlierer: paar, fehlt: [], gleichstand: true });
  }
  if (!alle.length) return null;
  // Fehlende Marken zuerst - ein Gleichstand (0 fehlend) wird nur dann
  // selbst gefragt, wenn es keinen Markenverlust gibt; sonst steht er als
  // "weiterer Stand" im Text und wird mitgesichert.
  alle.sort((a, b) => b.fehlt.length - a.fehlt.length);
  // Gefragt wird zur groessten Luecke - gesichert wird spaeter JEDER
  // ungewaehlte Stand. Die erste Fassung gab nur den groessten Verlierer
  // zurueck, in der Annahme, der naechste Ladevorgang frage nach dem
  // naechsten. Falsch (Codex 18.09., Fund 1): nach dem Persistieren sind
  // Geraet und Cloud schon ueberschrieben - der dritte Stand waere dann weg,
  // ohne je gezeigt worden zu sein. Deshalb `alle`.
  return { verlierer: alle[0].verlierer, fehlt: alle[0].fehlt, alle: alle,
           gleichstand: Boolean(alle[0].gleichstand) };
}

// ponytail: der ZEIT-GEWINNER wird nie uebersprungen, auch wenn er schon
// einmal abgelehnt wurde (Codex 18.09., Fund 3). Geht die PC-Uhr vor, bleibt
// die Heimnetz-Datei ewig Gewinner und dieselbe Frage kommt bei jedem Laden
// wieder - die App stempelt diese Datei ja nie neu. Erreichbar nur auf
// Tobias' PC (Andreas Geraet hat gar keine Heimnetz-Datei) und nur bei
// echtem Uhr-Versatz. Aufmachen, wenn es real auftritt: dann muss der
// gewaehlte Stand auf gewinnerStempel+1s gestempelt werden, nicht auf jetzt.

// Liegt eine unbeantwortete Frage an? Traegt die Warnkarte.
let standWahlOffen = false;

// Die Frage selbst. Rueckgabe: true = weiter im normalen Weg,
// false = hier ist Schluss (uebernommen oder abgebrochen).
//
// BLOCKIEREND, und das ist der ganze Trick (Entwurf A): datenstandLaden()
// wird von laden() awaited, laden() vom Start und von abgleichBeiRueckkehr().
// Solange hier gewartet wird, ist noch nichts gezeichnet - es gibt also kein
// render(), das der Nutzerin die Frage unter den Fingern wegreisst, und es
// braucht keine Wache an drei Stellen.
//
// confirm() statt eigenem Sheet (Tobias 18.09.): derselbe Weg wie beim
// Zurueckspielen eines Backups, und er blockiert von sich aus. Ein Sheet
// koennte drei Staende auf einmal anbieten - der Fall ist bisher nie
// aufgetreten.
// `konflikt` (23.12.): in OneDrive liegt ein fremder Stand UND hier gibt es
// Eigenes - dann immer fragen, auch wenn keine Marke fehlt.
async function standWahlKlaeren(kandidaten, konflikt) {
  const fall = verlustKandidat(kandidaten, einst.standVerworfen) || (konflikt &&
    { verlierer: kandidaten[1], fehlt: [], konflikt: true,
      alle: kandidaten.slice(1).map((p) => ({ verlierer: p, fehlt: [] })) });
  if (!fall) { standWahlOffen = false; return true; }
  const gewinner = kandidaten[0], aelter = fall.verlierer;
  const gleicheZeit =
    String(gewinner[0].geaendert || "") === String(aelter[0].geaendert || "");
  // Laeuft schon ein NEUERER Stand als beide Gleichstaende (warmer Pfad,
  // letztes Speichern ging weder aufs Geraet noch in die Cloud), ist der
  // Gleichstand ohne Belang: der normale Weg lehnt beide ab und reicht den
  // laufenden Stand nach. Fragen hiesse, ihn durch einen aelteren zu
  // ersetzen (Codex v180, Fund 2a).
  if (gleicheZeit && datenstand &&
      String(datenstand.geaendert || "") > String(gewinner[0].geaendert || "")) {
    standWahlOffen = false;
    return true;
  }
  const standStempelVorher = String((datenstand && datenstand.geaendert) || "");
  const zeile = (p) => p[1] + ", " +
    String(p[0].geaendert || "?").slice(0, 19).replace("T", " ") + " · " +
    ((p[0].marken || []).length) + " Marken";
  // BEIDE Richtungen nennen (Codex 18.09., Fund 2). Die erste Fassung
  // versprach "den AELTEREN mit allen Marken" - das stimmt nur, wenn der
  // Unterschied einseitig ist. Hat der neuere Stand eigene Marken, nimmt
  // die Wahl sie mit weg, und der Text haette das Gegenteil behauptet.
  const fehltImAelteren = standFehlt(aelter[0], gewinner[0]);
  // Ein dritter Stand mit eigenen Marken wird nicht zur Wahl gestellt -
  // aber er wird GENA"\n\n"T und gesichert, damit er nicht stillschweigend
  // verschwindet.
  const dritte = fall.alle.slice(1).map((x) => x.verlierer[1] + " (" +
    (x.gleichstand ? "gleiche Uhrzeit, anderer Inhalt" : x.fehlt.join(", ")) + ")");
  logZeile("stand-verlust-gefragt", { quelle: aelter[1],
    ...logMehr({ fehlt: fall.fehlt.join(", "), weitere: dritte.join(" · "),
                 gleichstand: fall.gleichstand }) });
  // v180 (Backlog 52): gleicher Stempel - "neuer/aelter" gibt es dann nicht.
  // Die Liste der abweichenden Marken ist der einzige Anhaltspunkt, den
  // Andrea hat ("wo habe ich zuletzt etwas eingetragen?"). OK nimmt den
  // Verlierer der Sortierung - bei Gleichstand ist das das Geraet, und das
  // ist auf einem einzelnen Handy fast immer der richtige.
  const anders = fall.gleichstand ? markenAnders(gewinner[0], aelter[0]) : [];
  // v228 (Codex R1, Fund 7): unterscheidet sich der Wochenplan, sagt die
  // Frage das - sonst stuende bei reinen Wochenplan-Unterschieden
  // "keine Marke (Warteliste o. Ä.)" da, und Andrea saehe keinen Grund.
  const zwei = fall.gleichstand || fall.konflikt;
  if (zwei && wochenplanAnders(gewinner[0], aelter[0])) anders.push("Wochenplan");
  if (zwei && JSON.stringify(gewinner[0].preise || null) !== JSON.stringify(aelter[0].preise || null)) anders.push("Preisliste");
  const nimmAelteren = confirm(zwei
    ? (fall.konflikt
        ? "In OneDrive liegt ein Stand von einem anderen Gerät, und auf diesem Gerät gibt es eigene Änderungen."
        : "Zwei Datenstände tragen dieselbe Uhrzeit, unterscheiden sich aber.") +
      "\n\n" +
      "1 — " + zeile(gewinner) + "\n" +
      "2 — " + zeile(aelter) + "\n\n" +
      "Unterschiedlich: " + (anders.length
        ? anders.slice(0, 6).join(", ") + (anders.length > 6 ? " …" : "")
        : "keine Marke (Warteliste o. Ä.)") + "\n\n" +
      (dritte.length ? "Weiterer Stand: " + dritte.join(" · ") +
         " — wird gesichert, aber nicht übernommen." + "\n\n" : "") +
      "OK = Stand „" + aelter[1] + "“ nehmen" + "\n" +
      "Abbrechen = jetzt nicht entscheiden"
    : "Die Datenstände unterscheiden sich im Inhalt." + "\n\n" +
    "NEUER — " + zeile(gewinner) + "\n" +
    "   hier fehlen: " + fall.fehlt.join(", ") + "\n\n" +
    "ÄLTER — " + zeile(aelter) + "\n" +
    "   hier fehlen: " +
      (fehltImAelteren.length ? fehltImAelteren.join(", ") : "keine") + "\n\n" +
    (dritte.length ? "Ein weiterer Stand hat eigene Marken: " +
       dritte.join(" · ") + " — er wird gesichert, aber nicht übernommen." +
       "\n\n" : "") +
    "OK = den ÄLTEREN nehmen (" + aelter[1] + ")" + "\n" +
    "Abbrechen = jetzt nicht entscheiden");
  // Drei moegliche Antworten, aber confirm() kennt nur zwei - deshalb die
  // zweite Frage NUR im Abbruchfall. Der haeufige Fall ("nimm den
  // vollstaendigen") ist damit ein Fingertipp; wer nicht entscheiden will,
  // wird einmal mehr gefragt, und das ist die richtige Richtung herum.
  let gewaehlt = null;
  if (nimmAelteren) {
    gewaehlt = aelter;
  } else if (confirm(
      "Es wurde nichts übernommen." + "\n\n" +
      (zwei
        ? "OK = den ANDEREN Stand nehmen (" + zeile(gewinner) + ")"
        : "OK = den NEUEREN Stand behalten (" + zeile(gewinner) + ") und " +
          "nicht mehr danach fragen") + "\n" +
      "Abbrechen = später noch einmal fragen")) {
    gewaehlt = gewinner;
  } else {
    // Vertagt: NICHTS uebernehmen, NICHTS schreiben (Tobias 18.09.). Die
    // Warnkarte haelt die Frage offen, bis entschieden ist - ein stilles
    // Weiterladen waere genau das Verhalten, das diese Frage abschaffen soll.
    logZeile("stand-verlust-vertagt", { quelle: aelter[1] });
    standWahlOffen = true;
    return false;
  }
  // JEDER nicht gewaehlte Stand wird gesichert, BEVOR er ueberschrieben
  // wird - ueber denselben Weg wie die Sicherheitskopie in backupLaden()
  // (Backlog 33). Scheitert eine davon, wird nichts uebernommen: keine
  // Entscheidung ohne Rueckfahrkarte (Tobias 18.09.).
  //
  // Sekunden UND Quelle im Dateinamen (Codex 18.09., Fund 5). Mit
  // Minuten-Aufloesung allein haetten sich die Kopien dieses einen Laufs
  // GEGENSEITIG ueberschrieben - eine Sicherung, die die vorige vernichtet,
  // ist schlechter als keine.
  const andere = kandidaten.filter((p) => p !== gewaehlt);
  const zeitteil = lokalIso().slice(0, 19).replace("T", "-").replace(/:/g, "");
  for (const p of andere) {
    const kopie = "cockpit-verworfen-" + schluessel(p[1]) + "-" + zeitteil + ".json";
    const ok = typeof OD !== "undefined" && await OD.graphPutLeise(
      datenBasis() + "/" + kopie + ":/content", p[0]);
    if (!ok) {
      logZeile("stand-verlust-ungesichert", { quelle: p[1] });
      banner("Der Stand „" + p[1] + "“ konnte nicht in OneDrive gesichert "
             + "werden — es wurde NICHTS übernommen. Erst wieder verbinden.");
      standWahlOffen = true;
      return false;
    }
  }
  // Ist waehrend der Uploads etwas eingetippt worden? (Codex 18.09., Fund 6)
  // Dieselbe Frage, die datenstandUebernehmen() als Bremse 1 stellt - der
  // Weg hier geht bewusst daran vorbei und muss sie deshalb selbst stellen.
  // Ohne das ueberschreibt eine Wahl, die vor dem Upload getroffen wurde,
  // eine Eingabe, die waehrend des Uploads kam.
  // Erst die Speicherkette leerlaufen lassen (Großtest, Codex A1-F1): ein
  // waehrend der Sicherungen eingereihtes Speichern (z.B. ein neuer
  // Warteliste-Auftrag) stempelt erst, wenn es DRAN ist. Ohne das Warten
  // sah die Pruefung unten nichts, der Tausch lief, und das spaetere
  // Speichern schrieb den getauschten Stand OHNE den neuen Auftrag.
  // Sicher, weil standWahlKlaeren nie selbst in der Kette laeuft (nur aus
  // datenstandLaden).
  await persistKette;
  if (String((datenstand && datenstand.geaendert) || "") !== standStempelVorher) {
    logZeile("stand-verlust-abgebrochen",
      { grund: "waehrend der Sicherung getippt" });
    banner("Während der Sicherung wurde etwas eingetragen — es wurde nichts "
           + "übernommen. Die Frage kommt gleich wieder.");
    standWahlOffen = true;
    return false;
  }
  const vorStempel = String(gewaehlt[0].geaendert || "");
  // v180: bei Gleichstand wird JEDE Wahl direkt gesetzt, auch der
  // Sortier-Gewinner. Der normale Weg liefe sonst in Bremse 1 ("nicht neuer
  // als der laufende Stand" - gleich IST nicht neuer): die Wahl waere
  // wirkungslos, Geraet und Cloud blieben verschieden, und die Frage kaeme
  // bei jeder Rueckkehr wieder.
  // gleicheZeit statt fall.gleichstand (Codex v180, Fund 3): auch ein
  // Markenverlust-Fall kann denselben Stempel tragen - dann verpuffte die
  // Wahl des Sortier-Gewinners genauso an Bremse 1.
  const direkt = nimmAelteren || gleicheZeit || konflikt;
  // Offenes Sheet: KEIN Objekttausch darunter (v108-Regel, die
  // datenstandUebernehmen() sonst selbst prueft). Waehrend der Sicherungs-
  // Uploads kann Andrea im warmen Pfad eine Marke angetippt haben
  // (Codex v180, Fund 2b; bestand fuer "aelteren nehmen" seit v136).
  if (direkt && standGesperrt()) {
    logZeile("stand-verlust-abgebrochen", { grund: standGesperrt() });
    if (scanKiLauf) abgleichNachholen = true;   // sonst kommt die Frage nicht wieder (Codex R2, Fund 5)
    banner(scanKiLauf
      ? "Die KI-Suche läuft — es wurde nichts übernommen. Die Frage kommt danach wieder."
      : "Eine Marke ist gerade offen — es wurde nichts übernommen. "
        + "Die Frage kommt nach dem Schließen wieder.");
    standWahlOffen = true;
    return false;
  }
  if (direkt) {
    // Den aelteren nehmen heisst: an Bremse 1 vorbei. datenstandUebernehmen()
    // wuerde ihn wegen "nicht neuer" STILL ablehnen - die Wahl waere
    // wirkungslos und niemand saehe warum. Deshalb hier direkt setzen und
    // sofort neu stempeln (Entwurf B), damit der gewaehlte Stand auch
    // gegenueber Geraet und Cloud gewinnt.
    [datenstand, datenstandQuelle] = gewaehlt;
    // Wie datenstandUebernehmen(): unterbrochene Auftraege wieder anstellen
    // (Codex v180, Fund 4 - fehlte bisher auch beim "aelteren nehmen").
    for (const e of (datenstand && datenstand.ausstehend) || [])
      if (e.grund === "laeuft") e.grund = "wartet";
    // Der Cloud-Stand ist entschieden und gesichert - ab jetzt darf er ersetzt werden.
    const wolke = kandidaten.find((p) => p[1] === "OneDrive");
    if (wolke) cloudGesehen(wolke[0].geaendert);
    await datenstandPersistieren();
  }
  // Gemerkt werden die Stempel ALLER abgelehnten Staende - aber niemals der
  // eigene (Codex 18.09., Fund 4). lokalIso() loest nur auf Sekunden auf:
  // faellt das Persistieren in dieselbe Sekunde wie ein abgelehnter Stempel,
  // wuerde die Wahl sich selbst auf die Verworfen-Liste setzen und die
  // Warnung beim naechsten Mal STILL ausfallen lassen.
  const eigen = [vorStempel, String((datenstand && datenstand.geaendert) || "")];
  einst.standVerworfen =
    (Array.isArray(einst.standVerworfen) ? einst.standVerworfen : [])
      .concat(andere.map((p) => String(p[0].geaendert || "")))
      .filter((x) => x && eigen.indexOf(x) < 0)
      .slice(-20);   // ponytail: Deckel bei 20 Stempeln
  localStorage.setItem(EINST_KEY, JSON.stringify(einst));
  standWahlOffen = false;
  logZeile("stand-verlust-entschieden", { quelle: gewaehlt[1],
    ...logMehr({ verworfen: andere.map((p) => p[1]).join(" · ") }) });
  if (direkt) { versionsSicherung(); autoBackupPruefen(); }
  // Gewinner bleibt Gewinner: der normale Weg macht weiter, er tut ohnehin
  // genau das Richtige.
  return !direkt;
}

// ------------------------------ Punkt 84 (v234): fremder Stand in OneDrive
//
// Anlass 23.11. (Bauplan Antwortarten 11): Tobias legte Andreas Stand in
// seinen Testordner, das Handy ueberschrieb ihn dreimal, bevor "Andreas Stand
// holen" gedrueckt war. Deshalb auf Tobias' Geraet (einst.abendKnopf):
//   - JEDES Schreiben des Datenstands nach OneDrive laeuft ueber
//     cloudStandSchreiben(), das vorher nachsieht, ob dort noch ein EIGENER
//     Stand liegt (Codex R1 Fund 11-15). Fremd -> nicht schreiben, fragen.
//   - datenstandLaden() fragt beim Start, BEVOR irgendetwas geschrieben wird.
// "Eigen" = ein Stempel, den dieses Geraet erfolgreich geschrieben oder
// bewusst gesehen hat (einst.eigeneCloudStempel, die letzten 20, mit ms).
// Andreas Geraet (abendKnopf nie gesetzt): Start-Frage und Schreibschutz wie
// v233 (gibt es dort nicht); Antwortarten und Import-Sperren gelten trotzdem.
let fremderStand = false;          // Schreibschutz greift, Frage steht aus
let andreasImportNachStart = false; // nach OK: Books nach dem ersten Zeichnen lesen

function cloudStempelMerken(stempel) {
  if (!einst.abendKnopf || !stempel) return false;
  const alt = Array.isArray(einst.eigeneCloudStempel) ? einst.eigeneCloudStempel : [];
  einst.eigeneCloudStempel = [String(stempel)]
    .concat(alt.filter((x) => x !== String(stempel))).slice(0, 20);
  try { localStorage.setItem(EINST_KEY, JSON.stringify(einst)); } catch (_) {}
  return true;
}
// Rein: ist `cloud` ein fremder Stand gegenueber dem Stand dieses Geraets?
// Gleicher Stempel ist NICHT fremd (Fund 15: dann bleibt die alte
// Gleichstandsfrage in standWahlKlaeren zustaendig). Leere Merkliste (erster
// Start nach dem Update, Fund 11): anderer Stempel -> einmal fragen.
function fremderCloudStand(cloud, geraet, e) {
  const ein = e || {};
  if (!ein.abendKnopf || !cloud || !Array.isArray(cloud.marken) || !geraet) return false;
  const c = String(cloud.geaendert || "");
  if (c === String(geraet.geaendert || "")) return false;
  const liste = Array.isArray(ein.eigeneCloudStempel) ? ein.eigeneCloudStempel : [];
  return liste.indexOf(c) < 0;
}
// ------------------ Schutz beim Speichern auf JEDEM Geraet (Tobias 23.12.)
// Geschrieben wird nur, wenn in OneDrive noch der Stand liegt, den dieses Geraet
// zuletzt gesehen hat: OneDrive prueft das selbst ueber den eTag (If-Match) und
// lehnt sonst mit 412 ab. einst.cloudSync = { pfad, stempel, bekannt }.
//   stempel   zuletzt gelesener oder geschriebener Cloud-Stand
//   bekannt   die davor, und eigene Uploads ohne Bestaetigung: ging nur die Antwort
//             verloren oder las das Laden noch die Fassung vor dem letzten
//             Speichern, ist das UNSER Stand, kein fremder
// Ohne cloudSync (erster Start, anderer Ordner) gilt das Verhalten von vorher.
let cloudETag = "";          // zum Stempel gehoerend; leer = vor dem Schreiben neu lesen
let konfliktOffen = false;   // fremder Stand gefunden, Frage steht aus: nichts schreiben

function cloudSync() {
  const s = einst.cloudSync;
  return s && s.pfad === OD_DATENSTAND() ? s : null;
}
function cloudSyncSetzen(stempel, neuBekannt) {
  const s = cloudSync();
  einst.cloudSync = { pfad: OD_DATENSTAND(), stempel: String(stempel || ""),
    bekannt: [neuBekannt].concat(s ? s.bekannt : [])
      .filter((x, i, alle) => x && alle.indexOf(x) === i).slice(0, 20) };
  try { localStorage.setItem(EINST_KEY, JSON.stringify(einst)); } catch (_) {}
}
function cloudGesehen(stempel, eTag) {
  cloudETag = eTag || "";
  konfliktOffen = false;
  const s = cloudSync();
  cloudSyncSetzen(stempel, s && s.stempel);
}
function cloudFremd(cloud) {
  const s = cloudSync(), c = String((cloud && cloud.geaendert) || "");
  return Boolean(s && cloud && Array.isArray(cloud.marken) &&
    c !== s.stempel && s.bekannt.indexOf(c) < 0 &&
    (einst.eigeneCloudStempel || []).indexOf(c) < 0);   // nur Tobias' Geraet
}
// Fremd UND hier Eigenes, das dort fehlt. Ohne eigene Aenderung wird ein neuerer
// fremder Stand wie bisher einfach uebernommen.
function standKonflikt(cloud, geraet) {
  if (!geraet || !cloudFremd(cloud)) return false;
  const c = String(cloud.geaendert || ""), g = String(geraet.geaendert || "");
  return c !== g && !(g === cloudSync().stempel && c > g);
}
// "" = Datei gibt es noch nicht, null = nicht lesbar
async function cloudETagLesen() {
  const r = await OD.graphRoh(OD_DATENSTAND().replace(/:\/content$/, "") + "?$select=eTag");
  if (r && r.status === 404) return "";
  const j = r && r.ok ? await r.json().catch(() => null) : null;
  return j && ETAG_MUSTER.test(String(j.eTag || "")) ? String(j.eTag) : null;
}
// Ist die Datei in OneDrive nachweislich da, aber kein gueltiges JSON (leer,
// abgeschnitten)? Dann ihren Rohinhalt sichern, damit sie ersetzt werden darf -
// sonst kaeme ab da nie wieder ein Stand in OneDrive an. Im Zweifel false.
async function cloudDefektSichern() {
  const r = await OD.graphRoh(OD_DATENSTAND());
  const roh = r && r.ok ? await r.text().catch(() => null) : null;
  if (roh === null) return false;
  try { JSON.parse(roh); return false; } catch (_) {}
  const kopie = "cockpit-defekt-" + lokalIso().slice(0, 19).replace("T", "-").replace(/:/g, "") + ".json";
  const k = await OD.graphRoh(OD_DATENSTAND().replace("datenstand.json", kopie),
    { method: "PUT", headers: { "Content-Type": "text/plain" }, body: roh });
  if (!k || !k.ok) return false;
  logZeile("stand-cloud-defekt", { ...logMehr({ zeichen: roh.length }) });
  banner("Die Datei in OneDrive war beschädigt. Sie ist gesichert und wird durch den Stand dieses Geräts ersetzt.");
  return true;
}
// Schreiben mit Schutz. Rueckgabe true/false wie graphPutLeise.
async function cloudSicherSchreiben(stand) {
  if (konfliktOffen) return false;
  const stempel = String((stand && stand.geaendert) || "");
  for (let versuch = 0; versuch < 2; versuch++) {
    const sync = cloudSync();
    if (!sync) cloudETag = "";
    else if (!cloudETag) {
      // Erst eTag, dann Inhalt: aendert sich die Datei dazwischen, lehnt OneDrive ab.
      const eTag = await cloudETagLesen();
      if (eTag === null) return false;
      if (eTag) {
        const cloud = await OD.graphLeise(OD_DATENSTAND());
        if (!cloud && !(await cloudDefektSichern())) return false;
        if (cloudFremd(cloud)) {
          // Tobias' Geraet hat seinen eigenen Weg fuer diese Frage (Punkt 84).
          if (einst.abendKnopf) fremderStand = true;
          else konfliktOffen = standWahlOffen = true;
          logZeile("stand-konflikt", { ...logMehr({ cloud: cloud.geaendert, soll: stempel }) });
          banner("In OneDrive liegt ein Stand von einem anderen Gerät. Er wird NICHT " +
            "überschrieben, deine Änderungen bleiben auf diesem Gerät. Die Frage kommt gleich.");
          setTimeout(fremdeFrageNachholen, 0);
          return false;
        }
      }
      cloudETag = eTag;
    }
    if (sync && sync.bekannt.indexOf(stempel) < 0) cloudSyncSetzen(sync.stempel, stempel);
    const wache = { eTag: cloudETag };
    const ok = await OD.graphPutLeise(OD_DATENSTAND(), stand, wache);
    if (ok) {
      if (sync || wache.neu) cloudGesehen(stempel, wache.neu);
      return true;
    }
    cloudETag = "";                         // auch nach Netzfehler neu nachsehen
    if (wache.status !== 412) return false;
  }
  return false;
}
// DER Schreibweg des Datenstands nach OneDrive (Fund 11-15). Alle Schreiber
// (Speicherkern, Nachreichen in datenstandLaden, "Jetzt sichern") rufen ihn;
// Andreas-Stand-Holen und Standwahl gehen ueber datenstandPersistieren() und
// damit ebenfalls hierher. Rueckgabe true/false wie graphPutLeise.
async function cloudStandSchreiben(stand) {
  if (typeof OD === "undefined") return false;
  // Kopie: Nachreichen und "Jetzt sichern" geben das lebende Objekt herein, ein
  // Haken waehrend des Hochladens aenderte sonst Stempel und Inhalt darunter.
  stand = JSON.parse(JSON.stringify(stand));
  if (einst.abendKnopf) {
    if (fremderStand) return false;           // Frage steht aus
    // onedrive.js gibt keinen eTag her -> GET und Stempel vergleichen.
    const cloud = await OD.graphLeise(OD_DATENSTAND());
    const liste = Array.isArray(einst.eigeneCloudStempel) ? einst.eigeneCloudStempel : [];
    // Leere Merkliste (Opus-Pruefung 25.11., F3): den Cloud-Stand NICHT
    // ungeprueft als eigen werten - sonst wird ein fremder Stand still
    // ueberschrieben, wenn die Start-Frage nicht lief (Lesefehler beim
    // Start, Schalter gerade erst eingeschaltet). Wie fremderCloudStand:
    // leere Liste + anderer Stempel -> einmal fragen. Gleicher Stempel hat
    // datenstandLaden schon gemerkt (fremdenStandKlaeren, Fund 11).
    if (cloud && Array.isArray(cloud.marken) &&
        liste.indexOf(String(cloud.geaendert || "")) < 0) {
      fremderStand = true;
      logZeile("stand-fremd-gesperrt", { ...logMehr({ cloud: cloud.geaendert,
        soll: stand && stand.geaendert }) });
      banner("In OneDrive liegt ein anderer Stand — er wird NICHT " +
        "überschrieben. Die Frage kommt gleich.");
      setTimeout(fremdeFrageNachholen, 0);
      return false;
    }
  }
  const ok = await cloudSicherSchreiben(stand);
  if (ok) cloudStempelMerken(stand && stand.geaendert);   // nur nach Erfolg (S4, Fund 15)
  return ok;
}
// Die Frage an der naechsten sicheren Stelle: kein Sheet offen, keine
// KI-Suche - sonst ueber abgleichNachholen nach dem Schliessen.
function fremdeFrageNachholen() {
  if (standGesperrt()) { abgleichNachholen = true; return; }
  abgleichBeiRueckkehr();
}
// Andreas Stand einsetzen (Schritte 1-3 aus andreasStandUebernehmen, Fund 13):
// `sicherung` (Kaltstart: der Geraetestand, sonst der laufende) wird ZUERST
// in OneDrive gesichert - scheitert das, passiert nichts. Dann Tausch ohne
// Altersvergleich, Lese-Merker weg, Stempel als eigen merken (sonst haelt
// der Schreibschutz das eigene Persist an), persistieren. Ein Weg fuer den
// Knopf und die Start-Frage. `cloud` undefined (Knopf): erst NACH der
// Sicherung lesen, wie bis v233 (test_v166: "gesichert vor dem Holen").
async function andreasStandTauschen(cloud, sicherung, sag) {
  sag = sag || (() => {});
  if (scanKiLauf) return { fehler: SCAN_KI_SPERRE };
  if (sicherung) {
    sag("Eigener Stand wird gesichert …");
    const kopie = "cockpit-vor-andreas-" +   // mit Sekunden wie die Rueckspiel-Kopie
      lokalIso().slice(0, 19).replace("T", "-").replace(/:/g, "") + ".json";
    const gesichert = typeof OD !== "undefined" && await OD.graphPutLeise(
      datenBasis() + "/" + kopie + ":/content", sicherung);
    datenstandBackup("cockpit-vor-andreas-");  // zusaetzlich, ungeprueft
    if (!gesichert) {
      logZeile("andrea-abgebrochen", { grund: "Sicherung fehlgeschlagen" });
      logSichern();
      return { fehler: "Sicherheitskopie konnte nicht in OneDrive abgelegt " +
                       "werden — es wurde NICHTS geändert." };
    }
  }
  if (cloud === undefined) {
    sag("OneDrive wird gelesen …");
    cloud = typeof OD !== "undefined" ? await OD.graphLeise(OD_DATENSTAND()) : null;
  }
  // Nochmal direkt vor dem Tausch (Codex Runde 3, Fund 1) - siehe backupLaden().
  if (scanKiLauf) return { fehler: SCAN_KI_SPERRE };
  let standGetauscht = false;
  if (cloud && Array.isArray(cloud.marken)) {
    logZeile("andrea-stand-uebernommen", { quelle: "OneDrive",
      ...logMehr({ soll: cloud.geaendert,
                   ist: datenstand && datenstand.geaendert }) });
    cloudStempelMerken(cloud.geaendert);
    [datenstand, datenstandQuelle] = [cloud, "OneDrive"];
    for (const e of datenstand.ausstehend || [])
      if (e.grund === "laeuft") e.grund = "wartet";
    standGetauscht = true;
  }
  fremderStand = false;
  // Merker loeschen - auch wenn kein Cloud-Stand kam (Tobias, 25.09.).
  let merkerWeg = 0;
  for (const m of (datenstand && datenstand.marken) || [])
    if (m.bookImport) { delete m.bookImport; merkerWeg++; }
  await datenstandPersistieren();   // MUSS vor den Import (andreasStandUebernehmen)
  return { standGetauscht, merkerWeg };
}
// Nach OK auf die Start-Frage: alle Books lesen, Fortschritt im Banner.
async function andreasImportNachholen() {
  if (!andreasImportNachStart) return null;
  andreasImportNachStart = false;
  // Abbruchpruefer wie importAutomatisch (Codex R2 Fund 5): ein waehrend
  // des Lesens geoeffnetes Sheet haelt sonst ein verwaistes Markenobjekt.
  // Der Rest kommt ueber abgleichNachholen (Merker sind geloescht).
  const sheetOffen = () => {
    const offen = standGesperrt();
    if (offen) abgleichNachholen = true;
    return offen;
  };
  const bericht = await importLauf((wieviel, von, name) => {
    banner(`Andreas Stand: lese Book ${wieviel} von ${von} (${name})`);
  }, sheetOffen);
  banner(bericht && bericht.fehler
    ? "Andreas Stand ist geholt, die Books konnten nicht gelesen werden (" +
      bericht.fehler + ")."
    : bericht && bericht.abgebrochen
    ? "Andreas Stand ist geholt. " + bericht.abgebrochen + " Books werden " +
      "gelesen, sobald das Fenster zu ist."
    : "Andreas Stand ist geholt, alle Brand-Books gelesen.");
  logSichern();
  return bericht;
}
// Text der Start-Frage (Bauplan Antwortarten 11 + Fund 12).
function fremdFrageText(cloud, geraet) {
  const zeit = (st) => {
    const t = String((st && st.geaendert) || "");
    return t ? t.slice(8, 10) + "." + t.slice(5, 7) + ". " + t.slice(11, 16) : "?";
  };
  const zahl = (st) => ((st && st.marken) || []).length;
  // Markenzahl vorn, kein "neuer/aelter": das Datum ist nur das letzte Speichern
  // (Tobias 27.12.: ein frisch hochgeladener Stand wirkte "aelter").
  return "In OneDrive liegt ein anderer Stand als in der App auf diesem Handy." +
    "\n\n" +
    "OneDrive: " + zahl(cloud) + " Marken (zuletzt gespeichert " + zeit(cloud) + ")\n" +
    "App auf diesem Handy: " + zahl(geraet) + " Marken (zuletzt gespeichert " + zeit(geraet) + ")\n\n" +
    "Das Datum zeigt nur das letzte Speichern, nicht wie aktuell die Daten sind. " +
    "Hast du gerade Andreas Ordner hochgeladen? Dann OK.\n\n" +
    "OK = Stand aus OneDrive holen und alle Brand-Books neu lesen (der Stand " +
    "der App wird vorher gesichert)\n" +
    "Abbrechen = mit dem Stand der App weiterarbeiten. OneDrive wird " +
    "damit überschrieben, Andreas Datei vorher gesichert.";
}
// Die Start-Frage selbst. true = datenstandLaden ist fertig (beantwortet
// oder vertagt), false = keine Frage, normaler Weg.
async function fremdenStandKlaeren(cloud, geraet) {
  const aktuell = datenstand || geraet;
  if (!fremderCloudStand(cloud, aktuell, einst)) {
    // Gleicher Stempel: den Stand als eigenen merken (Fund 11) - auch bei
    // gefuellter Liste (Codex R2 Fund 7: PUT kam an, galt aber als
    // gescheitert -> Stempel fehlte in der Liste, Sperre hing fest).
    if (einst.abendKnopf && cloud && aktuell &&
        String(cloud.geaendert || "") === String(aktuell.geaendert || "")) {
      cloudStempelMerken(cloud.geaendert);
      fremderStand = false;
    }
    return false;
  }
  fremderStand = true;               // bis zur Antwort schreibt nichts nach OneDrive
  if (standGesperrt()) { abgleichNachholen = true; return true; }
  logZeile("stand-fremd-gefragt", { ...logMehr({ cloud: cloud.geaendert,
    geraet: aktuell.geaendert }) });
  if (confirm(fremdFrageText(cloud, aktuell))) {
    const r = await andreasStandTauschen(cloud, aktuell);
    if (r.fehler) {                   // fremderStand bleibt: nichts ueberschreiben
      // Kaltstart (Opus-Pruefung 25.11., F4): ohne Stand stuende die App
      // leer da. Wie im Abbrechen-Zweig mit dem Geraetestand weiterarbeiten.
      if (!datenstand) geraetEinsetzen(geraet);
      banner(r.fehler);
      return true;
    }
    andreasImportNachStart = true;
    versionsSicherung(); autoBackupPruefen();
    return true;
  }
  // Wegwischen zaehlt bei confirm() wie Abbrechen (27.12., Punkt 91): ueberschrieben
  // wird nur nach einem ausdruecklichen OK, sonst vertagen - nichts nach OneDrive.
  if (!confirm("Wirklich OneDrive mit dem Stand der App auf diesem Handy überschreiben?\n\n" +
      "OK = überschreiben (Andreas Datei wird vorher gesichert)\n" +
      "Abbrechen = nichts ändern, beim nächsten Öffnen wieder fragen")) {
    if (!datenstand) geraetEinsetzen(geraet);
    logZeile("stand-fremd-vertagt", { ...logMehr({ cloud: cloud.geaendert }) });
    banner("Nichts geändert. Die Frage kommt beim nächsten Öffnen wieder.");
    return true;                      // fremderStand bleibt gesetzt
  }
  // Abbrechen (Fund 12): Andreas Datei zuerst sichern, dann AUSDRUECKLICH den
  // Geraetestand setzen (kein Altersvergleich) und OneDrive damit ueberschreiben.
  const kopie = "cockpit-verworfen-onedrive-" +
    lokalIso().slice(0, 19).replace("T", "-").replace(/:/g, "") + ".json";
  const gesichert = typeof OD !== "undefined" && await OD.graphPutLeise(
    datenBasis() + "/" + kopie + ":/content", cloud);
  if (!datenstand) geraetEinsetzen(geraet);
  if (!gesichert) {
    banner("Andreas Datei in OneDrive konnte nicht gesichert werden — sie wird " +
      "NICHT überschrieben. Die App arbeitet mit dem Stand dieses Geräts.");
    return true;                      // fremderStand bleibt gesetzt
  }
  cloudStempelMerken(cloud.geaendert);   // "gesehen, nicht wollen" (S3)
  fremderStand = false;
  logZeile("stand-fremd-abgelehnt", { ...logMehr({ cloud: cloud.geaendert }) });
  for (const e of (datenstand && datenstand.ausstehend) || [])
    if (e.grund === "laeuft") e.grund = "wartet";
  await datenstandPersistieren();
  versionsSicherung(); autoBackupPruefen();
  return true;
}

// Kaltstart-Rueckfall auf den Geraetestand (Codex R2 Fund 8): wie beim
// normalen Laden die Absturzreste "laeuft" wieder auf "wartet" stellen,
// sonst greift die Warteliste sie in dieser Sitzung nicht auf. Nur bei
// LEEREM datenstand - warm koennte "laeuft" ein echter Upload sein.
function geraetEinsetzen(geraet) {
  [datenstand, datenstandQuelle] = [geraet, "Gerät"];
  for (const e of (datenstand && datenstand.ausstehend) || [])
    if (e.grund === "laeuft") e.grund = "wartet";
}

function datenstandUebernehmen(paar) {
  const alt = datenstand && datenstand.geaendert;
  // Zweite Frage, gefunden vom Lasttest am 11.09. (Seed 31337, v109):
  // Ist das, was hier eingesetzt werden soll, ueberhaupt NEUER?
  //
  // datenstandLaden() vergleicht Heimnetz, OneDrive und Geraet miteinander -
  // aber nie gegen den Stand, der GERADE IM SPEICHER liegt. Alle drei
  // Kandidaten werden vor dem Vergleich geholt. Wird waehrenddessen etwas
  // eingetragen, sind hinterher alle drei veraltet, und der aelteste
  // Gewinner ueberschreibt den frischen Eintrag.
  //
  // Die Sheet-Sperre allein deckt das nicht ab: sie greift, solange das
  // Sheet offen ist. Wird es vor dem Ende des Ladevorgangs geschlossen,
  // laeuft der veraltete Stand ungehindert durch. Genau diese Reihenfolge
  // hat der Lasttest getroffen - Eintrag sauber geschrieben, kein
  // verwaistes Objekt, und trotzdem am Ende weg.
  //
  // "<=" und nicht "<" (v109, Codex-Gegenpruefung 11.09.): lokalIso() loest
  // nur auf SEKUNDEN auf. Holt der Ladevorgang einen Stand mit 16:00:01 und
  // wird in derselben Sekunde etwas eingetragen - ebenfalls 16:00:01 -, dann
  // ist der Kandidat nicht aelter, aber eben auch nicht neuer. Mit "<" liefe
  // er durch und naehme den frischen Eintrag mit.
  //
  // Gleichstand wird deshalb abgelehnt. Die Richtung ist die sichere: was im
  // Speicher steht, hat die Nutzerin gerade getippt; ein gleich alter Stand
  // von aussen bringt im besten Fall dasselbe mit. Aendert ein zweites Geraet
  // in derselben Sekunde etwas, wird es nicht verworfen, sondern vertagt -
  // der naechste Abgleich hat einen spaeteren Stempel und kommt durch.
  //
  // ponytail: die Sekunden-Aufloesung ist die eigentliche Schwaeche. Sauber
  // waere ein Stempel mit Millisekunden - der steckt aber in datenstand.json,
  // im Snapshot-Vergleich und in den Python-Werkzeugen. Erst umstellen, wenn
  // der Gleichstand real weh tut; bis dahin kostet die Ablehnung nur eine
  // verzoegerte Uebernahme.
  if (alt && String(paar[0] && paar[0].geaendert || "") <= String(alt)) {
    logZeile("stand-verworfen", { grund: "nicht neuer als der laufende Stand",
      quelle: paar[1], ...logMehr({ soll: paar[0] && paar[0].geaendert,
                                    ist: alt }) });
    return false;
  }
  if (standGesperrt()) {
    logZeile("stand-verworfen", { grund: standGesperrt(), quelle: paar[1],
      ...logMehr({ soll: paar[0] && paar[0].geaendert, ist: alt }) });
    abgleichNachholen = true;   // popstate holt es nach, sobald das Sheet zu ist
    return false;
  }
  logZeile("stand-uebernommen", { quelle: paar[1],
    ...logMehr({ soll: paar[0] && paar[0].geaendert, ist: alt }) });
  [datenstand, datenstandQuelle] = paar;
  // Hier ist der Nachholauftrag nach einem App-Tod (A5-Fix, 22.09.).
  // "laeuft" heisst: als die App starb, war dieser Schreibvorgang
  // unterwegs. Niemand schreibt ihn mehr - der Merker im Arbeitsspeicher
  // ist mit dem Prozess gestorben. Ab jetzt ist er regulaerer Rueckstand
  // und wird von outboxAbarbeiten() aufgegriffen. Ging der Word-PUT vorher
  // doch noch durch, findet historieXml() die Zeile und meldet "dublette"
  // - das gilt als Erfolg, und der Auftrag verschwindet. Deshalb haengt
  // der ganze Fix an dieser Dublettenerkennung.
  for (const e of (datenstand && datenstand.ausstehend) || [])
    if (e.grund === "laeuft") e.grund = "wartet";
  return true;
}

// ------------------------------- Andreas Stand uebernehmen (v166, 25.09.)
//
// Der Abend-Knopf. Am 23.09. gemessen: Andreas Ordner geleert, ihre Dateien
// 1:1 hineinkopiert - und "Daten pruefen" meldete trotzdem 12 Abweichungen.
// Kein Kopierfehler, sondern die Altersregel. Die App vergleicht beim Start
// nicht Dateien, sondern ZEITSTEMPEL, und jedes Oeffnen stempelt den eigenen
// Stand auf jetzt. Ihre Datei 13:00:44, das Geraet 22:53:58 - ihrer wurde
// regelkonform verworfen.
//
// Dieser Weg geht bewusst an der Altersregel vorbei. Die Reihenfolge ist
// NICHT beliebig:
//   1. sichern - scheitert das, passiert gar nichts
//   2. Cloud-Stand direkt setzen, OHNE datenstandUebernehmen(). Das ist die
//      Bremse, die "nicht neuer" STILL ablehnt; ueber sie bliebe der Knopf
//      wirkungslos und niemand saehe warum (dasselbe Muster wie "den
//      aelteren nehmen" in standWahlKlaeren)
//   3. persistieren
//   4. Merker loeschen und NOCHMAL persistieren, BEVOR importLauf() laeuft.
//      importMerkerWeiter() schreibt neue Merker nur bei gespeichert===true
//      fort - stuende der Reset dahinter, waeren die Merker sofort wieder da
//      und die 62 Books gaelten als gelesen.
//   5. Import
//
// Was der Knopf NICHT kann: die Befunde beseitigen, die in Andreas Daten
// stecken. Wer ihren Bestand 1:1 hat, hat auch ihre Abweichungen 1:1. Das
// Versprechen lautet "dein Geraet mischt nichts mehr dazu", nicht "keine
// Fehler mehr".
async function andreasStandUebernehmen(melde) {
  const sag = (t) => { if (melde) melde(t); };
  // v210: wie backupLaden() - nicht waehrend einer KI-Suche (Codex Runde 2, Fund 2).
  if (scanKiLauf) return { fehler: SCAN_KI_SPERRE };
  // v234 (Punkt 84): Schritte 1-3 in andreasStandTauschen - EIN Weg fuer den
  // Knopf und die Start-Frage. Reihenfolge wie bis v233: sichern, lesen, tauschen.
  const t = await andreasStandTauschen(undefined, datenstand, sag);
  if (t.fehler) return { fehler: t.fehler };
  const { standGetauscht, merkerWeg } = t;

  // 4. Import. bookGeaendert raeumt importLauf() selbst auf.
  sag("Brand-Books werden gelesen …");
  const bericht = await importLauf((wieviel, von, name) => {
    sag(`Lese ${wieviel} von ${von}: ${name}`);
  });
  logZeile("andrea-lauf", { standGetauscht, merkerWeg,
    gelesen: (bericht && bericht.gelesen) || 0,
    uebernommen: (bericht && bericht.uebernommen) || 0,
    fehler: (bericht && bericht.fehler) || "" });
  logSichern();
  return { standGetauscht, merkerWeg, bericht };
}

async function datenstandLaden() {
  let lokal = null;
  try {
    const a = await fetch("daten/datenstand.json", { cache: "no-store" });
    if (a.ok) lokal = await a.json();
  } catch (_) {}
  const cloud = typeof OD !== "undefined"
    ? await OD.graphLeise(OD_DATENSTAND())
    : null;
  let geraet = null;
  try { geraet = await idbLies("datenstand"); } catch (_) {}
  const kandidaten = [[lokal, "Heimnetz"], [cloud, "OneDrive"],
                      [geraet, "Gerät"]].filter(([d]) => d);
  if (!kandidaten.length) return;
  kandidaten.sort((a, b) =>
    String(b[0].geaendert || "").localeCompare(String(a[0].geaendert || "")));
  // v234 (Punkt 84): auf Tobias' Geraet zuerst fragen, ob in OneDrive ein
  // FREMDER Stand liegt - vor standWahlKlaeren und vor jedem Schreiben. Die
  // Start-Frage ersetzt dort die Aelter/Neuer-Frage. Andreas Geraet: nie.
  if (einst.abendKnopf && (await fremdenStandKlaeren(cloud, geraet))) return;
  // Wuerde der Zeit-Gewinner Marken verschlucken? Dann fragen, bevor
  // irgendetwas angefasst wird (v136). Gibt false zurueck, wenn hier Schluss
  // ist - entweder weil die Wahl schon umgesetzt wurde oder weil sie vertagt
  // wurde. In beiden Faellen darf der normale Weg NICHT weiterlaufen.
  // Fremder Stand in OneDrive und Eigenes hier: der laufende Stand kann neuer
  // sein als der auf dem Geraet gespeicherte, dann zaehlt er.
  let paar = kandidaten.find((p) => p[1] === "Gerät");
  if (!paar && datenstand && cloudFremd(cloud)) {   // Geraetespeicher defekt: der laufende zaehlt
    paar = [geraet = datenstand, "Gerät"];
    kandidaten.push(paar);
    kandidaten.sort((a, b) =>
      String(b[0].geaendert || "").localeCompare(String(a[0].geaendert || "")));
  }
  if (paar && datenstand && String(datenstand.geaendert || "") > String(paar[0].geaendert || ""))
    geraet = datenstand;
  const konflikt = !einst.abendKnopf && standKonflikt(cloud, geraet);
  if (konflikt) {
    paar[0] = geraet;
    kandidaten.sort((a, b) =>
      String(b[0].geaendert || "").localeCompare(String(a[0].geaendert || "")));
  }
  if (cloud) konfliktOffen = konflikt;
  if (!(await standWahlKlaeren(kandidaten, konflikt))) {
    // Vertagt beim Kaltstart: ohne Stand stuende die App leer da. konfliktOffen
    // haelt das Hochladen weiter an.
    if (konflikt && konfliktOffen && !datenstand) geraetEinsetzen(geraet);
    return;
  }
  // Gleicher Stand hier und dort ist auch gesehen: datenstandUebernehmen() lehnt ihn
  // als "nicht neuer" ab, der Merker unten kaeme dann nie (Pruefung 23.12., Fund 1).
  const gesehen = () => {
    if (cloud && Array.isArray(cloud.marken) &&
        (!cloudSync() || cloudFremd(cloud) || String(cloud.geaendert || "") > cloudSync().stempel))
      cloudGesehen(cloud.geaendert);
  };
  if (cloud && datenstand && String(cloud.geaendert || "") === String(datenstand.geaendert || "")) gesehen();
  // Ab hier wird das globale Objekt angefasst - erst fragen, ob das gerade
  // erlaubt ist (v108). Wird abgelehnt, NICHTS weiter tun: ein idbSchreib()
  // wuerde sonst den alten Stand als den neuen wegschreiben.
  if (!datenstandUebernehmen(kandidaten[0])) {
    // Abgelehnt heisst: der Kandidat wird nicht eingesetzt. Die Sicherungen
    // haengen aber am VORHANDENEN Stand, nicht am abgelehnten - sie duerfen
    // nicht mit ausfallen (Codex-Gegenpruefung 11.09.). Sonst liefe bei
    // wiederholter Ablehnung wiederholt keine Rueckfahrkarte und kein
    // Tagesbackup, und genau die braucht man, wenn etwas klemmt.
    // Der faellige Rueck-Upload haengt ebenfalls am VORHANDENEN Stand und
    // faellt sonst mit aus (v131). Der `return` hier lag VOR dem Auto-Abgleich
    // weiter unten - wer offline etwas eintrug und spaeter neu lud, OHNE etwas
    // Neues zu tippen, dessen Aenderung blieb auf dem Geraet liegen. Erst die
    // naechste Eingabe stiess ueber datenstandPersistieren() wieder einen
    // Upload an.
    //
    // Der Kommentar in datenstandUebernehmen() behauptete an der
    // Gleichstands-Ablehnung, sie koste "nur eine verzoegerte Uebernahme".
    // Sie kostete auch den Weg zurueck zu OneDrive - und das ist der Weg, auf
    // dem Andreas Arbeit ueberhaupt bei Tobias ankommt. Gefunden 16.09.
    if (datenstand && cloud &&
        String(cloud.geaendert || "") < String(datenstand.geaendert || "")) {
      logZeile("stand-nachgereicht", { grund: "Cloud aelter trotz Ablehnung",
        ...logMehr({ soll: datenstand.geaendert, ist: cloud.geaendert }) });
      // v177 (Backlog 42/F7): klappt das stille Nachreichen, muss auch die
      // Karte "Nur auf diesem Geraet" weg - sie behauptete sonst weiter das
      // Gegenteil, bis Andrea selbst etwas eintraegt. Nur bei Erfolg.
      persistKettenLauf(() => cloudStandSchreiben(datenstand))
        .then((ok) => { if (ok) wolkeMerken(true); });
    }
    if (datenstand) { versionsSicherung(); autoBackupPruefen(); }
    return;
  }
  // Erst jetzt gilt der Cloud-Stand als gesehen: er ist uebernommen oder aelter.
  gesehen();
  if (datenstandQuelle !== "Gerät") {
    // Auch dieser Schreiber gehoert in die Kette (Codex 16.09., Fund 5).
    // Direkt davor hat datenstandUebernehmen() das globale Objekt ERSETZT
    // ([datenstand, datenstandQuelle] = paar) - der zweite Objekttausch
    // neben backupLaden(). Laeuft gleichzeitig ein Persistieren, schreibt
    // diese Zeile den neuen Stand aufs Geraet, waehrend der alte noch zur
    // Cloud unterwegs ist: genau das Auseinanderlaufen aus Backlog 5.
    await persistKettenLauf(
      () => idbSchreib("datenstand", datenstand).then(() => {
        // Befund 9: Geraet ist wieder auf dem neuesten Stand
        if (einst.geraetVeraltet) {
          delete einst.geraetVeraltet;
          try { localStorage.setItem(EINST_KEY, JSON.stringify(einst)); } catch (_) {}
        }
      }).catch(() => {}));
  } else if (cloud &&
             String(cloud.geaendert || "") < String(datenstand.geaendert || "")) {
    // Auto-Abgleich: Geraet ist neuer als OneDrive -> still zuruecksichern.
    // ponytail: keine WLAN-Erkennung (koennen Browser nicht zuverlaessig),
    // die Datei ist winzig - Abgleich laeuft einfach bei jedem Laden.
    // Durch die Kette (v128): das hier ist der ZWEITE Schreiber auf
    // datenstand.json. Lief er gleichzeitig mit einem Persistieren, konnten
    // sich die beiden PUTs ueberholen - genau der Fall aus Backlog 5.
    persistKettenLauf(() => cloudStandSchreiben(datenstand))
      .then((ok) => { if (ok) wolkeMerken(true); });   // v177 (F7), wie oben
  }
  // Rueckfahrkarte fuer ein missratenes Release ZUERST, dann das taegliche
  // Backup. Beide bewusst OHNE await: der Start soll nicht auf einen
  // Upload warten.
  versionsSicherung();
  autoBackupPruefen();
}

// ------------------------------- Sicherung vor dem Versionswechsel (v97)
// Die Rueckfahrkarte fuer ein missratenes Update. Die Software rollt man
// ueber git zurueck (revert + neue Versionsnummer, nicht zurueck auf die
// alte - die App zeigt APP_VERSION an, und "v95" muss "v95" heissen).
// Der Datenstand braucht aber eine eigene Kopie, und zwar von VOR dem
// ersten Lauf der neuen Fassung.
//
// Genau EINE Kopie je Version, nicht je Tag - und mit eigenem Dateinamen.
// Haette sie denselben Namen wie das taegliche Auto-Backup
// (cockpit-datenstand-<datum>.json), wuerde sie es am selben Tag
// ueberschreiben und damit eine Sicherung vernichten statt eine anzulegen.
//
// Der Stand wird SOFORT eingefroren, nicht erst beim Upload: erledigen()
// und Co. veraendern datenstand an Ort und Stelle. Ohne den Klon koennte
// ein Tipp waehrend des laufenden Uploads in die Sicherung durchschlagen -
// eine Sicherung mit dem Zustand DANACH ist wertlos.
//
// Rueckgabewert nur fuer den Selbsttest; der Aufrufer wertet ihn nicht aus.
// Sicherung schreiben und dabei SAGEN, was schiefging (v105).
//
// graphPutLeise() gibt nur true/false zurueck. Fuer eine Sicherung ist das
// zu wenig: "Ordner fehlt" braucht eine andere Antwort als "offline".
// Tobias 11.09.: "Wenn der Graph leise ist, dann machen wir ihn laut."
//
// Der Ordner wird BEWUSST NICHT angelegt - gleiche Regel wie beim
// Datenbank-Pfad. Ein Ordner, den die App still erzeugt, versteckt einen
// falsch eingestellten Pfad; dann liegen die Sicherungen irgendwo und
// niemand merkt es. Stattdessen: klare Meldung und der Pruefen-Knopf in
// den Einstellungen.
async function sicherungSchreiben(pfad, daten) {
  // conflictBehavior=replace ausdruecklich dazusagen. Eine Sicherung mit
  // gleichem Namen (gleiche Version bzw. gleicher Tag) SOLL die alte
  // ersetzen - sonst blieben zwei Staende mit demselben Datum stehen, und
  // beim Zurueckholen waere nicht klar, welcher gilt. Ohne den Parameter
  // antwortet Graph auf eine vorhandene Datei je nach Weg mit 409.
  const r = await OD.graphRoh(pfad + "?@microsoft.graph.conflictBehavior=replace", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(daten),
  });
  if (!r) return { ok: false, text: "nicht angemeldet oder offline" };
  if (r.ok) return { ok: true };
  if (r.status === 404) {
    return { ok: false, fehlt: true,
      text: "Sicherungs-Ordner nicht gefunden — in den Einstellungen unter " +
            "„Pfad Sicherungen“ prüfen. Es wurde NICHTS gesichert." };
  }
  return { ok: false, text: "Sichern fehlgeschlagen (Fehler " + r.status + ")" };
}

// Welche Sicherungen fliegen raus? Pur gehalten (Liste rein, Liste raus),
// damit test_v105.js das ohne OneDrive prueft - wie backupFaellig().
//
// Zwei Regeln, die aus echten Daten kommen:
//  - Geloescht wird NUR, was die App selbst schreibt. Der Ordner ist
//    einstellbar; zeigt er versehentlich auf einen Dokumente-Ordner, darf
//    dort nichts verschwinden.
//  - Die Versionssicherung der laufenden Version bleibt immer. Sie ist die
//    Rueckfahrkarte fuer genau die Version, die gerade laeuft.
function sicherungenAussortieren(dateien, version, max = SICHERUNGEN_MAX) {
  // Der Name muss GANZ passen, nicht nur vorne. Ein Praefix-Muster fing
  // auch "cockpit-datenstand-alt.json.bak" - eine Datei, die die App nie
  // geschrieben hat und trotzdem geloescht haette (test_v105 Fall 5).
  const unsere = (dateien || []).filter((d) =>
    /^cockpit-datenstand-\d{4}-\d{2}-\d{2}\.json$/.test(String(d.name || "")) ||
    /^cockpit-vor-v\d+-\d{4}-\d{2}-\d{2}\.json$/.test(String(d.name || "")));
  const geschuetzt = "cockpit-vor-" + version + "-";
  const bleibt = [], rest = [];
  for (const d of unsere) {
    (String(d.name).startsWith(geschuetzt) ? bleibt : rest).push(d);
  }
  rest.sort((a, b) => String(b.lastModifiedDateTime || "")
    .localeCompare(String(a.lastModifiedDateTime || "")));
  // Dazu je Kalenderwoche das neueste Tages-Backup, fuer die 4 Wochen VOR
  // den behaltenen (Tobias 04.10., Großtest): mit nur 4 Sicherungen reichte
  // das Netz bei taeglichem Backup 4 Tage zurueck - ein stiller Verlust, der
  // erst nach einer Woche auffiel, war aus keinem Backup mehr zu holen.
  // Woche ueber das Datum IM NAMEN (Montag als Schluessel), nicht ueber
  // lastModifiedDateTime - das verschiebt OneDrive bei jedem Kopieren.
  const woche = (d) => {
    const m = /^cockpit-datenstand-(\d{4})-(\d{2})-(\d{2})\.json$/.exec(String(d.name));
    if (!m) return null;
    const tag = Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000;
    return tag - ((new Date(tag * 86400000).getUTCDay() + 6) % 7);
  };
  const neueste = new Set(rest.slice(0, max).map(woche));
  // Nur die 4 Wochen VOR der juengsten behaltenen - kein uraltes Backup als
  // "Wochen-Sicherung" (test_v105 Fall 6: eins vom Januar ohne Stempel).
  const juengste = Math.max(...[...neueste].filter((w) => w !== null), -Infinity);
  // Je Woche das juengste DATUM IM NAMEN behalten, nicht die zuletzt
  // geaenderte Datei (Codex, Diff-Review 04.10.: eine nachtraeglich kopierte
  // Montagsdatei verdraengte sonst den Sonntag derselben Woche).
  const alt = rest.slice(max);
  const behalten = new Set(), wochen = new Set();
  for (const d of alt.slice().sort((a, b) => String(b.name).localeCompare(String(a.name)))) {
    const w = woche(d);
    if (w === null || neueste.has(w) || wochen.has(w) || wochen.size >= 4 ||
        w < juengste - 5 * 7) continue;
    wochen.add(w);
    behalten.add(d);
  }
  return alt.filter((d) => !behalten.has(d));
}

// Aufraeumen nach dem Schreiben. Ein Fehlschlag hier ist kein Drama - die
// Sicherung steht ja schon -, deshalb leise. Graph-DELETE landet im
// OneDrive-Papierkorb, nichts ist endgueltig weg.
async function sicherungenAufraeumen() {
  const r = await OD.graphRoh(sicherungBasis() +
    ":/children?$select=id,name,lastModifiedDateTime&$top=200");
  if (!r || !r.ok) return 0;
  const weg = sicherungenAussortieren(((await r.json()).value) || [],
                                      APP_VERSION);
  let n = 0;
  for (const d of weg) {
    const a = await OD.graphRoh("/me/drive/items/" + d.id, { method: "DELETE" });
    if (a && a.ok) n++;
  }
  return n;
}

async function versionsSicherung() {
  if (!datenstand || einst.appStand === APP_VERSION) return "uebersprungen";
  if (typeof OD === "undefined" || !OD.konto()) return "kein-konto";
  const stand = JSON.parse(JSON.stringify(datenstand));
  const ziel = `${sicherungBasis()}/cockpit-vor-${APP_VERSION}-` +
               `${lokalIso().slice(0, 10)}.json:/content`;
  // Fehlschlag (offline): Merker NICHT setzen, dann versucht es der
  // naechste Start erneut. Lieber eine Sicherung zu spaet als keine.
  const erg = await sicherungSchreiben(ziel, stand);
  if (!erg.ok) {
    // Laut werden (v105): ein fehlender Ordner ist ein Einrichtungsfehler
    // und bleibt sonst unsichtbar, bis jemand die Sicherung braucht.
    if (erg.fehlt) banner(erg.text);
    return "fehler";
  }
  einst.appStand = APP_VERSION;
  localStorage.setItem(EINST_KEY, JSON.stringify(einst));
  sicherungenAufraeumen();   // ohne await: der Start wartet nicht aufs Aufraeumen
  return "gesichert";
}

// Sichtbar machen, ob die Rueckfahrkarte wirklich existiert. Ohne diese
// Zeile waere ein dauerhaft fehlschlagender Upload ein stiller Fehlschlag,
// der wie Erfolg aussieht - das Muster, das dieses Projekt fuenfmal
// gekostet hat (v70, v71, v90, v93, und der Word-Rueckweg am 08.09.).
function versionsSicherungText() {
  return einst.appStand === APP_VERSION
    ? `Sicherung vor ${APP_VERSION}: liegt in OneDrive`
    : `Sicherung vor ${APP_VERSION}: steht noch aus`;
}

// ------------------------------------------- Automatisches Backup (v51)
// Abgrenzung, sonst verwechselt man das mit "Jetzt sichern": Sichern
// ueberschreibt die EINE datenstand.json (passiert ohnehin bei jeder
// Aenderung) - das rettet nichts, wenn vorgestern etwas Falsches passiert
// ist. Hier entsteht stattdessen eine KOPIE PRO DATUM, die genau das
// ueberlebt. Ziel ist OneDrive und nicht der Download-Ordner, weil ein
// Browser ohne Nutzergeste nichts herunterladen darf.
// ponytail: liegt neben datenstand.json statt in einem Backups/-Unterordner
// - spart das Anlegen des Ordners per Graph. Unterordner, wenn es dort
// unuebersichtlich wird.
const OD_BACKUP = (datum) =>
  `${sicherungBasis()}/cockpit-datenstand-${datum}.json:/content`;

// Pur gehalten (Datum wird hereingereicht), damit test_kadenz.js das
// Faelligkeits-Rechnen ohne Uhr und ohne OneDrive pruefen kann.
function backupFaellig(e, heute) {
  const tage = Number(e.autoTage);
  if (!tage || tage < 1) return false;      // 0, leer oder Unsinn = aus
  if (!e.autoStand) return true;            // noch nie gesichert -> sofort
  const alt = Date.parse(e.autoStand + "T00:00:00");
  const neu = Date.parse(heute + "T00:00:00");
  if (isNaN(alt) || isNaN(neu)) return true; // kaputter Merker -> lieber sichern
  // Gerundet: zwischen zwei lokalen Mitternaechten liegen bei der
  // Zeitumstellung 23 oder 25 Stunden. Roh geteilt fiel das Backup am Tag
  // nach der Fruehjahrsumstellung aus (Jahreslauf im Großtest, 29.03.2027).
  return Math.round((neu - alt) / 86400000) >= tage;
}

function autoBackupText() {
  if (!Number(einst.autoTage)) return "Automatisches Backup: aus";
  return `Alle ${einst.autoTage} Tage · ` +
    (einst.autoStand ? "zuletzt " + einst.autoStand : "noch keins angelegt");
}

// Laeuft beim Laden mit, ohne den Start aufzuhalten (kein await beim
// Aufrufer). Schlaegt der PUT fehl (offline), bleibt der Merker stehen -
// beim naechsten Start wird es erneut versucht.
async function autoBackupPruefen() {
  if (!datenstand || typeof OD === "undefined" || !OD.konto()) return;
  const heute = lokalIso().slice(0, 10);
  if (!backupFaellig(einst, heute)) return;
  const erg = await sicherungSchreiben(OD_BACKUP(heute), datenstand);
  if (!erg.ok) {
    // v105: frueher endete der Versuch hier still. Ein Backup, das
    // stillschweigend ausbleibt, ist nicht von einem erfolgreichen zu
    // unterscheiden - genau das Muster, das dieses Projekt fuenfmal
    // gekostet hat (v70, v71, v90, v93, Word-Rueckweg am 08.09.).
    if (erg.fehlt) banner(erg.text);
    return;
  }
  einst.autoStand = heute;
  localStorage.setItem(EINST_KEY, JSON.stringify(einst));
  const weg = await sicherungenAufraeumen();
  banner("Automatisches Backup in OneDrive angelegt." +
         (weg ? ` ${weg} alte in den Papierkorb.` : ""));
}

// "Jetzt sichern" (Phase 4): Datenstand aktiv nach OneDrive schreiben,
// Zeitstempel pro Geraet in den Einstellungen (localStorage).
function sicherungsText() {
  return einst.gesichert
    ? "Zuletzt gesichert: " + einst.gesichert
    : "Noch nicht von diesem Gerät gesichert";
}

async function datenstandSichern(statusEl) {
  if (!datenstand) { banner("Kein Datenstand geladen."); return; }
  if (geraetStandGesperrt()) {
    banner("⚠ Nicht gesichert — auf diesem Gerät liegt ein älterer Stand "
      + "als in OneDrive. Bitte die App mit Internet neu öffnen.");
    return;
  }
  statusEl.textContent = "Sichere …";
  // Dritter Schreiber, auch er durch die Kette (v128). Andrea kann "Jetzt
  // sichern" druecken, waehrend ein Persistieren noch laeuft - dann waren es
  // bis v127 zwei PUTs auf dieselbe Datei.
  kontoStempeln();
  const ok = typeof OD !== "undefined" &&
    // Sperre auch IM Kettenschritt pruefen (Codex Runde 2): zwischen Klick und
    // Schreiben koennte der Stand gewechselt haben.
    await persistKettenLauf(() => (geraetStandGesperrt() ? false
      : cloudStandSchreiben(datenstand)));
  if (ok) {
    einst.gesichert = lokalIso().slice(0, 16).replace("T", " ");   // Ortszeit, nicht UTC (Großtest)
    localStorage.setItem(EINST_KEY, JSON.stringify(einst));
  }
  wolkeMerken(ok);
  statusEl.textContent = sicherungsText();
  banner(ok ? "Datenstand nach OneDrive gesichert."
            : konfliktOffen || fremderStand
            ? "Noch nicht gesichert: Erst entscheiden, welcher Stand gilt."
            : "Sichern fehlgeschlagen — bei OneDrive angemeldet?");
}

// Backup-Datei in den Download-Ordner (Phase 4): ueberlebt auch das
// Loeschen der Browserdaten. Wiederherstellen bei Bedarf von Hand
// (Datei zurueck nach OneDrive/Apps/Cockpit legen).
// praefix (optional): eigener Dateiname-Anfang. Gebraucht von
// backupLaden() fuer die Sicherheitskopie vor dem Zurueckspielen.
// ACHTUNG typeof-Pruefung: der Knopf haengt als onclick direkt an dieser
// Funktion und reicht ein MouseEvent als ersten Parameter durch. Ohne die
// Pruefung stuende "[object MouseEvent]" im Dateinamen.
// Gibt zurueck, OB die Kopie zustande kam. backupLaden() haengt daran:
// dort ist sie die einzige Rueckfahrkarte, und ein stilles "hat nicht
// geklappt" waere schlimmer als gar kein Versprechen.
function datenstandBackup(praefix) {
  if (!datenstand) { banner("Kein Datenstand geladen."); return false; }
  const name = typeof praefix === "string" ? praefix : "cockpit-datenstand-";
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(
    [JSON.stringify(datenstand, null, 2)], { type: "application/json" }));
  // Uhrzeit MIT im Namen: zwei Rueckspielungen am selben Tag duerfen sich
  // nicht gegenseitig ueberschreiben - sonst ist die Sicherheitskopie im
  // zweiten Anlauf genau der Stand, vor dem sie schuetzen sollte.
  // lokalIso() statt toISOString(): der Rest der App stempelt in Lokalzeit.
  // Um 00:30 truege die Datei sonst das Datum von gestern - und man sucht
  // im Ernstfall unter dem falschen Tag.
  a.download = name +
    lokalIso().slice(0, 16).replace("T", "-").replace(":", "") + ".json";
  a.click();
  URL.revokeObjectURL(a.href);
  banner("Backup liegt im Download-Ordner.");
  return true;
}

// Snapshot aus zwei Quellen, die neuere gewinnt (Feld "erzeugt"):
// 1) lokaler Server (frisch im Heimnetz, sonst Service-Worker-Cache),
// 2) OneDrive-Kopie per Graph (frisch ueberall, sobald angemeldet -
//    export_snapshot.py legt sie in OneDrive/Apps/Cockpit ab).
// Damit ist der Heimserver unterwegs nicht mehr noetig (Phase 3).
async function laden() {
  // Datenstand parallel mitziehen (Phase 4). Seit Phase 5 haengt die
  // Pitchlisten-Anzeige mit daran (Overlay) - deshalb unten mit abwarten.
  const datenstandFertig = datenstandLaden().catch(() => {});
  let lokal = null, lokalFehler = "nicht erreichbar";
  try {
    const antwort = await fetch("daten/snapshot.json", { cache: "no-store" });
    if (antwort.ok) lokal = await antwort.json();
    else lokalFehler = `HTTP ${antwort.status}`;
  } catch (fehler) {
    lokalFehler = fehler.message;
  }
  // Warum die OneDrive-Quelle fehlt, wird jetzt AUSGEWERTET (v90).
  // Vorher: graphLeise() lieferte bei jedem Problem null, die App fiel
  // still auf die Geraetekopie zurueck und zeigte veraltete Zahlen -
  // ohne ein Wort. Genau so hat Tobias am 06.09. nach dem Umzug auf
  // "Datenbank" weiter 62 Follow-ups gesehen, obwohl im frischen
  // Snapshot 60 standen: sein Handy zeigte noch auf den alten Pfad,
  // bekam einen 404 und nahm klaglos seinen eigenen alten Stand.
  // Dieselbe Klasse Fehler wie v70/v71 - stiller Rueckfall statt Ansage.
  let cloud = null;
  datenPfadFehler = null;
  if (typeof OD !== "undefined") {
    const r = await OD.graphRoh(OD_SNAPSHOT());
    if (r && r.ok) {
      try { cloud = await r.json(); } catch (_) { /* kaputtes JSON */ }
    } else if (r && r.status === 404) {
      datenPfadFehler = "Der eingestellte Ordner existiert in OneDrive nicht "
        + "(" + datenBasis().split("root:")[1] + "). Die App zeigt gerade den "
        + "zuletzt auf diesem Gerät gespeicherten Stand.";
    } else if (r) {
      datenPfadFehler = "OneDrive antwortet mit Fehler " + r.status
        + ". Die App zeigt den zuletzt auf diesem Gerät gespeicherten Stand.";
    }
    // r === null: nicht angemeldet oder offline. Das ist kein Fehlpfad -
    // dafuer gibt es die OneDrive-Knopf in der Leiste unten.
  }
  // Dritte Quelle: letzter aufs Geraet gesicherter Snapshot (IndexedDB).
  // Ohne die zeigte die App im Flugmodus "Keine Daten" (Tobias 30.08.) -
  // auf GitHub Pages kommt der Snapshot nur aus OneDrive, offline = nichts.
  let geraet = null;
  try { geraet = await idbLies("snapshot"); } catch (_) {}
  const beste = [lokal, cloud, geraet].filter(Boolean).sort(
    (a, b) => String(b.erzeugt || "").localeCompare(String(a.erzeugt || "")))[0];
  await datenstandFertig; // Overlay (Phase 5) braucht den Datenstand vor dem Rendern
  // v234: alte X einmalig einordnen (Codex R1 Fund 3), dann speichern.
  if (antwortartenEinordnen(datenstand)) datenstandPersistieren();

  // ------------------------------------------------------------- S1
  // Die Zeitraeume kommen ab hier IMMER aus dem Datenstand, auch wenn ein
  // Snapshot da ist. Zwei Gruende: der Datenstand kennt auch die in der App
  // eingetragenen Ereignisse, und ein neuer Monat erscheint sofort statt
  // erst nach dem naechsten PC-Lauf.
  const abgeleitet = zeitraeumeAusDatenstand(datenstand && datenstand.marken);

  // Gewaehlten Zeitraum ueber das LABEL merken, nicht ueber den Index: die
  // Liste waechst jetzt von allein, und "Index 3" ist danach ein anderer
  // Monat als vorher (Codex, 19.09.).
  const zuvor = (snap && snap.zeitraeume && snap.zeitraeume[zi]
                 && snap.zeitraeume[zi].label) || "";

  // Ohne Snapshot laeuft die App weiter, solange Ereignisse im Datenstand
  // stehen. Historie und Kerninfos liegen dort ohnehin; der Snapshot war
  // zuletzt nur noch Kalender. Fehlt BEIDES, ist wirklich nichts da.
  if (!beste && !abgeleitet.length) throw new Error(lokalFehler);
  if (beste && beste !== geraet) {
    try { await idbSchreib("snapshot", beste); } catch (_) {}
  }
  snap = beste || {
    erzeugt: (datenstand && datenstand.geaendert) || "",
    quelldateien: (datenstand && datenstand.marken || []).length,
    historie: {}, kerninfos: {}, zeitraeume: [],
  };
  if (abgeleitet.length) snap.zeitraeume = abgeleitet;
  ladefehler = null;
  const wieder = snap.zeitraeume.findIndex((z) => z.label === zuvor);
  zi = wieder >= 0 ? wieder : 0;
}

document.getElementById("einstellungen").onclick = sheetEinstellungen;
document.getElementById("hilfe").onclick = sheetHilfe;

document.getElementById("zurueck").onclick = () => {
  // Eine Ebene hoch, nicht Browser-History: vorhersagbar bei Direktaufruf.
  // Alles, was hier nicht steht, haengt unter UGC.
  const h = location.hash;
  location.hash = h.startsWith("#/buecher/") ? "#/buecher"
    : ["#/ugc", "#/buecher", "#/wochenplan"].includes(h) ? "#/" : "#/ugc";
};
window.addEventListener("hashchange", render);
// Nach dem (asynchronen) MSAL-Start einmal neu laden + rendern: die
// OneDrive-Karte zeigt dann den Login-Zustand, und laden() kann jetzt
// auch die OneDrive-Kopie des Snapshots beruecksichtigen
window.addEventListener("od-ready", async () => {
  try { await laden(); } catch (_) { /* Fehlerbild steht schon */ }
  render();
  // Kaltstart = Rueckkehr (v178, Backlog 45). visibilitychange feuert beim
  // frischen Start NICHT - die Seite beginnt schon sichtbar. Wischte
  // Android die App weg, wartete eine Word-Aenderung deshalb bis zur
  // naechsten Rueckkehr (am 27.09. am Geraet: Teaballs, Brotliebling).
  // Hier und nicht in laden(): vorher ist OneDrive nicht verbunden.
  // Dieselbe Reihenfolge wie abgleichBeiRueckkehr(): erst wartende
  // App-Eintraege ins Book, dann lesen, dann pruefen. BEWUSST ohne await -
  // der Start wartet nicht darauf, das Ergebnis zeichnet sich selbst nach.
  outboxAbarbeiten();
  autorinAbgleich();
  // v234 (Punkt 84): nach OK auf die Start-Frage alle Books lesen - nach dem
  // ersten Zeichnen, mit Fortschritt im Banner.
  if (andreasImportNachStart) await andreasImportNachholen();
  importDannPruefen();
});

// Persistenter Speicher (Phase 4): sonst darf der Browser IndexedDB bei
// Platzmangel still wegraeumen. Bei installierter PWA meist auto-genehmigt.
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist().catch(() => {});
}

// Eine fertig geladene, aber noch nicht uebernommene Version meldet sich
// hier. Der Wartestand ist ein PLATZ, keine Warteschlange: kommt waehrend
// des Wartens noch ein Release, ersetzt es das wartende - ein Druck landet
// also immer auf der NEUESTEN Version, nie auf einer Zwischenstufe.
// Deshalb reicht eine Leiste und ein Knopf, ohne Zaehler.
let wartenderWorker = null;
let swRegistrierung = null; // fuer "Nach Update suchen" in den Einstellungen

// Handbetrieb fuer den Fall, dass der automatische Weg wieder klemmt
// (v125, Tobias 15.09.). Sucht auf Zuruf und zeigt die Leiste, wenn eine
// Version wartet. Der Weg ueber updateBereit() ist Absicht: eine Stelle
// baut die Leiste, nicht zwei.
function updateSuchKnopf() {
  const knopf = el("button", "chip", "↻ Nach Update suchen");
  knopf.onclick = async () => {
    if (!swRegistrierung) { banner("Update-Prüfung nicht verfügbar"); return; }
    knopf.disabled = true;
    knopf.textContent = "Suche …";
    let pruefFehler = false;
    try { await swRegistrierung.update(); } catch (e) { pruefFehler = true; /* offline: unten melden */ }
    // update() kehrt zurueck, sobald die neue Version INSTALLIERT WIRD, nicht
    // wenn sie fertig ist (v207) - waiting war dann noch leer und es hiess
    // "Kein Update bereit", obwohl gerade eins kam. Also abwarten.
    const neu = swRegistrierung.installing;
    if (neu) await new Promise((fertig) => neu.addEventListener("statechange",
      () => { if (neu.state !== "installing") fertig(); }));
    knopf.disabled = false;
    knopf.textContent = "↻ Nach Update suchen";
    const wartend = swRegistrierung.waiting;
    if (wartend) {
      wartenderWorker = null; // vorheriges "Später" darf nicht blockieren
      updateBereit(wartend);
      banner("Neue Version bereit");
    } else if (pruefFehler) {
      // Vorher hiess es auch offline "Kein Update bereit" - eine Behauptung
      // ueber einen Server, den die App gar nicht erreicht hat (Großtest).
      banner("Update-Prüfung fehlgeschlagen (offline?) · " + APP_VERSION);
    } else {
      banner("Kein Update bereit · " + APP_VERSION);
    }
  };
  return knopf;
}

function updateBereit(sw) {
  if (!sw || sw === wartenderWorker) return;
  wartenderWorker = sw;
  if (document.getElementById("updateleiste")) return;
  const leiste = el("div", "updateleiste");
  leiste.id = "updateleiste";
  leiste.append(el("span", null, "Neue Version bereit"));
  const jetzt = el("button", "chip haupt", "Jetzt laden");
  // Kein eigener reload hier: der Worker uebernimmt, dadurch feuert
  // controllerchange - und DORT wird neu geladen. Eine Stelle, nicht zwei.
  jetzt.onclick = () => {
    jetzt.disabled = true;
    jetzt.textContent = "Lädt …";
    wartenderWorker.postMessage("uebernehmen");
  };
  const spaeter = el("button", "chip", "Später");
  // wartenderWorker MUSS hier zurueckgesetzt werden (v125, Andrea 14.09.):
  // sonst greift oben "sw === wartenderWorker" und die Leiste kann in
  // dieser Seitensitzung nie wieder erscheinen. Andrea drueckte "Später",
  // wischte die App weg, oeffnete sie neu - Android WECKT die PWA meist nur
  // auf, also lief kein Startcode, die Variable blieb gesetzt und das
  // Update blieb unsichtbar. "Später" heisst spaeter, nicht nie.
  spaeter.onclick = () => {
    leiste.remove();
    wartenderWorker = null;
  };
  leiste.append(jetzt, spaeter);
  document.body.append(leiste);
}

if ("serviceWorker" in navigator) {
  // Soll/Ist-Abgleich (Tobias 30.08.): reg.update() vergleicht den
  // installierten Service Worker byteweise mit dem auf GitHub und laedt
  // bei Abweichung die neue Version. Laeuft beim App-Start UND bei jeder
  // Rueckkehr in die App - Android weckt PWAs oft nur auf statt sie neu
  // zu starten, dann laeuft kein Startcode und der Start-Check allein
  // wuerde Updates verpassen (so blieb v22 haengen).
  navigator.serviceWorker.register("service-worker.js")
    .then((reg) => {
      swRegistrierung = reg;
      reg.update();
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState !== "visible") return;
        reg.update();
        // Erneut anbieten (v125): reg.update() loest KEIN "updatefound" aus,
        // wenn die neue Version schon installiert wartet. Ohne diese Zeile
        // fragt nach einem "Später" niemand mehr nach.
        updateBereit(reg.waiting);
      });
      // Schon einer da (App war zu, als das Release kam)?
      updateBereit(reg.waiting);
      // ... oder es kommt gerade einer rein.
      reg.addEventListener("updatefound", () => {
        const neu = reg.installing;
        if (!neu) return;
        neu.addEventListener("statechange", () => {
          // "installed" MIT vorhandenem controller = Update. Ohne
          // controller ist es die Erstinstallation - da gibt es nichts
          // zu fragen, die App laeuft ja schon mit diesen Dateien.
          if (neu.state === "installed" && navigator.serviceWorker.controller)
            updateBereit(reg.waiting || neu);
        });
      });
    })
    .catch(() => {});
  // Neuer Service Worker uebernimmt (skipWaiting) -> Seite einmal neu laden,
  // damit sofort die neue Version laeuft statt erst beim uebernaechsten Start.
  let neuGeladen = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (neuGeladen) return; // Schutz gegen Reload-Schleife
    neuGeladen = true;
    sessionStorage.setItem("cockpit-update", "1"); // Banner nach dem Reload
    location.reload();
  });
  if (sessionStorage.getItem("cockpit-update")) {
    sessionStorage.removeItem("cockpit-update");
    banner("App aktualisiert auf " + APP_VERSION);
  }
}

// Rueckkehr in die App: Daten frisch holen (Tobias 03.09., v69).
// VORHER wurde der Datenstand NUR beim Start geladen. Android weckt PWAs
// meist nur auf, statt sie neu zu starten - ein Geraet, das stundenlang
// im Hintergrund lag, hielt also einen alten Stand und ueberschrieb beim
// naechsten Eintrag den neueren des anderen Geraets (datenstandPersistieren
// schreibt die GANZE Datei, es gibt keinen Merge). Genau der Fall
// "Andrea arbeitet mit Handy UND Tablet".
// Gefahrlos: jede Aenderung wird sofort persistiert, es gibt keine
// ungespeicherten Eingaben, die ein Neuladen verlieren koennte.
// ponytail: schliesst das Fenster, nicht den Grenzfall - sind beide
// Geraete GLEICHZEITIG offen und werden bearbeitet, gewinnt weiter der
// letzte Schreiber. Dagegen haelt nur ein Abgleich je Marke oder ein
// If-Match/eTag beim PUT; erst bauen, wenn das real vorkommt.
let abgleichLaeuft = false;
let abgleichNachholen = false;      // Abgleich wartet auf ein leeres Sheet
let importNochmal = false;         // v177: Rueckkehr kam waehrend eines Imports

async function abgleichBeiRueckkehr() {
  if (abgleichLaeuft) return;         // Doppelaufrufe beim Aufwachen
  // Bei OFFENEM Sheet gar nicht erst laden (v95, Tobias 07.09.).
  // datenstandLaden() ERSETZT das globale datenstand-Objekt - ein offenes
  // Sheet haelt seine Marke aber per Closure aus dem alten Objekt. Der
  // naechste Klick veraenderte dann eine verwaiste Marke, und
  // datenstandPersistieren() schrieb den neuen Stand OHNE die Aenderung
  // nach OneDrive. Gemeldet als: "Brand-Book befuellt" abgehakt, Brand
  // kam nicht in die Pitchliste, Rating sah aus wie frisch angelegt.
  // Das passiert bei JEDER Rueckkehr, nicht nur im Konfliktfall: beim
  // Parsen entsteht immer ein neues Objekt, egal ob der Inhalt gleich ist.
  // Bis v95 schuetzte die Klausel unten nur das NEUZEICHNEN - die Daten
  // wurden trotzdem ausgetauscht. Genau diese Luecke.
  if (standGesperrt()) { abgleichNachholen = true; return; }
  abgleichLaeuft = true;
  // v177: dasselbe OBJEKT, nicht derselbe Zeitstempel. Ein eigenes Speichern
  // (seit S6 auch der Import) stempelt `geaendert` am selben Objekt um - fiel
  // das in laden(), hiess es faelschlich "anderes Geraet" (S6-Szenario
  // rueckkehr_serie, 4/20). Ein fremder Stand tauscht das Objekt aus.
  let vorher = datenstand;
  try {
    // Backlog 67 (Codex 25.10.): erst die Speicherkette leerlaufen lassen.
    // Sonst tauscht laden() den Stand, waehrend ein Speichern noch wartet -
    // und das schreibt danach den frisch geladenen Stand OHNE die Aenderung.
    // ponytail: wartet ohne Zeitgrenze wie abgleichNachholenFalls() - haengt
    // ein PUT, haengt auch der Abgleich. Zeitgrenze gehoert zu Backlog 71.
    await persistRuhe();
    // Waehrend des Wartens kann ein Sheet aufgegangen sein: wie oben vormerken.
    if (standGesperrt()) { abgleichNachholen = true; return; }
    vorher = datenstand;
    await laden();     // zieht den Datenstand selbst mit (siehe dort)
  } catch (_) {
    // offline oder OneDrive nicht erreichbar: alter Stand bleibt stehen
  } finally {
    abgleichLaeuft = false;
  }
  // v234 (Punkt 84): Start-Frage im warmen Pfad mit OK beantwortet
  if (andreasImportNachStart) andreasImportNachholen();
  // Wartende Book-Eintraege nachtragen (v103). Der richtige Moment:
  // Andrea kommt gerade aus Word zurueck, die Sperre ist gefallen.
  outboxAbarbeiten();
  // Der Bestandslauf (seit v137 hier, vier Ordner-Abrufe) steht seit v178
  // HINTER dem Import, in importDannPruefen() - vorher lief er gleichzeitig
  // und sah den Stand vor dem Import.
  //
  // S6: den Word-Stand von selbst holen. Ohne await - die Rückkehr
  // soll nicht darauf warten. Läuft NACH outboxAbarbeiten(), damit wartende
  // App-Einträge zuerst ins Book gehen; überschneiden sich beide trotzdem,
  // serialisiert bookKettig() je Marke, und eine Marke mit offenem Auftrag
  // stellt abgleichPlan() ohnehin zurück.
  //
  // SCHARF SEIT v177 (Tobias, 26.09.). Von v142 bis v176 stillgelegt, weil
  // der Weg nur gegen Attrappen gelaufen war. Vor dem Scharfschalten sechs
  // Szenarien im Simulator (athena/s6/, athena_import.js) gegen den echten
  // App-Code; drei Befunde daraus sind mit v177 behoben: Sheet-Waechter
  // direkt vor dem Einsetzen, stilles Speichern, ehrliche Entwarnung.
  //
  // Die Tragweite bleibt: den Knopf drückt jemand bewusst, diese Zeile läuft
  // bei JEDER Rückkehr in die App - nach einem Leser-Versionssprung über
  // alle Books.
  importDannPruefen();
  if (datenstand && datenstand !== vorher) {
    listeVeraltet = true;
    banner("Neuerer Stand von einem anderen Gerät geladen.");
  }
  // Nur neu zeichnen, wenn KEIN Sheet offen ist - sonst zieht man der
  // Nutzerin die Ansicht unter einem gerade offenen Formular weg.
  // Ist eines offen, zeichnet popstate beim Schliessen neu (listeVeraltet).
  if (!document.getElementById("schleier")) {
    listeVeraltet = false;
    render();
  }
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  abgleichBeiRueckkehr();
  autorinAbgleich();
});

einstAnwenden(); // gespeicherten Stil sofort anwenden, vor dem ersten Rendern
(async () => {
  try {
    await laden();
  } catch (fehler) {
    ladefehler = fehler.message;
  }
  render();
})();
