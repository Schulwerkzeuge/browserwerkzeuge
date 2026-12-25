/* ======== App – gemeinsamer Zustand und Dienste der Oberfläche
 * App.d hält alle Listen samt Lernstand und Einstellungen (geprüft durch Daten.alles) und wird nach jeder Änderung
 * mit App.speichere() in den localStorage geschrieben. Die Teile der Oberfläche (Uebersicht, Bearbeiten, …) halten
 * nur ihren eigenen Zustand, etwa die gerade bearbeitete Liste, und rufen für alles Gemeinsame App auf.
 */
const App = {
  d: Daten.alles(null),
  ohneSpeicher: false,       // localStorage gesperrt (z. B. privates Fenster)
  unlesbar: false,           // gespeicherte Daten waren beschädigt und wurden beiseitegelegt
  speicherFehler: false,     // Speichern schlug fehl – nur einmal melden
  gelesen: null,             // Speichertext, den dieser Tab zuletzt gelesen oder geschrieben hat
  basis: "",                 // derselbe Stand, geprüft, als JSON – Grundlage für den Abgleich mit anderen Tabs

  start() {
    this.starteDesign();
    this.lade();
    [Uebersicht, Bearbeiten, BildTon, Einstellungen, Abfrage].forEach(teil => teil.binde());
    this.bindeAllgemeines();
    Uebersicht.zeige();
    Uebersicht.ladeAusLink();
    this.meldeZusatzAn();
    // Nicht aufräumen, wenn die Listen unlesbar waren – sonst gingen die Fotos der beiseitegelegten Listen verloren
    if (!this.ohneSpeicher && !this.unlesbar) Medien.raeumeAuf(this.verweise());
  },

  /* ---------------------------------------------------------------- Speicher */
  lade() {
    let roh = null, gespeichert = null;
    try { roh = localStorage.getItem(SPEICHER); } catch (e) { this.ohneSpeicher = true; }
    if (roh) {
      try { gespeichert = JSON.parse(roh); } catch (e) { this.legeBeiseite(roh); }
    }
    this.d = Daten.alles(gespeichert);
    this.gelesen = roh;
    this.basis = JSON.stringify(this.d);
    if (this.ohneSpeicher) {
      this.meldung("Dieser Browser erlaubt kein Speichern (privates Fenster?) – " +
        "die Listen gehen beim Schließen verloren.");
    }
  },

  // Beschädigter Speicher wird nicht überschrieben, sondern unter neuem Namen aufgehoben
  legeBeiseite(roh) {
    this.unlesbar = true;
    try { localStorage.setItem(`${SPEICHER}-unlesbar-${Date.now()}`, roh); } catch (e) { /* Speicher voll */ }
    this.meldung("Die gespeicherten Listen waren beschädigt und wurden beiseitegelegt.");
  },

  // Hat ein anderer Tab inzwischen gespeichert, dessen Änderungen übernehmen (siehe Abgleich). Liefert true, wenn ja.
  gleicheAb() {
    let roh = null;
    try { roh = localStorage.getItem(SPEICHER); } catch (e) { return false; }
    if (roh === null || roh === this.gelesen) return false;
    let fremd;
    try { fremd = JSON.parse(roh); } catch (e) { this.legeBeiseite(roh); this.gelesen = roh; return false; }
    fremd = Daten.alles(fremd);
    Abgleich.alles(this.d, JSON.parse(this.basis), fremd);
    this.gelesen = roh;
    this.basis = JSON.stringify(fremd);
    return true;
  },

  // Ereignis „storage“: Ein anderer Tab hat gespeichert oder dort wurde „Daten löschen“ gewählt
  andererTab(ev) {
    if (this.ohneSpeicher || (ev.key !== SPEICHER && ev.key !== null)) return;
    if (ev.newValue === null) {                             // gelöscht: hier nichts wieder hineinschreiben
      this.d = Daten.alles(null);
      this.gelesen = null;
      this.basis = JSON.stringify(this.d);
      Uebersicht.zeige();
      this.meldung("Die Daten wurden in einem anderen Tab gelöscht.");
      return;
    }
    if (!this.gleicheAb()) return;
    if (!$("ansicht-listen").hidden) Uebersicht.zeichne();
    else if (!$("ansicht-liste").hidden) Bearbeiten.erneuere();
  },

  speichere() {
    if (this.ohneSpeicher) return;
    this.gleicheAb();
    try {
      const text = JSON.stringify(this.d);
      localStorage.setItem(SPEICHER, text);
      this.gelesen = this.basis = text;
      this.speicherFehler = false;
    } catch (e) {
      if (!this.speicherFehler) {
        this.meldung("Speichern war nicht möglich – ist der Speicher voll? Bitte „Daten sichern“.");
      }
      this.speicherFehler = true;
    }
  },

  liste(id) {
    return this.d.listen.find(l => l.id === id);
  },

  // Alle Fotos und Aufnahmen, auf die eine Vokabel verweist
  verweise() {
    const verweise = new Set();
    for (const liste of this.d.listen) {
      for (const k of liste.karten) {
        if (k.bild) verweise.add(k.bild);
        if (k.ton) verweise.add(k.ton);
      }
    }
    return verweise;
  },

  // Damit „Daten sichern / laden / löschen“ in der Fußzeile (pwa.js) auch Fotos und Aufnahmen erfassen
  meldeZusatzAn() {
    window.browserwerkzeugeZusatz = {
      async beschreibung() {
        const n = (await Medien.alleKennungen()).length;
        if (!n) return [];
        return [n === 1 ? "1 Foto oder Aufnahme (IndexedDB)" : `${n} Fotos und Aufnahmen (IndexedDB)`];
      },
      async sichern() {
        const medien = {};
        for (const id of await Medien.alleKennungen()) {
          const daten = await Medien.alsDaten(id);
          if (daten) medien[id] = daten;
        }
        return { medien };
      },
      async laden(daten) { await Medien.uebernimm(daten && daten.medien); },
      async loeschen() { await Medien.loesche(await Medien.alleKennungen()); }
    };
  },

  /* ---------------------------------------------------------------- Ansichten */
  ANSICHTEN: ["listen", "liste", "einstellungen", "abfrage", "ende"],

  zeige(ansicht) {
    this.ANSICHTEN.forEach(a => { $("ansicht-" + a).hidden = a !== ansicht; });
    document.body.dataset.ansicht = ansicht;               // Hinweise nur in der Übersicht (siehe vokabeln.css)
    if (ansicht !== "abfrage") Wiedergabe.verstumme();
    window.scrollTo(0, 0);
  },

  /* ---------------------------------------------------------------- Meldungen und Dialoge */
  // Meldung unten rechts, optional mit einem Knopf (z. B. „Rückgängig“)
  meldung(text, knopfText, aktion) {
    const m = $("meldung");
    m.textContent = text;
    if (knopfText) {
      const knopf = document.createElement("button");
      knopf.type = "button";
      knopf.textContent = knopfText;
      knopf.style.marginLeft = "10px";
      knopf.addEventListener("click", () => { m.hidden = true; aktion(); });
      m.appendChild(knopf);
    }
    m.hidden = false;
    clearTimeout(this.meldungTimer);
    this.meldungTimer = setTimeout(() => { m.hidden = true; }, knopfText ? 8000 : 4000);
  },

  // knoepfe: [{ text, primaer?, gefahr?, aktion? }]. „html“ muss schon maskiert sein (esc).
  dialog(titel, html, knoepfe) {
    const d = $("dialog"), leiste = $("dialog-knoepfe");
    $("dialog-titel").textContent = titel;
    $("dialog-inhalt").innerHTML = html;
    leiste.innerHTML = "";
    for (const k of knoepfe) {
      const knopf = document.createElement("button");
      knopf.type = "button";
      knopf.textContent = k.text;
      if (k.primaer) knopf.className = "primaer";
      else if (k.gefahr) knopf.className = "gefahr";
      knopf.addEventListener("click", () => { d.close(); if (k.aktion) k.aktion(); });
      leiste.appendChild(knopf);
    }
    d.showModal();
    // Bei gefährlichen Aktionen steht der Fokus auf „Abbrechen“, sonst auf dem Hauptknopf
    const ziel = knoepfe.some(k => k.gefahr) ? leiste.firstElementChild : leiste.lastElementChild;
    if (ziel) ziel.focus();
  },

  /* ---------------------------------------------------------------- Sonderzeichen-Leisten */
  zeichenLeiste(ziel, zeichen) {
    const knopf = z => `<button type="button" data-zeichen="${esc(z)}" tabindex="-1">${esc(z)}</button>`;
    ziel.innerHTML = zeichen ? zeichen.split(" ").map(knopf).join("") : "";
    ziel.hidden = !zeichen;
  },

  // Ein Sonderzeichen an der Schreibmarke einsetzen: in der Abfrage ins Antwortfeld, sonst ins zuletzt benutzte Feld
  setzeZeichenEin(knopf) {
    const feld = knopf.closest("#ansicht-abfrage") ? $("antwort") : Bearbeiten.letztesFeld;
    if (!feld || feld.disabled) return;
    const anfang = feld.selectionStart ?? feld.value.length, ende = feld.selectionEnd ?? feld.value.length;
    feld.setRangeText(knopf.dataset.zeichen, anfang, ende, "end");
    feld.focus();
    feld.dispatchEvent(new Event("input", { bubbles: true }));
  },

  /* ---------------------------------------------------------------- Hell und dunkel */
  starteDesign() {
    let gespeichert = null;
    try { gespeichert = localStorage.getItem(DESIGN); } catch (e) { /* ohne Speicher */ }
    const dunkel = gespeichert ? gespeichert === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    this.setzeDesign(dunkel ? "dunkel" : "hell");
  },

  setzeDesign(design) {
    document.documentElement.dataset.design = design;
    $("btn-design").textContent = design === "dunkel" ? "Hell" : "Dunkel";
  },

  wechsleDesign() {
    const neu = document.documentElement.dataset.design === "dunkel" ? "hell" : "dunkel";
    this.setzeDesign(neu);
    try { localStorage.setItem(DESIGN, neu === "dunkel" ? "dark" : "light"); } catch (e) { /* ohne Speicher */ }
  },

  /* ---------------------------------------------------------------- Ereignisse, die keinem Teil allein gehören */
  bindeAllgemeines() {
    $("btn-design").addEventListener("click", () => this.wechsleDesign());
    document.querySelectorAll("[data-zurueck]").forEach(b => b.addEventListener("click", () => Uebersicht.zeige()));
    // Sonderzeichen: pointerdown abfangen, damit das Eingabefeld den Fokus (und die Schreibmarke) behält
    document.addEventListener("pointerdown", ev => { if (ev.target.closest("[data-zeichen]")) ev.preventDefault(); });
    document.addEventListener("click", ev => {
      const knopf = ev.target.closest("[data-zeichen]");
      if (knopf) this.setzeZeichenEin(knopf);
    });
    window.addEventListener("storage", ev => this.andererTab(ev));
    // pwa.js meldet eine erstellte Sicherungsdatei
    document.addEventListener("browserwerkzeuge-gesichert", () => {
      this.d.gesichert = Date.now();
      this.speichere();
      Uebersicht.zeigeHinweise();
    });
    // Manche Browser kennen ihre Stimmen erst nach einer Weile
    if (Stimme.verfuegbar) {
      speechSynthesis.addEventListener("voiceschanged", () => {
        Einstellungen.zeigeVorlesenHinweis();
        if ($("medien-dialog").open) BildTon.zeige();
      });
    }
  }
};
