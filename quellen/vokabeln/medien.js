/* ======== Medien – eigene Fotos und Aufnahmen speichern
 * Gespeichert wird in IndexedDB (Datenbank „browserwerkzeuge-vokabeln“, Speicher „medien“), je Eintrag
 * { daten: ArrayBuffer, typ, art: "bild" | "ton", erstellt }. Die Vokabeln verweisen nur auf die Kennung.
 * Kennung = „m-“ + Anfang der SHA-256-Prüfsumme des Inhalts: Gleiche Inhalte werden nur einmal gespeichert.
 * Klappt IndexedDB nicht (privates Fenster, Speicher voll), bleiben Medien bis zum Schließen im Arbeitsspeicher.
 * Nichts davon verlässt das Gerät – außer in Dateien, die man selbst weitergibt.
 */
const TON = {
  dateiMax: 2 * 1024 * 1024,                               // Bytes; 8 Sekunden sind weit darunter
  sekunden: 8
};

// Was als data:-Adresse aus einer Datei oder Sicherung übernommen wird
const BILD_DATEN = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const TON_DATEN = /^data:audio\/(webm|ogg|mp4|mpeg|aac|x-m4a|wav)(;codecs=[\w.]+)?;base64,[A-Za-z0-9+/=]+$/;
const DATEN_MAX = 40 * 1024 * 1024;                        // Zeichen je data:-Adresse

const Medien = {
  db: null,                // Versprechen der geöffneten Datenbank
  urls: new Map(),         // Kennung → Objekt-URL (zum Anzeigen und Abspielen)
  fluechtig: new Map(),    // Kennung → Blob, wenn IndexedDB nicht geht
  spieler: null,           // gerade abgespielte Aufnahme

  /* ---------------------------------------------------------------- IndexedDB */
  oeffne() {
    if (this.db) return this.db;
    this.db = new Promise((ok, fehler) => {
      if (!window.indexedDB) { fehler(new Error("kein IndexedDB")); return; }
      let anfrage;
      try { anfrage = indexedDB.open("browserwerkzeuge-vokabeln", 1); } catch (e) { fehler(e); return; }
      anfrage.onupgradeneeded = () => anfrage.result.createObjectStore("medien");
      anfrage.onsuccess = () => ok(anfrage.result);
      anfrage.onerror = () => fehler(anfrage.error);
      anfrage.onblocked = () => fehler(new Error("blockiert"));
    });
    this.db.catch(() => { this.db = null; });               // beim nächsten Mal neu versuchen
    return this.db;
  },

  // Führt „arbeit“ in einer Transaktion aus; liefert das Ergebnis der Anfrage, die „arbeit“ zurückgibt
  async vorgang(modus, arbeit) {
    const db = await this.oeffne();
    return new Promise((ok, fehler) => {
      const transaktion = db.transaction("medien", modus);
      const anfrage = arbeit(transaktion.objectStore("medien"));
      transaktion.oncomplete = () => ok(anfrage ? anfrage.result : undefined);
      transaktion.onerror = () => fehler(transaktion.error);
      transaktion.onabort = () => fehler(transaktion.error || new Error("abgebrochen"));
    });
  },

  /* ---------------------------------------------------------------- Aufnahmen prüfen */
  // Erste Bytes der üblichen Ton-Formate
  istTon(b) {
    const text = (ab, n) => String.fromCharCode(...b.subarray(ab, ab + n));
    const webm = b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3;    // Chrome, Firefox, Android
    const mp4 = text(4, 4) === "ftyp";                                                  // Safari (iPad, iPhone)
    const ogg = text(0, 4) === "OggS";
    const wav = text(0, 4) === "RIFF";
    const mp3 = text(0, 3) === "ID3" || (b[0] === 0xFF && (b[1] & 0xE0) === 0xE0);
    return webm || mp4 || ogg || wav || mp3;
  },

  async pruefeTon(blob) {
    if (!blob || !blob.size || blob.size > TON.dateiMax || !/^audio\//.test(blob.type)) {
      throw new Error("Die Aufnahme ist nicht verwendbar.");
    }
    const anfang = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
    if (!this.istTon(anfang)) throw new Error("Die Aufnahme ist beschädigt.");
    return blob;
  },

  /* ---------------------------------------------------------------- Speichern und Lesen */
  async kennung(blob) {
    let bytes;
    try {
      bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()));
    } catch (e) {
      bytes = crypto.getRandomValues(new Uint8Array(12));  // ohne sicheren Kontext (http): zufällig
    }
    return "m-" + [...bytes.slice(0, 12)].map(b => b.toString(16).padStart(2, "0")).join("");
  },

  // Speichert ein Foto (Bilder.neuBerechnet) oder eine Aufnahme (pruefeTon) und liefert die Kennung.
  // Eine vorhandene Kennung wird nie überschrieben.
  async lege(blob, art, vorgabe) {
    const id = MEDIEN_ID.test(vorgabe || "") ? vorgabe : await this.kennung(blob);
    if (await this.blob(id)) return id;
    try {
      const daten = await blob.arrayBuffer();              // ArrayBuffer statt Blob: älteres Safari kann keine Blobs
      await this.vorgang("readwrite", s => s.put({ daten, typ: blob.type, art, erstellt: Date.now() }, id));
    } catch (e) {
      this.fluechtig.set(id, blob);
      this.warneFluechtig();
    }
    return id;
  },

  warneFluechtig() {
    if (this.gewarnt) return;
    this.gewarnt = true;
    App.meldung("Bilder und Aufnahmen können nicht dauerhaft gespeichert werden " +
      "(Speicher voll oder privates Fenster?) – sie bleiben nur bis zum Schließen erhalten.");
  },

  async blob(id) {
    if (!MEDIEN_ID.test(id || "")) return null;
    if (this.fluechtig.has(id)) return this.fluechtig.get(id);
    try {
      const eintrag = await this.vorgang("readonly", s => s.get(id));
      return eintrag && eintrag.daten ? new Blob([eintrag.daten], { type: eintrag.typ }) : null;
    } catch (e) {
      return null;
    }
  },

  async url(id) {
    if (this.urls.has(id)) return this.urls.get(id);
    const blob = await this.blob(id);
    if (!blob) return "";
    const url = URL.createObjectURL(blob);
    this.urls.set(id, url);
    return url;
  },

  async alleKennungen() {
    let ids = [];
    try { ids = (await this.vorgang("readonly", s => s.getAllKeys())) || []; } catch (e) { /* ohne Datenbank */ }
    return [...new Set([...ids, ...this.fluechtig.keys()])];
  },

  async loesche(ids) {
    if (!ids.length) return;
    for (const id of ids) {
      if (this.urls.has(id)) URL.revokeObjectURL(this.urls.get(id));
      this.urls.delete(id);
      this.fluechtig.delete(id);
    }
    try {
      await this.vorgang("readwrite", s => { ids.forEach(id => s.delete(id)); });
    } catch (e) {
      // dann eben beim nächsten Aufräumen
    }
  },

  // Beim Start: Medien entfernen, auf die keine Vokabel mehr verweist. Einträge der letzten zwei Minuten
  // bleiben stehen – ein anderer Tab könnte gerade eine Vokabel mit neuem Foto speichern.
  async raeumeAuf(verweise) {
    const eintraege = [];
    try {
      await this.vorgang("readonly", s => {
        const zeiger = s.openCursor();
        zeiger.onsuccess = () => {
          const z = zeiger.result;
          if (!z) return;
          eintraege.push({ id: z.key, erstellt: (z.value && z.value.erstellt) || 0 });
          z.continue();
        };
      });
    } catch (e) {
      return;
    }
    const grenze = Date.now() - 2 * 60 * 1000;
    await this.loesche(eintraege.filter(e => !verweise.has(e.id) && e.erstellt < grenze).map(e => e.id));
  },

  /* ---------------------------------------------------------------- Für Dateien und Sicherungen */
  async alsDaten(id) {
    const blob = await this.blob(id);
    if (!blob) return "";
    return `data:${blob.type};base64,${Weitergabe.b64(new Uint8Array(await blob.arrayBuffer()))}`;
  },

  // Eine data:-Adresse aus einer Datei: prüfen, Bilder neu berechnen, unter der bisherigen Kennung ablegen
  // (die Vokabeln der Datei verweisen darauf). Liefert die Kennung oder wirft einen Fehler.
  async ausDaten(text, id) {
    const brauchbar = typeof text === "string" && text.length <= DATEN_MAX && MEDIEN_ID.test(id || "");
    if (!brauchbar) throw new Error("unbrauchbar");
    if (await this.blob(id)) return id;
    const istBild = BILD_DATEN.test(text);
    if (!istBild && !TON_DATEN.test(text)) throw new Error("unbekanntes Format");
    const typ = text.slice(5, text.indexOf(";"));
    const blob = new Blob([Weitergabe.vonBase64(text.slice(text.indexOf(",") + 1))], { type: typ });
    if (istBild) return this.lege(await Bilder.neuBerechnet(blob), "bild", id);
    return this.lege(await this.pruefeTon(blob), "ton", id);
  },

  // Alle Medien einer Datei oder Sicherung übernehmen.
  // Liefert { vorhanden: Kennungen, die danach da sind, unbrauchbar: Anzahl, die nicht übernommen werden konnten }.
  async uebernimm(medien) {
    const vorhanden = new Set();
    let unbrauchbar = 0;
    const eintraege = medien && typeof medien === "object" && !Array.isArray(medien) ? Object.entries(medien) : [];
    for (const [id, daten] of eintraege.slice(0, 4000)) {
      try {
        vorhanden.add(await this.ausDaten(daten, id));
      } catch (e) {
        unbrauchbar++;
      }
    }
    return { vorhanden, unbrauchbar };
  },

  /* ---------------------------------------------------------------- Abspielen */
  // Ist die Adresse schon bekannt, wird sofort gestartet – Safari spielt Ton nur direkt nach einem Tippen ab.
  // „fertig“ wird gerufen, wenn die Wiedergabe endet oder angehalten wird. Liefert false, wenn sie nicht startete.
  spiele(id, fertig = () => {}) {
    const starte = url => {
      if (!url) return Promise.resolve(false);
      if (this.spieler) this.spieler.pause();
      const spieler = this.spieler = new Audio(url);
      spieler.addEventListener("ended", fertig);
      spieler.addEventListener("pause", fertig);
      return spieler.play().then(() => true, () => false);
    };
    return this.urls.has(id) ? starte(this.urls.get(id)) : this.url(id).then(starte);
  },

  halteAn() {
    if (this.spieler) this.spieler.pause();
  }
};
