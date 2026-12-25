/* ======== Abgleich – zwei Tabs, ein Speicher
 * Ein geteilter Link öffnet sich in einem neuen Tab, während der Trainer im alten noch offen ist. Beide schreiben in
 * denselben Speicher; ohne Abgleich löschte der alte Tab beim nächsten Speichern alles, was im neuen dazukam.
 * Verglichen werden drei Stände: „basis“ (zuletzt gemeinsam), „eigen“ (dieser Tab) und „fremd“ (der andere Tab).
 *   - Was nur eine Seite geändert hat, gilt. Haben beide dasselbe Feld geändert, bleibt die eigene Fassung.
 *   - Gelöscht wird nur, was die andere Seite seither nicht verändert hat – lieber etwas zu viel als etwas verloren.
 * „eigen“ wird an Ort und Stelle geändert: Eine laufende Abfrage und die geöffnete Liste zeigen auf diese Objekte.
 */
const Abgleich = {
  gleich: (a, b) => JSON.stringify(a) === JSON.stringify(b),

  // Einzelne Felder: Hat dieser Tab ein Feld nicht angefasst, gilt der Wert des anderen
  felder(eigen, basis, fremd, namen) {
    for (const name of namen) {
      if (this.gleich(eigen[name], basis[name])) eigen[name] = fremd[name];
    }
  },

  // Einträge mit Kennung (Listen oder Vokabeln); „vereine“ führt einen Eintrag zusammen, den es auf beiden Seiten gibt
  eintraege(eigene, basis, fremde, vereine) {
    const nachId = liste => new Map(liste.map(e => [e.id, e]));
    const vorher = nachId(basis), drueben = nachId(fremde), hier = nachId(eigene);
    const bleibt = e => drueben.has(e.id) || !vorher.has(e.id) || !this.gleich(e, vorher.get(e.id));
    const ergebnis = eigene.filter(bleibt);
    for (const e of ergebnis) {
      if (drueben.has(e.id) && vorher.has(e.id)) vereine(e, vorher.get(e.id), drueben.get(e.id));
    }
    for (const e of fremde) {
      if (hier.has(e.id)) continue;
      if (!vorher.has(e.id) || !this.gleich(e, vorher.get(e.id))) ergebnis.push(e);
    }
    eigene.splice(0, eigene.length, ...ergebnis);
  },

  karte(eigen, basis, fremd) {
    this.felder(eigen, basis, fremd, ["fremd", "deutsch", "zusatz", "ton"]);
    // Foto oder Symbol gehört mit seiner Herkunft zusammen: ganz oder gar nicht übernehmen
    const bild = k => [k.bild, k.symbol, k.quelle];
    if (this.gleich(bild(eigen), bild(basis))) {
      Object.assign(eigen, { bild: fremd.bild, symbol: fremd.symbol, quelle: fremd.quelle });
    }
    this.felder(eigen.stand, basis.stand, fremd.stand, RICHTUNGEN);
  },

  liste(eigen, basis, fremd) {
    this.felder(eigen, basis, fremd, ["name", "sprache"]);
    this.eintraege(eigen.karten, basis.karten, fremd.karten, (e, b, f) => this.karte(e, b, f));
  },

  alles(eigen, basis, fremd) {
    this.felder(eigen, basis, fremd,
      ["einstellungen", "gesichert", "angelegt", "hinweisAppAus", "hinweisSicherungAus"]);
    this.eintraege(eigen.listen, basis.listen, fremd.listen, (e, b, f) => this.liste(e, b, f));
  }
};
