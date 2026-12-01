/* ======== Weitergabe – Formate für Link und Datei
 * Weitergegeben wird immer ohne Lernstand: Wer eine Liste bekommt, fängt bei null an.
 *   Link:  { format: LISTEN_FORMAT, version: 1, name, sprache, karten: [{ fremd, deutsch, zusatz, symbol? }] },
 *          gepackt und in Base64url hinter „#liste=“ – der Teil hinter # wird nie an den Server geschickt.
 *   Datei: dasselbe; mit Fotos und Aufnahmen Version 2 mit „medien“: { Kennung: data:-Adresse }.
 *   Sammlung (mehrere Listen in einer Datei): { format: SAMMLUNG_FORMAT, version: 1, listen: [...], medien }.
 * Beim Einlesen entsteht immer eine neue Liste; vorhandene werden nie überschrieben.
 */
const Weitergabe = {
  hatInhalt: k => !!(k.fremd || k.deutsch),

  // Eine Liste ohne Lernstand, ohne Fotos und Aufnahmen (die passen nicht in einen Link)
  paket(liste) {
    const karten = liste.karten.filter(this.hatInhalt).map(k => {
      const aus = { fremd: k.fremd, deutsch: k.deutsch, zusatz: k.zusatz };
      if (k.symbol) aus.symbol = k.symbol;
      return aus;
    });
    return { format: LISTEN_FORMAT, version: 1, name: liste.name, sprache: liste.sprache, karten };
  },

  hatMedien(liste) {
    return liste.karten.some(k => this.hatInhalt(k) && (k.bild || k.ton));
  },

  // Pakete mehrerer Listen samt ihrer Fotos und Aufnahmen; jedes Medium nur einmal, auch wenn es mehrfach vorkommt
  async mitMedien(listen) {
    const medien = {};
    const pakete = [];
    for (const liste of listen) {
      const paket = this.paket(liste);
      const karten = liste.karten.filter(this.hatInhalt);
      for (let i = 0; i < karten.length; i++) {
        for (const art of ["bild", "ton"]) {
          const id = karten[i][art];
          if (!id) continue;
          if (!Object.hasOwn(medien, id)) medien[id] = await Medien.alsDaten(id);
          if (medien[id]) paket.karten[i][art] = id;      // Medium nicht mehr vorhanden: Verweis weglassen
          if (medien[id] && art === "bild" && karten[i].quelle) paket.karten[i].quelle = karten[i].quelle;
        }
      }
      pakete.push(paket);
    }
    Object.keys(medien).forEach(id => { if (!medien[id]) delete medien[id]; });
    return { pakete, medien };
  },

  async paketMitMedien(liste) {
    const { pakete: [paket], medien } = await this.mitMedien([liste]);
    if (Object.keys(medien).length) Object.assign(paket, { version: 2, medien });
    return paket;
  },

  async sammlung(listen) {
    const { pakete, medien } = await this.mitMedien(listen);
    return { format: SAMMLUNG_FORMAT, version: 1, listen: pakete, medien };
  },

  /* ---------------------------------------------------------------- Link: packen und Base64url */
  b64(bytes) {
    let text = "";
    for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(text);
  },
  zuUrl: b64 => b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
  vonUrl(text) {
    const b64 = text.replace(/-/g, "+").replace(/_/g, "/");
    return this.vonBase64(b64 + "===".slice((b64.length + 3) % 4));
  },
  vonBase64(b64) {
    const text = atob(b64);
    const bytes = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
    return bytes;
  },
  // Packen mit „deflate-raw“, wo der Browser es kann
  async strom(bytes, richtung) {
    const verfahren = richtung === "packen"
      ? new CompressionStream("deflate-raw")
      : new DecompressionStream("deflate-raw");
    return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(verfahren)).arrayBuffer());
  },
  // Erstes Zeichen sagt, wie der Rest kodiert ist: z = gepackt, j = ungepackt
  async kodiere(paket) {
    const roh = new TextEncoder().encode(JSON.stringify(paket));
    if (typeof CompressionStream === "function") return "z" + this.zuUrl(this.b64(await this.strom(roh, "packen")));
    return "j" + this.zuUrl(this.b64(roh));
  },
  async dekodiere(text) {
    if (text.length > 400000) throw new Error("zu lang");
    let bytes = this.vonUrl(text.slice(1));
    if (text[0] === "z") bytes = await this.strom(bytes, "entpacken");
    else if (text[0] !== "j") throw new Error("Format");
    return JSON.parse(new TextDecoder().decode(bytes));
  },

  /* ---------------------------------------------------------------- Einlesen */
  // Liste aus einem Link (oder das Beispiel): immer ohne Fotos und Aufnahmen
  async alsListe(d) {
    if (!d || d.format !== LISTEN_FORMAT) throw new Error("Format");
    return this.bereinige(d, new Set());
  },

  // Eine Datei enthält eine Liste oder eine Sammlung. Geliefert werden { listen, unbrauchbar }: immer neue Listen,
  // dazu die Zahl der Fotos und Aufnahmen, die nicht übernommen werden konnten (beschädigt, zu groß, unbekannt).
  async alsListen(d) {
    const istSammlung = d && d.format === SAMMLUNG_FORMAT;
    if (!istSammlung && (!d || d.format !== LISTEN_FORMAT)) throw new Error("Format");
    if (istSammlung && !Array.isArray(d.listen)) throw new Error("Format");
    const pakete = istSammlung ? d.listen.slice(0, GRENZEN.listen) : [d];
    const { vorhanden, unbrauchbar } = await Medien.uebernimm(d.medien);
    const listen = [];
    for (const paket of pakete) {
      try { listen.push(this.bereinige(paket, vorhanden)); } catch (e) { /* leere Liste: überspringen */ }
    }
    if (!listen.length) throw new Error("leer");
    return { listen, unbrauchbar };
  },

  // Neue Kennung, kein Lernstand; Verweise auf Medien, die nicht (mehr) da sind, fallen weg
  bereinige(d, vorhandeneMedien) {
    if (!d || d.format !== LISTEN_FORMAT) throw new Error("Format");
    const liste = Daten.liste(d, false);
    liste.id = neueId();
    if (!liste.karten.length) throw new Error("leer");
    liste.karten.forEach(k => {
      if (!vorhandeneMedien.has(k.bild)) { k.bild = ""; k.quelle = null; }
      if (!vorhandeneMedien.has(k.ton)) k.ton = "";
    });
    return liste;
  }
};
