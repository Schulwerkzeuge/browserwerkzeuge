/* ======== Pruefung – eingetippte Antworten bewerten
 * Ergebnis: { status: "richtig" | "fast" | "falsch", hinweis }.
 * „fast“ (Akzent oder ein Tippfehler) heißt: Die Lernenden entscheiden selbst, ob es zählt.
 */
const Pruefung = {
  // Vergleichbare Form: Kleinbuchstaben, einheitliche Apostrophe, keine Satzzeichen am Rand,
  // im Lateinischen ohne Längenzeichen
  normal(text, sprache) {
    let t = String(text).normalize("NFC").toLowerCase().replace(/[’‘`´]/g, "'").replace(/\s+/g, " ").trim();
    t = t.replace(/^[¿¡]+\s*/, "").replace(/\s*[.!?…]+$/, "").trim();
    if (sprache === "la") t = t.normalize("NFD").replace(/[̄̆]/g, "").normalize("NFC");
    return t;
  },

  // Ohne Akzente und Sonderbuchstaben: „é“ → „e“, „å“ → „a“, „ø“ → „o“, „æ“ → „ae“, „œ“ → „oe“, „ß“ → „ss“
  ohneAkzente: text => text.normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/ø/g, "o").replace(/æ/g, "ae").replace(/œ/g, "oe").replace(/ß/g, "ss"),

  // Alle Schreibweisen, die als richtig gelten: jede Bedeutung einzeln (getrennt durch , ; /),
  // Klammerteile mit und ohne, im Deutschen auch ohne Artikel oder „sich“
  varianten(loesung, sprache, deutsch) {
    const teile = [loesung, ...String(loesung).split(/[;,/]/)];
    const ohneKlammern = teil => [teil.replace(/\([^)]*\)/g, " "), teil.replace(/[()]/g, "")];
    const aus = new Set();
    for (const form of teile.flatMap(ohneKlammern)) {
      const n = this.normal(form, sprache);
      if (!n) continue;
      aus.add(n);
      if (deutsch) aus.add(this.ohneDeutschenArtikel(n));
    }
    aus.delete("");
    return [...aus];
  },

  ohneDeutschenArtikel: text => text.replace(new RegExp(`^(${DEUTSCHE_ARTIKEL.join("|")}|sich) `), ""),

  // Fremdsprachlicher Artikel am Anfang entfernt – oder null, wenn keiner da ist
  ohneArtikel(text, sprache) {
    if (!istSprache(sprache)) return null;
    for (const a of SPRACHEN[sprache].artikel) {
      if (a.endsWith("'") && text.startsWith(a)) return text.slice(a.length).trim();
      if (text.startsWith(a + " ")) return text.slice(a.length + 1);
    }
    return null;
  },

  // Artikel am Anfang (oder "", wenn keiner da ist)
  artikel(text, sprache) {
    const rest = this.ohneArtikel(text, sprache);
    return rest === null ? "" : text.slice(0, text.length - rest.length).trim();
  },

  // Levenshtein-Abstand: Wie viele Buchstaben müssen sich ändern? Ab 4 Unterschied in der Länge: gar nicht ähnlich
  abstand(a, b) {
    if (Math.abs(a.length - b.length) > 3) return 99;
    let vorher = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const jetzt = [i];
      for (let j = 1; j <= b.length; j++) {
        const ersetzen = vorher[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1);
        jetzt[j] = Math.min(vorher[j] + 1, jetzt[j - 1] + 1, ersetzen);
      }
      vorher = jetzt;
    }
    return vorher[b.length];
  },

  erlaubteTippfehler: laenge => (laenge >= 9 ? 2 : laenge >= 4 ? 1 : 0),

  // Urteil über eine Antwort: { status: richtig | fast | falsch, hinweis }. deutsch: Antwort auf Deutsch?
  // Wer mehrere Bedeutungen nennt, darf das in beliebiger Reihenfolge tun; jede davon muss stimmen.
  pruefe(eingabe, loesung, sprache, deutsch) {
    const ganz = this.pruefeEine(eingabe, loesung, sprache, deutsch);
    const teile = String(eingabe).split(/[;,/]/).filter(t => t.trim());
    if (ganz.status === "richtig" || teile.length < 2) return ganz;
    const urteile = teile.map(t => this.pruefeEine(t, loesung, sprache, deutsch));
    const schlecht = urteile.find(u => u.status === "falsch");
    if (!schlecht) return urteile.find(u => u.status === "fast") || urteile[0];
    return ganz.status === "falsch" && !ganz.hinweis ? schlecht : ganz;
  },

  // Eine Bedeutung prüfen. Reihenfolge: genau richtig, nur Akzente falsch, Artikel fehlt oder ist falsch
  // (Fremdsprache), ein Tippfehler – sonst falsch.
  pruefeEine(eingabe, loesung, sprache, deutsch) {
    const vergleichsSprache = deutsch ? "de" : sprache;
    const e = this.normal(eingabe, vergleichsSprache);
    if (!e) return { status: "falsch", hinweis: "" };
    const varianten = this.varianten(loesung, vergleichsSprache, deutsch);

    if (varianten.includes(e)) return { status: "richtig", hinweis: "" };
    if (varianten.some(v => this.ohneAkzente(v) === this.ohneAkzente(e))) {
      const worauf = deutsch ? "auf die Umlaute" : "auf Akzente und Sonderzeichen";
      return { status: "fast", hinweis: `Fast – ${worauf} achten.` };
    }
    // In der Fremdsprache gehört der Artikel dazu (Genus lernen): ohne Artikel falsch, aber mit Hinweis
    if (!deutsch && varianten.some(v => this.ohneArtikel(v, sprache) === e)) {
      return { status: "falsch", hinweis: "Der Artikel fehlt." };
    }
    const aehnlich = varianten.filter(v => this.abstand(v, e) <= this.erlaubteTippfehler(v.length));
    // Ein falscher Artikel ist kein Tippfehler, auch wenn sich nur ein Buchstabe unterscheidet („la“ statt „le“)
    const artikel = deutsch ? "" : this.artikel(e, sprache);
    const falscherArtikel = v => {
      const richtig = this.artikel(v, sprache);
      return !!artikel && !!richtig && artikel !== richtig;
    };
    if (aehnlich.some(v => !falscherArtikel(v))) return { status: "fast", hinweis: "Fast – ein Tippfehler?" };
    const gleichesWort = v => this.ohneArtikel(v, sprache) === this.ohneArtikel(e, sprache);
    if (artikel && varianten.some(v => falscherArtikel(v) && (aehnlich.includes(v) || gleichesWort(v)))) {
      return { status: "falsch", hinweis: "Der Artikel stimmt nicht." };
    }
    return { status: "falsch", hinweis: "" };
  }
};
