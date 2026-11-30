/* Vokabeltrainer · SPDX-License-Identifier: Apache-2.0 · © 2026 St.-Antonius-Gymnasium Lüdinghausen
 *
 * Lernende legen eigene Vokabellisten an und üben sie: Richtung wählbar, Antwort eintippen oder Karte umdrehen,
 * Karteikasten mit fünf Fächern und wachsenden Abständen, Vorlesen mit der Sprachausgabe des Geräts.
 * Listen lassen sich als Link oder Datei weitergeben (ohne Lernstand). Alles bleibt im Browser.
 *
 * Inhalt:  Grundlagen · Sprachen · Antwort prüfen · Karteikasten · Daten prüfen · Weitergeben · Vorlesen
 *          · Anwendung (Listen, Liste bearbeiten, Einstellungen, Abfrage, Ende, Hinweise, Allgemeines)
 */
"use strict";

/* ================================================================== Grundlagen */
const SPEICHER = "browserwerkzeuge-vokabeln";
const DESIGN = "browserwerkzeuge-theme";
const FORMAT = "browserwerkzeuge-vokabeln";          // alle Listen samt Lernstand (Speicher)
const LISTEN_FORMAT = "browserwerkzeuge-vokabelliste"; // eine Liste ohne Lernstand (Link, Datei)
const TAG = 24 * 60 * 60 * 1000;
const GRENZEN = { listen: 200, karten: 2000, text: 200 };
const LOESCHKNOPF = '<button type="button" class="klein-knopf" data-loeschen aria-label="Vokabel löschen" title="Vokabel löschen">✕</button>';

const $ = id => document.getElementById(id);
const esc = t => String(t).replace(/[&<>"']/g, z => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[z]));
const neueId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const mischen = liste => {
  for (let i = liste.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [liste[i], liste[j]] = [liste[j], liste[i]]; }
  return liste;
};
const tagesbeginn = zeit => { const d = new Date(zeit); d.setHours(0, 0, 0, 0); return d.getTime(); };

/* ================================================================== Sprachen */
const SPRACHEN = {
  en: { name: "Englisch", kurz: "EN", stimme: "en", artikel: [], zeichen: "" },
  fr: { name: "Französisch", kurz: "FR", stimme: "fr", artikel: ["le", "la", "les", "l'", "un", "une", "des"], zeichen: "é è ê ë à â ç î ï ô û ù ü œ æ « »" },
  es: { name: "Spanisch", kurz: "ES", stimme: "es", artikel: ["el", "la", "los", "las", "un", "una", "unos", "unas"], zeichen: "á é í ó ú ü ñ ¿ ¡" },
  la: { name: "Latein", kurz: "LA", stimme: null, artikel: [], zeichen: "ā ē ī ō ū" },
  xx: { name: "andere Sprache", kurz: "…", stimme: null, artikel: [], zeichen: "" }
};
const DEUTSCHE_ARTIKEL = ["der", "die", "das", "ein", "eine"];
const TIPPS = {
  en: "Verben gern mit (to) eintragen, z. B. „(to) feed“ – dann zählt die Antwort mit und ohne „to“.",
  fr: "Nomen mit Artikel eintragen, z. B. „le chien“ – beim Abfragen gehört der Artikel dazu.",
  es: "Nomen mit Artikel eintragen, z. B. „el perro“ – beim Abfragen gehört der Artikel dazu.",
  la: "Im Feld „Zusatz“ Stammformen oder Genitiv eintragen, z. B. „amo, amavi, amatum“ oder „-is f.“. Längenzeichen (ā) sind beim Prüfen egal.",
  xx: "Mehrere Bedeutungen mit Komma oder Semikolon trennen; eine davon genügt beim Abfragen."
};

/* ================================================================== Antwort prüfen
 * Ergebnis: { status: "richtig" | "fast" | "falsch", hinweis }. „fast“ heißt: Die Lernenden entscheiden selbst.
 */
const Pruefung = {
  // Vergleichbare Form: Kleinbuchstaben, einheitliche Apostrophe, keine Satzzeichen am Rand, Latein ohne Längenzeichen
  normal(text, sprache) {
    let t = String(text).normalize("NFC").toLowerCase().replace(/[’‘`´]/g, "'").replace(/\s+/g, " ").trim();
    t = t.replace(/^[¿¡]+\s*/, "").replace(/\s*[.!?…]+$/, "").trim();
    if (sprache === "la") t = t.normalize("NFD").replace(/[̄̆]/g, "").normalize("NFC");
    return t;
  },
  ohneAkzente: t => t.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss"),

  // Alle Schreibweisen, die als richtig gelten: jede Bedeutung einzeln, Klammerteile mit und ohne,
  // im Deutschen auch ohne Artikel oder „sich“
  varianten(loesung, sprache, deutsch) {
    const teile = [loesung, ...String(loesung).split(/[;,/]/)];
    const aus = new Set();
    teile.forEach(teil => {
      [teil.replace(/\([^)]*\)/g, " "), teil.replace(/[()]/g, "")].forEach(form => {
        const n = this.normal(form, sprache);
        if (!n) return;
        aus.add(n);
        if (deutsch) {
          const ohne = n.replace(new RegExp(`^(${DEUTSCHE_ARTIKEL.join("|")}|sich) `), "");
          if (ohne) aus.add(ohne);
        }
      });
    });
    return [...aus];
  },
  ohneArtikel(text, sprache) {
    const artikel = (SPRACHEN[sprache] || SPRACHEN.xx).artikel;
    for (const a of artikel) {
      if (a.endsWith("'") && text.startsWith(a)) return text.slice(a.length).trim();
      if (text.startsWith(a + " ")) return text.slice(a.length + 1);
    }
    return null;
  },
  abstand(a, b) {                                     // Levenshtein-Abstand
    if (Math.abs(a.length - b.length) > 3) return 99;
    let vorher = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const jetzt = [i];
      for (let j = 1; j <= b.length; j++) {
        jetzt[j] = Math.min(vorher[j] + 1, jetzt[j - 1] + 1, vorher[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      vorher = jetzt;
    }
    return vorher[b.length];
  },
  erlaubteFehler: laenge => laenge >= 9 ? 2 : laenge >= 4 ? 1 : 0,

  pruefe(eingabe, loesung, sprache, deutsch) {
    const e = this.normal(eingabe, deutsch ? "de" : sprache);
    if (!e) return { status: "falsch", hinweis: "" };
    const varianten = this.varianten(loesung, deutsch ? "de" : sprache, deutsch);
    if (varianten.includes(e)) return { status: "richtig", hinweis: "" };
    if (varianten.some(v => this.ohneAkzente(v) === this.ohneAkzente(e))) {
      return { status: "fast", hinweis: deutsch ? "Fast – auf die Umlaute achten." : "Fast – auf die Akzente achten." };
    }
    // In der Fremdsprache gehört der Artikel dazu (Genus lernen): ohne Artikel falsch, aber mit Hinweis
    if (!deutsch && varianten.some(v => this.ohneArtikel(v, sprache) === e)) return { status: "falsch", hinweis: "Der Artikel fehlt." };
    if (varianten.some(v => this.abstand(v, e) <= this.erlaubteFehler(v.length))) return { status: "fast", hinweis: "Fast – ein Tippfehler?" };
    return { status: "falsch", hinweis: "" };
  }
};

/* ================================================================== Karteikasten
 * Stand je Karte und Richtung: { fach: 0–5, faellig: Zeitpunkt }. Fach 0 = neu. Gewusst: ein Fach weiter,
 * nicht gewusst: zurück in Fach 1. Fällig wird die Karte nach INTERVALLE[fach] Tagen (gerechnet ab Tagesbeginn).
 */
const Kasten = {
  INTERVALLE: [0, 1, 2, 4, 8, 16],
  faellig: (stand, jetzt = Date.now()) => !stand || !stand.faellig || stand.faellig <= jetzt,
  nachAntwort(stand, gewusst, jetzt = Date.now()) {
    const fach = gewusst ? Math.min(5, ((stand && stand.fach) || 0) + 1) : 1;
    return { fach, faellig: tagesbeginn(jetzt) + this.INTERVALLE[fach] * TAG };
  },
  // Anteil gelernter Karten (Fach 4 oder 5) über beide Richtungen
  gelernt(karten) {
    if (!karten.length) return 0;
    let n = 0;
    karten.forEach(k => ["fd", "df"].forEach(r => { if (k.stand[r] && k.stand[r].fach >= 4) n++; }));
    return n / (2 * karten.length);
  },
  anzahlFaellig(karten, jetzt = Date.now()) {
    return karten.filter(k => k.fremd && k.deutsch && (this.faellig(k.stand.fd, jetzt) || this.faellig(k.stand.df, jetzt))).length;
  }
};

/* ================================================================== Daten von außen streng prüfen (Speicher, Dateien, Links) */
const Daten = {
  text: (t, max = GRENZEN.text) => typeof t === "string" ? t.replace(/[\u0000-\u001f]/g, " ").slice(0, max) : "",
  zahl: z => (typeof z === "number" && isFinite(z) ? z : 0),
  stand(s) {
    if (!s || typeof s !== "object") return null;
    const fach = Math.round(this.zahl(s.fach));
    return fach >= 0 && fach <= 5 ? { fach, faellig: this.zahl(s.faellig) } : null;
  },
  karte(k, mitStand) {
    k = k && typeof k === "object" ? k : {};
    const stand = mitStand && k.stand && typeof k.stand === "object" ? k.stand : {};
    return { id: typeof k.id === "string" && /^[\w-]{1,40}$/.test(k.id) ? k.id : neueId(),
      fremd: this.text(k.fremd), deutsch: this.text(k.deutsch), zusatz: this.text(k.zusatz),
      stand: { fd: this.stand(stand.fd), df: this.stand(stand.df) } };
  },
  liste(l, mitStand) {
    l = l && typeof l === "object" ? l : {};
    const karten = (Array.isArray(l.karten) ? l.karten : []).slice(0, GRENZEN.karten).map(k => this.karte(k, mitStand));
    const ids = new Set();
    karten.forEach(k => { while (ids.has(k.id)) k.id = neueId(); ids.add(k.id); });
    return { id: typeof l.id === "string" && /^[\w-]{1,40}$/.test(l.id) ? l.id : neueId(),
      name: this.text(l.name, 80) || "Liste", sprache: SPRACHEN[l.sprache] ? l.sprache : "en", karten };
  },
  alles(d) {
    d = d && typeof d === "object" && d.format === FORMAT ? d : {};
    const e = d.einstellungen && typeof d.einstellungen === "object" ? d.einstellungen : {};
    const wahl = (w, liste, vorgabe) => liste.includes(w) ? w : vorgabe;
    const listen = (Array.isArray(d.listen) ? d.listen : []).slice(0, GRENZEN.listen).map(l => this.liste(l, true));
    const ids = new Set();
    listen.forEach(l => { while (ids.has(l.id)) l.id = neueId(); ids.add(l.id); });
    return { format: FORMAT, version: 1, listen,
      einstellungen: { richtung: wahl(e.richtung, ["fd", "df", "mix"], "fd"), antwort: wahl(e.antwort, ["tippen", "karte"], "tippen"),
        auswahl: wahl(e.auswahl, ["faellig", "alle"], "faellig"), umfang: wahl(e.umfang, [10, 20, 40, 0], 20), vorlesen: !!e.vorlesen },
      gesichert: this.zahl(d.gesichert), angelegt: this.zahl(d.angelegt) || Date.now(),
      hinweisAppAus: this.zahl(d.hinweisAppAus), hinweisSicherungAus: this.zahl(d.hinweisSicherungAus) };
  }
};

/* ================================================================== Weitergeben: Liste ohne Lernstand als Link oder Datei */
const Weitergabe = {
  paket: liste => ({ format: LISTEN_FORMAT, version: 1, name: liste.name, sprache: liste.sprache,
    karten: liste.karten.filter(k => k.fremd || k.deutsch).map(k => ({ fremd: k.fremd, deutsch: k.deutsch, zusatz: k.zusatz })) }),
  b64: bytes => { let s = ""; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); },
  zuUrl: b => b.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
  vonUrl: t => { t = t.replace(/-/g, "+").replace(/_/g, "/"); return Uint8Array.from(atob(t + "===".slice((t.length + 3) % 4)), c => c.charCodeAt(0)); },
  async strom(bytes, art) {                          // gepackt mit „deflate-raw“, wo der Browser es kann
    const s = new Blob([bytes]).stream().pipeThrough(art === "pack" ? new CompressionStream("deflate-raw") : new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(s).arrayBuffer());
  },
  async kodiere(paket) {
    const roh = new TextEncoder().encode(JSON.stringify(paket));
    if (typeof CompressionStream === "function") return "z" + this.zuUrl(this.b64(await this.strom(roh, "pack")));
    return "j" + this.zuUrl(this.b64(roh));
  },
  async dekodiere(text) {
    if (text.length > 400000) throw new Error("zu lang");
    let bytes = this.vonUrl(text.slice(1));
    if (text[0] === "z") bytes = await this.strom(bytes, "entpack");
    else if (text[0] !== "j") throw new Error("Format");
    return JSON.parse(new TextDecoder().decode(bytes));
  },
  // Aus einer Datei oder einem Link wird immer eine neue Liste (nie überschrieben), ohne Lernstand
  alsListe(d) {
    if (!d || d.format !== LISTEN_FORMAT) throw new Error("Format");
    const l = Daten.liste(d, false);
    l.id = neueId();
    if (!l.karten.length) throw new Error("leer");
    return l;
  }
};

/* ================================================================== Vorlesen (Sprachausgabe des Geräts)
 * Nur Stimmen, die auf dem Gerät selbst laufen (localService). Manche Browser bieten zusätzlich Online-Stimmen an,
 * die den Text an einen fremden Server schicken – die werden bewusst nicht benutzt.
 */
const Stimme = {
  verfuegbar: typeof speechSynthesis !== "undefined",
  stimme(sprache) {
    const s = SPRACHEN[sprache];
    if (!this.verfuegbar || !s || !s.stimme) return null;
    return speechSynthesis.getVoices().find(v => v.localService && v.lang.toLowerCase().startsWith(s.stimme)) || null;
  },
  kann(sprache) { return !!this.stimme(sprache); },
  sprich(text, sprache) {
    const v = this.stimme(sprache);
    if (!v || !text) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(String(text).replace(/\([^)]*\)/g, " "));
    u.voice = v; u.lang = v.lang; u.rate = 0.9;
    speechSynthesis.speak(u);
  }
};

/* ================================================================== Beispiel */
const BEISPIEL = { format: LISTEN_FORMAT, version: 1, name: "Beispiel: At the zoo", sprache: "en", karten: [
  { fremd: "zoo", deutsch: "der Zoo" }, { fremd: "animal", deutsch: "das Tier" }, { fremd: "(to) feed", deutsch: "füttern" },
  { fremd: "zookeeper", deutsch: "der Tierpfleger, die Tierpflegerin" }, { fremd: "dangerous", deutsch: "gefährlich" },
  { fremd: "giraffe", deutsch: "die Giraffe" }, { fremd: "(to) look forward to", deutsch: "sich freuen auf", zusatz: "I'm looking forward to the trip." },
  { fremd: "cage", deutsch: "der Käfig" }, { fremd: "enclosure", deutsch: "das Gehege" }, { fremd: "(to) be afraid of", deutsch: "Angst haben vor" }] };

/* ================================================================== Anwendung */
const App = {
  d: Daten.alles(null),
  gewaehlt: new Set(),        // Listen, die geübt werden sollen
  offen: null,                // Liste in Bearbeitung
  runde: null,                // laufende Abfrage

  init() {
    this.initDesign();
    let roh = null, gespeichert = null;
    try { roh = localStorage.getItem(SPEICHER); } catch (e) { this.ohneSpeicher = true; }
    if (roh) { try { gespeichert = JSON.parse(roh); } catch (e) { this.sichereUnlesbares(roh); } }
    this.d = Daten.alles(gespeichert);
    if (this.ohneSpeicher) this.meldung("Dieser Browser erlaubt kein Speichern (privates Fenster?) – die Listen gehen beim Schließen verloren.");
    this.fuelleSprachen();
    this.binde();
    this.zeigeListen();
    this.zeigeHinweise();
    this.ladeAusLink();
    window.addEventListener("hashchange", () => this.ladeAusLink());
    document.addEventListener("browserwerkzeuge-gesichert", () => { this.d.gesichert = Date.now(); this.speichere(); this.zeigeHinweise(); });
    if (Stimme.verfuegbar) speechSynthesis.addEventListener("voiceschanged", () => this.zeigeVorlesenHinweis());
  },
  // Kaputter Speicher: nicht überschreiben, sondern beiseitelegen (wie bei der Tafel)
  sichereUnlesbares(roh) {
    try { localStorage.setItem(`${SPEICHER}-unlesbar-${Date.now()}`, roh); } catch (e) { /* voll */ }
    this.meldung("Die gespeicherten Listen waren beschädigt und wurden beiseitegelegt.");
  },
  speichere() {
    if (this.ohneSpeicher) return;
    try { localStorage.setItem(SPEICHER, JSON.stringify(this.d)); this.speicherFehler = false; }
    catch (e) {
      if (!this.speicherFehler) this.meldung("Speichern war nicht möglich – ist der Speicher voll? Bitte „Daten sichern“.");
      this.speicherFehler = true;                       // nicht bei jedem Tastendruck erneut melden
    }
  },
  zeige(ansicht) {
    ["listen", "liste", "einstellungen", "abfrage", "ende"].forEach(a => { $("ansicht-" + a).hidden = a !== ansicht; });
    if (ansicht !== "abfrage" && Stimme.verfuegbar) speechSynthesis.cancel();
    window.scrollTo(0, 0);
  },
  liste: id => App.d.listen.find(l => l.id === id),
  fuelleSprachen() {
    $("liste-sprache").innerHTML = Object.entries(SPRACHEN).map(([k, s]) => `<option value="${k}">${esc(s.name)}</option>`).join("");
  },

  /* ---------------------------------------------------------------- Meine Listen */
  zeigeListen() {
    this.zeige("listen");
    const ul = $("listen"), jetzt = Date.now();
    this.gewaehlt.forEach(id => { if (!this.liste(id)) this.gewaehlt.delete(id); });
    ul.innerHTML = this.d.listen.map(l => {
      const sprache = SPRACHEN[l.sprache], voll = l.karten.filter(k => k.fremd && k.deutsch);
      const faellig = Kasten.anzahlFaellig(voll, jetzt), anteil = Kasten.gelernt(voll);
      const balken = Array.from({ length: 10 }, (_, i) => `<span class="${i < Math.round(anteil * 10) ? "voll" : ""}"></span>`).join("");
      return `<li class="${this.gewaehlt.has(l.id) ? "gewaehlt" : ""}" data-id="${esc(l.id)}">
        <input type="checkbox" aria-label="${esc(l.name)} zum Üben auswählen" ${this.gewaehlt.has(l.id) ? "checked" : ""}>
        <div><div class="name"><span class="sprache" title="${esc(sprache.name)}">${esc(sprache.kurz)}</span>${esc(l.name)}</div>
          <div class="info">${voll.length} ${voll.length === 1 ? "Vokabel" : "Vokabeln"} · ` +
          `${faellig ? `<span class="faellig">${faellig} fällig</span>` : "nichts fällig"} · ${Math.round(anteil * 100)} % gelernt</div>
          <div class="kasten" title="${Math.round(anteil * 100)} % gelernt">${balken}</div></div>
        <div class="zeile"><button type="button" data-ueben>Üben</button><button type="button" data-bearbeiten>Bearbeiten</button></div></li>`;
    }).join("");
    $("leer-hinweis").hidden = this.d.listen.length > 0;
    this.zeigeAuswahl();
  },
  zeigeAuswahl() {
    const n = this.gewaehlt.size;
    $("ueben-leiste").hidden = n === 0;
    $("ueben-auswahl").textContent = n === 1 ? "1 Liste ausgewählt" : `${n} Listen ausgewählt`;
    document.querySelectorAll("#listen li").forEach(li => li.classList.toggle("gewaehlt", this.gewaehlt.has(li.dataset.id)));
  },
  neueListe(vorlage) {
    const l = vorlage || { id: neueId(), name: "", sprache: this.d.listen.length ? this.d.listen[this.d.listen.length - 1].sprache : "en", karten: [] };
    this.d.listen.push(l);
    this.speichere();
    this.oeffneListe(l.id, !vorlage);
  },

  /* ---------------------------------------------------------------- Liste bearbeiten */
  oeffneListe(id, nameFokus) {
    const l = this.liste(id); if (!l) return;
    this.offen = l;
    this.zeige("liste");
    $("liste-name").value = l.name;
    $("liste-sprache").value = l.sprache;
    this.zeigeSprache();
    this.zeigeZeilen();
    if (nameFokus) $("liste-name").focus();
  },
  zeigeSprache() {
    const s = SPRACHEN[this.offen.sprache];
    $("kopf-fremd").textContent = this.offen.sprache === "xx" ? "Fremdsprache" : s.name;
    $("liste-tipp").textContent = TIPPS[this.offen.sprache];
    this.zeichenLeiste($("zeichen-liste"), s.zeichen);
  },
  zeichenLeiste(ziel, zeichen) {
    ziel.innerHTML = zeichen ? zeichen.split(" ").map(z => `<button type="button" data-zeichen="${esc(z)}" tabindex="-1">${esc(z)}</button>`).join("") : "";
    ziel.hidden = !zeichen;
  },
  zeile(k, neu) {
    const tr = document.createElement("tr");
    tr.dataset.id = k ? k.id : "";
    if (neu) tr.className = "neu";
    const feld = (art, wert, platz) => `<td><input type="text" data-feld="${art}" value="${esc(wert || "")}" maxlength="${GRENZEN.text}" ` +
      `autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${platz}" aria-label="${platz}"></td>`;
    const punkte = k ? ["fd", "df"].map(r => (k.stand[r] && k.stand[r].fach) || 0) : [0, 0];
    const stand = Math.min(...punkte);
    tr.innerHTML = feld("fremd", k && k.fremd, neu ? "neue Vokabel" : "Fremdsprache") + feld("deutsch", k && k.deutsch, neu ? "Bedeutung" : "Deutsch") +
      feld("zusatz", k && k.zusatz, "Zusatz") +
      `<td class="aktion">${neu ? "" : `<span class="punkte" title="Fach ${stand} von 5 (schwächere Richtung)">` +
        Array.from({ length: 5 }, (_, i) => `<i class="${i < stand ? "voll" : ""}"></i>`).join("") + "</span>" + LOESCHKNOPF}</td>`;
    return tr;
  },
  zeigeZeilen() {
    const tbody = $("zeilen");
    tbody.innerHTML = "";
    this.offen.karten.forEach(k => tbody.appendChild(this.zeile(k, false)));
    tbody.appendChild(this.zeile(null, true));
  },
  // Eingabe in einer Zeile: Karte ändern bzw. aus der leeren letzten Zeile eine neue Karte machen
  aendereZeile(input) {
    const tr = input.closest("tr");
    let k = this.offen.karten.find(x => x.id === tr.dataset.id);
    if (!k) {
      if (this.offen.karten.length >= GRENZEN.karten) { this.meldung(`Eine Liste fasst höchstens ${GRENZEN.karten} Vokabeln.`); return; }
      k = Daten.karte({}, false);
      this.offen.karten.push(k);
      tr.dataset.id = k.id; tr.classList.remove("neu");
      tr.querySelector('[data-feld="fremd"]').placeholder = "Fremdsprache";
      tr.querySelector('[data-feld="deutsch"]').placeholder = "Deutsch";
      tr.querySelector(".aktion").innerHTML = LOESCHKNOPF;
      $("zeilen").appendChild(this.zeile(null, true));
    }
    const alt = k[input.dataset.feld];
    k[input.dataset.feld] = input.value.slice(0, GRENZEN.text);
    // Wer die Vokabel selbst ändert, fängt mit ihr neu an
    if (input.dataset.feld !== "zusatz" && alt.trim() !== input.value.trim() && alt.trim()) k.stand = { fd: null, df: null };
    this.speichere();
  },
  loescheZeile(knopf) {
    const tr = knopf.closest("tr"), i = this.offen.karten.findIndex(k => k.id === tr.dataset.id);
    if (i < 0) return;
    const [weg] = this.offen.karten.splice(i, 1);
    this.zuletztGeloescht = { karte: weg, index: i, liste: this.offen };
    tr.remove();
    this.speichere();
    this.meldung(`„${weg.fremd || weg.deutsch}“ gelöscht.`, "Rückgängig", () => {
      const z = this.zuletztGeloescht; if (!z) return;
      z.liste.karten.splice(z.index, 0, z.karte); this.speichere();
      if (this.offen === z.liste) this.zeigeZeilen();
      this.zuletztGeloescht = null;
    });
  },
  // Tasten in der Tabelle: Eingabe springt weiter (Fremdsprache → Deutsch → nächste Zeile), Pfeile hoch/runter wechseln die Zeile
  tasteInTabelle(ev) {
    const input = ev.target.closest("input"); if (!input) return;
    const tr = input.closest("tr"), feld = input.dataset.feld;
    const springe = zeile => {
      const ziel = zeile && zeile.querySelector(`[data-feld="${ev.key === "Enter" ? "fremd" : feld}"]`);
      if (ziel) { ziel.focus(); ziel.select(); }
    };
    if (ev.key === "Enter") {
      ev.preventDefault();
      if (feld === "fremd") tr.querySelector('[data-feld="deutsch"]').focus();
      else springe(tr.nextElementSibling);
    } else if (ev.key === "ArrowDown") springe(tr.nextElementSibling);
    else if (ev.key === "ArrowUp") springe(tr.previousElementSibling);
  },
  // Text in Zeilen zerlegen: „fremd = deutsch“, Tabulator oder Semikolon; dritter Teil = Zusatz
  zerlege(text) {
    return String(text).split(/\r?\n/).map(z => z.trim()).filter(Boolean).map(z => {
      const teile = z.includes("\t") ? z.split("\t") : z.includes("=") ? z.split("=") : z.split(";");
      return { fremd: (teile[0] || "").trim(), deutsch: (teile[1] || "").trim(), zusatz: teile.slice(2).join("; ").trim() };
    }).filter(k => k.fremd && k.deutsch);
  },
  fuegeEin() {
    const neu = this.zerlege($("einfuegen-text").value);
    if (!neu.length) { this.meldung("Keine Zeile mit Fremdsprache und Deutsch erkannt – Trennzeichen „=“, Tabulator oder „;“."); return; }
    const platz = GRENZEN.karten - this.offen.karten.length;
    neu.slice(0, platz).forEach(k => this.offen.karten.push(Daten.karte(k, false)));
    this.speichere();
    $("einfuegen-text").value = ""; $("einfuegen-vorschau").textContent = "";
    this.zeigeZeilen();
    this.meldung(`${Math.min(neu.length, platz)} Vokabeln eingefügt.` + (neu.length > platz ? " Die Liste ist voll." : ""));
  },
  loescheListe() {
    const l = this.offen;
    this.dialog("Liste löschen", `<p>„${esc(l.name || "Ohne Namen")}“ mit ${l.karten.length} Vokabeln und dem Lernstand löschen?</p>`, [
      { text: "Abbrechen" },
      { text: "Löschen", gefahr: true, aktion: () => {
        this.d.listen = this.d.listen.filter(x => x !== l); this.gewaehlt.delete(l.id); this.speichere(); this.zeigeListen();
        this.meldung(`„${l.name || "Liste"}“ gelöscht.`, "Rückgängig", () => { this.d.listen.push(l); this.speichere(); this.zeigeListen(); });
      } }]);
  },
  setzeLernstandZurueck() {
    const l = this.offen;
    this.dialog("Lernstand zurücksetzen", "<p>Alle Vokabeln dieser Liste kommen wieder in Fach 0 und sind sofort fällig. Die Vokabeln selbst bleiben.</p>", [
      { text: "Abbrechen" },
      { text: "Zurücksetzen", gefahr: true, aktion: () => {
        l.karten.forEach(k => { k.stand = { fd: null, df: null }; });
        this.speichere(); this.zeigeZeilen();
      } }]);
  },

  /* ---------------------------------------------------------------- Weitergeben */
  async teileLink() {
    const l = this.offen, paket = Weitergabe.paket(l);
    if (!paket.karten.length) { this.meldung("Die Liste ist noch leer."); return; }
    const link = location.origin + location.pathname + "#liste=" + await Weitergabe.kodiere(paket);
    let kopiert = false;
    try { await navigator.clipboard.writeText(link); kopiert = true; } catch (e) { /* ohne Zwischenablage */ }
    this.dialog("Als Link weitergeben", `<p>${kopiert ? "Der Link ist kopiert." : "Diesen Link kopieren:"} Wer ihn öffnet, bekommt die Liste ` +
      `„${esc(l.name || "Ohne Namen")}“ mit ${paket.karten.length} Vokabeln – ohne den eigenen Lernstand.</p>` +
      `<textarea readonly rows="4">${esc(link)}</textarea>` +
      `<p class="dezent klein">Die Liste steckt im Link selbst (hinter dem #) und wird nicht an den Server übertragen.</p>`,
      [{ text: "Schließen", primaer: true }]);
    const feld = $("dialog-inhalt").querySelector("textarea"); feld.focus(); feld.select();
  },
  async teileDatei() {
    const paket = Weitergabe.paket(this.offen);
    if (!paket.karten.length) { this.meldung("Die Liste ist noch leer."); return; }
    const name = (this.offen.name || "vokabeln").replace(/[^\wäöüÄÖÜß -]+/g, "").trim().replace(/\s+/g, "-").slice(0, 60) || "vokabeln";
    const datei = new File([JSON.stringify(paket, null, 1)], `${name}.vokabeln.json`, { type: "application/json" });
    if (/iPad|iPhone|iPod/.test(navigator.userAgent) && navigator.canShare && navigator.canShare({ files: [datei] })) {
      try { await navigator.share({ files: [datei], title: datei.name }); return; } catch (e) { if (e && e.name === "AbortError") return; }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(datei); a.download = datei.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  },
  oeffneDatei() {
    const eingabe = document.createElement("input");
    eingabe.type = "file"; eingabe.accept = ".json,application/json";
    eingabe.addEventListener("change", async () => {
      const f = eingabe.files[0]; if (!f) return;
      if (f.size > 2e6) { this.meldung("Die Datei ist zu groß für eine Vokabelliste."); return; }
      try { this.uebernimm(Weitergabe.alsListe(JSON.parse(await f.text()))); }
      catch (e) { this.meldung("Diese Datei ist keine Vokabelliste. (Eine Sicherung aller Listen lädt man unten mit „Daten laden“.)"); }
    });
    eingabe.click();
  },
  async ladeAusLink() {
    const t = location.hash.match(/^#liste=([\w-]+)$/); if (!t) return;
    history.replaceState(null, "", location.pathname + location.search);
    let liste;
    try { liste = Weitergabe.alsListe(await Weitergabe.dekodiere(t[1])); }
    catch (e) { this.meldung("Der Link enthält keine lesbare Vokabelliste."); return; }
    this.dialog("Liste übernehmen?", `<p>„${esc(liste.name)}“ (${esc(SPRACHEN[liste.sprache].name)}, ${liste.karten.length} Vokabeln) ` +
      "kommt als neue Liste dazu. Vorhandene Listen bleiben unverändert.</p>", [
      { text: "Abbrechen" }, { text: "Übernehmen", primaer: true, aktion: () => this.uebernimm(liste) }]);
  },
  uebernimm(liste) {
    if (this.d.listen.length >= GRENZEN.listen) { this.meldung(`Es sind höchstens ${GRENZEN.listen} Listen möglich.`); return; }
    const namen = new Set(this.d.listen.map(l => l.name));
    let name = liste.name, n = 2;
    while (namen.has(name)) name = `${liste.name} (${n++})`;
    liste.name = name;
    this.d.listen.push(liste);
    this.speichere();
    this.zeigeListen();
    this.meldung(`„${name}“ übernommen.`);
  },

  /* ---------------------------------------------------------------- Einstellungen */
  zeigeEinstellungen(ids) {
    this.uebenIds = ids;
    const listen = ids.map(id => this.liste(id)).filter(Boolean);
    const sprachen = [...new Set(listen.map(l => l.sprache))];
    const name = sprachen.length === 1 && sprachen[0] !== "xx" ? SPRACHEN[sprachen[0]].name : "Fremdsprache";
    document.querySelectorAll("[data-sprache-name]").forEach(s => { s.textContent = name; });
    $("einstellungen-listen").textContent = (listen.length === 1 ? "Liste: " : "Listen: ") + listen.map(l => l.name || "Ohne Namen").join(", ");
    const e = this.d.einstellungen;
    document.querySelector(`[name=richtung][value=${e.richtung}]`).checked = true;
    document.querySelector(`[name=antwort][value=${e.antwort}]`).checked = true;
    document.querySelector(`[name=auswahl][value=${e.auswahl}]`).checked = true;
    $("umfang").value = String(e.umfang);
    $("vorlesen").checked = e.vorlesen;
    this.zeigeVorlesenHinweis();
    this.zeige("einstellungen");
    $("btn-start").focus();
  },
  zeigeVorlesenHinweis() {
    if (!this.uebenIds) return;
    const sprachen = [...new Set(this.uebenIds.map(id => this.liste(id)).filter(Boolean).map(l => l.sprache))];
    const ohne = sprachen.filter(s => !Stimme.kann(s)).map(s => SPRACHEN[s].name);
    $("vorlesen").disabled = ohne.length === sprachen.length;
    $("vorlesen-hinweis").textContent = !Stimme.verfuegbar ? "Dieser Browser kann nicht vorlesen."
      : ohne.length ? `Für ${ohne.join(" und ")} gibt es auf diesem Gerät keine Stimme.` : "Vorgelesen wird mit der Stimme des Geräts.";
  },
  leseEinstellungen() {
    const wert = n => document.querySelector(`[name=${n}]:checked`).value;
    Object.assign(this.d.einstellungen, { richtung: wert("richtung"), antwort: wert("antwort"), auswahl: wert("auswahl"),
      umfang: Number($("umfang").value), vorlesen: $("vorlesen").checked });
    this.speichere();
  },

  /* ---------------------------------------------------------------- Abfrage */
  // Fragen zusammenstellen: je Karte eine Richtung, nur vollständige Karten, ggf. nur fällige
  stelleZusammen(ids, e, jetzt = Date.now()) {
    const fragen = [];
    ids.map(id => this.liste(id)).filter(Boolean).forEach(l => l.karten.forEach(k => {
      if (!k.fremd.trim() || !k.deutsch.trim()) return;
      let richtungen = e.richtung === "mix" ? ["fd", "df"] : [e.richtung];
      if (e.auswahl === "faellig") richtungen = richtungen.filter(r => Kasten.faellig(k.stand[r], jetzt));
      if (!richtungen.length) return;
      fragen.push({ karte: k, liste: l, richtung: richtungen[Math.floor(Math.random() * richtungen.length)] });
    }));
    mischen(fragen);
    return e.umfang ? fragen.slice(0, e.umfang) : fragen;
  },
  starte(ids, ohneWertung = false, vorgabe = null) {
    const e = this.d.einstellungen;
    const fragen = vorgabe || this.stelleZusammen(ids, e);
    if (!fragen.length) {
      const leer = ids.every(id => !(this.liste(id) || { karten: [] }).karten.some(k => k.fremd.trim() && k.deutsch.trim()));
      this.dialog("Nichts zu üben", leer ? "<p>Die Liste enthält noch keine vollständige Vokabel.</p>"
        : "<p>Heute ist nichts fällig – sehr gut! Trotzdem üben, z. B. vor einem Test?</p>",
        leer ? [{ text: "OK", primaer: true }] : [{ text: "Nein" }, { text: "Alle üben", primaer: true, aktion: () => {
          this.d.einstellungen.auswahl = "alle"; this.speichere(); this.starte(ids); } }]);
      return;
    }
    this.runde = { ids, fragen, nr: 0, gesamt: fragen.length, richtig: 0, falsch: [], ohneWertung, wiederholt: new Set() };
    this.zeige("abfrage");
    $("abfrage-tasten").textContent = e.antwort === "tippen"
      ? "Eingabetaste: prüfen bzw. weiter." : "Leertaste: Lösung zeigen · G: gewusst · N: nicht gewusst.";
    this.zeigeFrage();
  },
  frage() { return this.runde.fragen[this.runde.nr]; },
  zeigeFrage() {
    const r = this.runde, f = this.frage(), e = this.d.einstellungen;
    const zeigeFremd = f.richtung === "fd", sprache = f.liste.sprache, sName = SPRACHEN[sprache].name;
    $("fortschritt-balken").style.width = `${Math.round(100 * r.nr / r.fragen.length)}%`;
    $("fortschritt-text").textContent = `${Math.min(r.nr + 1, r.fragen.length)} von ${r.fragen.length}`;
    const fremdName = sprache === "xx" ? "Fremdsprache" : sName;
    $("frage-richtung").textContent = zeigeFremd ? `${fremdName} → Deutsch` : `Deutsch → ${fremdName}`;
    $("frage-text").textContent = zeigeFremd ? f.karte.fremd : f.karte.deutsch;
    $("frage-text").lang = zeigeFremd ? this.sprachcode(sprache) : "de";
    $("btn-frage-vorlesen").hidden = !(zeigeFremd && Stimme.kann(sprache));
    $("ergebnis").hidden = true;
    const tippen = e.antwort === "tippen";
    $("tipp-bereich").hidden = !tippen;
    $("karte-bereich").hidden = tippen;
    const feld = $("antwort");
    feld.value = ""; feld.className = ""; feld.disabled = false; feld.lang = zeigeFremd ? "de" : this.sprachcode(sprache);
    feld.placeholder = zeigeFremd ? "auf Deutsch" : `auf ${sprache === "xx" ? "…" : sName}`;
    this.zeichenLeiste($("zeichen-abfrage"), zeigeFremd ? "" : SPRACHEN[sprache].zeichen);
    $("btn-pruefen").disabled = false; $("btn-weiss-nicht").disabled = false;
    if (tippen) feld.focus(); else $("btn-umdrehen").focus();
    if (zeigeFremd && e.vorlesen) Stimme.sprich(f.karte.fremd, sprache);
  },
  sprachcode: s => ({ en: "en", fr: "fr", es: "es", la: "la" }[s] || ""),
  // Eingetippte Antwort prüfen
  pruefe(weissNicht = false) {
    const f = this.frage(), deutsch = f.richtung === "fd";
    const loesung = deutsch ? f.karte.deutsch : f.karte.fremd;
    const urteil = weissNicht ? { status: "falsch", hinweis: "" } : Pruefung.pruefe($("antwort").value, loesung, f.liste.sprache, deutsch);
    $("antwort").disabled = true; $("btn-pruefen").disabled = true; $("btn-weiss-nicht").disabled = true;
    $("antwort").className = urteil.status;
    const texte = { richtig: "Richtig!", fast: urteil.hinweis, falsch: weissNicht ? "Lösung:" : `${urteil.hinweis || "Leider falsch."} Richtig ist:` };
    this.zeigeLoesung(urteil.status, texte[urteil.status]);
    // Bei „fast“ entscheiden die Lernenden selbst; der Fokus liegt auf „falsch“, damit zweimal Eingabe nichts durchwinkt
    if (urteil.status === "fast") { $("knoepfe-fast").hidden = false; $("btn-fast-falsch").focus(); }
    else { this.werte(urteil.status === "richtig"); $("knoepfe-weiter").hidden = false; $("btn-weiter").focus(); }
  },
  zeigeLoesung(status, text) {
    const f = this.frage(), deutsch = f.richtung === "fd";
    $("ergebnis").hidden = false;
    $("ergebnis").className = "ergebnis " + status;
    $("ergebnis-urteil").textContent = text;
    $("ergebnis-loesung").textContent = deutsch ? f.karte.deutsch : f.karte.fremd;
    $("ergebnis-loesung").lang = deutsch ? "de" : this.sprachcode(f.liste.sprache);
    $("btn-loesung-vorlesen").hidden = deutsch || !Stimme.kann(f.liste.sprache);
    $("ergebnis-zusatz").textContent = f.karte.zusatz;
    ["knoepfe-weiter", "knoepfe-fast", "knoepfe-selbst"].forEach(id => { $(id).hidden = true; });
    if (!deutsch && this.d.einstellungen.vorlesen) Stimme.sprich(f.karte.fremd, f.liste.sprache);
  },
  umdrehen() {
    $("karte-bereich").hidden = true;
    this.zeigeLoesung("offen", "Gewusst?");
    $("knoepfe-selbst").hidden = false;
    $("btn-gewusst").focus();
  },
  // Antwort werten: Lernstand nur bei der ersten Antwort ändern; falsche Karten kommen am Ende der Runde noch einmal
  werte(gewusst) {
    const r = this.runde, f = this.frage();
    if (!r.wiederholt.has(f)) {
      if (gewusst) r.richtig++; else r.falsch.push(f);
      if (!r.ohneWertung) { f.karte.stand[f.richtung] = Kasten.nachAntwort(f.karte.stand[f.richtung], gewusst); this.speichere(); }
    }
    if (!gewusst && !r.wiederholt.has(f)) { r.wiederholt.add(f); r.fragen.push(f); }
  },
  weiter() {
    const r = this.runde;
    r.nr++;
    if (r.nr >= r.fragen.length) this.zeigeEnde(); else this.zeigeFrage();
  },
  entscheide(gewusst) { this.werte(gewusst); this.weiter(); },

  /* ---------------------------------------------------------------- Ende der Runde */
  zeigeEnde() {
    const r = this.runde, n = r.gesamt;
    this.zeige("ende");
    $("ende-titel").textContent = r.richtig === n ? "Alles gewusst!" : `${r.richtig} von ${n} gewusst`;
    $("ende-text").textContent = r.falsch.length ? "Diese Vokabeln waren beim ersten Mal noch nicht sicher:" : "";
    $("ende-falsch").innerHTML = r.falsch.map(f => `<li><strong>${esc(f.karte.fremd)}</strong> – ${esc(f.karte.deutsch)}</li>`).join("");
    $("btn-falsche-ueben").hidden = !r.falsch.length;
    const rest = r.ids.map(id => this.liste(id)).filter(Boolean).reduce((s, l) => s + Kasten.anzahlFaellig(l.karten.filter(k => k.fremd && k.deutsch)), 0);
    $("btn-weiter-ueben").hidden = this.d.einstellungen.auswahl === "faellig" && rest === 0;
    $("ende-kasten").textContent = r.ohneWertung ? "Diese Runde hat den Karteikasten nicht verändert."
      : rest ? `Noch ${rest} fällige Vokabeln in diesen Listen.` : "Für heute ist in diesen Listen nichts mehr fällig.";
    ($("btn-falsche-ueben").hidden ? $("btn-weiter-ueben") : $("btn-falsche-ueben")).focus();
  },
  uebeFalsche() {
    const r = this.runde;
    this.starte(r.ids, true, mischen(r.falsch.map(f => ({ karte: f.karte, liste: f.liste, richtung: f.richtung }))));
  },

  /* ---------------------------------------------------------------- Hinweise: installieren, sichern */
  zeigeHinweise() {
    const api = window.browserwerkzeuge, jetzt = Date.now();
    const daten = this.d.listen.some(l => l.karten.length);
    $("hinweis-app").hidden = !api || api.istApp() || !daten || jetzt - this.d.hinweisAppAus < 7 * TAG;
    const seit = this.d.gesichert || this.d.angelegt, tage = Math.floor((jetzt - seit) / TAG);
    const faellig = daten && tage >= 14 && jetzt - this.d.hinweisSicherungAus > 3 * TAG;
    $("hinweis-sicherung").hidden = !api || !faellig;
    $("hinweis-sicherung-text").textContent = this.d.gesichert
      ? `Die letzte Sicherung der Listen ist ${tage} Tage alt. Eine Sicherungsdatei schützt vor Verlust, z. B. bei einem neuen Gerät.`
      : "Die Listen wurden noch nie gesichert. Eine Sicherungsdatei schützt vor Verlust, z. B. bei einem neuen Gerät.";
  },

  /* ---------------------------------------------------------------- Ereignisse */
  binde() {
    const klick = (id, f) => $(id).addEventListener("click", f);
    klick("btn-neue-liste", () => this.neueListe());
    klick("btn-erste-liste", () => this.neueListe());
    klick("btn-beispiel", () => { const l = Weitergabe.alsListe(BEISPIEL); this.uebernimm(l); this.oeffneListe(l.id); });
    klick("btn-datei-oeffnen", () => this.oeffneDatei());
    klick("btn-ueben", () => this.zeigeEinstellungen([...this.gewaehlt]));
    $("listen").addEventListener("click", ev => {
      const li = ev.target.closest("li"); if (!li) return;
      if (ev.target.closest("[data-ueben]")) this.zeigeEinstellungen([li.dataset.id]);
      else if (ev.target.closest("[data-bearbeiten]")) this.oeffneListe(li.dataset.id);
      else if (ev.target.matches("input[type=checkbox]")) {
        if (ev.target.checked) this.gewaehlt.add(li.dataset.id); else this.gewaehlt.delete(li.dataset.id);
        this.zeigeAuswahl();
      }
    });
    document.querySelectorAll("[data-zurueck]").forEach(b => b.addEventListener("click", () => this.zeigeListen()));
    this.bindeListe();
    this.bindeAbfrage();
    this.bindeHinweise();
    klick("btn-design", () => {
      const neu = document.documentElement.dataset.design === "dunkel" ? "hell" : "dunkel";
      this.setzeDesign(neu);
      try { localStorage.setItem(DESIGN, neu === "dunkel" ? "dark" : "light"); } catch (e) { /* ohne Speicher */ }
    });
  },
  bindeListe() {
    $("liste-name").addEventListener("input", ev => { this.offen.name = ev.target.value.slice(0, 80); this.speichere(); });
    $("liste-sprache").addEventListener("change", ev => { this.offen.sprache = ev.target.value; this.speichere(); this.zeigeSprache(); });
    $("zeilen").addEventListener("input", ev => { if (ev.target.matches("input[data-feld]")) this.aendereZeile(ev.target); });
    $("zeilen").addEventListener("click", ev => { const b = ev.target.closest("[data-loeschen]"); if (b) this.loescheZeile(b); });
    $("zeilen").addEventListener("keydown", ev => this.tasteInTabelle(ev));
    $("zeilen").addEventListener("focusin", ev => { if (ev.target.matches("input")) this.letztesFeld = ev.target; });
    $("einfuegen-text").addEventListener("input", ev => {
      const n = this.zerlege(ev.target.value).length;
      $("einfuegen-vorschau").textContent = ev.target.value.trim() ? `${n} ${n === 1 ? "Vokabel" : "Vokabeln"} erkannt` : "";
    });
    $("btn-einfuegen").addEventListener("click", () => this.fuegeEin());
    $("btn-liste-ueben").addEventListener("click", () => this.zeigeEinstellungen([this.offen.id]));
    $("btn-teilen-link").addEventListener("click", () => this.teileLink());
    $("btn-teilen-datei").addEventListener("click", () => this.teileDatei());
    $("btn-liste-loeschen").addEventListener("click", () => this.loescheListe());
    $("btn-lernstand-zurueck").addEventListener("click", () => this.setzeLernstandZurueck());
    // Sonderzeichen: an der Schreibmarke des zuletzt benutzten Feldes einsetzen
    document.addEventListener("pointerdown", ev => { if (ev.target.closest("[data-zeichen]")) ev.preventDefault(); });
    document.addEventListener("click", ev => {
      const b = ev.target.closest("[data-zeichen]"); if (!b) return;
      const feld = b.closest("#ansicht-abfrage") ? $("antwort") : this.letztesFeld;
      if (!feld || feld.disabled) return;
      feld.setRangeText(b.dataset.zeichen, feld.selectionStart ?? feld.value.length, feld.selectionEnd ?? feld.value.length, "end");
      feld.focus();
      feld.dispatchEvent(new Event("input", { bubbles: true }));
    });
  },
  bindeAbfrage() {
    $("btn-start").addEventListener("click", () => { this.leseEinstellungen(); this.starte(this.uebenIds); });
    $("btn-pruefen").addEventListener("click", () => this.pruefe());
    $("btn-weiss-nicht").addEventListener("click", () => this.pruefe(true));
    $("antwort").addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); this.pruefe(); } });
    $("btn-weiter").addEventListener("click", () => this.weiter());
    $("btn-fast-richtig").addEventListener("click", () => this.entscheide(true));
    $("btn-fast-falsch").addEventListener("click", () => this.entscheide(false));
    $("btn-umdrehen").addEventListener("click", () => this.umdrehen());
    $("btn-gewusst").addEventListener("click", () => this.entscheide(true));
    $("btn-nicht-gewusst").addEventListener("click", () => this.entscheide(false));
    $("btn-frage-vorlesen").addEventListener("click", () => { const f = this.frage(); Stimme.sprich(f.karte.fremd, f.liste.sprache); });
    $("btn-loesung-vorlesen").addEventListener("click", () => { const f = this.frage(); Stimme.sprich(f.karte.fremd, f.liste.sprache); });
    $("btn-abbrechen").addEventListener("click", () => this.zeigeListen());
    $("btn-falsche-ueben").addEventListener("click", () => this.uebeFalsche());
    $("btn-weiter-ueben").addEventListener("click", () => this.starte(this.runde.ids));
    // Tasten in der Abfrage (nicht im Eingabefeld): Karte umdrehen, gewusst / nicht gewusst
    document.addEventListener("keydown", ev => {
      if ($("ansicht-abfrage").hidden || ev.target.matches("input,textarea,select") || $("dialog").open || ev.ctrlKey || ev.metaKey) return;
      const k = ev.key.toLowerCase();
      if (!$("karte-bereich").hidden && k === " ") { ev.preventDefault(); this.umdrehen(); }
      else if (!$("knoepfe-selbst").hidden && (k === "g" || k === "n")) this.entscheide(k === "g");
    });
  },
  bindeHinweise() {
    const api = () => window.browserwerkzeuge;
    $("btn-installieren").addEventListener("click", () => api() && api().installieren());
    $("btn-sichern").addEventListener("click", () => api() && api().sichern());
    $("btn-hinweis-app-zu").addEventListener("click", () => { this.d.hinweisAppAus = Date.now(); this.speichere(); this.zeigeHinweise(); });
    $("btn-hinweis-sicherung-zu").addEventListener("click", () => { this.d.hinweisSicherungAus = Date.now(); this.speichere(); this.zeigeHinweise(); });
  },

  /* ---------------------------------------------------------------- Allgemeines */
  initDesign() {
    let gespeichert = null;
    try { gespeichert = localStorage.getItem(DESIGN); } catch (e) { /* ohne Speicher */ }
    const dunkel = gespeichert ? gespeichert === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    this.setzeDesign(dunkel ? "dunkel" : "hell");
  },
  setzeDesign(design) {
    document.documentElement.dataset.design = design;
    $("btn-design").textContent = design === "dunkel" ? "Hell" : "Dunkel";
  },
  // Meldung unten rechts, optional mit einem Knopf (z. B. „Rückgängig“)
  meldung(text, knopfText, aktion) {
    const m = $("meldung");
    m.textContent = text;
    if (knopfText) {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = knopfText; b.style.marginLeft = "10px";
      b.addEventListener("click", () => { m.hidden = true; aktion(); });
      m.appendChild(b);
    }
    m.hidden = false;
    clearTimeout(this.meldungTimer);
    this.meldungTimer = setTimeout(() => { m.hidden = true; }, knopfText ? 8000 : 4000);
  },
  dialog(titel, html, knoepfe) {
    const d = $("dialog");
    $("dialog-titel").textContent = titel;
    $("dialog-inhalt").innerHTML = html;
    const leiste = $("dialog-knoepfe");
    leiste.innerHTML = "";
    knoepfe.forEach(k => {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = k.text;
      if (k.primaer) b.className = "primaer"; else if (k.gefahr) b.className = "gefahr";
      b.addEventListener("click", () => { d.close(); if (k.aktion) k.aktion(); });
      leiste.appendChild(b);
    });
    d.showModal();
    // Bei gefährlichen Aktionen steht der Fokus auf „Abbrechen“, sonst auf dem Hauptknopf
    const ziel = knoepfe.some(k => k.gefahr) ? leiste.firstElementChild : leiste.lastElementChild;
    if (ziel) ziel.focus();
  }
};

document.addEventListener("DOMContentLoaded", () => App.init());
