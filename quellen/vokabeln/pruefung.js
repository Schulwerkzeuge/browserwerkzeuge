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

  // Urteil über eine Antwort: { status: richtig | fast | falsch, hinweis }. Reihenfolge der Prüfungen: genau richtig,
  // nur Akzente falsch, Artikel fehlt (Fremdsprache), ein Tippfehler – sonst falsch. deutsch: Antwort auf Deutsch?
  pruefe(eingabe, loesung, sprache, deutsch) {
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
    if (varianten.some(v => this.abstand(v, e) <= this.erlaubteTippfehler(v.length))) {
      return { status: "fast", hinweis: "Fast – ein Tippfehler?" };
    }
    return { status: "falsch", hinweis: "" };
  }
};
