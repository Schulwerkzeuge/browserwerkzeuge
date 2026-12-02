/* ======== Einlesen – Dialog „Tabelle einlesen“
 * Zeigt, was in einer CSV- oder Textdatei erkannt wurde, und lässt Name, Sprache, Überschrift und
 * Spaltenreihenfolge korrigieren, bevor die Liste entsteht. Die Erkennung selbst steht in Tabelle.
 */
const Einlesen = {
  // Eingelesene Tabelle prüfen und den Dialog zeigen;
  // Sprache aus der Überschrift, sonst wie die zuletzt angelegte Liste
  oeffne(text, dateiname) {
    const lesung = Tabelle.lies(text);
    if (!Tabelle.karten(lesung, false, false).length) {
      App.meldung("In der Datei wurde keine Zeile mit Fremdsprache und Deutsch gefunden " +
        "(Spalten getrennt mit Semikolon, Komma oder Tabulator).");
      return;
    }
    const letzte = App.d.listen[App.d.listen.length - 1];
    const sprache = lesung.sprache || (letzte ? letzte.sprache : "en");
    const name = dateiname.replace(/\.(csv|tsv|txt)$/i, "").replace(/_+/g, " ").slice(0, 60);
    App.dialog("Tabelle einlesen", this.formularHtml(name, sprache, lesung.istKopf), [
      { text: "Abbrechen" },
      { text: "Als neue Liste übernehmen", primaer: true, aktion: () => this.uebernimm(lesung, name) }]);
    ["tab-kopf", "tab-tauschen"].forEach(id => $(id).addEventListener("change", () => this.zeigeVorschau(lesung)));
    this.zeigeVorschau(lesung);
  },

  formularHtml(name, sprache, istKopf) {
    const optionen = Object.entries(SPRACHEN)
      .map(([k, s]) => `<option value="${k}"${k === sprache ? " selected" : ""}>${esc(s.name)}</option>`).join("");
    return `
      <label class="feld"><span>Name der Liste</span>
        <input type="text" id="tab-name" maxlength="${GRENZEN.name}" value="${esc(name)}"></label>
      <label class="feld"><span>Sprache</span><select id="tab-sprache">${optionen}</select></label>
      <label><input type="checkbox" id="tab-kopf"${istKopf ? " checked" : ""}> Erste Zeile ist eine Überschrift</label>
      <label><input type="checkbox" id="tab-tauschen"> Spalten tauschen (Deutsch steht vorne)</label>
      <p class="dezent klein" id="tab-anzahl"></p>
      <table class="tabelle tab-vorschau">
        <thead><tr><th>Fremdsprache</th><th>Deutsch</th><th>Zusatz</th></tr></thead>
        <tbody id="tab-vorschau"></tbody>
      </table>`;
  },

  gewaehlteKarten(lesung) {
    return Tabelle.karten(lesung, $("tab-kopf").checked, $("tab-tauschen").checked);
  },

  zeigeVorschau(lesung) {
    const karten = this.gewaehlteKarten(lesung);
    $("tab-anzahl").textContent = `${anzahl(karten.length, "Vokabel", "Vokabeln")} erkannt – Vorschau der ersten:`;
    $("tab-vorschau").innerHTML = karten.slice(0, 4)
      .map(k => `<tr><td>${esc(k.fremd)}</td><td>${esc(k.deutsch)}</td><td>${esc(k.zusatz)}</td></tr>`).join("");
  },

  uebernimm(lesung, vorgabeName) {
    const liste = Daten.liste({
      name: $("tab-name").value.trim() || vorgabeName || "Eingelesene Liste",
      sprache: $("tab-sprache").value,
      karten: this.gewaehlteKarten(lesung)
    }, false);
    liste.id = neueId();
    Uebersicht.uebernimm(liste);
  }
};
