/* ======== BildTon – Dialog „Bild und Ton“ zu einer Vokabel
 * Bild: eigenes Foto (wird geprüft und verkleinert, siehe Bilder) oder ein Symbol aus den Vorschlägen bzw. der Suche;
 * bietet der Server eine Bildersuche an, auch ein Piktogramm oder Foto aus dem Netz (mit Herkunft, siehe Bildersuche).
 * Ton: eigene Aufnahme der Aussprache; ohne Aufnahme liest die Stimme des Geräts vor.
 * Foto und Symbol schließen sich aus: Wer eins wählt, ersetzt das andere.
 */
const BildTon = {
  karte: null,               // die Vokabel, deren Bild und Ton gerade bearbeitet werden
  netzTreffer: [],           // Ergebnisse der letzten Bildersuche

  // Dialog für eine Vokabel öffnen: Symbolvorschläge zur Bedeutung, Bildersuche vorbereiten, Foto-Knopf fokussieren
  oeffne(karte) {
    if (!karte) return;
    this.karte = karte;
    $("md-vokabel").textContent = [karte.fremd, karte.deutsch].filter(Boolean).join(" – ") || "Neue Vokabel";
    $("md-suche").value = "";
    $("md-treffer").innerHTML = "";
    this.setzeTonHinweis("", false);
    Wiedergabe.verstumme();
    const vorschlaege = Symbole.suche(Symbole.suchwoerter(karte, Bearbeiten.offen.sprache));
    $("md-symbole").innerHTML = this.symbolKnoepfe(vorschlaege) ||
      '<span class="dezent klein">Keine passenden Symbole gefunden – unten suchen.</span>';
    this.bereiteNetzVor(karte);
    this.zeige();
    $("medien-dialog").showModal();
    $("md-foto").focus();
  },

  schliesse() {
    Aufnahme.stoppe();
    if ($("medien-dialog").open) $("medien-dialog").close();
  },

  // Vorschau, Knöpfe und Hinweise passend zur Karte
  zeige() {
    this.zeigeBild();
    this.zeigeTon();
  },

  // Vorschau (Foto, Symbol oder „noch kein Bild“), Herkunft bei Bildern aus dem Netz, gedrückter Symbolknopf
  zeigeBild() {
    const k = this.karte, vorschau = $("md-vorschau");
    if (k.bild) {
      const img = document.createElement("img");
      img.alt = "Foto zur Vokabel";
      vorschau.replaceChildren(img);
      Medien.url(k.bild).then(url => { img.src = url; });
    } else if (k.symbol) {
      vorschau.innerHTML = `<span class="symbol">${esc(k.symbol)}</span>`;
    } else {
      vorschau.innerHTML = '<span class="dezent klein">noch kein Bild</span>';
    }
    $("md-bild-weg").hidden = !k.bild && !k.symbol;
    const nennung = k.bild ? Bildersuche.nennungHtml(k.quelle) : "";
    $("md-quelle").innerHTML = nennung;
    $("md-quelle").hidden = !nennung;
    document.querySelectorAll("#md-symbole [data-symbol], #md-treffer [data-symbol]").forEach(knopf => {
      knopf.setAttribute("aria-pressed", String(!k.bild && knopf.dataset.symbol === k.symbol));
    });
  },

  zeigeTon() {
    const k = this.karte, sprache = Bearbeiten.offen.sprache, stimme = Stimme.kann(sprache);
    const abspielen = $("md-abspielen");
    $("md-ton-weg").hidden = !k.ton;
    abspielen.disabled = !k.ton && !stimme;
    abspielen.dataset.ruhe = k.ton ? "▶ Aufnahme anhören" : "▶ Gerätestimme anhören";
    if (!Wiedergabe.spielt) abspielen.textContent = abspielen.dataset.ruhe;
    $("md-aufnehmen").disabled = !Aufnahme.moeglich();
    if (!$("md-ton-hinweis").dataset.fest) this.setzeTonHinweis(this.tonHinweis(k, sprache, stimme), false);
  },

  tonHinweis(karte, sprache, stimme) {
    const dauer = `Eine Aufnahme dauert höchstens ${TON.sekunden} Sekunden.`;
    if (!Aufnahme.moeglich()) return "Aufnehmen ist hier nicht möglich (Browser oder Einstellung der Website).";
    if (karte.ton) return "Eine neue Aufnahme ersetzt die alte.";
    if (stimme) return `Ohne Aufnahme liest die Stimme des Geräts vor. ${dauer}`;
    return `${Stimme.grund(sprache)} ${dauer}`;
  },

  // „fest“: Hinweis bleibt stehen, bis die Aufnahme vorbei ist (zeigeTon überschreibt ihn dann nicht)
  setzeTonHinweis(text, fest) {
    const hinweis = $("md-ton-hinweis");
    hinweis.textContent = text;
    if (fest) hinweis.dataset.fest = "1";
    else delete hinweis.dataset.fest;
  },

  // Bild oder Ton der Karte ändern, speichern und überall anzeigen
  setze(aenderung) {
    Object.assign(this.karte, aenderung);
    App.speichere();
    Bearbeiten.erneuereMedienKnopf(this.karte);
    this.zeige();
  },

  /* ---------------------------------------------------------------- Symbole */
  symbolKnoepfe(symbole) {
    return symbole.map(s => `<button type="button" class="symbol-knopf" data-symbol="${esc(s.zeichen)}" ` +
      `title="${esc(s.name)}" aria-label="${esc(s.name)}" aria-pressed="false">${esc(s.zeichen)}</button>`).join("");
  },

  sucheSymbol(text) {
    const treffer = Symbole.suche(Symbole.suchwoerter({ deutsch: text, fremd: text }, "en"), 16);
    $("md-treffer").innerHTML = !text.trim() ? ""
      : this.symbolKnoepfe(treffer) || '<span class="dezent klein">Nichts gefunden.</span>';
    this.zeigeBild();
  },

  /* ---------------------------------------------------------------- Foto */
  waehleFoto() {
    const eingabe = document.createElement("input");
    eingabe.type = "file";
    eingabe.accept = "image/*";
    eingabe.addEventListener("change", () => { if (eingabe.files[0]) this.uebernimmFoto(eingabe.files[0]); });
    eingabe.click();
  },

  async uebernimmFoto(datei) {
    const karte = this.karte;
    $("md-vorschau").innerHTML = '<span class="dezent klein">Foto wird übernommen …</span>';
    try {
      const id = await Medien.lege(await Bilder.neuBerechnet(datei), "bild");
      if (this.karte === karte) this.setze({ bild: id, symbol: "", quelle: null });
    } catch (e) {
      App.meldung(e.message || "Das Bild konnte nicht übernommen werden.");
      if (this.karte === karte) this.zeigeBild();
    }
  },

  /* ---------------------------------------------------------------- Bilder aus dem Netz */
  // Suchfeld mit der Bedeutung vorbelegen; gesucht wird erst auf Knopfdruck
  bereiteNetzVor(karte) {
    $("md-netz").hidden = !Bildersuche.verfuegbar();
    $("md-netz-wort").value = Bildersuche.vorschlagswort(karte);
    $("md-netz-treffer").innerHTML = "";
    this.netzTreffer = [];
    this.setzeNetzStatus("");
  },

  setzeNetzStatus(text) {
    $("md-netz-status").textContent = text;
  },

  async sucheImNetz() {
    const wort = $("md-netz-wort").value.trim(), karte = this.karte, knopf = $("md-netz-suchen");
    if (!wort || knopf.disabled) return;
    knopf.disabled = true;
    this.setzeNetzStatus("Suche läuft …");
    try {
      const { treffer, fehler } = await Bildersuche.suche(wort);
      if (this.karte !== karte) return;
      this.netzTreffer = treffer;
      this.zeigeNetzTreffer();
      this.setzeNetzStatus(this.netzStatus(treffer.length, fehler));
    } finally {
      knopf.disabled = false;
    }
  },

  netzStatus(anzahl, fehler) {
    if (fehler === 2) return "Die Bildersuche ist gerade nicht erreichbar.";
    if (!anzahl) return "Nichts gefunden – vielleicht mit einem anderen Wort?";
    const teilweise = fehler ? "Ein Teil der Suche ist gerade nicht erreichbar. " : "";
    return `${teilweise}Zum Übernehmen ein Bild antippen.`;
  },

  // Vorschaubilder, die nicht laden, verschwinden einfach
  zeigeNetzTreffer() {
    const ziel = $("md-netz-treffer");
    ziel.innerHTML = this.netzTreffer.map((t, i) => this.netzKnopf(t, i)).join("");
    for (const img of ziel.querySelectorAll("img")) {
      img.addEventListener("error", () => img.closest("button").remove());
    }
  },

  netzKnopf(treffer, nr) {
    const titel = `Übernehmen – ${Bildersuche.nennung(treffer.quelle)}`;
    return `<button type="button" class="netz-knopf" data-netz="${nr}" title="${esc(titel)}" ` +
      `aria-label="${esc(titel)}"><img src="${esc(Bildersuche.basis() + treffer.vorschau)}" alt="" ` +
      'referrerpolicy="no-referrer"></button>';
  },

  async uebernimmAusNetz(nr) {
    const treffer = this.netzTreffer[nr], karte = this.karte;
    if (!treffer) return;
    this.setzeNetzStatus("Bild wird übernommen …");
    try {
      const id = await Medien.lege(await Bildersuche.lade(treffer), "bild");
      if (this.karte === karte) this.setze({ bild: id, symbol: "", quelle: Daten.quelle(treffer.quelle) });
      this.setzeNetzStatus("Übernommen.");
    } catch (e) {
      this.setzeNetzStatus(e.message || "Das Bild konnte nicht übernommen werden.");
    }
  },

  /* ---------------------------------------------------------------- Aufnahme */
  async nimmAuf() {
    if (Aufnahme.laeuft) { Aufnahme.stoppe(); return; }
    const knopf = $("md-aufnehmen"), karte = this.karte;
    knopf.disabled = true;                                 // bis das Mikrofon bereit ist (Rückfrage des Browsers)
    try {
      await Aufnahme.starte(blob => this.aufnahmeFertig(blob, karte));
    } catch (e) {
      const verboten = e && e.name === "NotAllowedError";
      const text = verboten
        ? "Das Mikrofon ist nicht freigegeben. Die Freigabe lässt sich in den Einstellungen des Browsers erteilen."
        : "Das Mikrofon lässt sich nicht verwenden.";
      this.setzeTonHinweis(text, false);
      return;
    } finally {
      knopf.disabled = false;
    }
    knopf.textContent = "■ Stopp";
    knopf.classList.add("aufnahme");
    this.setzeTonHinweis(`Aufnahme läuft – höchstens ${TON.sekunden} Sekunden. Zum Beenden „Stopp“ drücken.`, true);
  },

  // Die Aufnahme gehört der Karte, bei der sie begonnen wurde – auch wenn der Dialog inzwischen zu ist
  async aufnahmeFertig(blob, karte) {
    const knopf = $("md-aufnehmen");
    knopf.textContent = "● Aufnehmen";
    knopf.classList.remove("aufnahme");
    try {
      if (blob.size < 500) throw new Error("leer");
      const id = await Medien.lege(await Medien.pruefeTon(blob), "ton");
      if (this.karte === karte) this.setze({ ton: id });
      else { karte.ton = id; App.speichere(); }
      this.setzeTonHinweis("Aufnahme gespeichert.", false);
    } catch (e) {
      this.setzeTonHinweis("Die Aufnahme war leer oder zu lang – bitte noch einmal.", false);
    }
  },

  /* ---------------------------------------------------------------- Ereignisse */
  binde() {
    $("md-foto").addEventListener("click", () => this.waehleFoto());
    $("md-bild-weg").addEventListener("click", () => this.setze({ bild: "", symbol: "", quelle: null }));
    for (const id of ["md-symbole", "md-treffer"]) {
      $(id).addEventListener("click", ev => {
        const knopf = ev.target.closest("[data-symbol]");
        if (knopf) this.setze({ symbol: knopf.dataset.symbol, bild: "", quelle: null });
      });
    }
    $("md-netz-suchen").addEventListener("click", () => this.sucheImNetz());
    $("md-netz-wort").addEventListener("keydown", ev => {
      if (ev.key === "Enter") { ev.preventDefault(); this.sucheImNetz(); }
    });
    $("md-netz-treffer").addEventListener("click", ev => {
      const knopf = ev.target.closest("[data-netz]");
      if (knopf) this.uebernimmAusNetz(Number(knopf.dataset.netz));
    });
    $("md-suche").addEventListener("input", ev => this.sucheSymbol(ev.target.value));
    $("md-aufnehmen").addEventListener("click", () => this.nimmAuf());
    $("md-abspielen").addEventListener("click",
      () => Wiedergabe.spieleOderStoppe(this.karte, Bearbeiten.offen.sprache));
    $("md-ton-weg").addEventListener("click", () => { this.setzeTonHinweis("", false); this.setze({ ton: "" }); });
    $("md-fertig").addEventListener("click", () => this.schliesse());
    $("medien-dialog").addEventListener("close", () => { Aufnahme.stoppe(); Wiedergabe.verstumme(); });
  }
};
