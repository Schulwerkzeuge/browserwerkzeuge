/* ======== Daten – alles von außen streng prüfen
 * Speicher, Dateien, Links und Sicherungen laufen hier durch. Jedes Feld wird einzeln übernommen und begrenzt;
 * unbekannte Felder fallen weg. So bleibt die Anwendung auch mit beschädigten oder präparierten Daten stabil.
 */

// Symbol: ein Emoji (auch zusammengesetzt, z. B. Flaggen), nie HTML-Zeichen oder Steuerzeichen
const SYMBOL = /^(?=.*(\p{Extended_Pictographic}|\p{Regional_Indicator}|⃣))[^\s<>&"'\u0000-\u001f]{1,16}$/u;

const Daten = {
  text: (t, max = GRENZEN.text) => (typeof t === "string" ? t.replace(/[\u0000-\u001f]/g, " ").slice(0, max) : ""),
  zahl: z => (typeof z === "number" && isFinite(z) ? z : 0),
  kennung: id => (typeof id === "string" && KENNUNG.test(id) ? id : neueId()),
  medium: m => (typeof m === "string" && MEDIEN_ID.test(m) ? m : ""),
  symbol: s => (typeof s === "string" && SYMBOL.test(s) ? s : ""),
  wahl: (wert, erlaubt, vorgabe) => (erlaubt.includes(wert) ? wert : vorgabe),
  objekt: o => (o && typeof o === "object" && !Array.isArray(o) ? o : {}),

  stand(s) {
    if (!s || typeof s !== "object") return null;
    const fach = Math.round(this.zahl(s.fach));
    return fach >= 0 && fach <= 5 ? { fach, faellig: this.zahl(s.faellig) } : null;
  },

  karte(k, mitStand) {
    k = this.objekt(k);
    const stand = mitStand ? this.objekt(k.stand) : {};
    const geprueft = {};
    RICHTUNGEN.forEach(r => { geprueft[r] = this.stand(stand[r]); });
    return {
      id: this.kennung(k.id),
      fremd: this.text(k.fremd), deutsch: this.text(k.deutsch), zusatz: this.text(k.zusatz),
      bild: this.medium(k.bild), ton: this.medium(k.ton), symbol: this.symbol(k.symbol),
      quelle: this.medium(k.bild) ? this.quelle(k.quelle) : null,
      stand: geprueft
    };
  },

  // Herkunft eines Bildes aus der Bildersuche (Anbieter, Urheber, Seite des Bildes); null bei eigenen Fotos
  quelle(q) {
    if (!q || typeof q !== "object" || !Object.hasOwn(BILDQUELLEN, q.anbieter)) return null;
    return {
      anbieter: q.anbieter,
      urheber: this.text(q.urheber, GRENZEN.name),
      seite: this.quellSeite(q.seite, q.anbieter)
    };
  },

  // Nur Adressen auf der Website des Anbieters, ohne Zeichen, die aus einem Link ausbrechen könnten
  quellSeite(adresse, anbieter) {
    const vorne = BILDQUELLEN[anbieter].seite;
    const passt = typeof adresse === "string" && adresse.length <= 300 && adresse.startsWith(vorne);
    return passt && !/[\s"'<>\\]/.test(adresse) ? adresse : "";
  },

  // Doppelte Kennungen (z. B. aus einer von Hand bearbeiteten Datei) bekommen neue
  eindeutig(eintraege) {
    const ids = new Set();
    eintraege.forEach(e => {
      while (ids.has(e.id)) e.id = neueId();
      ids.add(e.id);
    });
    return eintraege;
  },

  liste(l, mitStand) {
    l = this.objekt(l);
    const karten = (Array.isArray(l.karten) ? l.karten : []).slice(0, GRENZEN.karten).map(k => this.karte(k, mitStand));
    return {
      id: this.kennung(l.id),
      name: this.text(l.name, GRENZEN.name) || "Liste",
      sprache: istSprache(l.sprache) ? l.sprache : "xx",        // unbekannt (z. B. aus einer neueren Version)
      karten: this.eindeutig(karten)
    };
  },

  // Gewählte Abfragearten; Version 1.0 kannte nur „richtung“: fd, df oder mix
  richtungen(e) {
    const gewaehlt = Array.isArray(e.richtungen) ? RICHTUNGEN.filter(r => e.richtungen.includes(r)) : [];
    if (gewaehlt.length) return gewaehlt;
    if (e.richtung === "mix") return ["fd", "df"];
    return RICHTUNGEN.includes(e.richtung) ? [e.richtung] : ["fd"];
  },

  einstellungen(e) {
    e = this.objekt(e);
    return {
      richtungen: this.richtungen(e),
      antwort: this.wahl(e.antwort, ["tippen", "karte"], "tippen"),
      auswahl: this.wahl(e.auswahl, ["faellig", "alle"], "faellig"),
      umfang: this.wahl(e.umfang, [10, 20, 40, 0], 20),
      vorlesen: !!e.vorlesen,
      bildZeigen: !!e.bildZeigen
    };
  },

  // Der ganze Speicherinhalt; fehlt er oder ist er unbrauchbar, entsteht ein leerer Anfang
  alles(d) {
    d = this.objekt(d);
    if (d.format !== FORMAT) d = {};
    const listen = (Array.isArray(d.listen) ? d.listen : []).slice(0, GRENZEN.listen).map(l => this.liste(l, true));
    return {
      format: FORMAT, version: 1,
      listen: this.eindeutig(listen),
      einstellungen: this.einstellungen(d.einstellungen),
      gesichert: this.zahl(d.gesichert),                   // letzte Sicherungsdatei
      angelegt: this.zahl(d.angelegt) || Date.now(),
      hinweisAppAus: this.zahl(d.hinweisAppAus),           // „Später“ bei den Hinweisen
      hinweisSicherungAus: this.zahl(d.hinweisSicherungAus)
    };
  }
};
