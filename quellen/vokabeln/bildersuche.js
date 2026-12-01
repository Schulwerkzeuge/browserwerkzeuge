/* ======== Bildersuche – Piktogramme (ARASAAC) und Fotos (Pixabay) über den eigenen Server
 * Nur verfügbar, wenn die Seite eine Suchadresse nennt: <meta name="bildersuche" content="/bildersuche/">.
 * Ohne diese Angabe (z. B. in einer Kopie aus dem Repository) gibt es die Suche nicht, alles andere läuft weiter.
 *
 * Der Browser fragt NUR den eigenen Server. Der reicht die Anfragen an ARASAAC und Pixabay weiter (siehe README,
 * „Bildersuche“); dort kommen nur das Suchwort und die Adresse des Servers an, nichts über das Gerät.
 *   <basis>arasaac/<wort>              → api.arasaac.org/v1/pictograms/de/search/<wort>
 *   <basis>arasaac-bild/<id>/<id>_300.png → static.arasaac.org/pictograms/…
 *   <basis>pixabay?q=<wort>            → pixabay.com/api/ (Schlüssel, Jugendschutz und Anzahl setzt der Server)
 *   <basis>pixabay-cdn/…, pixabay-get/… → cdn.pixabay.com/…, pixabay.com/get/…
 * Gesucht wird erst auf Knopfdruck. Ein gewähltes Bild läuft durch Bilder.neuBerechnet wie ein eigenes Foto.
 */
const BILDERSUCHE = {
  piktogramme: 6,                 // so viele Treffer je Anbieter
  fotos: 12,
  wartezeit: 10000,               // Millisekunden je Anfrage
  antwortMax: 2 * 1024 * 1024,    // Zeichen einer Suchantwort
  wortMax: 60
};

const Bildersuche = {
  /* ---------------------------------------------------------------- Einstellung */
  // Suchadresse aus <meta name="bildersuche">, nur auf demselben Server; sonst ""
  basis() {
    const angabe = document.querySelector('meta[name="bildersuche"]');
    if (!angabe || !angabe.content) return "";
    try {
      const url = new URL(angabe.content, location.href);
      if (url.origin !== location.origin || !url.pathname.endsWith("/")) return "";
      return url.pathname;
    } catch (e) {
      return "";
    }
  },

  verfuegbar() {
    return this.basis() !== "";
  },

  // Vorschlag für das Suchfeld: die erste deutsche Bedeutung ohne Artikel und Klammern
  vorschlagswort(karte) {
    const erste = (karte.deutsch || "").split(/[,;/]/)[0].replace(/\([^)]*\)/g, " ");
    const woerter = erste.trim().split(/\s+/).filter(Boolean);
    if (woerter.length > 1 && DEUTSCHE_ARTIKEL.includes(woerter[0].toLowerCase())) woerter.shift();
    return woerter.join(" ").slice(0, BILDERSUCHE.wortMax);
  },

  /* ---------------------------------------------------------------- Anfragen */
  async holeJson(pfad) {
    const antwort = await fetch(this.basis() + pfad, {
      credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(BILDERSUCHE.wartezeit)
    });
    if (antwort.status === 404) return null;                         // ARASAAC: nichts gefunden
    if (!antwort.ok) throw new Error(`Status ${antwort.status}`);
    const text = await antwort.text();
    if (text.length > BILDERSUCHE.antwortMax) throw new Error("Antwort zu groß");
    return JSON.parse(text);
  },

  // Beide Anbieter gleichzeitig; fällt einer aus, kommen die Treffer des anderen trotzdem
  async suche(wort) {
    const sauber = wort.replace(/[/\\?#%]/g, " ").trim().slice(0, BILDERSUCHE.wortMax);
    if (!sauber) return { treffer: [], fehler: 0 };
    const ergebnisse = await Promise.allSettled([this.arasaac(sauber), this.pixabay(sauber)]);
    const treffer = ergebnisse.flatMap(e => (e.status === "fulfilled" ? e.value : []));
    return { treffer, fehler: ergebnisse.filter(e => e.status === "rejected").length };
  },

  async arasaac(wort) {
    const daten = await this.holeJson(`arasaac/${encodeURIComponent(wort)}`);
    if (!Array.isArray(daten)) return [];
    return daten.map(p => p && p._id).filter(id => Number.isInteger(id) && id > 0 && id < 1e7)
      .slice(0, BILDERSUCHE.piktogramme)
      .map(id => {
        const pfad = `arasaac-bild/${id}/${id}_300.png`;
        const quelle = { anbieter: "arasaac", urheber: "", seite: "" };
        return { anbieter: "arasaac", vorschau: pfad, bild: pfad, quelle };
      });
  },

  async pixabay(wort) {
    const daten = await this.holeJson(`pixabay?q=${encodeURIComponent(wort)}`);
    const hits = daten && Array.isArray(daten.hits) ? daten.hits : [];
    return hits.map(h => this.pixabayTreffer(h)).filter(Boolean).slice(0, BILDERSUCHE.fotos);
  },

  // Nur Bildadressen der bekannten Pixabay-Server; sie werden auf den eigenen Server umgeschrieben
  pixabayTreffer(h) {
    if (!h || typeof h !== "object") return null;
    const vorschau = this.ueberServer(h.previewURL), bild = this.ueberServer(h.webformatURL);
    if (!vorschau || !bild) return null;
    const seite = Daten.quellSeite(h.pageURL, "pixabay");
    const urheber = Daten.text(h.user, GRENZEN.name);
    return { anbieter: "pixabay", vorschau, bild, quelle: { anbieter: "pixabay", urheber, seite } };
  },

  ueberServer(adresse) {
    const umweg = [["https://cdn.pixabay.com/", "pixabay-cdn/"], ["https://pixabay.com/get/", "pixabay-get/"]];
    if (typeof adresse !== "string" || /[\s"'<>\\]|\.\./.test(adresse)) return "";
    const passend = umweg.find(([vorne]) => adresse.startsWith(vorne));
    return passend ? passend[1] + adresse.slice(passend[0].length) : "";
  },

  /* ---------------------------------------------------------------- Bild übernehmen */
  // Lädt das Bild über den eigenen Server; geprüft und verkleinert wird es danach wie ein eigenes Foto
  async lade(treffer) {
    const antwort = await fetch(this.basis() + treffer.bild, {
      credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(BILDERSUCHE.wartezeit)
    });
    if (!antwort.ok) throw new Error("Das Bild ließ sich nicht laden – bitte ein anderes wählen.");
    const laenge = Number(antwort.headers.get("content-length") || 0);
    if (laenge > BILD.dateiMax) throw new Error("Die Bilddatei ist zu groß (höchstens 30 MB).");
    return Bilder.neuBerechnet(await antwort.blob());
  },

  // Text für die Nennung beim Bild, z. B. „Foto: Josch13 / Pixabay (Pixabay-Inhaltslizenz)“
  nennung(quelle) {
    if (!quelle || !Object.hasOwn(BILDQUELLEN, quelle.anbieter)) return "";
    const q = BILDQUELLEN[quelle.anbieter], urheber = quelle.urheber || q.urheber;
    return `${q.art}: ${urheber ? `${urheber} / ` : ""}${q.name} (${q.lizenz})`;
  },

  // Dieselbe Nennung mit Links zur Bildseite und zur Lizenz (für den Dialog „Bild und Ton“)
  nennungHtml(quelle) {
    if (!quelle || !Object.hasOwn(BILDQUELLEN, quelle.anbieter)) return "";
    const q = BILDQUELLEN[quelle.anbieter], urheber = quelle.urheber || q.urheber;
    const link = (adresse, text) =>
      `<a href="${esc(adresse)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>`;
    const wer = urheber ? `${esc(urheber)} / ` : "";
    return `${esc(q.art)}: ${wer}${link(quelle.seite || q.seite, q.name)} (${link(q.lizenzSeite, q.lizenz)})`;
  }
};
