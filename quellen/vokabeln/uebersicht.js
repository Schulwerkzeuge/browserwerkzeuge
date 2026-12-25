/* ======== Uebersicht – „Meine Listen“
 * Listen nach Sprache gruppiert, ankreuzen zum gemeinsamen Üben oder Weitergeben, Listen aus Dateien und Links
 * übernehmen, Hinweise zum Installieren und Sichern.
 */
const Uebersicht = {
  gewaehlt: new Set(),       // Kennungen der angekreuzten Listen

  zeige() {
    App.zeige("listen");
    this.zeichne();
  },

  // Übersicht neu aufbauen, ohne nach oben zu springen
  zeichne() {
    this.gewaehlt.forEach(id => { if (!App.liste(id)) this.gewaehlt.delete(id); });
    $("listen").innerHTML = this.gruppenHtml();
    $("leer-hinweis").hidden = App.d.listen.length > 0;
    this.zeigeHinweise();
    this.zeigeAuswahl();
  },

  // Nach Sprache gruppiert (Überschriften erst ab zwei Sprachen), darin nach Namen – „Unit 2“ vor „Unit 10“
  gruppenHtml() {
    const nachName = (a, b) => a.name.localeCompare(b.name, "de", { numeric: true, sensitivity: "base" });
    const sortiert = [...App.d.listen].sort(nachName);
    const gruppen = Object.keys(SPRACHEN)
      .map(sprache => [sprache, sortiert.filter(l => l.sprache === sprache)])
      .filter(([, listen]) => listen.length);
    const titel = s => (s === "xx" ? "Andere Sprachen" : SPRACHEN[s].name);
    const jetzt = Date.now();
    return gruppen.map(([sprache, listen]) =>
      (gruppen.length > 1 ? `<h3 class="gruppe">${esc(titel(sprache))}</h3>` : "") +
      `<ul class="listen">${listen.map(l => this.eintragHtml(l, jetzt)).join("")}</ul>`).join("");
  },

  // Ein Eintrag der Übersicht: Auswahlkästchen, Sprache, Name, Anzahl, fällige Vokabeln, Lernstand als Balken
  eintragHtml(liste, jetzt) {
    const sprache = SPRACHEN[liste.sprache], gewaehlt = this.gewaehlt.has(liste.id);
    const voll = liste.karten.filter(k => k.fremd && k.deutsch);
    const faellig = this.anzahlFaellig(liste, jetzt);
    const anteil = Kasten.gelernt(voll), prozent = Math.round(anteil * 100);
    const zehntel = Math.round(anteil * 10);
    const balken = Array.from({ length: 10 }, (_, i) => `<span class="${i < zehntel ? "voll" : ""}"></span>`);
    const info = `${anzahl(voll.length, "Vokabel", "Vokabeln")} · ` +
      `${faellig ? `<span class="faellig">${faellig} fällig</span>` : "nichts fällig"} · ${prozent} % gelernt`;
    const kuerzel = `<span class="sprache" title="${esc(sprache.name)}">${esc(sprache.kurz)}</span>`;
    return `<li class="${gewaehlt ? "gewaehlt" : ""}" data-id="${esc(liste.id)}">
      <input type="checkbox" aria-label="${esc(liste.name)} auswählen" ${gewaehlt ? "checked" : ""}>
      <div>
        <div class="name">${kuerzel}${esc(liste.name)}</div>
        <div class="info">${info}</div>
        <div class="kasten" title="${prozent} % gelernt">${balken.join("")}</div>
      </div>
      <div class="zeile">
        <button type="button" data-ueben>Üben</button><button type="button" data-bearbeiten>Bearbeiten</button>
      </div>
    </li>`;
  },

  // Fällige Vokabeln einer Liste (dieselben Regeln wie beim Zusammenstellen der Abfrage)
  anzahlFaellig(liste, jetzt = Date.now()) {
    const voll = liste.karten.filter(k => k.fremd.trim() && k.deutsch.trim());
    const moeglich = (r, k) => Abfrage.moeglich(r, k, liste.sprache);
    return Kasten.anzahlFaellig(voll, App.d.einstellungen.richtungen, moeglich, jetzt);
  },

  zeigeAuswahl() {
    const n = this.gewaehlt.size;
    $("ueben-leiste").hidden = n === 0;
    $("ueben-auswahl").textContent = n === 1 ? "1 Liste ausgewählt" : `${n} Listen ausgewählt`;
    for (const li of document.querySelectorAll("#listen li")) {
      li.classList.toggle("gewaehlt", this.gewaehlt.has(li.dataset.id));
    }
  },

  neueListe() {
    const letzte = App.d.listen[App.d.listen.length - 1];
    const liste = { id: neueId(), name: "", sprache: letzte ? letzte.sprache : "en", karten: [] };
    App.d.listen.push(liste);
    App.speichere();
    Bearbeiten.oeffne(liste.id, true);
  },

  async zeigeBeispiel() {
    const liste = await Weitergabe.alsListe(BEISPIEL);
    this.uebernimm(liste);
    Bearbeiten.oeffne(liste.id);
  },

  /* ---------------------------------------------------------------- Listen übernehmen */
  // Neue Listen anhängen. Gleiche Namen bekommen eine Nummer; vorhandene Listen bleiben unverändert.
  uebernimm(...listen) {
    const platz = Math.max(0, GRENZEN.listen - App.d.listen.length);
    const neu = listen.slice(0, platz);
    const namen = new Set(App.d.listen.map(l => l.name));
    for (const liste of neu) {
      const grundname = liste.name;
      for (let n = 2; namen.has(liste.name); n++) liste.name = `${grundname} (${n})`;
      namen.add(liste.name);
      App.d.listen.push(liste);
    }
    if (neu.length) { App.speichere(); this.zeige(); }
    App.meldung(this.uebernahmeText(neu, listen.length));
  },

  uebernahmeText(neu, gewuenscht) {
    if (neu.length < gewuenscht) {
      const teil = neu.length ? ` – ${neu.length} von ${gewuenscht} übernommen.` : ".";
      return `Es sind höchstens ${GRENZEN.listen} Listen möglich${teil}`;
    }
    return neu.length === 1 ? `„${neu[0].name}“ übernommen.` : `${neu.length} Listen übernommen.`;
  },

  // „Liste öffnen …“: Vokabeldatei (eine Liste oder mehrere) oder Tabelle (CSV, TSV, Text)
  oeffneDatei() {
    const eingabe = document.createElement("input");
    eingabe.type = "file";
    eingabe.accept = ".json,application/json,.csv,text/csv,.tsv,.txt,text/plain";
    eingabe.addEventListener("change", () => { if (eingabe.files[0]) this.liesDatei(eingabe.files[0]); });
    eingabe.click();
  },

  // Gewählte Datei einlesen: weitergegebene Liste(n) als JSON, sonst als Tabelle (CSV, Text aus Excel)
  async liesDatei(datei) {
    if (datei.size > 60e6) { App.meldung("Die Datei ist zu groß für eine Vokabelliste."); return; }
    const text = Tabelle.dekodiere(await datei.arrayBuffer());
    let d = null;
    try { d = JSON.parse(text); } catch (e) { /* keine JSON-Datei: als Tabelle versuchen */ }
    if (!d) { Einlesen.oeffne(text, datei.name); return; }
    let ergebnis;
    try {
      ergebnis = await Weitergabe.alsListen(d);
    } catch (e) {
      App.meldung("Diese Datei ist keine Vokabelliste. " +
        "(Eine Sicherung aller Listen lädt man unten mit „Daten laden“.)");
      return;
    }
    this.uebernimm(...ergebnis.listen);
    if (ergebnis.unbrauchbar) {
      App.meldung(`${anzahl(ergebnis.unbrauchbar, "Foto oder Aufnahme war", "Fotos oder Aufnahmen waren")} ` +
        "beschädigt oder zu groß und fehlen.");
    }
  },

  // Link „…#liste=…“: Liste mit Rückfrage übernehmen; der Link-Teil wird danach aus der Adresse entfernt
  async ladeAusLink() {
    const treffer = location.hash.match(/^#liste=([\w-]+)$/);
    if (!treffer) return;
    history.replaceState(null, "", location.pathname + location.search);
    let liste;
    try {
      liste = await Weitergabe.alsListe(await Weitergabe.dekodiere(treffer[1]));
    } catch (e) {
      App.meldung("Der Link enthält keine lesbare Vokabelliste.");
      return;
    }
    const umfang = anzahl(liste.karten.length, "Vokabel", "Vokabeln");
    const was = `„${esc(liste.name)}“ (${esc(SPRACHEN[liste.sprache].name)}, ${umfang})`;
    App.dialog("Liste übernehmen?", `<p>${was} kommt als neue Liste dazu. Vorhandene Listen bleiben unverändert.</p>`, [
      { text: "Abbrechen" },
      { text: "Übernehmen", primaer: true, aktion: () => this.uebernimm(liste) }]);
  },

  /* ---------------------------------------------------------------- Hinweise: installieren, sichern */
  zeigeHinweise() {
    const api = window.browserwerkzeuge, jetzt = Date.now(), d = App.d;
    const daten = d.listen.some(l => l.karten.length);
    // Gleich beim ersten Öffnen: Auf iPad und iPhone hat die installierte App einen eigenen Speicher
    $("hinweis-app").hidden = !api || api.istApp() || jetzt - d.hinweisAppAus < 7 * TAG;
    $("hinweis-app-umzug").textContent = daten
      ? "Auf iPad und iPhone hat die App einen eigenen Speicher. Vorhandene Listen samt Lernstand nimmt man mit: " +
        "hier unten „Daten sichern“, dann in der App „Daten laden“."
      : "Am besten gleich jetzt, vor den ersten Listen: Auf iPad und iPhone hat die App einen eigenen Speicher.";
    // Nach 14 Tagen ohne Sicherung erinnern; „Später“ schiebt das um 3 Tage
    const tage = Math.floor((jetzt - (d.gesichert || d.angelegt)) / TAG);
    $("hinweis-sicherung").hidden = !api || !daten || tage < 14 || jetzt - d.hinweisSicherungAus < 3 * TAG;
    const alter = d.gesichert ? `Die letzte Sicherung der Listen ist ${tage} Tage alt.`
      : "Die Listen wurden noch nie gesichert.";
    $("hinweis-sicherung-text").textContent =
      `${alter} Eine Sicherungsdatei schützt vor Verlust, z. B. bei einem neuen Gerät.`;
  },

  spaeter(feld) {
    App.d[feld] = Date.now();
    App.speichere();
    this.zeigeHinweise();
  },

  /* ---------------------------------------------------------------- Ereignisse */
  binde() {
    const klick = (id, f) => $(id).addEventListener("click", f);
    klick("btn-neue-liste", () => this.neueListe());
    klick("btn-erste-liste", () => this.neueListe());
    klick("btn-beispiel", () => this.zeigeBeispiel());
    klick("btn-datei-oeffnen", () => this.oeffneDatei());
    klick("btn-ueben", () => Einstellungen.zeige([...this.gewaehlt]));
    klick("btn-auswahl-datei", ev => Teilen.beschaeftigt(ev.currentTarget, () => Teilen.auswahl([...this.gewaehlt])));
    $("listen").addEventListener("click", ev => this.klickInListe(ev));
    window.addEventListener("hashchange", () => this.ladeAusLink());
    const api = () => window.browserwerkzeuge;
    klick("btn-installieren", () => api() && api().installieren());
    klick("btn-sichern", () => api() && api().sichern());
    klick("btn-hinweis-app-zu", () => this.spaeter("hinweisAppAus"));
    klick("btn-hinweis-sicherung-zu", () => this.spaeter("hinweisSicherungAus"));
  },

  klickInListe(ev) {
    const li = ev.target.closest("li");
    if (!li) return;
    if (ev.target.closest("[data-ueben]")) Einstellungen.zeige([li.dataset.id]);
    else if (ev.target.closest("[data-bearbeiten]")) Bearbeiten.oeffne(li.dataset.id);
    else if (ev.target.matches("input[type=checkbox]")) {
      if (ev.target.checked) this.gewaehlt.add(li.dataset.id);
      else this.gewaehlt.delete(li.dataset.id);
      this.zeigeAuswahl();
    }
  }
};
