/* ======== Bilder – Bilddateien prüfen und neu berechnen
 * Jedes Bild – ob Foto, ausgewählte Datei oder aus einer weitergegebenen Liste – läuft hier durch:
 *   1. Größe der Datei prüfen (höchstens 30 MB).
 *   2. Breite und Höhe aus dem Dateikopf lesen, BEVOR der Browser das Bild auspackt. Eine kleine, präparierte Datei
 *      kann sonst ein riesiges Bild behaupten und beim Auspacken den Speicher sprengen. Bekannt sind JPG, PNG, GIF
 *      und WebP; alles andere wird abgelehnt (iPad und iPhone liefern Fotos beim Auswählen als JPG).
 *   3. Auspacken mit Zeitlimit; kaputte Dateien melden sich als Fehler statt zu hängen.
 *   4. Neu zeichnen auf höchstens 800 Pixel Kantenlänge. Gespeichert wird nur dieses neue Bild – ohne Metadaten
 *      wie Aufnahmeort, und ohne irgendetwas, was in der ursprünglichen Datei sonst noch steckte.
 * Fehler kommen als Error mit einer Meldung, die man so anzeigen kann.
 */
const BILD = {
  kante: 800,                     // Pixel, längere Seite des gespeicherten Bildes
  dateiMax: 30 * 1024 * 1024,     // Bytes
  pixelMax: 50e6,                 // 50 Megapixel: reicht für die Fotos aktueller Geräte (48 MP), schützt den Speicher
  kanteMax: 20000,                // keine Seite länger als das
  wartezeit: 20000,               // Millisekunden fürs Auspacken
  kopfBytes: 4 * 1024 * 1024      // so viel wird gelesen, um bei JPG den Bildkopf zu finden
};

const Bilder = {
  /* ---------------------------------------------------------------- Breite und Höhe aus dem Dateikopf */
  // Liefert { typ, breite, hoehe } oder null, wenn das Format unbekannt oder der Kopf unlesbar ist
  masse(b) {
    return this.png(b) || this.gif(b) || this.webp(b) || this.jpg(b);
  },

  passt: (b, signatur, ab = 0) => signatur.every((wert, i) => b[ab + i] === wert),
  zahl16: (b, i) => (b[i] << 8) | b[i + 1],                // Big Endian
  zahl16le: (b, i) => b[i] | (b[i + 1] << 8),              // Little Endian
  zahl24le: (b, i) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16),
  zahl32: (b, i) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3],

  png(b) {
    if (!this.passt(b, [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]) || b.length < 24) return null;
    return { typ: "image/png", breite: this.zahl32(b, 16), hoehe: this.zahl32(b, 20) };
  },

  gif(b) {
    if (!this.passt(b, [0x47, 0x49, 0x46, 0x38]) || b.length < 10) return null;    // „GIF8“
    return { typ: "image/gif", breite: this.zahl16le(b, 6), hoehe: this.zahl16le(b, 8) };
  },

  // WebP: „RIFF“ … „WEBP“, danach eine von drei Varianten (verlustbehaftet, verlustfrei, erweitert)
  webp(b) {
    const riff = this.passt(b, [0x52, 0x49, 0x46, 0x46]), webp = this.passt(b, [0x57, 0x45, 0x42, 0x50], 8);
    if (!riff || !webp || b.length < 30) return null;
    const art = String.fromCharCode(b[12], b[13], b[14], b[15]);
    const typ = "image/webp";
    if (art === "VP8 ") return { typ, breite: this.zahl16le(b, 26) & 0x3FFF, hoehe: this.zahl16le(b, 28) & 0x3FFF };
    if (art === "VP8X") return { typ, breite: 1 + this.zahl24le(b, 24), hoehe: 1 + this.zahl24le(b, 27) };
    if (art === "VP8L") {
      const breite = 1 + (((b[22] & 0x3F) << 8) | b[21]);
      const hoehe = 1 + (((b[24] & 0x0F) << 10) | (b[23] << 2) | ((b[22] & 0xC0) >> 6));
      return { typ, breite, hoehe };
    }
    return null;
  },

  // JPG: Abschnitte durchgehen bis zum „Start of Frame“, darin stehen Höhe und Breite
  jpg(b) {
    if (!this.passt(b, [0xFF, 0xD8])) return null;
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xFF) return null;                      // kein Abschnittsanfang: Datei kaputt
      const marke = b[i + 1];
      if (marke === 0xFF) { i++; continue; }               // Füllbyte
      if (marke === 0xD8 || (marke >= 0xD0 && marke <= 0xD7) || marke === 0x01) { i += 2; continue; }  // ohne Länge
      if (this.istFrameAnfang(marke)) {
        return { typ: "image/jpeg", breite: this.zahl16(b, i + 7), hoehe: this.zahl16(b, i + 5) };
      }
      i += 2 + this.zahl16(b, i + 2);
    }
    return null;
  },
  // SOF0–SOF15 außer DHT (C4), JPG (C8) und DAC (CC)
  istFrameAnfang: marke => marke >= 0xC0 && marke <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(marke),

  /* ---------------------------------------------------------------- Prüfen und neu berechnen */
  async pruefe(datei) {
    if (!datei || !datei.size) throw new Error("Die Datei ist leer.");
    if (datei.size > BILD.dateiMax) throw new Error("Die Bilddatei ist zu groß (höchstens 30 MB).");
    const kopf = new Uint8Array(await datei.slice(0, BILD.kopfBytes).arrayBuffer());
    const masse = this.masse(kopf);
    if (!masse) {
      throw new Error("Dieses Bild lässt sich nicht lesen – bitte ein Foto oder eine JPG- oder PNG-Datei wählen.");
    }
    const { breite, hoehe } = masse;
    if (!breite || !hoehe) throw new Error("Die Bilddatei ist beschädigt.");
    if (breite > BILD.kanteMax || hoehe > BILD.kanteMax || breite * hoehe > BILD.pixelMax) {
      throw new Error("Das Bild ist zu groß (höchstens 50 Megapixel).");
    }
    return masse;
  },

  // Auspacken mit Zeitlimit; kaputte Dateien lösen onerror aus
  async ladeBild(datei) {
    const url = URL.createObjectURL(datei);
    const img = new Image();
    try {
      await new Promise((ok, fehler) => {
        const zeit = setTimeout(() => fehler(new Error("Das Bild lädt zu lange.")), BILD.wartezeit);
        img.onload = () => { clearTimeout(zeit); ok(); };
        img.onerror = () => { clearTimeout(zeit); fehler(new Error("Die Bilddatei ist beschädigt.")); };
        img.src = url;
      });
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  },

  zeichne(img) {
    const faktor = Math.min(1, BILD.kante / Math.max(img.naturalWidth, img.naturalHeight));
    const leinwand = document.createElement("canvas");
    leinwand.width = Math.max(1, Math.round(img.naturalWidth * faktor));
    leinwand.height = Math.max(1, Math.round(img.naturalHeight * faktor));
    const g = leinwand.getContext("2d");
    g.fillStyle = "#fff";                                  // durchsichtige Stellen weiß statt schwarz (JPG)
    g.fillRect(0, 0, leinwand.width, leinwand.height);
    g.drawImage(img, 0, 0, leinwand.width, leinwand.height);
    return leinwand;
  },

  alsBlob: (leinwand, typ, qualitaet) => new Promise(ok => {
    try { leinwand.toBlob(ok, typ, qualitaet); } catch (e) { ok(null); }
  }),

  // Fotos werden JPG. Grafiken (PNG, GIF) werden auch als PNG versucht – das bleibt bei Zeichnungen scharf
  // und ist dort oft kleiner.
  async neuBerechnet(datei) {
    const { typ } = await this.pruefe(datei);
    const img = await this.ladeBild(datei);
    if (!img.naturalWidth || !img.naturalHeight) throw new Error("Die Bilddatei ist beschädigt.");
    const leinwand = this.zeichne(img);
    const jpg = await this.alsBlob(leinwand, "image/jpeg", 0.82);
    const png = typ === "image/png" || typ === "image/gif" ? await this.alsBlob(leinwand, "image/png") : null;
    const blob = png && (!jpg || png.size <= jpg.size * 1.25) ? png : jpg;
    if (!blob) throw new Error("Das Bild konnte nicht übernommen werden.");
    return blob;
  }
};
