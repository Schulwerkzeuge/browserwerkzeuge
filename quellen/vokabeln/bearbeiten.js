/* ======== Bearbeiten – eine Liste bearbeiten
 * Tabelle mit einer Zeile je Vokabel und einer leeren Zeile am Ende, aus der beim Tippen eine neue Vokabel wird.
 * Jede Änderung wird sofort gespeichert. Dazu: viele Vokabeln auf einmal einfügen, Liste löschen,
 * Lernstand zurücksetzen.
 */
const LOESCHKNOPF = '<button type="button" class="klein-knopf" data-loeschen aria-label="Vokabel löschen" ' +
  'title="Vokabel löschen">✕</button>';

const Bearbeiten = {
  offen: null,               // die Liste, die gerade bearbeitet wird
  letztesFeld: null,         // zuletzt benutztes Eingabefeld – dorthin kommen Sonderzeichen
  geloescht: null,           // zuletzt gelöschte Vokabel, für „Rückgängig“

  oeffne(id, nameFokus = false) {
    const liste = App.liste(id);
    if (!liste) return;
    this.offen = liste;
    App.zeige("liste");
    $("liste-name").value = liste.name;
    $("liste-sprache").value = liste.sprache;
    this.zeigeSprache();
    this.zeigeZeilen();
    if (nameFokus) $("liste-name").focus();
  },

  // Ein anderer Tab hat gespeichert: Liste neu zeigen – nicht aber, während hier jemand in einem Feld tippt
  erneuere() {
    if (!App.liste(this.offen.id)) {
      Uebersicht.zeige();
      App.meldung("Diese Liste wurde in einem anderen Tab gelöscht.");
      return;
    }
    if ($("ansicht-liste").contains(document.activeElement) && document.activeElement.matches("input,textarea")) return;
    $("liste-name").value = this.offen.name;
    $("liste-sprache").value = this.offen.sprache;
    this.zeigeSprache();
    this.zeigeZeilen();
  },

  zeigeSprache() {
    const sprache = this.offen.sprache;
    $("kopf-fremd").textContent = fremdName(sprache);
    $("liste-tipp").textContent = TIPPS[sprache];
    App.zeichenLeiste($("zeichen-liste"), SPRACHEN[sprache].zeichen);
  },

  /* ---------------------------------------------------------------- Tabelle */
  zeigeZeilen() {
    const tbody = $("zeilen");
    tbody.innerHTML = "";
    this.offen.karten.forEach(k => tbody.appendChild(this.zeile(k)));
    tbody.appendChild(this.zeile(null));
  },

  // Eine Tabellenzeile; ohne Karte die leere Zeile am Ende
  zeile(karte) {
    const tr = document.createElement("tr");
    tr.dataset.id = karte ? karte.id : "";
    if (!karte) tr.className = "neu";
    const feld = (art, platzhalter) => `<td><input type="text" data-feld="${art}" ` +
      `value="${esc(karte ? karte[art] : "")}" maxlength="${GRENZEN.text}" ` +
      `autocomplete="off" autocapitalize="off" spellcheck="false" ` +
      `placeholder="${platzhalter}" aria-label="${platzhalter}"></td>`;
    tr.innerHTML =
      feld("fremd", karte ? "Fremdsprache" : "neue Vokabel") +
      feld("deutsch", karte ? "Deutsch" : "Bedeutung") +
      feld("zusatz", "Zusatz") +
      `<td class="aktion">${karte ? this.aktionenHtml(karte) : ""}</td>`;
    this.ladeVorschauen(tr);
    return tr;
  },

  // Rechts in der Zeile: Bild/Ton, Fach im Karteikasten (fünf Punkte), Löschen
  aktionenHtml(karte) {
    const fach = Kasten.schwaecheresFach(karte, Kasten.geuebte(this.offen.karten));
    const punkte = Array.from({ length: 5 }, (_, i) => `<i class="${i < fach ? "voll" : ""}"></i>`).join("");
    return this.medienKnopfHtml(karte) +
      `<span class="punkte" title="Fach ${fach} von 5 (schwächste geübte Richtung)">${punkte}</span>` + LOESCHKNOPF;
  },

  // Knopf „Bild/Ton“: zeigt Foto oder Symbol und ob es eine Aufnahme gibt
  medienKnopfHtml(karte) {
    const bild = karte.bild ? `<img data-medium="${esc(karte.bild)}" alt="">`
      : karte.symbol ? `<span class="symbol">${esc(karte.symbol)}</span>` : "";
    const bildArt = karte.bild ? "Foto" : karte.symbol ? "Symbol" : "";
    const was = [bildArt, karte.ton ? "Aufnahme" : ""].filter(Boolean).join(" und ");
    const titel = was ? `Bild und Ton (${was})` : "Bild oder Ton hinzufügen";
    const inhalt = (bild || '<span class="plus" aria-hidden="true">Bild/Ton</span>') +
      (karte.ton ? '<span class="ton" aria-hidden="true">🔊</span>' : "");
    return `<button type="button" class="klein-knopf medien-knopf${was ? " mit" : ""}" data-medien ` +
      `title="${titel}" aria-label="${titel}">${inhalt}</button>`;
  },

  // Fotos in der Zeile nachladen (sie liegen in IndexedDB)
  ladeVorschauen(wurzel) {
    wurzel.querySelectorAll("img[data-medium]").forEach(async img => {
      const url = await Medien.url(img.dataset.medium);
      if (url) img.src = url;
    });
  },

  // Nach einer Änderung in „Bild und Ton“: nur den Knopf der Zeile erneuern
  erneuereMedienKnopf(karte) {
    const tr = [...$("zeilen").rows].find(z => z.dataset.id === karte.id);
    const alt = tr && tr.querySelector("[data-medien]");
    if (!alt) return;
    alt.insertAdjacentHTML("beforebegin", this.medienKnopfHtml(karte));
    alt.remove();
    this.ladeVorschauen(tr);
  },

  /* ---------------------------------------------------------------- Ändern, anlegen, löschen */
  // Eingabe in einer Zeile: Karte ändern bzw. aus der leeren letzten Zeile eine neue Karte machen
  aendere(input) {
    const tr = input.closest("tr");
    const karte = this.offen.karten.find(k => k.id === tr.dataset.id) || this.neueKarteAus(tr);
    if (!karte) return;
    const feld = input.dataset.feld, alt = karte[feld];
    karte[feld] = input.value.slice(0, GRENZEN.text);
    // Wer Fremdwort oder Bedeutung ändert, fängt mit der Vokabel neu an
    if (feld !== "zusatz" && alt.trim() && alt.trim() !== input.value.trim()) karte.stand = Kasten.leer();
    App.speichere();
  },

  neueKarteAus(tr) {
    if (this.offen.karten.length >= GRENZEN.karten) {
      App.meldung(`Eine Liste fasst höchstens ${GRENZEN.karten} Vokabeln.`);
      return null;
    }
    const karte = Daten.karte({}, false);
    this.offen.karten.push(karte);
    tr.dataset.id = karte.id;
    tr.classList.remove("neu");
    tr.querySelector('[data-feld="fremd"]').placeholder = "Fremdsprache";
    tr.querySelector('[data-feld="deutsch"]').placeholder = "Deutsch";
    tr.querySelector(".aktion").innerHTML = this.aktionenHtml(karte);
    $("zeilen").appendChild(this.zeile(null));
    return karte;
  },

  loescheZeile(knopf) {
    const tr = knopf.closest("tr"), stelle = this.offen.karten.findIndex(k => k.id === tr.dataset.id);
    if (stelle < 0) return;
    const [karte] = this.offen.karten.splice(stelle, 1);
    this.geloescht = { karte, stelle, liste: this.offen };
    tr.remove();
    App.speichere();
    App.meldung(`„${karte.fremd || karte.deutsch}“ gelöscht.`, "Rückgängig", () => this.stelleWiederHer());
  },

  stelleWiederHer() {
    const g = this.geloescht;
    if (!g) return;
    g.liste.karten.splice(g.stelle, 0, g.karte);
    App.speichere();
    if (this.offen === g.liste) this.zeigeZeilen();
    this.geloescht = null;
  },

  // Eingabetaste springt weiter (Fremdsprache → Deutsch → nächste Zeile), Pfeile hoch/runter wechseln die Zeile
  taste(ev) {
    const input = ev.target.closest("input");
    if (!input) return;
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

  /* ---------------------------------------------------------------- Viele Vokabeln auf einmal einfügen */
  // Je Zeile „fremd = deutsch“, mit Tabulator oder mit Semikolon getrennt; ein dritter Teil wird Zusatz
  zerlege(text) {
    return String(text).split(/\r?\n/).map(z => z.trim()).filter(Boolean).map(zeile => {
      const trenner = zeile.includes("\t") ? "\t" : zeile.includes("=") ? "=" : ";";
      const teile = zeile.split(trenner).map(t => t.trim());
      return { fremd: teile[0] || "", deutsch: teile[1] || "", zusatz: teile.slice(2).join("; ") };
    }).filter(k => k.fremd && k.deutsch);
  },

  zeigeEinfuegeVorschau(text) {
    const n = this.zerlege(text).length;
    $("einfuegen-vorschau").textContent = text.trim() ? `${anzahl(n, "Vokabel", "Vokabeln")} erkannt` : "";
  },

  fuegeEin() {
    const neu = this.zerlege($("einfuegen-text").value);
    if (!neu.length) {
      App.meldung("Keine Zeile mit Fremdsprache und Deutsch erkannt – Trennzeichen „=“, Tabulator oder „;“.");
      return;
    }
    const platz = GRENZEN.karten - this.offen.karten.length;
    neu.slice(0, platz).forEach(k => this.offen.karten.push(Daten.karte(k, false)));
    App.speichere();
    $("einfuegen-text").value = "";
    $("einfuegen-vorschau").textContent = "";
    this.zeigeZeilen();
    const voll = neu.length > platz ? " Die Liste ist voll." : "";
    App.meldung(`${Math.min(neu.length, platz)} Vokabeln eingefügt.${voll}`);
  },

  /* ---------------------------------------------------------------- Ganze Liste */
  loescheListe() {
    const liste = this.offen, name = liste.name || "Ohne Namen";
    const umfang = anzahl(liste.karten.length, "Vokabel", "Vokabeln");
    const frage = `<p>„${esc(name)}“ mit ${umfang} und dem Lernstand löschen?</p>`;
    App.dialog("Liste löschen", frage, [
      { text: "Abbrechen" },
      { text: "Löschen", gefahr: true, aktion: () => {
        App.d.listen = App.d.listen.filter(l => l !== liste);
        Uebersicht.gewaehlt.delete(liste.id);
        App.speichere();
        Uebersicht.zeige();
        App.meldung(`„${name}“ gelöscht.`, "Rückgängig", () => {
          App.d.listen.push(liste);
          App.speichere();
          Uebersicht.zeige();
        });
      } }]);
  },

  setzeLernstandZurueck() {
    const liste = this.offen;
    const text = "<p>Alle Vokabeln dieser Liste kommen wieder in Fach 0 und sind sofort fällig. " +
      "Die Vokabeln selbst bleiben.</p>";
    App.dialog("Lernstand zurücksetzen", text, [
      { text: "Abbrechen" },
      { text: "Zurücksetzen", gefahr: true, aktion: () => {
        liste.karten.forEach(k => { k.stand = Kasten.leer(); });
        App.speichere();
        this.zeigeZeilen();
      } }]);
  },

  /* ---------------------------------------------------------------- Ereignisse */
  binde() {
    $("liste-name").addEventListener("input", ev => {
      this.offen.name = ev.target.value.slice(0, GRENZEN.name);
      App.speichere();
    });
    $("liste-sprache").addEventListener("change", ev => {
      this.offen.sprache = ev.target.value;
      App.speichere();
      this.zeigeSprache();
    });
    $("liste-sprache").innerHTML = Object.entries(SPRACHEN)
      .map(([code, s]) => `<option value="${code}">${esc(s.name)}</option>`).join("");
    const zeilen = $("zeilen");
    zeilen.addEventListener("input", ev => { if (ev.target.matches("input[data-feld]")) this.aendere(ev.target); });
    zeilen.addEventListener("keydown", ev => this.taste(ev));
    zeilen.addEventListener("focusin", ev => { if (ev.target.matches("input")) this.letztesFeld = ev.target; });
    zeilen.addEventListener("click", ev => {
      const loeschen = ev.target.closest("[data-loeschen]"), medien = ev.target.closest("[data-medien]");
      if (loeschen) this.loescheZeile(loeschen);
      if (medien) BildTon.oeffne(this.offen.karten.find(k => k.id === medien.closest("tr").dataset.id));
    });
    $("einfuegen-text").addEventListener("input", ev => this.zeigeEinfuegeVorschau(ev.target.value));
    $("btn-einfuegen").addEventListener("click", () => this.fuegeEin());
    $("btn-liste-ueben").addEventListener("click", () => Einstellungen.zeige([this.offen.id]));
    $("btn-teilen-link").addEventListener("click", () => Teilen.alsLink(this.offen));
    $("btn-teilen-datei").addEventListener("click",
      ev => Teilen.beschaeftigt(ev.currentTarget, () => Teilen.alsDatei(this.offen)));
    $("btn-liste-loeschen").addEventListener("click", () => this.loescheListe());
    $("btn-lernstand-zurueck").addEventListener("click", () => this.setzeLernstandZurueck());
  }
};
