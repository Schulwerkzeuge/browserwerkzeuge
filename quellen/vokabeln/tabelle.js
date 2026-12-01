/* ======== Tabelle – CSV- und Textdateien einlesen
 * Für Listen aus Excel, Numbers, LibreOffice oder anderen Vokabeltrainern:
 *   - Trennzeichen Tabulator, „=“, Semikolon oder Komma – das, das in jeder Zeile vorkommt
 *   - Felder in Anführungszeichen dürfen Trennzeichen und Zeilenumbrüche enthalten (CSV nach RFC 4180)
 *   - Zeichensatz UTF-8, UTF-16 (Excel „Unicode-Text“) oder Windows-1252 (ältere Excel-CSV)
 *   - eine Überschriftenzeile („Englisch;Deutsch“) wird erkannt und bestimmt Spalten und Sprache
 */
const Tabelle = {
  TRENNER: ["\t", "=", ";", ","],                          // in dieser Reihenfolge bevorzugt

  dekodiere(puffer) {
    const b = new Uint8Array(puffer);
    if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder("utf-16le").decode(b.subarray(2));
    if (b[0] === 0xFE && b[1] === 0xFF) return new TextDecoder("utf-16be").decode(b.subarray(2));
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(b).replace(/^﻿/, "");
    } catch (e) {
      return new TextDecoder("windows-1252").decode(b);  // kein gültiges UTF-8: ältere Excel-Datei
    }
  },

  // Trennzeichen aus den ersten Zeilen; Text in Anführungszeichen zählt dabei nicht mit
  trennzeichen(text) {
    const proben = text.split(/\r?\n/).filter(z => z.trim()).slice(0, 8).map(z => z.replace(/"[^"]*"/g, ""));
    if (!proben.length) return ";";
    const inJederZeile = this.TRENNER.find(t => proben.every(z => z.includes(t)));
    return inJederZeile || this.TRENNER.find(t => proben.some(z => z.includes(t))) || ";";
  },

  // Zerlegt den Text in Zeilen und Felder. Ein Feld, das mit " beginnt, endet erst am nächsten einzelnen ";
  // "" darin steht für ein Anführungszeichen.
  zeilen(text, trenner) {
    const zeilen = [];
    let zeile = [], feld = "", inAnfuehrung = false;
    const feldEnde = () => { zeile.push(feld.trim()); feld = ""; };
    const zeilenEnde = () => { feldEnde(); zeilen.push(zeile); zeile = []; };
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inAnfuehrung) {
        if (c !== '"') feld += c;
        else if (text[i + 1] === '"') { feld += '"'; i++; }
        else inAnfuehrung = false;
      } else if (c === '"' && !feld.trim()) { inAnfuehrung = true; feld = ""; }
      else if (c === trenner) feldEnde();
      else if (c === "\r" || c === "\n") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        zeilenEnde();
      } else feld += c;
    }
    zeilenEnde();
    return zeilen.filter(z => z.some(Boolean)).slice(0, GRENZEN.karten + 1);
  },

  // Woran man Spalten in einer Überschriftenzeile erkennt
  SPALTEN: {
    deutsch: /^(deutsch|german|bedeutung|übersetzung|uebersetzung|antwort|rückseite|back|definition)\b/i,
    zusatz: /^(zusatz|beispiel|beispielsatz|notiz|hinweis|bemerkung|example|note)\b/i,
    fremd: /^(fremdsprache|vokabel|wort|frage|vorderseite|front|term)\b/i,
    sprache: {
      en: /^(englisch|english)/i, fr: /^(französisch|franzoesisch|french|français)/i,
      es: /^(spanisch|spanish|español)/i, la: /^(latein|latin|lateinisch)/i,
      nb: /^(norwegisch|norwegian|norsk|bokmål|bokmal)/i
    }
  },

  // Liefert die Zeilen, ob die erste eine Überschrift ist, die Spaltenzuordnung und (falls erkannt) die Sprache.
  // Ohne Überschrift gilt: 1. Spalte Fremdsprache, 2. Deutsch, 3. Zusatz.
  lies(text) {
    const zeilen = this.zeilen(text, this.trennzeichen(text));
    const kopf = zeilen[0] || [], S = this.SPALTEN;
    const passt = muster => kopf.findIndex(f => muster.test(f));
    const sprache = Object.keys(S.sprache).find(s => passt(S.sprache[s]) >= 0) || "";
    const istKopf = !!sprache || [S.deutsch, S.zusatz, S.fremd].some(m => passt(m) >= 0);

    const deutsch = istKopf && passt(S.deutsch) >= 0 ? passt(S.deutsch) : 1;
    const fremd = deutsch === 0 ? 1 : 0;
    const zusatz = istKopf && passt(S.zusatz) >= 0
      ? passt(S.zusatz)
      : [0, 1, 2].find(i => i !== fremd && i !== deutsch);
    return { zeilen, istKopf, spalten: { fremd, deutsch, zusatz }, sprache };
  },

  // Karten aus dem Ergebnis von lies(); nur Zeilen mit Fremdwort und Bedeutung
  karten(lesung, ohneKopf, tauschen) {
    let { fremd, deutsch } = lesung.spalten;
    if (tauschen) [fremd, deutsch] = [deutsch, fremd];
    const zusatz = lesung.spalten.zusatz;
    return lesung.zeilen.slice(ohneKopf ? 1 : 0)
      .map(z => ({ fremd: z[fremd] || "", deutsch: z[deutsch] || "", zusatz: z[zusatz] || "" }))
      .filter(k => k.fremd && k.deutsch);
  }
};
