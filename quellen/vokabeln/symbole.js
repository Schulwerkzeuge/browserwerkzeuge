/* ======== Symbole – Emoji-Vorschläge zu einer Vokabel
 * Die Daten (SYMBOL_DATEN, gut 1.400 Emoji mit deutschen und englischen Stichwörtern) stehen weiter unten.
 * Je Zeile: Zeichen|deutscher Name|deutsche Stichwörter|englische Stichwörter.
 * Die Bilder liefert die Schrift des Geräts.
 */
const FUELLWOERTER = new Set((
  "der die das den dem des ein eine einen einer sich und oder mit von vor auf aus bei für nach über unter " +
  "haben sein werden etwas jemand jemanden jemandem the and for with from into have been something someone"
).split(" "));

const Symbole = {
  liste: null,                                              // [{ zeichen, name, woerter, imNamen }], beim ersten Bedarf

  bereit() {
    if (!this.liste) this.liste = SYMBOL_DATEN.split("\n").map(zeile => this.eintrag(zeile));
    return this.liste;
  },

  eintrag(zeile) {
    const [zeichen, name, deutsch, englisch] = zeile.split("|");
    const klein = name.toLowerCase();
    return {
      zeichen, name,
      woerter: [klein, ...`${deutsch} ${englisch}`.split(" ")].filter(Boolean),   // woerter[0] = ganzer Name
      imNamen: new Set(klein.split(/[\s,:.-]+/))
    };
  },

  // Suchwörter aus einer Vokabel: deutsche Bedeutungen ohne Artikel und Klammern, bei Englisch auch das Fremdwort
  suchwoerter(karte, sprache) {
    const text = [karte.deutsch, sprache === "en" ? karte.fremd : ""].join(",")
      .toLowerCase()
      .replace(/\([^)]*\)/g, " ");                           // Klammern wie „(to)“ zählen nicht
    const woerter = text.split(/[,;/\s]+/).map(w => w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ""));
    return [...new Set(woerter.filter(w => w.length >= 3 && !FUELLWOERTER.has(w)))];
  },

  // Wie gut passt ein Symbol? 5: Name ist das Wort · 4: Wort steht im Namen · 3: Stichwort ist das Wort ·
  // 2: Stichwort beginnt mit dem Wort · 1: zusammengesetztes Wort (Hundehütte → hund) · 0: gar nicht
  wertung(symbol, woerter) {
    let beste = 0;
    for (const w of woerter) {
      for (const x of symbol.woerter) {
        if (x === w) beste = Math.max(beste, x === symbol.woerter[0] ? 5 : symbol.imNamen.has(w) ? 4 : 3);
        else if (x.startsWith(w)) beste = Math.max(beste, 2);
        else if (x.length >= 4 && (w.startsWith(x) || w.endsWith(x))) beste = Math.max(beste, 1);
      }
    }
    return beste;
  },

  // Beste Treffer; bei gleicher Wertung das schlichtere Symbol (kürzerer Name), sonst die Reihenfolge der Daten
  suche(woerter, hoechstens = 8) {
    if (!woerter.length) return [];
    return this.bereit()
      .map((symbol, stelle) => ({ symbol, stelle, wert: this.wertung(symbol, woerter) }))
      .filter(t => t.wert > 0)
      .sort((a, b) => b.wert - a.wert || a.symbol.name.length - b.symbol.name.length || a.stelle - b.stelle)
      .slice(0, hoechstens)
      .map(t => t.symbol);
  }
};
