/* Struktogramm-Editor · Version 1.3.12 · SPDX-License-Identifier: Apache-2.0 · © 2026 St.-Antonius-Gymnasium Lüdinghausen
 * Struktogramme (Nassi-Shneiderman, angelehnt an DIN 66261) zeichnen, als SVG/PNG exportieren
 * und als Java- oder Pseudocode-Gerüst ausgeben. Alles bleibt im Browser.
 * Technik: Das Struktogramm ist ein Baum aus Blöcken (Verzweigungen und Schleifen enthalten Listen von Blöcken).
 * Gezeichnet wird rekursiv als SVG-Text: erst alle Höhen messen, dann jeden Block in sein Rechteck zeichnen.
 */
"use strict";
const { $, esc } = Kern;
const SPEICHER = "browserwerkzeuge-struktogramm";
const FORMAT = "browserwerkzeuge-struktogramm";
const ALT_FORMAT = "anton-struktogramm";                 // Dateien, Links und Speicher aus Version 1.x – werden weiter gelesen

/* ------------------------------------------------------------------ Maße */
const SCHRIFT_PX = 14;
const SCHRIFT = `${SCHRIFT_PX}px Arial, Helvetica, "Liberation Sans", sans-serif`;
const ZH = 19;          // Zeilenhöhe
const RAND = 6;         // Innenabstand
const EINZUG = 22;      // Breite des Schleifenbalkens
const AUFRUF = 8;       // Abstand der Doppellinien beim Aufruf
const LEER = "∅";

const TYPEN = {
  anweisung:  { name: "Anweisung" },
  aufruf:     { name: "Aufruf (Unterprogramm)" },
  wenn:       { name: "Verzweigung" },
  fall:       { name: "Fallauswahl" },
  solange:    { name: "Solange-Schleife (kopfgesteuert)" },
  wiederhole: { name: "Wiederhole-Schleife (fußgesteuert)" },
  zaehle:     { name: "Zählschleife" }
};

function neuerBlock(typ) {
  switch (typ) {
    case "anweisung":  return { typ, text: "" };
    case "aufruf":     return { typ, text: "" };
    case "wenn":       return { typ, bedingung: "", ja: [], nein: [] };
    case "fall":       return { typ, ausdruck: "", faelle: [{ wert: "1", bloecke: [] }, { wert: "2", bloecke: [] }], sonst: [] };
    case "solange":    return { typ, bedingung: "", bloecke: [] };
    case "wiederhole": return { typ, bedingung: "", bloecke: [] };
    case "zaehle":     return { typ, variable: "i", von: "1", bis: "10", schritt: "1", bloecke: [] };
  }
  return null;
}

function leeresDiagramm() {
  return { format: FORMAT, version: 1, titel: "", bloecke: [], einstellungen: { breite: 600, beschriftung: "wahr" } };
}

/* ------------------------------------------------------------------ Hilfen für das Modell */
const unterlisten = b =>
  b.typ === "wenn" ? [b.ja, b.nein] :
  b.typ === "fall" ? [...b.faelle.map(f => f.bloecke), ...(b.sonst ? [b.sonst] : [])] :
  ["solange", "wiederhole", "zaehle"].includes(b.typ) ? [b.bloecke] : [];

function zaehlText(b) {
  const s = String(b.schritt || "1").trim();
  return `für ${b.variable || "i"} von ${b.von} bis ${b.bis}` + (s && s !== "1" ? ` Schrittweite ${s}` : "");
}
const bandText = b => b.typ === "zaehle" ? zaehlText(b) : "solange " + (b.bedingung || "");

function gewicht(liste) { return liste.length ? Math.max(...liste.map(gewichtBlock)) : 1; }
function gewichtBlock(b) {
  if (b.typ === "wenn") return gewicht(b.ja) + gewicht(b.nein);
  if (b.typ === "fall") return unterlisten(b).reduce((s, l) => s + gewicht(l), 0);
  if (unterlisten(b).length) return gewicht(unterlisten(b)[0]);
  return 1;
}
function teile(breite, listen) {                     // Spaltenbreiten nach Verschachtelungstiefe
  const g = listen.map(gewicht), summe = g.reduce((a, b) => a + b, 0);
  let rest = breite;
  return g.map((x, i) => {
    if (i === g.length - 1) return rest;
    const w = Math.round(breite * x / summe); rest -= w; return w;
  });
}

/* ------------------------------------------------------------------ Messen */
const zeilen = (text, breite) => Kern.umbrechen(text, Math.max(20, breite), SCHRIFT);
const textHoehe = (text, breite) => zeilen(text, breite - 2 * RAND).length * ZH + 2 * RAND;

function kopfHoehe(text, breite) {               // Kopf mit Dreieck (Verzweigung, Fallauswahl)
  const n = zeilen(text, breite * 0.5 - RAND).length;
  return 2 * (n * ZH + RAND);
}

function hoeheListe(liste, w) {
  return liste.length ? liste.reduce((s, b) => s + hoehe(b, w), 0) : ZH + 2 * RAND;
}

// Höhe eines Blocks bei Breite w (rekursiv: Verzweigungen nehmen die höhere Seite, Schleifen Band + Inhalt)
function hoehe(b, w) {
  switch (b.typ) {
    case "anweisung": return textHoehe(b.text, w);
    case "aufruf":    return textHoehe(b.text, w - 2 * AUFRUF);
    case "wenn": {
      const [wl, wr] = teile(w, [b.ja, b.nein]);
      return kopfHoehe(b.bedingung, w) + Math.max(hoeheListe(b.ja, wl), hoeheListe(b.nein, wr));
    }
    case "fall": {
      const listen = unterlisten(b), breiten = teile(w, listen);
      return kopfHoehe(b.ausdruck, w) + ZH + 2 * RAND + Math.max(...listen.map((l, i) => hoeheListe(l, breiten[i])));
    }
    case "solange": case "zaehle": case "wiederhole":
      return textHoehe(bandText(b), w) + hoeheListe(b.bloecke, w - EINZUG);
  }
  return ZH + 2 * RAND;
}

/* ------------------------------------------------------------------ Zeichnen
 * Ergebnis ist ein SVG-Text. Die Farben stehen als Attribute drin (schwarz/weiß für den Export);
 * in der Seite überschreiben CSS-Klassen sie passend zum Hell-/Dunkelmodus. */
class Zeichner {
  constructor(modell, mitAuswahl, auswahl) {
    this.m = modell; this.teile = []; this.ziele = new Map(); this.zaehler = 0;
    this.mitAuswahl = mitAuswahl; this.auswahl = auswahl; this.auswahlRahmen = "";
  }
  id(objekt, liste, index) { const id = "e" + (++this.zaehler); this.ziele.set(id, { objekt, liste, index }); return id; }
  rechteck(x, y, w, h, klasse, id) {
    this.teile.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff" stroke="#000" stroke-width="1.2" class="${klasse}"${id ? ` data-ziel="${id}"` : ""}/>`);
  }
  linie(x1, y1, x2, y2) { this.teile.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#000" stroke-width="1.2" class="s-linie"/>`); }
  text(x, y, t, anker = "start", klasse = "s-text") {
    this.teile.push(`<text x="${x}" y="${y}" font-family="Arial, Helvetica, sans-serif" font-size="${SCHRIFT_PX}" fill="#000" text-anchor="${anker}" class="${klasse}">${esc(t)}</text>`);
  }
  textblock(t, x, y, w, anker = "start", klasse) {
    zeilen(t, w - 2 * RAND).forEach((z, i) => {
      const tx = anker === "middle" ? x + w / 2 : x + RAND;
      this.text(tx, y + RAND + i * ZH + ZH * 0.74, z, anker, klasse);
    });
  }
  markiere(objekt, x, y, w, h) {
    if (this.mitAuswahl && objekt === this.auswahl)
      this.auswahlRahmen = `<rect x="${x + 1.5}" y="${y + 1.5}" width="${Math.max(0, w - 3)}" height="${Math.max(0, h - 3)}" fill="none" class="s-auswahl"/>`;
  }

  // Blöcke untereinander zeichnen; eine leere Liste wird ein Feld mit ∅, in das man Blöcke einfügen kann
  liste(liste, x, y, w, h) {
    if (!liste.length) {
      const id = this.id(liste, null, null);
      this.rechteck(x, y, w, h, "s-flaeche s-leer", id);
      this.text(x + w / 2, y + RAND + ZH * 0.74, LEER, "middle", "s-text s-dezent");
      this.markiere(liste, x, y, w, h);
      return;
    }
    let yy = y;
    liste.forEach((b, i) => {
      const natuerlich = hoehe(b, w);
      const hh = i === liste.length - 1 ? y + h - yy : natuerlich;   // letzter Block füllt den Rest
      this.block(b, liste, i, x, yy, w, hh);
      yy += natuerlich;
    });
  }

  kopfDreieck(text, x, y, w, spitzeX, H) {          // Bedingungstext im umgedrehten Dreieck
    zeilen(text, w * 0.5 - RAND).forEach((z, i) => {
      const grund = y + RAND + i * ZH + ZH * 0.74, tiefe = grund - y;
      const links = x + (spitzeX - x) * tiefe / H, rechts = x + w - (x + w - spitzeX) * tiefe / H;
      this.text((links + rechts) / 2, grund, z, "middle");
    });
  }

  // Einen Block in das Rechteck (x, y, w, h) zeichnen – je nach Typ mit Dreieckskopf, Wertezeile oder Schleifenband
  block(b, liste, index, x, y, w, h) {
    const id = this.id(b, liste, index);
    this.rechteck(x, y, w, h, "s-flaeche", id);
    switch (b.typ) {
      case "anweisung": this.textblock(b.text, x, y, w); break;
      case "aufruf":
        this.linie(x + AUFRUF, y, x + AUFRUF, y + h); this.linie(x + w - AUFRUF, y, x + w - AUFRUF, y + h);
        this.textblock(b.text, x + AUFRUF, y, w - 2 * AUFRUF); break;
      case "wenn": {
        const [wl, wr] = teile(w, [b.ja, b.nein]);
        const H = kopfHoehe(b.bedingung, w), sx = x + wl;
        this.linie(x, y, sx, y + H); this.linie(x + w, y, sx, y + H);
        this.kopfDreieck(b.bedingung, x, y, w, sx, H);
        const [ja, nein] = this.m.einstellungen.beschriftung === "ja" ? ["ja", "nein"] : ["wahr", "falsch"];
        this.text(x + RAND, y + H - RAND, ja, "start", "s-text s-klein");
        this.text(x + w - RAND, y + H - RAND, nein, "end", "s-text s-klein");
        this.liste(b.ja, x, y + H, wl, h - H);
        this.liste(b.nein, sx, y + H, wr, h - H);
        break;
      }
      case "fall": {
        const listen = unterlisten(b), breiten = teile(w, listen);
        const H = kopfHoehe(b.ausdruck, w), R = ZH + 2 * RAND;
        const sx = b.sonst ? x + w - breiten[breiten.length - 1] : x + w;
        this.linie(x, y, sx, y + H); if (b.sonst) this.linie(x + w, y, sx, y + H);
        this.kopfDreieck(b.ausdruck, x, y, w, sx, H);
        let xx = x;
        listen.forEach((l, i) => {
          const istSonst = b.sonst && i === listen.length - 1;
          this.rechteck(xx, y + H, breiten[i], R, "s-flaeche s-wert", id);
          this.textblock(istSonst ? "sonst" : b.faelle[i].wert, xx, y + H, breiten[i], "middle");
          this.liste(l, xx, y + H + R, breiten[i], h - H - R);
          xx += breiten[i];
        });
        break;
      }
      case "solange": case "zaehle": {
        const B = textHoehe(bandText(b), w);
        this.textblock(bandText(b), x, y, w);
        this.liste(b.bloecke, x + EINZUG, y + B, w - EINZUG, h - B);
        break;
      }
      case "wiederhole": {
        const B = textHoehe(bandText(b), w);
        this.liste(b.bloecke, x + EINZUG, y, w - EINZUG, h - B);
        this.textblock(bandText(b), x, y + h - B, w);
        break;
      }
    }
    this.markiere(b, x, y, w, h);
  }

  // Ganzes Struktogramm samt Titel; Ergebnis: SVG-Text mit Breite und Höhe
  zeichne() {
    const m = this.m, B = m.einstellungen.breite, X = 1, Y = 1;
    let y = Y;
    if (m.titel.trim()) {
      const th = textHoehe(m.titel, B);
      this.rechteck(X, y, B, th, "s-flaeche s-titel", this.id("titel", null, null));
      zeilen(m.titel, B - 2 * RAND).forEach((z, i) =>
        this.text(X + RAND, y + RAND + i * ZH + ZH * 0.74, z, "start", "s-text s-fett"));
      y += th;
    }
    const h = hoeheListe(m.bloecke, B);
    this.liste(m.bloecke, X, y, B, h);
    const gesamtH = y + h + 1, gesamtB = B + 2;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${gesamtB}" height="${gesamtH}" viewBox="0 0 ${gesamtB} ${gesamtH}">` +
      `<desc>Struktogramm · erstellt mit dem Struktogramm-Editor der Browserwerkzeuge</desc>` +
      this.teile.join("").replace(/class="s-text s-fett"/g, 'class="s-text s-fett" font-weight="bold"') +
      this.auswahlRahmen + `</svg>`;
    return { svg, breite: gesamtB, hoehe: gesamtH };
  }
}

/* ------------------------------------------------------------------ Code-Ausgabe */
const Code = {
  // Teile in Anführungszeichen bleiben unverändert
  ausserhalbVonText(t, f) {
    return String(t).split(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/).map((s, i) => i % 2 ? s : f(s)).join("");
  },
  // Schreibweisen aus dem Unterricht in Java übersetzen; „mod“ und „div“ nur zwischen zwei Operanden
  java(t, bedingung) {
    return this.ausserhalbVonText(String(t || "").trim(), s => {
      s = s.replace(/([\wÄÖÜäöüß)\]])\s+mod\s+(?=[\wÄÖÜäöüß(\-])/gi, "$1 % ")
           .replace(/([\wÄÖÜäöüß)\]])\s+div\s+(?=[\wÄÖÜäöüß(\-])/gi, "$1 / ");
      s = s.replace(/←|:=/g, "=").replace(/≠/g, "!=").replace(/≤/g, "<=").replace(/≥/g, ">=")
           .replace(/∧/g, "&&").replace(/∨/g, "||").replace(/¬\s*/g, "!")
           .replace(/\bund\b/gi, "&&").replace(/\boder\b/gi, "||").replace(/\bnicht\s+/gi, "!")
           .replace(/\bwahr\b/gi, "true").replace(/\bfalsch\b/gi, "false");
      if (bedingung) s = s.replace(/([^<>!=])=(?!=)/g, "$1==");
      return s;
    });
  },
  // Code, wenn Operatoren vorkommen und keine zwei Wörter ohne Operator aufeinander folgen
  // („summe ← summe + i“ ja, „zahl ← zufallszahl zwischen 1 und 100“ nein)
  istCode(j) {
    const ohneText = j.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, "0")
      .replace(/\b(return|new|int|double|boolean|String|char|long|float|final|var)\s+/g, "");
    if (/[A-Za-zÄÖÜäöüß_][\wÄÖÜäöüß]*\s+[A-Za-zÄÖÜäöüß_]/.test(ohneText)) return false;
    return /[=();]|\+\+|--|^\s*(return|break|continue)\b/.test(j);
  },
  anweisung(z) {
    const j = this.java(z, false).trim();
    if (!j) return null;
    if (!this.istCode(j)) return `// ${z.trim()}`;
    return /[;{}]$/.test(j) ? j : j + ";";
  },

  /* Java-Gerüst: jeder Block wird zur passenden Kontrollstruktur (if, switch, while, do-while, for); Anweisungen werden
     übersetzt (← zu =, ≤ zu <= …), umgangssprachliche Zeilen bleiben als Kommentar stehen. Variablen werden nicht
     deklariert – das ist Aufgabe der Lernenden. */
  alsJava(m, alsMethode) {
    const aus = [];
    const zeile = (e, t) => aus.push("    ".repeat(e) + t);
    const liste = (l, e) => l.forEach(b => block(b, e));
    const block = (b, e) => {
      switch (b.typ) {
        case "anweisung":
          String(b.text || "").split("\n").forEach(z => { const a = this.anweisung(z); if (a) zeile(e, a); });
          break;
        case "aufruf": {
          let a = this.java(b.text, false).trim();
          if (!a) break;
          if (!/\)\s*;?$/.test(a)) a += "()";
          zeile(e, /;$/.test(a) ? a : a + ";");
          break;
        }
        case "wenn":
          zeile(e, `if (${this.java(b.bedingung, true) || "/* Bedingung */ true"}) {`);
          liste(b.ja, e + 1);
          if (b.nein.length) { zeile(e, "} else {"); liste(b.nein, e + 1); }
          zeile(e, "}");
          break;
        case "fall":
          zeile(e, `switch (${this.java(b.ausdruck, false) || "/* Ausdruck */ 0"}) {`);
          b.faelle.forEach(f => {
            String(f.wert).split(",").map(w => w.trim()).filter(Boolean).forEach(w => zeile(e + 1, `case ${this.java(w, false)}:`));
            liste(f.bloecke, e + 2); zeile(e + 2, "break;");
          });
          if (b.sonst) { zeile(e + 1, "default:"); liste(b.sonst, e + 2); zeile(e + 2, "break;"); }
          zeile(e, "}");
          break;
        case "solange":
          zeile(e, `while (${this.java(b.bedingung, true) || "/* Bedingung */ true"}) {`);
          liste(b.bloecke, e + 1); zeile(e, "}");
          break;
        case "wiederhole":
          zeile(e, "do {"); liste(b.bloecke, e + 1);
          zeile(e, `} while (${this.java(b.bedingung, true) || "/* Bedingung */ true"});`);
          break;
        case "zaehle": {
          const v = b.variable || "i", s = String(b.schritt || "1").trim();
          const rueckwaerts = s.startsWith("-");
          const betrag = s.replace(/^[-+]/, "") || "1";
          const schritt = betrag === "1" ? `${v}${rueckwaerts ? "--" : "++"}` : `${v} = ${v} ${rueckwaerts ? "-" : "+"} ${betrag}`;
          zeile(e, `for (int ${v} = ${this.java(b.von, false)}; ${v} ${rueckwaerts ? ">=" : "<="} ${this.java(b.bis, false)}; ${schritt}) {`);
          liste(b.bloecke, e + 1); zeile(e, "}");
          break;
        }
      }
    };
    if (alsMethode) {
      const t = m.titel.trim();
      const k = t.match(/^([A-Za-z_]\w*)\s*\((.*)\)\s*$/);
      const kopf = k ? `public void ${k[1]}(${k[2]})` : /^[A-Za-z_]\w*$/.test(t) ? `public void ${t}()` : "public void struktogramm()";
      if (t && !k && !/^[A-Za-z_]\w*$/.test(t)) aus.push(`// ${t}`);
      const kopfZeile = aus.push(kopf + " {") - 1;
      liste(m.bloecke, 1);
      // Gibt die Methode etwas zurück, passt „void“ nicht – den Typ kennt nur, wer das Struktogramm geschrieben hat
      if (aus.some(z => /^\s*return\s+[^;\s]/.test(z))) aus[kopfZeile] += "   // Rückgabetyp statt void eintragen";
      aus.push("}");
    } else liste(m.bloecke, 0);
    return aus.join("\n");
  },

  // Pseudocode: dieselbe Struktur in deutschen Schlüsselwörtern (wenn … dann … sonst … ende wenn)
  alsPseudocode(m) {
    const aus = [];
    const zeile = (e, t) => aus.push("    ".repeat(e) + t);
    const liste = (l, e) => l.forEach(b => block(b, e));
    const block = (b, e) => {
      switch (b.typ) {
        case "anweisung": String(b.text || "").split("\n").filter(z => z.trim()).forEach(z => zeile(e, z.trim())); break;
        case "aufruf": if (b.text.trim()) zeile(e, `rufe ${b.text.trim()} auf`); break;
        case "wenn":
          zeile(e, `wenn ${b.bedingung} dann`); liste(b.ja, e + 1);
          if (b.nein.length) { zeile(e, "sonst"); liste(b.nein, e + 1); }
          zeile(e, "ende wenn"); break;
        case "fall":
          zeile(e, `falls ${b.ausdruck}`);
          b.faelle.forEach(f => { zeile(e + 1, `${f.wert}:`); liste(f.bloecke, e + 2); });
          if (b.sonst) { zeile(e + 1, "sonst:"); liste(b.sonst, e + 2); }
          zeile(e, "ende falls"); break;
        case "solange": zeile(e, `solange ${b.bedingung} wiederhole`); liste(b.bloecke, e + 1); zeile(e, "ende solange"); break;
        case "wiederhole": zeile(e, "wiederhole"); liste(b.bloecke, e + 1); zeile(e, `solange ${b.bedingung}`); break;
        case "zaehle": zeile(e, zaehlText(b)); liste(b.bloecke, e + 1); zeile(e, "ende für"); break;
      }
    };
    if (m.titel.trim()) aus.push(m.titel.trim());
    liste(m.bloecke, m.titel.trim() ? 1 : 0);
    return aus.join("\n");
  }
};

/* ------------------------------------------------------------------ Beispiele */
const A = text => ({ typ: "anweisung", text });
const BEISPIELE = {
  summe: { titel: "berechneSumme(int n)", bloecke: [
    A("summe ← 0"), A("i ← 1"),
    { typ: "solange", bedingung: "i ≤ n", bloecke: [A("summe ← summe + i"), A("i ← i + 1")] },
    A("return summe")] },
  maximum: { titel: "maximum(int a, int b)", bloecke: [
    { typ: "wenn", bedingung: "a > b", ja: [A("max ← a")], nein: [A("max ← b")] },
    A("return max")] },
  raten: { titel: "Zahlenraten", bloecke: [
    A("zahl ← zufallszahl zwischen 1 und 100"), A("versuche ← 0"),
    { typ: "wiederhole", bedingung: "tipp ≠ zahl", bloecke: [
      A("lies tipp ein"), A("versuche ← versuche + 1"),
      { typ: "wenn", bedingung: "tipp < zahl", ja: [A("gib \"zu klein\" aus")], nein: [
        { typ: "wenn", bedingung: "tipp > zahl", ja: [A("gib \"zu groß\" aus")], nein: [A("gib \"richtig\" aus")] }] }] },
    A("gib versuche aus")] },
  einmaleins: { titel: "einmaleins(int zahl)", bloecke: [
    { typ: "zaehle", variable: "i", von: "1", bis: "10", schritt: "1", bloecke: [A("ergebnis ← i * zahl"), A("gib ergebnis aus")] }] },
  noten: { titel: "notenText(int note)", bloecke: [
    { typ: "fall", ausdruck: "note", faelle: [
      { wert: "1", bloecke: [A("text ← \"sehr gut\"")] }, { wert: "2", bloecke: [A("text ← \"gut\"")] },
      { wert: "3", bloecke: [A("text ← \"befriedigend\"")] }, { wert: "4", bloecke: [A("text ← \"ausreichend\"")] }],
      sonst: [A("text ← \"nicht ausreichend\"")] },
    A("return text")] }
};

/* ------------------------------------------------------------------ Anwendung */
const App = {
  m: leeresDiagramm(),
  auswahl: null,            // Block-Objekt, leere Liste (Array) oder "titel"
  ablage: null,             // ausgeschnittener/kopierter Block (JSON)
  ziele: new Map(),
  bild: null,

  init() {
    Kern.design("btn-design");
    this.verlauf = new Kern.Verlauf(() => JSON.stringify(this.m), s => { this.m = JSON.parse(s); this.auswahl = null; this.aktualisiere(); });
    const gespeichert = Kern.speicher.lies(SPEICHER);
    if (gespeichert && (gespeichert.format === FORMAT || gespeichert.format === ALT_FORMAT)) this.m = this.vervollstaendige(gespeichert);
    this.binde();
    this.aktualisiere();
    this.ladeAusLink();
    window.addEventListener("hashchange", () => this.ladeAusLink());   // Link in schon geöffnetem Tab
  },

  vervollstaendige(d) {                         // Daten von außen streng prüfen (Dateien, Links, Speicher)
    const P = Kern.pruefe, m = leeresDiagramm();
    d = d && typeof d === "object" ? d : {};
    let anzahl = 0;
    const liste = (l, tiefe) => tiefe > 40 ? [] : P.liste(l).map(b => block(b, tiefe)).filter(Boolean);
    const block = (b, tiefe) => {
      if (!Object.hasOwn(TYPEN, b.typ) || ++anzahl > 3000) return null;
      const n = neuerBlock(b.typ);
      ["text", "bedingung", "ausdruck", "variable", "von", "bis", "schritt"].forEach(k => { if (k in n) n[k] = P.text(b[k]).slice(0, 1000); });
      if (b.typ === "wenn") { n.ja = liste(b.ja, tiefe + 1); n.nein = liste(b.nein, tiefe + 1); }
      if (["solange", "wiederhole", "zaehle"].includes(b.typ)) n.bloecke = liste(b.bloecke, tiefe + 1);
      if (b.typ === "fall") {
        const faelle = P.liste(b.faelle).slice(0, 20).map(f => ({ wert: P.text(f.wert).slice(0, 100), bloecke: liste(f.bloecke, tiefe + 1) }));
        n.faelle = faelle.length ? faelle : n.faelle;
        n.sonst = Array.isArray(b.sonst) ? liste(b.sonst, tiefe + 1) : null;
      }
      return n;
    };
    m.titel = P.text(d.titel).slice(0, 300);
    m.bloecke = liste(d.bloecke, 0);
    const e = d.einstellungen && typeof d.einstellungen === "object" ? d.einstellungen : {};
    m.einstellungen = { breite: Math.round(P.zahl(e.breite, 600, 320, 1100)), beschriftung: P.wahl(e.beschriftung, ["wahr", "ja"], "wahr") };
    return m;
  },
  ladeSicher(daten) {                             // erst prüfen und probezeichnen, dann übernehmen
    if (!daten || (daten.format !== FORMAT && daten.format !== ALT_FORMAT)) throw new Error("falsches Format");
    const neu = this.vervollstaendige(daten);
    new Zeichner(neu, false, null).zeichne();
    this.aendere(() => { this.m = neu; this.auswahl = null; });
    $("breite").value = this.m.einstellungen.breite; $("beschriftung").value = this.m.einstellungen.beschriftung;
  },

  /* ---------- Änderungen */
  aendere(f, merken = true) {
    if (merken) this.verlauf.merke();
    f();
    this.aktualisiere();
  },

  aktualisiere() {
    const z = new Zeichner(this.m, true, this.auswahl);
    const erg = z.zeichne();
    this.ziele = z.ziele;
    $("zeichnung").innerHTML = erg.svg;
    this.zeigeEigenschaften();
    this.zeigeCode();
    this.knoepfe();
    Kern.speicher.schreib(SPEICHER, this.m);
  },

  exportBild() {                                 // ohne Auswahl, Klassen und Klickziele
    const b = new Zeichner(this.m, false, null).zeichne();
    b.svg = b.svg.replace(/ (class|data-ziel)="[^"]*"/g, "");
    return b;
  },

  /* ---------- Auswahl */
  ort(objekt) {                                  // Liste und Position eines Blocks suchen
    const suche = liste => {
      for (let i = 0; i < liste.length; i++) {
        if (liste[i] === objekt) return { liste, index: i };
        for (const l of unterlisten(liste[i])) { const t = suche(l); if (t) return t; }
      }
      return null;
    };
    return suche(this.m.bloecke);
  },
  istBlock(o) { return o && typeof o === "object" && !Array.isArray(o); },

  // Tastatur: Blöcke und Einfügestellen der Reihe nach wählen (oben → unten, links → rechts)
  tastaturWahl(taste) {
    const ids = [...$("zeichnung").querySelectorAll("[data-ziel]")].map(el => el.dataset.ziel).filter(id => this.ziele.has(id));
    if (!ids.length) { Kern.ansage("Das Struktogramm ist leer. Über die Knöpfe einen Block einfügen."); return; }
    const jetzt = ids.findIndex(id => this.ziele.get(id).objekt === this.auswahl);
    const schritt = taste === "ArrowUp" || taste === "ArrowLeft" ? -1 : 1;
    const i = taste === "Home" ? 0 : taste === "End" ? ids.length - 1 : jetzt < 0 ? 0 : Math.min(ids.length - 1, Math.max(0, jetzt + schritt));
    const o = this.ziele.get(ids[i]).objekt;
    this.waehle(o, false);
    Kern.ansage(this.beschreibe(o));
  },
  beschreibe(o) {
    if (Array.isArray(o)) return "Einfügestelle" + (o.length ? ` mit ${o.length === 1 ? "einem Block" : o.length + " Blöcken"}` : ", leer");
    if (!this.istBlock(o)) return "";
    const typ = Object.hasOwn(TYPEN, o.typ) ? TYPEN[o.typ].name : "Block";
    const text = o.typ === "zaehle" ? zaehlText(o) : [o.text, o.bedingung, o.ausdruck].filter(t => typeof t === "string" && t.trim()).join(", ");
    return text ? `${typ}: ${text}` : typ;
  },

  waehle(o, fokus) {
    this.auswahl = o;
    this.aktualisiere();
    if (fokus) { const f = $("eigenschaften").querySelector("input,textarea"); if (f) { f.focus(); f.select(); } }
  },

  /* ---------- Bearbeiten */
  fuegeEin(block) {
    this.aendere(() => {
      const a = this.auswahl;
      if (Array.isArray(a)) a.push(block);
      else if (this.istBlock(a)) { const o = this.ort(a); if (o) o.liste.splice(o.index + 1, 0, block); else this.m.bloecke.push(block); }
      else this.m.bloecke.push(block);
      this.auswahl = block;
    });
    const f = $("eigenschaften").querySelector("input,textarea");
    if (f) f.focus();
  },

  verschiebe(richtung) {
    const o = this.istBlock(this.auswahl) && this.ort(this.auswahl);
    if (!o) return;
    const ziel = o.index + richtung;
    if (ziel < 0 || ziel >= o.liste.length) return;
    this.aendere(() => { const [b] = o.liste.splice(o.index, 1); o.liste.splice(ziel, 0, b); });
  },

  loesche() {
    const o = this.istBlock(this.auswahl) && this.ort(this.auswahl);
    if (!o) return;
    this.aendere(() => {
      o.liste.splice(o.index, 1);
      this.auswahl = o.liste[Math.min(o.index, o.liste.length - 1)] || o.liste;
    });
  },

  kopiereBlock(ausschneiden) {
    if (!this.istBlock(this.auswahl)) return;
    this.ablage = JSON.stringify(this.auswahl);
    if (ausschneiden) this.loesche();
    else this.knoepfe();
    Kern.meldung(ausschneiden ? "Ausgeschnitten – Ziel wählen und „Einfügen“ tippen." : "Kopiert – Ziel wählen und „Einfügen“ tippen.");
  },

  fuegeAblageEin() { if (this.ablage) this.fuegeEin(JSON.parse(this.ablage)); },

  knoepfe() {
    const block = this.istBlock(this.auswahl) ? this.ort(this.auswahl) : null;
    $("btn-hoch").disabled = !block || block.index === 0;
    $("btn-runter").disabled = !block || block.index === block.liste.length - 1;
    $("btn-loeschen").disabled = $("btn-ausschneiden").disabled = $("btn-kopieren").disabled = !block;
    $("btn-einfuegen").disabled = !this.ablage;
    $("btn-rueck").disabled = !this.verlauf.zurueck.length;
    $("btn-vor").disabled = !this.verlauf.vor.length;
    const ziel = Array.isArray(this.auswahl) ? "in den leeren Bereich" : block ? "nach dem markierten Block" : "am Ende";
    $("einfuege-ziel").textContent = "Neue Blöcke kommen " + ziel + ".";
  },

  /* ---------- Eigenschaften */
  feld(beschriftung, wert, setzen, art = "input", hinweis = "") {
    const id = "f" + Math.random().toString(36).slice(2, 8);
    const huelle = document.createElement("div");
    huelle.className = "feld";
    huelle.innerHTML = `<label for="${id}">${esc(beschriftung)}</label>` +
      (art === "textarea" ? `<textarea id="${id}" rows="3" spellcheck="false"></textarea>` : `<input id="${id}" type="text" spellcheck="false" autocomplete="off">`) +
      (hinweis ? `<small class="dezent">${esc(hinweis)}</small>` : "");
    const e = huelle.querySelector("input,textarea");
    e.value = wert || "";
    let gemerkt = false;
    e.addEventListener("focus", () => { gemerkt = false; this.letztesFeld = e; });
    e.addEventListener("input", () => {
      if (!gemerkt) { this.verlauf.merke(); gemerkt = true; }
      setzen(e.value);
      this.zeichneNur();
    });
    e.addEventListener("keydown", ev => {
      if (ev.key === "Enter" && art !== "textarea" && !ev.shiftKey) { ev.preventDefault(); $("zeichnung").focus(); }
    });
    return huelle;
  },

  zeichneNur() {                                // beim Tippen: Fokus im Feld behalten
    const z = new Zeichner(this.m, true, this.auswahl);
    $("zeichnung").innerHTML = z.zeichne().svg;
    this.ziele = z.ziele;
    this.zeigeCode();
    this.knoepfe();
    Kern.speicher.schreib(SPEICHER, this.m);
  },

  // Seitenleiste passend zur Auswahl: Titel, leerer Bereich oder die Felder des gewählten Blocks, dazu Sonderzeichen
  zeigeEigenschaften() {
    const p = $("eigenschaften");
    p.innerHTML = "";
    const a = this.auswahl;
    const kopf = document.createElement("h2");
    p.appendChild(kopf);
    if (a === "titel" || a === null) {
      kopf.textContent = "Struktogramm";
      p.appendChild(this.feld("Titel (z. B. Methodenkopf)", this.m.titel, v => { this.m.titel = v; }, "input", "z. B. berechneSumme(int n) – leer lassen für keinen Titel"));
      const tipp = document.createElement("p");
      tipp.className = "dezent klein";
      tipp.textContent = "Tippen Sie auf einen Block im Struktogramm, um ihn zu bearbeiten, oder fügen Sie oben einen neuen Block ein.";
      p.appendChild(tipp);
      return;
    }
    if (Array.isArray(a)) {
      kopf.textContent = "Leerer Bereich";
      const t = document.createElement("p"); t.className = "dezent klein";
      t.textContent = "Fügen Sie oben einen Block ein – er landet in diesem Bereich. Bleibt er leer, steht im Struktogramm „∅“.";
      p.appendChild(t);
      return;
    }
    kopf.textContent = TYPEN[a.typ].name;
    switch (a.typ) {
      case "anweisung":
        p.appendChild(this.feld("Anweisung(en)", a.text, v => { a.text = v; }, "textarea", "Mehrere Zeilen sind möglich, z. B. summe ← summe + i"));
        break;
      case "aufruf":
        p.appendChild(this.feld("Aufruf", a.text, v => { a.text = v; }, "input", "z. B. zeichneQuadrat(50)"));
        break;
      case "wenn": case "solange": case "wiederhole":
        p.appendChild(this.feld("Bedingung", a.bedingung, v => { a.bedingung = v; }, "input",
          a.typ === "wiederhole" ? "Die Schleife wird wiederholt, solange die Bedingung wahr ist." : "z. B. i ≤ n"));
        break;
      case "fall": {
        p.appendChild(this.feld("Ausdruck", a.ausdruck, v => { a.ausdruck = v; }, "input", "z. B. note"));
        p.appendChild(this.feld("Fälle (durch ; getrennt)", a.faelle.map(f => f.wert).join("; "), v => {
          const werte = v.split(";").map(w => w.trim()).filter(w => w.length);
          if (!werte.length) return;
          while (a.faelle.length < werte.length) a.faelle.push({ wert: "", bloecke: [] });
          if (a.faelle.length > werte.length) {
            const weg = a.faelle.splice(werte.length);
            weg.forEach(f => { if (f.bloecke.length) a.faelle[a.faelle.length - 1].bloecke.push(...f.bloecke); });
          }
          werte.forEach((w, i) => { a.faelle[i].wert = w; });
        }, "input", "z. B. 1; 2; 3 – mehrere Werte für einen Fall mit Komma: 1, 2"));
        const l = document.createElement("label");
        l.className = "haken";
        l.innerHTML = `<input type="checkbox" ${a.sonst ? "checked" : ""}> sonst-Zweig`;
        l.querySelector("input").addEventListener("change", ev => this.aendere(() => {
          if (ev.target.checked) a.sonst = a.sonst || [];
          else { if (a.sonst && a.sonst.length) a.faelle[a.faelle.length - 1].bloecke.push(...a.sonst); a.sonst = null; }
        }));
        p.appendChild(l);
        break;
      }
      case "zaehle": {
        const reihe = document.createElement("div"); reihe.className = "reihe4";
        reihe.appendChild(this.feld("Variable", a.variable, v => { a.variable = v; }));
        reihe.appendChild(this.feld("von", a.von, v => { a.von = v; }));
        reihe.appendChild(this.feld("bis", a.bis, v => { a.bis = v; }));
        reihe.appendChild(this.feld("Schrittweite", a.schritt, v => { a.schritt = v; }));
        p.appendChild(reihe);
        break;
      }
    }
    const zeichen = document.createElement("div");
    zeichen.className = "sonderzeichen";
    zeichen.innerHTML = '<span class="dezent klein">Zeichen einfügen:</span>' +
      ["←", "≠", "≤", "≥", "∧", "∨", "¬"].map(z => `<button type="button" data-zeichen="${z}" title="${z}">${z}</button>`).join("");
    zeichen.addEventListener("pointerdown", ev => { if (ev.target.dataset.zeichen) ev.preventDefault(); }); // Fokus im Feld lassen
    zeichen.addEventListener("click", ev => {
      const z = ev.target.dataset.zeichen, f = this.letztesFeld;
      if (!z || !f || !document.body.contains(f)) return;
      const s = f.selectionStart ?? f.value.length, e = f.selectionEnd ?? s;
      f.value = f.value.slice(0, s) + z + f.value.slice(e);
      f.setSelectionRange(s + z.length, s + z.length);
      f.dispatchEvent(new Event("input")); f.focus();
    });
    p.appendChild(zeichen);
  },

  /* ---------- Code */
  zeigeCode() {
    if (!$("code-bereich").open) return;
    const art = $("code-art").value;
    $("code-methode").parentElement.hidden = art !== "java";
    $("code-text").textContent = art === "java" ? Code.alsJava(this.m, $("code-methode").checked) : Code.alsPseudocode(this.m);
  },

  /* ---------- Dateien und Export */
  neu() {
    const leer = !this.m.bloecke.length && !this.m.titel;
    const los = () => this.aendere(() => {
      const e = this.m.einstellungen;
      this.m = leeresDiagramm(); this.m.einstellungen = e; this.auswahl = null;
    });
    if (leer) return los();
    Kern.dialog("Neues Struktogramm", "<p>Das aktuelle Struktogramm wird geleert. Mit „Rückgängig“ holen Sie es zurück.</p>",
      [{ text: "Abbrechen" }, { text: "Leeren", primaer: true, aktion: los }]);
  },

  async oeffne() {
    const d = await Kern.oeffneDatei(".struktogramm,.json,application/json");
    if (!d) return;
    try {
      this.ladeSicher(JSON.parse(d.text));
      Kern.meldung(`„${d.name}“ geöffnet.`);
    } catch (e) { Kern.meldung("Diese Datei ist kein Struktogramm dieses Editors."); }
  },

  speichere() {
    Kern.speichereDatei(Kern.dateiname(this.m.titel || "struktogramm", "struktogramm"), JSON.stringify(this.m, null, 1), "application/json");
  },

  beispiel(name) {
    if (!Object.hasOwn(BEISPIELE, name)) return;
    const b = BEISPIELE[name];
    this.aendere(() => {
      const e = this.m.einstellungen;
      this.m = this.vervollstaendige(JSON.parse(JSON.stringify(Object.assign(leeresDiagramm(), b))));
      this.m.einstellungen = e; this.auswahl = null;
    });
    Kern.meldung("Beispiel geladen – „Rückgängig“ stellt Ihr vorheriges Struktogramm wieder her.");
  },

  async teile() {
    try {
      const link = location.origin + location.pathname + "#s=" + await Kern.kodiere(this.m);
      const ok = await Kern.kopiere(link);
      Kern.dialog("Link teilen",
        `<p>${ok ? "Der Link ist kopiert." : "Kopieren Sie den Link:"} Wer ihn öffnet, sieht dieses Struktogramm und kann damit weiterarbeiten.</p>` +
        `<textarea readonly rows="4" class="link-feld" aria-label="Link">${esc(link)}</textarea>` +
        `<p class="dezent klein">Das Struktogramm steckt im Link selbst (nach dem #). Dieser Teil wird nie an den Server übertragen. ` +
        (link.length > 2000 ? "Der Link ist recht lang – für einen QR-Code besser die Datei weitergeben." : "Mit dem QR-Generator können Sie daraus einen QR-Code machen.") + `</p>`,
        [{ text: "Schließen", primaer: true }]);
    } catch (e) { Kern.meldung("Der Link konnte nicht erstellt werden."); }
  },

  async ladeAusLink() {
    const m = location.hash.match(/^#s=(.+)$/);
    if (!m) return;
    history.replaceState(null, "", location.pathname + location.search);
    let daten;
    try { daten = await Kern.dekodiere(m[1]); } catch (e) { Kern.meldung("Der Link enthält kein lesbares Struktogramm (evtl. unvollständig kopiert)."); return; }
    Kern.linkOeffnen(!this.m.bloecke.length && !this.m.titel, () => {
      try { this.ladeSicher(daten); Kern.meldung("Geteiltes Struktogramm geöffnet – „Rückgängig“ stellt Ihr vorheriges wieder her."); }
      catch (e) { Kern.meldung("Der Link enthält kein lesbares Struktogramm."); }
    });
  },

  /* ---------- Ereignisse */
  binde() {
    document.querySelectorAll("[data-neu]").forEach(b => b.addEventListener("click", () => this.fuegeEin(neuerBlock(b.dataset.neu))));
    $("btn-hoch").addEventListener("click", () => this.verschiebe(-1));
    $("btn-runter").addEventListener("click", () => this.verschiebe(1));
    $("btn-loeschen").addEventListener("click", () => this.loesche());
    $("btn-ausschneiden").addEventListener("click", () => this.kopiereBlock(true));
    $("btn-kopieren").addEventListener("click", () => this.kopiereBlock(false));
    $("btn-einfuegen").addEventListener("click", () => this.fuegeAblageEin());
    $("btn-rueck").addEventListener("click", () => this.verlauf.rueckgaengig());
    $("btn-vor").addEventListener("click", () => this.verlauf.wiederholen());
    $("btn-neu").addEventListener("click", () => this.neu());
    $("btn-oeffnen").addEventListener("click", () => this.oeffne());
    $("btn-speichern").addEventListener("click", () => this.speichere());
    $("btn-teilen").addEventListener("click", () => this.teile());
    $("btn-drucken").addEventListener("click", () => {
      const b = this.exportBild();
      $("druck").innerHTML = b.svg;
      window.print();
    });
    $("btn-svg").addEventListener("click", () => {
      const b = this.exportBild();
      Kern.exportiereSVG(b.svg, Kern.dateiname(this.m.titel || "struktogramm", "svg"));
    });
    $("btn-png").addEventListener("click", async () => {
      const b = this.exportBild();
      try { await Kern.exportierePNG(b.svg, b.breite, b.hoehe, Kern.dateiname(this.m.titel || "struktogramm", "png")); }
      catch (e) { Kern.meldung("PNG-Export war nicht möglich – bitte SVG verwenden."); }
    });
    $("beispiele").addEventListener("change", ev => { this.beispiel(ev.target.value); ev.target.value = ""; });

    $("breite").value = this.m.einstellungen.breite;
    $("breite").addEventListener("input", ev => { this.m.einstellungen.breite = +ev.target.value; this.zeichneNur(); });
    $("breite").addEventListener("change", () => Kern.speicher.schreib(SPEICHER, this.m));
    $("beschriftung").value = this.m.einstellungen.beschriftung;
    $("beschriftung").addEventListener("change", ev => this.aendere(() => { this.m.einstellungen.beschriftung = ev.target.value; }));

    $("code-bereich").addEventListener("toggle", () => this.zeigeCode());
    $("code-art").addEventListener("change", () => this.zeigeCode());
    $("code-methode").addEventListener("change", () => this.zeigeCode());
    $("btn-code-kopieren").addEventListener("click", async () =>
      Kern.meldung(await Kern.kopiere($("code-text").textContent) ? "Code kopiert." : "Kopieren war nicht möglich."));

    $("zeichnung").addEventListener("click", ev => {
      const t = ev.target.closest("[data-ziel]");
      const z = t && this.ziele.get(t.dataset.ziel);
      this.waehle(z ? z.objekt : null, false);
    });
    $("zeichnung").addEventListener("dblclick", ev => {
      const t = ev.target.closest("[data-ziel]");
      const z = t && this.ziele.get(t.dataset.ziel);
      if (z) this.waehle(z.objekt, true);
    });

    document.addEventListener("keydown", ev => {
      const imFeld = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName);
      const strg = ev.ctrlKey || ev.metaKey;
      if (strg && ev.key.toLowerCase() === "z" && !imFeld) {
        ev.preventDefault();
        if (ev.shiftKey) this.verlauf.wiederholen(); else this.verlauf.rueckgaengig();
        return;
      }
      if (strg && ev.key.toLowerCase() === "y" && !imFeld) { ev.preventDefault(); this.verlauf.wiederholen(); return; }
      if (imFeld || document.querySelector("dialog[open]")) return;
      if (ev.key === "Delete" || ev.key === "Backspace") { if (this.istBlock(this.auswahl)) { ev.preventDefault(); this.loesche(); } }
      else if (strg && ev.key.toLowerCase() === "x") { ev.preventDefault(); this.kopiereBlock(true); }
      else if (strg && ev.key.toLowerCase() === "c" && this.istBlock(this.auswahl)) { ev.preventDefault(); this.kopiereBlock(false); }
      else if (strg && ev.key.toLowerCase() === "v") { ev.preventDefault(); this.fuegeAblageEin(); }
      else if (ev.key === "Enter" && this.auswahl) { ev.preventDefault(); this.waehle(this.auswahl, true); }
      else if (ev.key === "Escape") this.waehle(null, false);
      else if (ev.altKey && ev.key === "ArrowUp") { ev.preventDefault(); this.verschiebe(-1); }
      else if (ev.altKey && ev.key === "ArrowDown") { ev.preventDefault(); this.verschiebe(1); }
      else if (document.activeElement === $("zeichnung") && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"].includes(ev.key)) {
        ev.preventDefault(); this.tastaturWahl(ev.key);
      }
    });
  }
};

document.addEventListener("DOMContentLoaded", () => App.init());
