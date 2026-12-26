/* Schaltungs-Editor · Version 1.4.11 · SPDX-License-Identifier: Apache-2.0 · © 2026 St.-Antonius-Gymnasium Lüdinghausen
 * Logische Schaltungen erstellen und simulieren – Schaltzeichen wahlweise nach ANSI/IEEE Std 91 (amerikanisch)
 * oder DIN EN 60617-12 (europäisch, rechteckig):
 * Wahrheitstabelle, Schaltterme, Schaltung aus Wahrheitstabelle (DNF), eigene Bausteine (z. B. Halb-/Volladdierer).
 * Alles bleibt im Browser.
 * Technik: Bauteile und Leitungen stehen als Listen im Modell. Sim rechnet die Schaltung so oft durch, bis sich nichts
 * mehr ändert (oder erkennt, dass sie schwingt); eigene Bausteine sind gespeicherte Teilschaltungen, die rekursiv
 * mitgerechnet werden. Gezeichnet wird als SVG-Text, Verschieben und Zoomen übernimmt Kern.Flaeche.
 */
"use strict";
const { $, esc } = Kern;
const SPEICHER = "browserwerkzeuge-schaltung";
const FORMAT = "browserwerkzeuge-schaltung";
const ALT_FORMAT = "anton-schaltung";                 // Dateien, Links und Speicher aus Version 1.x – werden weiter gelesen
const SVGSCHRIFT = 'font-family="Arial, Helvetica, sans-serif"';
const f = v => (+v).toFixed(1);
const MAX_TABELLE = 6;                      // bis 6 Eingänge (64 Zeilen) wird die Wahrheitstabelle gezeigt

/* ------------------------------------------------------------------ Bauteile */
const GATTER = {
  und:  { name: "UND",           zeichen: "&",  neg: false, min: 2, max: 16 },
  oder: { name: "ODER",          zeichen: "≥1", neg: false, min: 2, max: 16 },
  nicht:{ name: "NICHT",         zeichen: "1",  neg: true,  min: 1, max: 1 },
  xor:  { name: "XOR (Antivalenz)", zeichen: "=1", neg: false, min: 2, max: 2 },
  nand: { name: "NAND",          zeichen: "&",  neg: true,  min: 2, max: 16 },
  nor:  { name: "NOR",           zeichen: "≥1", neg: true,  min: 2, max: 16 },
  xnor: { name: "XNOR (Äquivalenz)", zeichen: "=1", neg: true, min: 2, max: 2 }   // negiertes XOR (gleichwertig: „=“ ohne Kreis)
};
const TYPNAME = { eingang: "Eingang (Schalter)", ausgang: "Ausgang (Lampe)", konstante: "Konstante", zahl: "Zahlanzeige", baustein: "Baustein" };
const hat = (bib, name) => !!bib && typeof name === "string" && Object.prototype.hasOwnProperty.call(bib, name);
const leer = () => ({ format: FORMAT, version: 1, titel: "", notation: "mathe", stil: "ansi", elemente: [], leitungen: [], bausteine: {} });
let STIL = "ansi";                         // "ansi" oder "din" – wird vor jedem Zeichnen gesetzt
const STILE = { ansi: "ANSI/IEEE Std 91 (amerikanisch)", din: "DIN EN 60617 (europäisch)" };

const anzahlEin = (el, bib) =>
  Object.hasOwn(GATTER, el.typ) ? (el.n || GATTER[el.typ].min) :
  el.typ === "ausgang" ? 1 : el.typ === "zahl" ? (el.bits || 4) :
  el.typ === "baustein" ? (Baustein.pins(bib, el.name).ein.length) : 0;
const anzahlAus = (el, bib) =>
  Object.hasOwn(GATTER, el.typ) || el.typ === "eingang" || el.typ === "konstante" ? 1 :
  el.typ === "baustein" ? Baustein.pins(bib, el.name).aus.length : 0;

/* ------------------------------------------------------------------ Bausteine */
const Baustein = {
  sortiert: (sch, typ) => sch.elemente.filter(e => e.typ === typ).sort((a, b) => a.y - b.y || a.x - b.x),
  pins(bib, name) {
    if (!hat(bib, name)) return { ein: [], aus: [] };
    const d = bib[name];
    return { ein: this.sortiert(d, "eingang").map(e => e.name), aus: this.sortiert(d, "ausgang").map(e => e.name) };
  }
};

/* ------------------------------------------------------------------ Simulation */
const Sim = {
  // Höchstzahl an Gatter-Auswertungen je Berechnung: Bausteine in Bausteinen vervielfachen den Aufwand –
  // so bleibt der Tab auch bei sehr großen (oder absichtlich aufgeblähten) Schaltungen bedienbar
  BUDGET: 1000000,
  // liefert Map "ID:k" → 0/1 für alle Ausgangspins und Map "ID" → Eingangswerte (für Anzeigen)
  rechne(sch, bib, vorgabe, tiefe = 0, start = null, konto = { rest: Sim.BUDGET }) {
    const werte = new Map(start || []), quelle = new Map();
    let innenInstabil = false;
    sch.leitungen.forEach(l => quelle.set(l.nach.el + ":" + l.nach.pin, l.von.el + ":" + l.von.pin));
    const ein = (el, i) => { const q = quelle.get(el.id + ":" + i); return q ? (werte.get(q) || 0) : 0; };
    const eingaenge = Baustein.sortiert(sch, "eingang");
    let stabil = false;
    for (let runde = 0; runde < sch.elemente.length + 3 && !stabil && konto.rest > 0; runde++) {
      stabil = true;
      for (const el of sch.elemente) {
        if (--konto.rest < 0) { stabil = false; break; }   // Rechenbudget erschöpft: Ergebnis gilt als „instabil“
        let aus = [];
        const n = anzahlEin(el, bib), e = Array.from({ length: n }, (_, i) => ein(el, i));
        switch (el.typ) {
          case "eingang": { const i = eingaenge.indexOf(el); aus = [vorgabe && i >= 0 && i < vorgabe.length ? vorgabe[i] : (el.wert ? 1 : 0)]; break; }
          case "konstante": aus = [el.wert ? 1 : 0]; break;
          case "und": aus = [e.every(v => v) ? 1 : 0]; break;
          case "oder": aus = [e.some(v => v) ? 1 : 0]; break;
          case "nicht": aus = [e[0] ? 0 : 1]; break;
          case "xor": aus = [e[0] !== e[1] ? 1 : 0]; break;
          case "nand": aus = [e.every(v => v) ? 0 : 1]; break;
          case "nor": aus = [e.some(v => v) ? 0 : 1]; break;
          case "xnor": aus = [e[0] === e[1] ? 1 : 0]; break;
          case "baustein": {
            if (hat(bib, el.name) && tiefe < 8) {
              const r2 = Sim.rechne(bib[el.name], bib, e, tiefe + 1, null, konto);
              aus = r2.ausgaenge;
              if (!r2.stabil) innenInstabil = true;
            }
            break;
          }
        }
        aus.forEach((v, k) => { const s = el.id + ":" + k; if (werte.get(s) !== v) { if (werte.has(s) || v) stabil = false; werte.set(s, v); } });
      }
    }
    const ausgaenge = Baustein.sortiert(sch, "ausgang").map(a => ein(a, 0));
    const anzeigen = new Map(sch.elemente
      .filter(e => e.typ === "ausgang" || e.typ === "zahl")
      .map(e => [e.id, Array.from({ length: anzahlEin(e, bib) }, (_, i) => ein(e, i))]));
    return { werte, ausgaenge, anzeigen, stabil: stabil && !innenInstabil };
  },
  tabelle(sch, bib) {
    const ein = Baustein.sortiert(sch, "eingang"), aus = Baustein.sortiert(sch, "ausgang");   // von oben nach unten
    if (ein.length > MAX_TABELLE) return { ein, aus, zeilen: null };
    const zeilen = [], konto = { rest: 4 * Sim.BUDGET };   // ein gemeinsames Budget für die ganze Tabelle
    for (let z = 0; z < (1 << ein.length); z++) {
      const belegung = ein.map((_, i) => (z >> (ein.length - 1 - i)) & 1);
      const r = this.rechne(sch, bib, belegung, 0, null, konto);
      // Speicherschaltungen: von „alles 1“ aus noch einmal rechnen – andere stabile Werte heißen „behält den alten Wert“
      const r1 = this.rechne(sch, bib, belegung, 0, new Map([...r.werte.keys()].map(k => [k, 1])), konto);
      const zellen = r.ausgaenge.map((v, k) => !r.stabil ? "?" : r1.stabil && r1.ausgaenge[k] !== v ? "alt" : String(v));
      zeilen.push({ belegung, aus: r.ausgaenge, zellen, stabil: r.stabil });
    }
    return { ein, aus, zeilen };
  }
};

/* ------------------------------------------------------------------ Schaltterme */
const NOTATION = {
  mathe:  { und: " ∧ ", oder: " ∨ ", xor: " ⊕ ", nicht: x => "¬" + x, gleich: " ↔ " },
  woerter:{ und: " UND ", oder: " ODER ", xor: " XOR ", nicht: x => "NICHT " + x, gleich: " XNOR " },
  python: { und: " and ", oder: " or ", xor: " != ", nicht: x => "not " + x, gleich: " == " }
};
const Term = {
  // Schaltterm je Ausgang: von jedem Ausgang rückwärts den Leitungen folgen; notation wählt die Schreibweise
  von(sch, bib, notation) {
    const N = Object.hasOwn(NOTATION, notation) ? NOTATION[notation] : NOTATION.mathe;
    const quelle = new Map();
    sch.leitungen.forEach(l => quelle.set(l.nach.el + ":" + l.nach.pin, l.von));
    const el = id => sch.elemente.find(e => e.id === id);
    const klammer = (t, atom) => atom ? t : "(" + t + ")";
    let schritte = 0;                              // gemeinsam genutzte Teilschaltungen lassen Terme sehr schnell wachsen
    const ausdruck = (von, besucht) => {           // liefert [text, atomar]
      if (++schritte > 20000) return ["…", true];
      if (!von) return [notation === "python" ? "False" : "0", true];
      const e = el(von.el); if (!e) return ["?", true];
      if (besucht.has(e.id)) return ["…", true];
      const b = new Set(besucht); b.add(e.id);
      const n = anzahlEin(e, bib), arg = i => ausdruck(quelle.get(e.id + ":" + i), b);
      const verbinde = (op, vergleich = false) => Array.from({ length: n }, (_, i) => {
        // Python: not bindet schwächer als != und ==
        const [x, a] = arg(i);
        return klammer(x, a && !(vergleich && notation === "python" && x.startsWith("not ")));
      }).join(op);
      switch (e.typ) {
        case "eingang": return [e.name, true];
        case "konstante": return [notation === "python" ? (e.wert ? "True" : "False") : (e.wert ? "1" : "0"), true];
        case "und": return [verbinde(N.und), false];
        case "oder": return [verbinde(N.oder), false];
        case "xor": return [verbinde(N.xor, true), false];
        case "xnor": return [verbinde(N.gleich, true), false];
        case "nicht": { const [x, a] = arg(0); return [N.nicht(klammer(x, a)), true]; }
        case "nand": return [N.nicht("(" + verbinde(N.und) + ")"), true];
        case "nor": return [N.nicht("(" + verbinde(N.oder) + ")"), true];
        case "baustein": {
          const p = Baustein.pins(bib, e.name);
          return [`${e.name}.${p.aus[von.pin] || "?"}(${Array.from({ length: n }, (_, i) => arg(i)[0]).join(", ")})`, true];
        }
      }
      return ["?", true];
    };
    return Baustein.sortiert(sch, "ausgang")
      .map(a => `${a.name} = ${ausdruck(quelle.get(a.id + ":0"), new Set())[0]}`);
  }
};

/* ------------------------------------------------------------------ Geometrie und Zeichnen */
const Geo = {
  groesse(el, bib) {
    const n = anzahlEin(el, bib), a = anzahlAus(el, bib);
    if (Object.hasOwn(GATTER, el.typ)) return { w: STIL === "ansi" ? 50 : 40, h: Math.max(30, 20 * n + 10) };
    if (el.typ === "eingang" || el.typ === "konstante") return { w: 44, h: 30 };
    if (el.typ === "ausgang") return { w: 30, h: 30 };
    if (el.typ === "zahl") return { w: 56, h: Math.max(60, 20 * n + 10) };
    if (el.typ === "baustein") {
      const p = Baustein.pins(bib, el.name);
      const breit = Math.max(80, Kern.textBreite(el.name, "bold 14px Arial") + 24,
        ...p.ein.map((e, i) => Kern.textBreite(e + "    " + (p.aus[i] || ""), "12px Arial") + 30));
      return { w: Math.ceil(breit / 10) * 10, h: Math.max(n, a) * 20 + 30 };
    }
    return { w: 40, h: 30 };
  },
  einPin(el, i, bib) { const g = this.groesse(el, bib), n = anzahlEin(el, bib);
    if (el.typ === "ausgang") return [el.x - 12, el.y + g.h / 2];
    if (el.typ === "baustein") return [el.x - 12, el.y + 30 + i * 20];
    return [el.x - 12, el.y + (n === 1 ? g.h / 2 : 15 + i * 20)]; },
  ausPin(el, k, bib) { const g = this.groesse(el, bib);
    if (el.typ === "baustein") return [el.x + g.w + 12, el.y + 30 + k * 20];
    return [el.x + g.w + 12, el.y + g.h / 2]; },
  // Senkrechte einer Leitung: nahe am Ausgang, je Signalquelle eine eigene Spur (gleiches Signal = gleiche Spur)
  spur(x1, x2, spur) { return Math.max(x1 + 6, Math.min(x2 - 8, x1 + 18 + spur * 7)); },
  weg(a, b, spur = 0) {                                  // rechtwinklige Leitung
    const [x1, y1] = a, [x2, y2] = b;
    if (x2 >= x1 + 16) { const xm = this.spur(x1, x2, spur); return `M${f(x1)} ${f(y1)}H${f(xm)}V${f(y2)}H${f(x2)}`; }
    const ym = Math.abs(y1 - y2) > 40 ? (y1 + y2) / 2 : Math.max(y1, y2) + 40;
    return `M${f(x1)} ${f(y1)}H${f(x1 + 12)}V${f(ym)}H${f(x2 - 12)}V${f(y2)}H${f(x2)}`;
  }
};

// Gatterkörper. Liefert SVG, das rechte Ende (für den Ausgang) und die Stelle, an der ein Eingang beginnt.
function gatterKoerper(typ, x, y, w, h, kl = "s-koerper", fein = false) {
  const G = GATTER[typ], neg = G.neg, sw = fein ? 1.2 : 1.6;
  const re = x + w - (neg && STIL !== "din" ? 8 : 0);          // DIN: Kreis außen am Rechteck
  let svg = "", rueck = () => x;
  if (STIL === "din") {
    svg = `<rect x="${f(x)}" y="${f(y)}" width="${f(re - x)}" height="${f(h)}" fill="#fff" stroke="#000" stroke-width="${sw}" class="${kl}"/>` +
      `<text x="${f((x + re) / 2)}" y="${f(fein ? y + h / 2 : y + 13)}" ${SVGSCHRIFT} font-size="${fein ? 10 : 15}" font-weight="bold" text-anchor="middle" dominant-baseline="central" fill="#000" class="s-text">${esc(G.zeichen)}</text>`;
  } else {
    const form = { und: "und", nand: "und", oder: "oder", nor: "oder", xor: "xor", xnor: "xor", nicht: "nicht" }[typ];
    const H = 70;                                             // bei vielen Eingängen: Körper begrenzen, Eingangsseite verlängern (IEEE 91)
    if (form !== "nicht" && h > H) {
      const y0 = y, h0 = h; y = y0 + (h0 - H) / 2; h = H;
      svg += `<path d="M${f(x)} ${f(y0)}V${f(y)}M${f(x)} ${f(y + h)}V${f(y0 + h0)}" fill="none" stroke="#000" stroke-width="${sw}" class="s-stummel"/>`;
    }
    if (form === "und") {
      const breite = re - x, rx = Math.min(breite * 0.6, h / 2);
      svg += `<path d="M${f(x)} ${f(y)}H${f(re - rx)}A${f(rx)} ${f(h / 2)} 0 0 1 ${f(re - rx)} ${f(y + h)}H${f(x)}Z" fill="#fff" stroke="#000" stroke-width="${sw}" class="${kl}"/>`;
    } else if (form === "nicht") {
      svg += `<path d="M${f(x)} ${f(y)}L${f(re)} ${f(y + h / 2)}L${f(x)} ${f(y + h)}Z" fill="#fff" stroke="#000" stroke-width="${sw}" class="${kl}"/>`;
    } else {
      const xb = form === "xor" ? x + (fein ? 4 : 7) : x, breite = re - xb;
      svg += `<path d="M${f(xb)} ${f(y)}Q${f(xb + 0.6 * breite)} ${f(y)} ${f(re)} ${f(y + h / 2)}Q${f(xb + 0.6 * breite)} ${f(y + h)} ${f(xb)} ${f(y + h)}Q${f(xb + 0.3 * breite)} ${f(y + h / 2)} ${f(xb)} ${f(y)}Z" fill="#fff" stroke="#000" stroke-width="${sw}" class="${kl}"/>`;
      if (form === "xor") svg += `<path d="M${f(x)} ${f(y)}Q${f(x + 0.3 * breite)} ${f(y + h / 2)} ${f(x)} ${f(y + h)}" fill="none" stroke="#000" stroke-width="${sw}" class="s-stummel"/>`;
      rueck = py => { if (py < y || py > y + h) return x; const t = (py - y) / h; return x + 0.6 * breite * t * (1 - t); };
    }
  }
  if (neg) svg += `<circle cx="${f(re + 4)}" cy="${f(y + h / 2)}" r="${fein ? 3 : 4}" fill="#fff" stroke="#000" stroke-width="${sw}" class="s-koerper"/>`;
  return { svg, ende: neg ? re + 8 : re, rueck };
}

function knopfSymbol(typ) {                     // kleines Symbol für die Werkzeugleiste
  const k = gatterKoerper(typ, 3, 2, typ === "nicht" ? 20 : 22, 16, "s-koerper", true);
  return `<svg class="knopf-sym" viewBox="0 0 30 20" aria-hidden="true">${k.svg}<line x1="${f(k.ende)}" y1="10" x2="29" y2="10" stroke="#000" stroke-width="1.2" class="s-stummel"/></svg>`;
}

// Jede Signalquelle bekommt je Ausgangsspalte eine eigene senkrechte Spur; Spuren überlappen sich nicht
function spuren(m, bib) {
  const el = new Map(m.elemente.map(e => [e.id, e])), spalten = new Map(), spur = new Map();
  m.leitungen.forEach(l => {
    const a = el.get(l.von.el), b = el.get(l.nach.el); if (!a || !b) return;
    const q = l.von.el + ":" + l.von.pin, p1 = Geo.ausPin(a, l.von.pin, bib), p2 = Geo.einPin(b, l.nach.pin, bib), k = Math.round(p1[0]);
    if (!spalten.has(k)) spalten.set(k, new Map());
    const s = spalten.get(k), iv = s.get(q) || { lo: p1[1], hi: p1[1] };
    iv.lo = Math.min(iv.lo, p2[1]); iv.hi = Math.max(iv.hi, p2[1]); s.set(q, iv);
  });
  spalten.forEach(s => {
    const belegt = [];
    [...s].sort((a, b) => a[1].lo - b[1].lo).forEach(([q, iv]) => {
      let n = 0;
      while ((belegt[n] || []).some(o => o.lo < iv.hi + 4 && iv.lo < o.hi + 4)) n++;
      (belegt[n] = belegt[n] || []).push(iv); spur.set(q, n);
    });
  });
  return spur;
}

// Leitungen – jede Signalquelle bekommt eine eigene Spur, Abzweigungen erhalten einen Punkt
function zeichneLeitungen(m, z, bib, an) {
  const teile = [];
  const el = id => m.elemente.find(e => e.id === id);
  const sp = spuren(m, bib), spurVon = q => sp.get(q) || 0;
  const knoten = new Map();
  m.leitungen.forEach(l => {
    const a = el(l.von.el), b = el(l.nach.el); if (!a || !b) return;
    const q = l.von.el + ":" + l.von.pin, p1 = Geo.ausPin(a, l.von.pin, bib), p2 = Geo.einPin(b, l.nach.pin, bib);
    if (p2[0] >= p1[0] + 16) {
      const xm = Geo.spur(p1[0], p2[0], spurVon(q)), k = q + "@" + xm.toFixed(0);
      if (!knoten.has(k)) knoten.set(k, { x: xm, y1: p1[1], ys: [] });
      knoten.get(k).ys.push(p2[1]);
    }
  });
  const punkte = [];
  knoten.forEach(kn => {
    if (kn.ys.length < 2) return;
    const alle = [kn.y1, ...kn.ys], min = Math.min(...alle), max = Math.max(...alle);
    new Set(alle.map(y => Math.round(y))).forEach(y => {
      const mehrfach = kn.ys.filter(v => Math.round(v) === y).length > 1;
      if ((y > min && y < max) || mehrfach) punkte.push(`<circle cx="${f(kn.x)}" cy="${f(y)}" r="3.2" fill="#000" class="s-punkt"/>`);
    });
  });
  m.leitungen.forEach(l => {
    const a = el(l.von.el), b = el(l.nach.el); if (!a || !b) return;
    const d = Geo.weg(Geo.ausPin(a, l.von.pin, bib), Geo.einPin(b, l.nach.pin, bib), spurVon(l.von.el + ":" + l.von.pin));
    const kl = "s-leitung" + an(l.von.el + ":" + l.von.pin) + (z.auswahl === "l:" + l.id ? " markiert" : "");
    teile.push(`<g data-ziel="l:${l.id}"><path d="${d}" fill="none" stroke="transparent" stroke-width="12"/><path d="${d}" fill="none" stroke="#000" stroke-width="1.6" stroke-linejoin="round" class="${kl}"/></g>`);
  });
  teile.push(...punkte);
  return teile;
}

// Ganze Schaltung als SVG-Text: Leitungen (bei laufender Simulation „an“ farbig), Bauteile, Anschlüsse, Griff, Titel
function zeichne(m, z = {}) {
  const bib = m.bausteine || {}, sim = z.sim, an = s => sim && sim.werte.get(s) ? " an" : "";
  const teile = zeichneLeitungen(m, z, bib, an), pins = [];
  // Bauteile
  m.elemente.forEach(e => {
    const g = Geo.groesse(e, bib), x = e.x, y = e.y, mark = z.auswahl === "b:" + e.id ? " markiert" : "";
    let s = `<g data-ziel="b:${e.id}" data-ziehbar>`;
    const rahmen = (kl = "s-koerper") => `<rect x="${x}" y="${y}" width="${g.w}" height="${g.h}" fill="#fff" stroke="#000" stroke-width="1.6" class="${kl}${mark}"/>`;
    const text = (tx, ty, t, gr = 15, anker = "middle", extra = "") => `<text x="${f(tx)}" y="${f(ty)}" ${SVGSCHRIFT} font-size="${gr}" text-anchor="${anker}" dominant-baseline="central" fill="#000" class="s-text"${extra}>${esc(t)}</text>`;
    const n = anzahlEin(e, bib);
    const koerper = Object.hasOwn(GATTER, e.typ) ? gatterKoerper(e.typ, x, y, g.w, g.h, "s-koerper" + mark) : null;
    for (let i = 0; i < n; i++) { const [px, py] = Geo.einPin(e, i, bib); s += `<line x1="${f(px)}" y1="${f(py)}" x2="${f(koerper ? koerper.rueck(py) : x)}" y2="${f(py)}" stroke="#000" stroke-width="1.6" class="s-stummel"/>`; }
    if (koerper) {
      const [ox, oy] = Geo.ausPin(e, 0, bib);
      s += `<rect x="${x}" y="${y}" width="${g.w}" height="${g.h}" fill="transparent" stroke="none"/>` + koerper.svg +
        `<line x1="${f(koerper.ende)}" y1="${f(oy)}" x2="${f(ox)}" y2="${f(oy)}" stroke="#000" stroke-width="1.6" class="s-stummel"/>`;
    } else if (e.typ === "eingang" || e.typ === "konstante") {
      const v = sim ? sim.werte.get(e.id + ":0") : e.wert, [ox, oy] = Geo.ausPin(e, 0, bib);
      s += `<rect x="${x}" y="${y}" width="${g.w}" height="${g.h}" rx="${e.typ === "eingang" ? 6 : 0}" fill="#fff" stroke="#000" stroke-width="1.6" class="s-schalter${v ? " an" : ""}${mark}"/>` +
        text(x + g.w / 2, y + g.h / 2, v ? "1" : "0", 17, "middle", ' font-weight="bold"') +
        `<line x1="${x + g.w}" y1="${f(oy)}" x2="${f(ox)}" y2="${f(oy)}" stroke="#000" stroke-width="1.6" class="s-stummel"/>`;
      if (e.typ === "eingang") s += text(x - 8, y + g.h / 2, e.name, 15, "end", ' font-weight="bold"');
    } else if (e.typ === "ausgang") {
      const v = sim && sim.anzeigen.get(e.id) ? sim.anzeigen.get(e.id)[0] : 0, cx = x + g.w / 2, cy = y + g.h / 2, r = 14, d = r * 0.707;
      s += `<rect x="${x}" y="${y}" width="${g.w}" height="${g.h}" fill="transparent" stroke="none"/>` +
        `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff" stroke="#000" stroke-width="1.6" class="s-lampe${v ? " an" : ""}${mark}"/>` +
        `<path d="M${f(cx - d)} ${f(cy - d)}L${f(cx + d)} ${f(cy + d)}M${f(cx + d)} ${f(cy - d)}L${f(cx - d)} ${f(cy + d)}" stroke="#000" stroke-width="1.4" class="s-stummel s-kreuz"/>` +
        text(x + g.w + 8, cy, e.name, 15, "start", ' font-weight="bold"');
    } else if (e.typ === "zahl") {
      const bits = sim && sim.anzeigen.get(e.id) ? sim.anzeigen.get(e.id) : [];
      const zahl = bits.reduce((s2, b, i) => s2 + (b ? 1 << i : 0), 0);
      s += rahmen() + text(x + g.w / 2 + 6, y + g.h / 2, String(zahl), 22, "middle", ' font-weight="bold"');
      for (let i = 0; i < n; i++) s += text(x + 4, Geo.einPin(e, i, bib)[1], String(1 << i), 9, "start", ' class="s-text s-klein"');
      if (e.name) s += text(x + g.w / 2, y - 9, e.name, 12, "middle");
    } else if (e.typ === "baustein") {
      const p = Baustein.pins(bib, e.name);
      s += rahmen() + text(x + g.w / 2, y + 13, e.name, 14, "middle", ' font-weight="bold"') +
        `<line x1="${x}" y1="${y + 22}" x2="${x + g.w}" y2="${y + 22}" stroke="#000" stroke-width="1" class="s-stummel"/>`;
      p.ein.forEach((t, i) => { s += text(x + 5, y + 30 + i * 20, t, 12, "start"); });
      p.aus.forEach((t, k) => {
        const [ox, oy] = Geo.ausPin(e, k, bib);
        s += text(x + g.w - 5, oy, t, 12, "end")
          + `<line x1="${x + g.w}" y1="${f(oy)}" x2="${f(ox)}" y2="${f(oy)}" stroke="#000" stroke-width="1.6" class="s-stummel"/>`;
      });
      if (!hat(bib, e.name)) s += text(x + g.w / 2, y + g.h + 12, "Baustein fehlt", 11, "middle");
    }
    teile.push(s + "</g>");
    // Anschlüsse zum Verbinden (werden beim Export weggelassen)
    for (let i = 0; i < n; i++) {
      const [px, py] = Geo.einPin(e, i, bib);
      pins.push(`<g data-griff="i:${e.id}:${i}" class="pin">`
        + `<circle cx="${f(px)}" cy="${f(py)}" r="10" fill="transparent"/><circle cx="${f(px)}" cy="${f(py)}" r="3" class="pin-punkt"/></g>`);
    }
    for (let k = 0; k < anzahlAus(e, bib); k++) {
      const [px, py] = Geo.ausPin(e, k, bib);
      const griff = `o:${e.id}:${k}`;
      pins.push(`<g data-griff="${griff}" class="pin aus${z.verbindeVon === griff ? " verbinde" : ""}">`
        + `<circle cx="${f(px)}" cy="${f(py)}" r="10" fill="transparent"/><circle cx="${f(px)}" cy="${f(py)}" r="3.5" class="pin-punkt"/></g>`);
    }
  });
  if (m.titel.trim() && m.elemente.length)
    teile.push(`<text x="${Math.min(...m.elemente.map(e => e.x)) - 30}" y="${Math.min(...m.elemente.map(e => e.y)) - 30}" ${SVGSCHRIFT} font-size="16" font-weight="bold" fill="#000" class="s-text">${esc(m.titel)}</text>`);
  return teile.join("") + (z.ohnePins ? "" : pins.join(""));
}

/* ------------------------------------------------------------------ Schaltung aus Wahrheitstabelle (DNF) */
function ausTabelle(namenEin, namenAus, spalten) {   // spalten[k][zeile] = 0/1
  const m = leer(); let nr = 0;
  const neu = (typ, x, y, mehr = {}) => { const e = Object.assign({ id: "b" + (++nr), typ, x, y }, mehr); m.elemente.push(e); return e; };
  const verbinde = (a, k, b, i) => m.leitungen.push({ id: "l" + (m.leitungen.length + 1), von: { el: a.id, pin: k }, nach: { el: b.id, pin: i } });
  const n = namenEin.length;
  const ein = namenEin.map((name, i) => neu("eingang", 60, 60 + i * 70, { name, wert: 0 }));
  const nicht = ein.map((e, i) => neu("nicht", 150, 75 + i * 70));
  nicht.forEach((g, i) => verbinde(ein[i], 0, g, 0));
  let y = 40;
  spalten.forEach((spalte, k) => {
    const minterme = spalte.map((v, z) => v ? z : -1).filter(z => z >= 0);
    const yStart = y;
    let quellen = [];
    if (!minterme.length) quellen = [neu("konstante", 420, y, { wert: 0 })];
    else if (minterme.length === 1 << n) quellen = [neu("konstante", 420, y, { wert: 1 })];
    else minterme.forEach(zeile => {
      const g = n === 1 ? null : neu("und", 300, y, { n });
      const bits = namenEin.map((_, i) => (zeile >> (n - 1 - i)) & 1);
      if (g) { bits.forEach((b, i) => verbinde(b ? ein[i] : nicht[i], 0, g, i)); quellen.push(g); y += 20 * n + 30; }
      else quellen.push(bits[0] ? ein[0] : nicht[0]);
    });
    if (!minterme.length || minterme.length === 1 << n) y += 50;
    let ende = quellen[0];
    if (quellen.length > 1) {
      ende = neu("oder", 430, Math.round((yStart + y) / 2 / 10) * 10 - 10 * quellen.length, { n: quellen.length });
      quellen.forEach((q, i) => verbinde(q, 0, ende, i));
    }
    const mittig = ende.y + Math.max(0, (Geo.groesse(ende, {}).h - 30) / 2);
    const unterLetztemAusgang = m.elemente.filter(e => e.typ === "ausgang").reduce((mx, e) => Math.max(mx, e.y + 60), -1e9);
    const a = neu("ausgang", 540, Math.max(mittig, unterLetztemAusgang), { name: namenAus[k] });
    verbinde(ende, 0, a, 0);
    y += 30;
  });
  // nicht benötigte NICHT-Gatter wieder entfernen
  const benutzt = new Set(m.leitungen.map(l => l.von.el));
  const weg = new Set(nicht.filter(g => !benutzt.has(g.id)).map(g => g.id));
  m.elemente = m.elemente.filter(e => !weg.has(e.id));
  m.leitungen = m.leitungen.filter(l => !weg.has(l.nach.el));
  return m;
}

/* ------------------------------------------------------------------ Beispiele */
function beispiel(name) {
  const m = leer(); let nr = 0;
  const E = (typ, x, y, mehr = {}) => { const e = Object.assign({ id: "b" + (++nr), typ, x, y }, mehr); m.elemente.push(e); return e; };
  const L = (a, k, b, i) => m.leitungen.push({ id: "l" + (m.leitungen.length + 1), von: { el: a.id, pin: k }, nach: { el: b.id, pin: i } });
  const halbaddierer = () => {
    const h = leer(); let n2 = 0;
    const e2 = (typ, x, y, mehr = {}) => { const e = Object.assign({ id: "h" + (++n2), typ, x, y }, mehr); h.elemente.push(e); return e; };
    const a = e2("eingang", 60, 60, { name: "A", wert: 0 }), b = e2("eingang", 60, 140, { name: "B", wert: 0 });
    const x = e2("xor", 170, 50), u = e2("und", 170, 130), s = e2("ausgang", 290, 60, { name: "S" }), c = e2("ausgang", 290, 140, { name: "C" });
    [[a, 0, x, 0], [b, 0, x, 1], [a, 0, u, 0], [b, 0, u, 1], [x, 0, s, 0], [u, 0, c, 0]].forEach(([p, k, q, i]) =>
      h.leitungen.push({ id: "l" + (h.leitungen.length + 1), von: { el: p.id, pin: k }, nach: { el: q.id, pin: i } }));
    h.titel = "Halbaddierer"; return h;
  };
  const volladdierer = () => {
    const v = leer(); let n3 = 0;
    const e3 = (typ, x, y, mehr = {}) => { const e = Object.assign({ id: "v" + (++n3), typ, x, y }, mehr); v.elemente.push(e); return e; };
    const a = e3("eingang", 60, 60, { name: "A", wert: 0 });
    const b = e3("eingang", 60, 110, { name: "B", wert: 0 });
    const ci = e3("eingang", 60, 200, { name: "Cin", wert: 0 });
    const h1 = e3("baustein", 160, 50, { name: "HA" }), h2 = e3("baustein", 320, 100, { name: "HA" });
    const o = e3("oder", 480, 160), s = e3("ausgang", 600, 120, { name: "S" }), co = e3("ausgang", 600, 175, { name: "Cout" });
    [[a, 0, h1, 0], [b, 0, h1, 1], [h1, 0, h2, 0], [ci, 0, h2, 1], [h2, 0, s, 0], [h1, 1, o, 0], [h2, 1, o, 1], [o, 0, co, 0]]
      .forEach(([p, k, q, i]) => v.leitungen.push({ id: "l" + (v.leitungen.length + 1), von: { el: p.id, pin: k }, nach: { el: q.id, pin: i } }));
    v.titel = "Volladdierer"; return v;
  };
  switch (name) {
    case "alarm": {
      m.titel = "Alarmanlage: Alarm, wenn scharf und (Tür oder Fenster offen)";
      const t = E("eingang", 60, 60, { name: "Tür", wert: 0 });
      const fe = E("eingang", 60, 130, { name: "Fenster", wert: 0 });
      const sc = E("eingang", 60, 220, { name: "scharf", wert: 1 });
      const o = E("oder", 190, 80), u = E("und", 310, 140), a = E("ausgang", 430, 150, { name: "Alarm" });
      L(t, 0, o, 0); L(fe, 0, o, 1); L(o, 0, u, 0); L(sc, 0, u, 1); L(u, 0, a, 0); break;
    }
    case "treppe": {
      m.titel = "Treppenhausschaltung (Wechselschaltung)";
      const a = E("eingang", 60, 60, { name: "unten", wert: 0 }), b = E("eingang", 60, 130, { name: "oben", wert: 0 });
      const x = E("xor", 200, 80), l = E("ausgang", 320, 90, { name: "Licht" });
      L(a, 0, x, 0); L(b, 0, x, 1); L(x, 0, l, 0); break;
    }
    case "mehrheit": {
      m.titel = "Mehrheitsentscheid: mindestens 2 von 3 stimmen zu";
      const a = E("eingang", 60, 60, { name: "A", wert: 0 });
      const b = E("eingang", 60, 160, { name: "B", wert: 0 });
      const c = E("eingang", 60, 260, { name: "C", wert: 0 });
      const u1 = E("und", 200, 40), u2 = E("und", 200, 150), u3 = E("und", 200, 260);
      const o = E("oder", 340, 140, { n: 3 }), x = E("ausgang", 460, 160, { name: "X" });
      L(a, 0, u1, 0); L(b, 0, u1, 1); L(a, 0, u2, 0); L(c, 0, u2, 1); L(b, 0, u3, 0); L(c, 0, u3, 1);
      L(u1, 0, o, 0); L(u2, 0, o, 1); L(u3, 0, o, 2); L(o, 0, x, 0); break;
    }
    case "halbaddierer": { const h = halbaddierer(); h.bausteine = {}; return h; }
    case "volladdierer": { const v = volladdierer(); v.bausteine = { HA: halbaddierer() }; return v; }
    case "addierer4": {
      m.titel = "4-Bit-Addierer aus vier Volladdierern";
      m.bausteine = { HA: halbaddierer(), VA: volladdierer() };
      const A = [], B = [], V = [], S = [];
      const null0 = E("konstante", 140, 20, { wert: 0 });
      for (let i = 0; i < 4; i++) {
        A.push(E("eingang", 60, 60 + i * 150, { name: "A" + i, wert: i === 0 ? 1 : 0 }));
        B.push(E("eingang", 60, 110 + i * 150, { name: "B" + i, wert: i < 2 ? 1 : 0 }));
        V.push(E("baustein", 250, 40 + i * 150, { name: "VA" }));
        S.push(E("ausgang", 470, 55 + i * 150, { name: "S" + i }));
      }
      const C = E("ausgang", 470, 600, { name: "C4" });
      const zs = E("zahl", 780, 230, { bits: 5, name: "Summe" });
      for (let i = 0; i < 4; i++) {
        L(A[i], 0, V[i], 0);
        L(B[i], 0, V[i], 1);
        L(i ? V[i - 1] : null0, i ? 1 : 0, V[i], 2);
        L(V[i], 0, S[i], 0);
        L(V[i], 0, zs, i);
      }
      L(V[3], 1, C, 0); L(V[3], 1, zs, 4);
      break;
    }
  }
  return m;
}

/* ------------------------------------------------------------------ Anwendung */
const App = {
  m: leer(), auswahl: null,

  // Start: Gespeichertes laden, Zeichenfläche (Ziehen, Zoomen, Verbinden, Tastatur) einrichten, Link prüfen
  init() {
    Kern.design("btn-design");
    this.verlauf = new Kern.Verlauf(() => JSON.stringify(this.m), s => { this.m = JSON.parse(s); this.pruefeAuswahl(); this.aktualisiere(); });
    const g = Kern.speicher.lies(SPEICHER);
    if (g && (g.format === FORMAT || g.format === ALT_FORMAT)) this.m = this.vervollstaendige(g);
    this.flaeche = new Kern.Flaeche($("zeichnung"), {
      modus: () => "auswahl",
      onKlick: z => {
        const e = z && this.element(z.id);
        if (e && (e.typ === "eingang" || e.typ === "konstante")) { this.aendere(() => { e.wert = e.wert ? 0 : 1; this.auswahl = z.id; }); return; }
        this.waehle(z ? z.id : null);
      },
      onDoppel: (z, p) => {
        if (!z) return;
        const e = z && this.element(z.id);
        if (e && (e.typ === "eingang" || e.typ === "konstante")) { this.aendere(() => { e.wert = e.wert ? 0 : 1; this.auswahl = z.id; }); return; }
        this.waehle(z.id); const fe = $("eigenschaften").querySelector("input[type=text]"); if (fe) { fe.focus(); fe.select(); }
      },
      onZiehStart: () => this.verlauf.merke(),
      onZiehen: (z, dx, dy) => { const e = this.element(z.id); if (e) { e.x += dx; e.y += dy; this.zeichneNur(); } },
      onZiehEnde: () => {
        this.m.elemente.forEach(e => { e.x = Math.round(e.x / 10) * 10; e.y = Math.round(e.y / 10) * 10; });
        this.zeichneNur();
        this.speichere();
        this.knoepfe();
      },
      onVerbinde: (a, b) => this.verbinde(a, b),
      onVerbindeStart: () => this.zeichneNur(),
      onWaehle: z => this.waehle(z ? z.id : null),      // Tastatur: wählen, ohne Schalter umzulegen (das macht die Eingabetaste)
      neuMitTastatur: false,                              // neue Bausteine über die Knöpfe über der Fläche
      anschluesse: zid => {
        const e = this.element(zid); if (!e) return [];
        return [...Array.from({ length: anzahlEin(e, this.m.bausteine) }, (_, i) => `i:${e.id}:${i}`),
                ...Array.from({ length: anzahlAus(e, this.m.bausteine) }, (_, k) => `o:${e.id}:${k}`)];
      },
      beschreibe: zid => {
        const name = e => !e ? "?" : Object.hasOwn(GATTER, e.typ) ? `${GATTER[e.typ].name}-Gatter` : `${TYPNAME[e.typ] || e.typ}${e.name ? " " + e.name : ""}`;
        const pin = /^([io]):(.+):(\d+)$/.exec(zid || "");
        if (pin) { const e = this.m.elemente.find(x => x.id === pin[2]); return `${pin[1] === "i" ? "Eingang" : "Ausgang"} ${+pin[3] + 1} von ${name(e)}`; }
        const e = this.element(zid);
        if (e) return name(e) + (e.typ === "eingang" || e.typ === "konstante" ? `, Wert ${e.wert ? 1 : 0}` : "");
        const l = this.leitung(zid), el = id => this.m.elemente.find(x => x.id === id);
        return l ? `Leitung von ${name(el(l.von.el))} zu ${name(el(l.nach.el))}` : "";
      }
    });
    this.binde();
    this.aktualisiere();
    requestAnimationFrame(() => this.flaeche.einpassen());
    this.ladeAusLink();
    window.addEventListener("hashchange", () => this.ladeAusLink());   // Link in schon geöffnetem Tab
  },
  vervollstaendige(d, tiefe = 0) {               // Daten von außen streng prüfen (Dateien, Links, Speicher)
    const P = Kern.pruefe, m = leer(), TYPEN = [...Object.keys(GATTER), "eingang", "ausgang", "konstante", "zahl", "baustein"];
    d = d && typeof d === "object" ? d : {};
    m.titel = P.text(d.titel).slice(0, 160); m.notation = P.wahl(d.notation, Object.keys(NOTATION), "mathe"); m.stil = d.stil === "din" ? "din" : "ansi";
    const ids = new Set();
    m.elemente = P.liste(d.elemente).filter(e => TYPEN.includes(e.typ) && P.id(e.id) && !ids.has(e.id) && ids.add(e.id)).slice(0, 600).map(e => {
      const n = { id: e.id, typ: e.typ, x: Math.round(P.zahl(e.x)), y: Math.round(P.zahl(e.y)) };
      if (Object.hasOwn(GATTER, e.typ)) n.n = Math.round(P.zahl(e.n, GATTER[e.typ].min, GATTER[e.typ].min, GATTER[e.typ].max));
      if (e.typ === "zahl") n.bits = Math.round(P.zahl(e.bits, 4, 2, 8));
      if (e.typ === "eingang" || e.typ === "konstante") n.wert = e.wert ? 1 : 0;
      if (["eingang", "ausgang", "zahl", "baustein"].includes(e.typ)) n.name = P.text(e.name).slice(0, 40);
      return n;
    });
    const lids = new Set(), pin = v => Math.round(P.zahl(v, 0, 0, 63));
    m.leitungen = P.liste(d.leitungen)
      .filter(l => P.id(l.id) && !lids.has(l.id) && lids.add(l.id) && l.von && l.nach && ids.has(l.von.el) && ids.has(l.nach.el))
      .slice(0, 3000)
      .map(l => ({ id: l.id, von: { el: l.von.el, pin: pin(l.von.pin) }, nach: { el: l.nach.el, pin: pin(l.nach.pin) } }));
    m.bausteine = {};
    if (tiefe < 6 && d.bausteine && typeof d.bausteine === "object")
      Object.keys(d.bausteine).slice(0, 50).forEach(k => {
        if (!/^[\wÄÖÜäöüß-]{1,24}$/.test(k) || k === "__proto__" || k === "constructor" || k === "prototype") return;
        const b = this.vervollstaendige(d.bausteine[k], tiefe + 1);
        m.bausteine[k] = { titel: b.titel, elemente: b.elemente, leitungen: b.leitungen };
      });
    if (tiefe === 0) {
      // Bausteine, die sich (auch über andere) selbst enthalten, kann der Editor nicht anlegen; aus Dateien
      // oder Links werden sie nicht übernommen, weil die Simulation sonst endlos rechnen würde
      const gut = new Set(), schlecht = new Set(), pfad = new Set();
      const ok = n => {
        if (gut.has(n) || !hat(m.bausteine, n)) return true;
        if (schlecht.has(n) || pfad.has(n)) return false;
        pfad.add(n);
        const r = m.bausteine[n].elemente.every(e => e.typ !== "baustein" || ok(e.name));
        pfad.delete(n); (r ? gut : schlecht).add(n);
        return r;
      };
      Object.keys(m.bausteine).filter(n => !ok(n)).forEach(n => { delete m.bausteine[n]; });
    }
    return m;
  },
  element(zid) { return zid && zid.startsWith("b:") ? this.m.elemente.find(e => e.id === zid.slice(2)) : null; },
  leitung(zid) { return zid && zid.startsWith("l:") ? this.m.leitungen.find(l => l.id === zid.slice(2)) : null; },
  neueId(p, liste) { let n = 1; while (liste.some(x => x.id === p + n)) n++; return p + n; },
  pruefeAuswahl() { if (this.auswahl && !this.element(this.auswahl) && !this.leitung(this.auswahl)) this.auswahl = null; },
  aendere(f2) { this.verlauf.merke(); f2(); this.aktualisiere(); },
  speichere() { Kern.speicher.schreib(SPEICHER, this.m); },

  zeichneNur() {
    STIL = this.m.stil === "din" ? "din" : "ansi";
    this.sim = Sim.rechne(this.m, this.m.bausteine, undefined, 0, this.sim && this.sim.werte);   // Speicherschaltungen behalten ihren Zustand
    this.flaeche.inhalt(zeichne(this.m, { auswahl: this.auswahl, sim: this.sim, verbindeVon: this.flaeche.verbindeVon ? this.flaeche.verbindeVon.id : null }));
    const v = this.flaeche.verbindeVon;
    $("modus-hinweis").hidden = !v;
    $("modus-hinweis").textContent = v && v.id.startsWith("o:") ? "Jetzt einen Eingang (links an einem Bauteil) antippen" : "Jetzt einen Ausgang (rechts an einem Bauteil) antippen";
    $("instabil").hidden = this.sim.stabil;
  },
  aktualisiere() { this.zeichneNur(); this.zeigeEigenschaften(); this.zeigeTabelle(); this.knoepfe(); this.speichere(); },
  // Knöpfe an den Zustand anpassen: Schaltzeichen der Bauteil-Knöpfe, Rückgängig, Liste der eigenen Bausteine
  knoepfe() {
    STIL = this.m.stil === "din" ? "din" : "ansi";
    if (this.knopfStil !== STIL) {
      this.knopfStil = STIL;
      document.querySelectorAll("[data-neu]").forEach(b => {
        if (!Object.hasOwn(GATTER, b.dataset.neu)) return;
        const alt = b.querySelector(".sym,.knopf-sym");
        if (alt) alt.outerHTML = knopfSymbol(b.dataset.neu);
      });
      $("bauteile-titel").textContent = "Bauteile · Schaltzeichen " + (STIL === "din" ? "DIN EN 60617" : "ANSI/IEEE");
    }
    $("btn-loeschen").disabled = !this.auswahl;
    $("btn-rueck").disabled = !this.verlauf.zurueck.length;
    $("btn-vor").disabled = !this.verlauf.vor.length;
    const s = $("baustein-wahl"), namen = Object.keys(this.m.bausteine);
    s.innerHTML = '<option value="">Baustein einfügen …</option>' + namen.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join("");
    s.disabled = !namen.length;
  },
  waehle(zid) { this.auswahl = zid; this.zeichneNur(); this.zeigeEigenschaften(); this.knoepfe(); },

  /* ---------- Bearbeiten */
  naechsterName(typ) {
    const vorhanden = new Set(this.m.elemente.filter(e => e.typ === typ).map(e => e.name));
    const folge = typ === "eingang" ? "ABCDEFGHIJKLMN" : "XYZUVW";
    for (const c of folge) if (!vorhanden.has(c)) return c;
    let n = 1; while (vorhanden.has((typ === "eingang" ? "E" : "Q") + n)) n++; return (typ === "eingang" ? "E" : "Q") + n;
  },
  platz(typ) {
    const mi = this.flaeche.mitte();
    const raster = v => Math.round(v / 10) * 10;
    let x = typ === "eingang" ? raster(mi.x - 200) : typ === "ausgang" ? raster(mi.x + 180) : raster(mi.x);
    let y = raster(mi.y - 60);
    if (typ === "eingang" || typ === "ausgang") {
      const gleiche = this.m.elemente.filter(e => e.typ === typ);
      if (gleiche.length) { x = gleiche[0].x; y = Math.max(...gleiche.map(e => e.y)) + 70; }
    }
    while (this.m.elemente.some(e => Math.abs(e.x - x) < 50 && Math.abs(e.y - y) < 40)) { y += 60; }
    return [x, y];
  },
  neu(typ, mehr = {}) {
    const [x, y] = this.platz(typ);
    const e = Object.assign({ id: this.neueId("b", this.m.elemente), typ, x, y }, mehr);
    if (typ === "eingang") { e.name = this.naechsterName("eingang"); e.wert = 0; }
    if (typ === "ausgang") e.name = this.naechsterName("ausgang");
    if (typ === "konstante") e.wert = 1;
    if (typ === "zahl") { e.bits = 4; e.name = ""; }
    if (Object.hasOwn(GATTER, typ)) e.n = GATTER[typ].min;
    this.aendere(() => { this.m.elemente.push(e); this.auswahl = "b:" + e.id; });
  },
  verbinde(a, b) {
    const teil = s => { const [art, el, pin] = s.split(":"); return { art, el, pin: +pin }; };
    let p = teil(a), q = teil(b);
    if (p.art === "i" && q.art === "o") [p, q] = [q, p];
    if (p.art !== "o" || q.art !== "i") { Kern.meldung("Bitte einen Ausgang (rechts) mit einem Eingang (links) verbinden."); return; }
    if (p.el === q.el) { Kern.meldung("Ein Bauteil kann nicht mit sich selbst verbunden werden."); return; }
    this.aendere(() => {
      this.m.leitungen = this.m.leitungen.filter(l => !(l.nach.el === q.el && l.nach.pin === q.pin));   // ein Eingang hat genau eine Leitung
      this.m.leitungen.push({ id: this.neueId("l", this.m.leitungen), von: { el: p.el, pin: p.pin }, nach: { el: q.el, pin: q.pin } });
    });
  },
  loesche() {
    const e = this.element(this.auswahl), l = this.leitung(this.auswahl); if (!e && !l) return;
    this.aendere(() => {
      if (e) {
        this.m.elemente = this.m.elemente.filter(x => x !== e);
        this.m.leitungen = this.m.leitungen.filter(x => x.von.el !== e.id && x.nach.el !== e.id);
      }
      if (l) this.m.leitungen = this.m.leitungen.filter(x => x !== l);
      this.auswahl = null;
    });
  },
  passeEingaengeAn(e) {                              // Leitungen an nicht mehr vorhandenen Eingängen entfernen
    const n = anzahlEin(e, this.m.bausteine);
    this.m.leitungen = this.m.leitungen.filter(l => !(l.nach.el === e.id && l.nach.pin >= n));
  },

  /* ---------- Bausteine */
  alsBaustein() {
    const ein = this.m.elemente.filter(e => e.typ === "eingang").length, aus = this.m.elemente.filter(e => e.typ === "ausgang").length;
    if (!ein || !aus) { Kern.meldung("Ein Baustein braucht mindestens einen Eingang und einen Ausgang."); return; }
    const vorschlag = (this.m.titel || "").replace(/[^\wÄÖÜäöüß-]/g, "").slice(0, 12) || "B" + (Object.keys(this.m.bausteine).length + 1);
    const d = Kern.dialog("Als Baustein übernehmen",
      `<p>Die aktuelle Schaltung wird als Baustein gespeichert und kann dann – auch in neuen Schaltungen – als Kasten eingefügt werden. ` +
      `Seine Anschlüsse sind die Eingänge und Ausgänge der Schaltung (von oben nach unten).</p>` +
      `<div class="feld"><label for="bs-name">Name des Bausteins</label><input id="bs-name" type="text" value="${esc(vorschlag)}" autocomplete="off" spellcheck="false"></div>` +
      `<label class="haken"><input type="checkbox" id="bs-leeren" checked> danach mit leerer Schaltung weiterarbeiten</label>`,
      [{ text: "Abbrechen" }, { text: "Übernehmen", primaer: true, aktion: dlg => {
        const name = dlg.querySelector("#bs-name").value.trim().replace(/\s+/g, "");
        const leeren = dlg.querySelector("#bs-leeren").checked;
        if (!name) return;
        const verboten = ["__proto__", "constructor", "prototype"].includes(name);
        if (!/^[\wÄÖÜäöüß-]{1,24}$/.test(name) || verboten) {
          Kern.meldung("Bitte einen kurzen Namen aus Buchstaben, Ziffern, - oder _ wählen.");
          return;
        }
        if (this.enthaelt(this.m, name)) { Kern.meldung("Ein Baustein darf sich nicht selbst enthalten."); return; }
        const speichern = () => {
          this.aendere(() => {
            this.m.bausteine[name] = JSON.parse(JSON.stringify({ titel: name, elemente: this.m.elemente, leitungen: this.m.leitungen }));
            this.raeumeLeitungenAuf();
            if (leeren) { this.m.elemente = []; this.m.leitungen = []; this.m.titel = ""; this.auswahl = null; }
          });
          Kern.meldung(`Baustein „${name}“ gespeichert – oben unter „Baustein einfügen“.`);
        };
        if (hat(this.m.bausteine, name)) {
          const alt = Baustein.pins(this.m.bausteine, name);
          const neuP = {
            ein: Baustein.sortiert(this.m, "eingang").map(e => e.name),
            aus: Baustein.sortiert(this.m, "ausgang").map(e => e.name)
          };
          const gleich = JSON.stringify(alt) === JSON.stringify(neuP);
          Kern.dialog(`Baustein „${name}“ ersetzen?`, `<p>Einen Baustein „${esc(name)}“ gibt es schon. Alle Stellen, an denen er verwendet wird, arbeiten danach mit der neuen Schaltung.</p>` +
            (gleich ? "" : `<p class="dezent klein">Die Anschlüsse ändern sich: bisher ${esc(alt.ein.join(", "))} → ${esc(alt.aus.join(", "))}, neu ${esc(neuP.ein.join(", "))} → ${esc(neuP.aus.join(", "))}. Nicht mehr passende Leitungen werden entfernt.</p>`),
            [{ text: "Abbrechen" }, { text: "Ersetzen", primaer: true, aktion: speichern }]);
        } else speichern();
      } }]);
    setTimeout(() => { const i = d.querySelector("#bs-name"); if (i) { i.focus(); i.select(); } }, 50);
  },
  enthaelt(sch, name, tiefe = 0) {                // steckt der Baustein „name“ (auch indirekt) in dieser Schaltung?
    return tiefe < 10 && sch.elemente.some(e => e.typ === "baustein"
      && (e.name === name || (hat(this.m.bausteine, e.name) && this.enthaelt(this.m.bausteine[e.name], name, tiefe + 1))));
  },
  raeumeLeitungenAuf() {                           // Leitungen an nicht mehr vorhandenen Anschlüssen entfernen (auch in Bausteinen)
    const bib = this.m.bausteine;
    const pruefe = sch => {
      const el = new Map(sch.elemente.map(e => [e.id, e]));
      sch.leitungen = sch.leitungen.filter(l => { const a = el.get(l.von.el), b = el.get(l.nach.el);
        return a && b && l.von.pin < anzahlAus(a, bib) && l.nach.pin < anzahlEin(b, bib); });
    };
    pruefe(this.m); Object.values(bib).forEach(pruefe);
  },
  loescheBaustein(name) {
    const benutzt = this.m.elemente.some(e => e.typ === "baustein" && e.name === name) ||
      Object.entries(this.m.bausteine).some(([n, d]) => n !== name && d.elemente.some(e => e.typ === "baustein" && e.name === name));
    if (benutzt) { Kern.meldung(`„${name}“ wird noch verwendet und kann nicht gelöscht werden.`); return; }
    this.aendere(() => { delete this.m.bausteine[name]; });
  },
  bearbeiteBaustein(name) {
    if (!hat(this.m.bausteine, name)) return;
    const d = this.m.bausteine[name];
    const los = () => this.aendere(() => {
      const bib = this.m.bausteine;
      this.m = this.vervollstaendige({
        titel: name, notation: this.m.notation, stil: this.m.stil,
        elemente: JSON.parse(JSON.stringify(d.elemente)), leitungen: JSON.parse(JSON.stringify(d.leitungen)), bausteine: bib
      });
      this.auswahl = null;
    });
    Kern.dialog(`Baustein „${name}“ ansehen`, "<p>Die aktuelle Schaltung wird durch den Inhalt des Bausteins ersetzt (mit „Rückgängig“ zurück). " +
      "Änderungen übernehmen Sie anschließend wieder mit „Als Baustein übernehmen“ unter demselben Namen.</p>",
      [{ text: "Abbrechen" }, { text: "Öffnen", primaer: true, aktion: () => { los(); requestAnimationFrame(() => this.flaeche.einpassen()); } }]);
  },

  /* ---------- Eigenschaften */
  feld(text, wert, setzen, hinweis = "") {
    const h = document.createElement("div"); h.className = "feld";
    const id = "f" + Math.random().toString(36).slice(2, 8);
    h.innerHTML = `<label for="${id}">${esc(text)}</label><input id="${id}" type="text" spellcheck="false" autocomplete="off">${hinweis ? `<small class="dezent">${hinweis}</small>` : ""}`;
    const e = h.querySelector("input"); e.value = wert || "";
    let gemerkt = false;
    e.addEventListener("focus", () => { gemerkt = false; });
    e.addEventListener("input", () => {
      if (!gemerkt) { this.verlauf.merke(); gemerkt = true; }
      setzen(e.value);
      this.zeichneNur();
      this.zeigeTabelle();
      this.knoepfe();
      this.speichere();
    });
    e.addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); e.blur(); } });
    return h;
  },
  auswahlFeld(text, wert, optionen, setzen) {
    const h = document.createElement("div"); h.className = "feld";
    const id = "w" + Math.random().toString(36).slice(2, 8);
    h.innerHTML = `<label for="${id}">${esc(text)}</label><select id="${id}"></select>`;
    const s = h.querySelector("select");
    optionen.forEach(([w, t]) => s.add(new Option(t, w, false, String(w) === String(wert))));
    s.addEventListener("change", () => this.aendere(() => setzen(s.value)));
    return h;
  },
  knopf(text, aktion) { const b = document.createElement("button"); b.type = "button"; b.textContent = text; b.addEventListener("click", aktion); return b; },
  // Seitenleiste passend zur Auswahl: Bauteil (Name, Eingänge, Wert), Leitung oder die ganze Schaltung
  zeigeEigenschaften() {
    const p = $("eigenschaften"); p.innerHTML = "";
    const h = document.createElement("h2"); p.appendChild(h);
    const e = this.element(this.auswahl), l = this.leitung(this.auswahl);
    const zeile = (...k) => { const z = document.createElement("div"); z.className = "zeile"; k.forEach(x => z.appendChild(x)); p.appendChild(z); };
    const hinweis = t => { const x = document.createElement("p"); x.className = "dezent klein"; x.innerHTML = t; p.appendChild(x); };
    if (e) {
      h.textContent = Object.hasOwn(GATTER, e.typ) ? `${GATTER[e.typ].name}-Gatter` : TYPNAME[e.typ];
      if (e.typ === "eingang" || e.typ === "ausgang") p.appendChild(this.feld("Name", e.name, v => { e.name = v.trim(); }));
      if (e.typ === "eingang") hinweis("Antippen schaltet zwischen 0 und 1 um.");
      if (e.typ === "konstante") { hinweis("Liefert immer denselben Wert – antippen schaltet um."); }
      if (Object.hasOwn(GATTER, e.typ) && GATTER[e.typ].max > GATTER[e.typ].min) {
        const anzahlen = Array.from({ length: GATTER[e.typ].max - 1 }, (_, i) => [i + 2, String(i + 2)]);
        p.appendChild(this.auswahlFeld("Anzahl der Eingänge", e.n, anzahlen, v => { e.n = +v; this.passeEingaengeAn(e); }));
      }
      if (e.typ === "zahl") {
        p.appendChild(this.feld("Beschriftung", e.name, v => { e.name = v; }));
        const bitzahlen = [2, 3, 4, 5, 6, 7, 8].map(n => [n, String(n)]);
        p.appendChild(this.auswahlFeld("Anzahl der Bits", e.bits, bitzahlen, v => { e.bits = +v; this.passeEingaengeAn(e); }));
        hinweis("Zeigt die anliegenden Bits als Dezimalzahl. Oberster Anschluss = 1, darunter 2, 4, 8 …");
      }
      if (e.typ === "baustein") {
        const pins = Baustein.pins(this.m.bausteine, e.name);
        hinweis(`Eingänge: ${esc(pins.ein.join(", ")) || "–"}<br>Ausgänge: ${esc(pins.aus.join(", ")) || "–"}`);
        zeile(this.knopf("Inneres ansehen", () => this.bearbeiteBaustein(e.name)));
      }
      if (anzahlAus(e, this.m.bausteine)) hinweis("Verbinden: am Punkt rechts ziehen und auf einem Eingang loslassen – oder beide Punkte nacheinander antippen.");
      zeile(this.knopf("Löschen", () => this.loesche()));
    } else if (l) {
      h.textContent = "Leitung";
      hinweis("Leitungen zeigen den Wert farbig: 1 = hervorgehoben, 0 = dunkel.");
      zeile(this.knopf("Löschen", () => this.loesche()));
    } else {
      h.textContent = "Schaltung";
      p.appendChild(this.feld("Titel", this.m.titel, v => { this.m.titel = v; }));
      p.appendChild(this.auswahlFeld("Schaltzeichen", this.m.stil, Object.entries(STILE), v => { this.m.stil = v; }));
      const schreibweisen = [["mathe", "A ∧ B, A ∨ B, ¬A"], ["woerter", "A UND B, A ODER B, NICHT A"], ["python", "A and B, A or B, not A (Python)"]];
      p.appendChild(this.auswahlFeld("Schreibweise der Schaltterme", this.m.notation, schreibweisen, v => { this.m.notation = v; }));
      const bib = Object.keys(this.m.bausteine);
      const box = document.createElement("div");
      box.innerHTML = `<label class="feld-titel">Eigene Bausteine</label>` + (bib.length ? "" : '<p class="dezent klein">Noch keine. Bauen Sie z. B. einen Halbaddierer und übernehmen Sie ihn als Baustein.</p>');
      bib.forEach(n => {
        const z = document.createElement("div"); z.className = "baustein-zeile";
        z.innerHTML = `<span>${esc(n)}</span>`;
        z.appendChild(this.knopf("ansehen", () => this.bearbeiteBaustein(n)));
        z.appendChild(this.knopf("×", () => this.loescheBaustein(n)));
        box.appendChild(z);
      });
      p.appendChild(box);
      zeile(this.knopf("Als Baustein übernehmen …", () => this.alsBaustein()));
      hinweis("Bauteile oben einfügen und an den Punkten verbinden: rechts = Ausgang, links = Eingang. Schalter antippen: 0 ↔ 1.");
    }
  },

  /* ---------- Wahrheitstabelle und Terme */
  zeigeTabelle() {
    const t = Sim.tabelle(this.m, this.m.bausteine);
    const box = $("tabelle");
    if (!t.ein.length || !t.aus.length) box.innerHTML = '<p class="dezent">Für eine Wahrheitstabelle braucht die Schaltung mindestens einen Eingang und einen Ausgang.</p>';
    else if (!t.zeilen) box.innerHTML = `<p class="dezent">Die Schaltung hat ${t.ein.length} Eingänge – das wären ${1 << t.ein.length} Zeilen. Die Wahrheitstabelle wird bis ${MAX_TABELLE} Eingänge angezeigt.</p>`;
    else {
      const jetzt = t.ein.map(e => (this.sim.werte.get(e.id + ":0") || 0)).join("");
      box.innerHTML = `<table class="tabelle wahr"><tr>${t.ein.map(e => `<th>${esc(e.name)}</th>`).join("")}<th class="trenn"></th>${t.aus.map(a => `<th>${esc(a.name)}</th>`).join("")}</tr>` +
        t.zeilen.map((z, i) => `<tr data-zeile="${i}" class="${z.belegung.join("") === jetzt ? "aktuell" : ""}">${z.belegung.map(v => `<td>${v}</td>`).join("")}<td class="trenn"></td>${z.zellen.map(v => v === "?" ? '<td title="nicht stabil">?</td>' : v === "alt" ? '<td title="behält den bisherigen Wert (Speicher)">alt</td>' : `<td class="${v === "1" ? "eins" : ""}">${v}</td>`).join("")}</tr>`).join("") + "</table>" +
        (t.zeilen.some(z => z.zellen.includes("alt")) ? '<p class="hinweis">alt = Der Ausgang behält seinen bisherigen Wert – die Schaltung speichert (Rückkopplung).</p>' : "") +
        (t.zeilen.some(z => !z.stabil) ? '<p class="hinweis">? = Die Schaltung kommt bei dieser Belegung zu keinem stabilen Wert (Rückkopplung).</p>' : "") +
        '<p class="hinweis">Zeile antippen: Schalter werden entsprechend gestellt.</p>';
      box.querySelectorAll("tr[data-zeile]").forEach(tr => tr.addEventListener("click", () => {
        const z = t.zeilen[+tr.dataset.zeile];
        this.aendere(() => t.ein.forEach((e, i) => { e.wert = z.belegung[i]; }));
      }));
    }
    $("terme").textContent = Term.von(this.m, this.m.bausteine, this.m.notation).join("\n") || "Noch keine Ausgänge.";
  },
  async kopiereTabelle() {
    const t = Sim.tabelle(this.m, this.m.bausteine);
    if (!t.zeilen || !t.aus.length) { Kern.meldung("Keine Wahrheitstabelle vorhanden."); return; }
    const kopf = [...t.ein.map(e => e.name), ...t.aus.map(a => a.name)];
    const html = `<table border="1" cellpadding="4" style="border-collapse:collapse;text-align:center"><tr>${kopf.map(k => `<th>${esc(k)}</th>`).join("")}</tr>` +
      t.zeilen.map(z => `<tr>${[...z.belegung, ...z.zellen].map(v => `<td>${v}</td>`).join("")}</tr>`).join("") + "</table>";
    const text = [kopf.join("\t"), ...t.zeilen.map(z => [...z.belegung, ...z.zellen].join("\t"))].join("\n");
    Kern.meldung(await Kern.kopiereFormatiert(html, text) ? "Wahrheitstabelle kopiert – z. B. in Word einfügen." : "Kopieren war nicht möglich.");
  },

  /* ---------- Schaltung aus Wahrheitstabelle */
  baueTabellenEditor() {
    const n = +$("dnf-ein").value, k = +$("dnf-aus").value;
    const namenE = "ABCD".slice(0, n).split(""), namenA = ["X", "Y"].slice(0, k);
    const alt = this.dnfWerte || [];
    this.dnfWerte = namenA.map((_, a) => Array.from({ length: 1 << n }, (_, z) => (alt[a] && alt[a].length === 1 << n ? alt[a][z] : 0)));
    const kopfzeile = `<tr>${namenE.map(x => `<th>${x}</th>`).join("")}<th class="trenn"></th>${namenA.map(x => `<th>${x}</th>`).join("")}</tr>`;
    const bitKnopf = (a, z) => {
      const wert = this.dnfWerte[a][z];
      return `<td><button type="button" class="bit${wert ? " eins" : ""}" data-a="${a}" data-z="${z}">${wert}</button></td>`;
    };
    const tabellenzeile = z => "<tr>"
      + namenE.map((_, i) => `<td>${(z >> (n - 1 - i)) & 1}</td>`).join("")
      + '<td class="trenn"></td>'
      + namenA.map((_, a) => bitKnopf(a, z)).join("")
      + "</tr>";
    const zeilen = Array.from({ length: 1 << n }, (_, z) => tabellenzeile(z)).join("");
    $("dnf-tabelle").innerHTML = `<table class="tabelle wahr">${kopfzeile}${zeilen}</table>`;
    $("dnf-tabelle").querySelectorAll("button.bit").forEach(b => b.addEventListener("click", () => {
      const a = +b.dataset.a, z = +b.dataset.z;
      this.dnfWerte[a][z] ^= 1;
      b.textContent = this.dnfWerte[a][z];
      b.classList.toggle("eins", !!this.dnfWerte[a][z]);
    }));
    this.dnfNamen = [namenE, namenA];
  },
  erzeugeAusTabelle() {
    const [e, a] = this.dnfNamen;
    const neu = ausTabelle(e, a, this.dnfWerte);
    this.aendere(() => {
      neu.bausteine = this.m.bausteine;
      neu.notation = this.m.notation;
      neu.stil = this.m.stil;
      neu.titel = "Aus Wahrheitstabelle (disjunktive Normalform)";
      this.m = neu;
      this.auswahl = null;
    });
    requestAnimationFrame(() => this.flaeche.einpassen());
    Kern.meldung("Schaltung erzeugt – jede 1 in der Tabelle wird zu einem UND-Gatter, alle zusammen werden mit ODER verknüpft.");
  },

  /* ---------- Dateien */
  exportBild() { STIL = this.m.stil === "din" ? "din" : "ansi"; return Kern.bildAus(zeichne(this.m, { ohnePins: true })); },
  neu2() {
    const los = () => this.aendere(() => {
      const b = this.m.bausteine, n = this.m.notation, st = this.m.stil;
      this.m = leer();
      this.m.bausteine = b;
      this.m.notation = n;
      this.m.stil = st;
      this.auswahl = null;
    });
    if (!this.m.elemente.length) return los();
    Kern.dialog("Neue Schaltung", "<p>Die aktuelle Schaltung wird geleert, Ihre eigenen Bausteine bleiben erhalten. Mit „Rückgängig“ holen Sie die Schaltung zurück.</p>",
      [{ text: "Abbrechen" }, { text: "Leeren", primaer: true, aktion: los }]);
  },
  // Geprüfte Schaltung übernehmen; mit bausteineBehalten (Beispiele) bleiben eigene Bausteine erhalten
  lade(d, meldung, bausteineBehalten = false) {
    if (!d || (d.format !== FORMAT && d.format !== ALT_FORMAT)) throw new Error("Format");
    const neu = this.vervollstaendige(d);
    let umbenannt = [];
    if (bausteineBehalten) {                       // eigene Bausteine behalten; gleichnamige mit anderem Inhalt umbenennen
      const eigene = JSON.parse(JSON.stringify(this.m.bausteine));
      Object.keys(neu.bausteine).forEach(n => {
        if (!hat(eigene, n) || JSON.stringify(eigene[n]) === JSON.stringify(neu.bausteine[n])) return;
        let neuName = n + "-2", i = 3; while (hat(eigene, neuName) || hat(neu.bausteine, neuName)) neuName = n + "-" + i++;
        eigene[neuName] = eigene[n]; delete eigene[n];
        Object.values(eigene).forEach(def => def.elemente.forEach(e => { if (e.typ === "baustein" && e.name === n) e.name = neuName; }));
        umbenannt.push(`${n} → ${neuName}`);
      });
      neu.bausteine = Object.assign({}, eigene, neu.bausteine);
    }
    const alt = STIL; STIL = neu.stil; try { zeichne(neu, { sim: Sim.rechne(neu, neu.bausteine) }); } finally { STIL = alt; }   // Probezeichnung
    this.aendere(() => { this.m = neu; this.auswahl = null; this.sim = null; });
    requestAnimationFrame(() => this.flaeche.einpassen());
    if (meldung) Kern.meldung(meldung + (umbenannt.length ? ` Eigene Bausteine umbenannt: ${umbenannt.join(", ")}.` : ""));
  },
  async ladeAusLink() {
    const t = location.hash.match(/^#s=(.+)$/); if (!t) return;
    history.replaceState(null, "", location.pathname + location.search);
    let daten;
    try { daten = await Kern.dekodiere(t[1]); } catch (e) { Kern.meldung("Der Link enthält keine lesbare Schaltung."); return; }
    Kern.linkOeffnen(!this.m.elemente.length, () => {
      try { this.lade(daten, "Geteilte Schaltung geöffnet – „Rückgängig“ stellt Ihre vorherige wieder her."); }
      catch (e) { Kern.meldung("Der Link enthält keine lesbare Schaltung."); }
    });
  },
  async teile() {
    const link = location.origin + location.pathname + "#s=" + await Kern.kodiere(this.m);
    const ok = await Kern.kopiere(link);
    Kern.dialog("Link teilen", `<p>${ok ? "Der Link ist kopiert." : "Kopieren Sie den Link:"} Wer ihn öffnet, sieht diese Schaltung samt Bausteinen.</p><textarea readonly rows="4" class="link-feld" aria-label="Link">${esc(link)}</textarea>` +
      `<p class="dezent klein">Die Schaltung steckt im Link selbst (nach dem #) und wird nie an den Server übertragen.${link.length > 2000 ? " Der Link ist lang – für einen QR-Code besser die Datei weitergeben." : ""}</p>`, [{ text: "Schließen", primaer: true }]);
  },

  // Knöpfe, Auswahllisten und Tastenkürzel anmelden
  binde() {
    document.querySelectorAll("[data-neu]").forEach(b => b.addEventListener("click", () => this.neu(b.dataset.neu)));
    $("baustein-wahl").addEventListener("change", ev => { const n = ev.target.value; ev.target.value = ""; if (n) this.neu("baustein", { name: n }); });
    $("btn-loeschen").addEventListener("click", () => this.loesche());
    $("btn-rueck").addEventListener("click", () => this.verlauf.rueckgaengig());
    $("btn-vor").addEventListener("click", () => this.verlauf.wiederholen());
    $("btn-neu").addEventListener("click", () => this.neu2());
    $("btn-oeffnen").addEventListener("click", async () => {
      const d = await Kern.oeffneDatei(".schaltung,.json,application/json"); if (!d) return;
      try { this.lade(JSON.parse(d.text), `„${d.name}“ geöffnet.`); } catch (e) { Kern.meldung("Diese Datei ist keine Schaltung dieses Editors."); }
    });
    $("btn-speichern").addEventListener("click", () => {
      const name = Kern.dateiname(this.m.titel || "schaltung", "schaltung");
      Kern.speichereDatei(name, JSON.stringify(this.m, null, 1), "application/json");
    });
    $("beispiele").addEventListener("change", ev => {
      const n = ev.target.value; ev.target.value = ""; if (!n) return;
      const b = beispiel(n); b.notation = this.m.notation; b.stil = this.m.stil;
      this.lade(b, "Beispiel geladen – „Rückgängig“ stellt Ihre Schaltung wieder her.", true);
    });
    $("btn-svg").addEventListener("click", () => Kern.exportiereSVG(this.exportBild().svg, Kern.dateiname(this.m.titel || "schaltung", "svg")));
    $("btn-png").addEventListener("click", async () => {
      const b = this.exportBild();
      try { await Kern.exportierePNG(b.svg, b.breite, b.hoehe, Kern.dateiname(this.m.titel || "schaltung", "png")); }
      catch (e) { Kern.meldung("PNG-Export war nicht möglich – bitte SVG verwenden."); }
    });
    $("btn-drucken").addEventListener("click", () => {
      const terme = Term.von(this.m, this.m.bausteine, this.m.notation).join("\n");
      $("druck").innerHTML = this.exportBild().svg + `<pre class="druck-terme">${esc(terme)}</pre>`;
      window.print();
    });
    $("btn-teilen").addEventListener("click", () => this.teile());
    $("zoom-plus").addEventListener("click", () => this.flaeche.zoom(1.25));
    $("zoom-minus").addEventListener("click", () => this.flaeche.zoom(0.8));
    $("zoom-passend").addEventListener("click", () => this.flaeche.einpassen());
    $("btn-tabelle").addEventListener("click", () => this.kopiereTabelle());
    $("btn-terme").addEventListener("click", async () => {
      const kopiert = await Kern.kopiere($("terme").textContent);
      Kern.meldung(kopiert ? "Schaltterme kopiert." : "Kopieren war nicht möglich.");
    });
    $("dnf-ein").addEventListener("change", () => this.baueTabellenEditor());
    $("dnf-aus").addEventListener("change", () => this.baueTabellenEditor());
    $("btn-dnf").addEventListener("click", () => this.erzeugeAusTabelle());
    this.baueTabellenEditor();
    document.addEventListener("keydown", ev => {
      const imFeld = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName);
      const strg = ev.ctrlKey || ev.metaKey;
      if (imFeld || document.querySelector("dialog[open]")) return;
      if (strg && ev.key.toLowerCase() === "z") { ev.preventDefault(); ev.shiftKey ? this.verlauf.wiederholen() : this.verlauf.rueckgaengig(); }
      else if (strg && ev.key.toLowerCase() === "y") { ev.preventDefault(); this.verlauf.wiederholen(); }
      else if (ev.key === "Delete" || ev.key === "Backspace") { if (this.auswahl) { ev.preventDefault(); this.loesche(); } }
      else if (ev.key === "Escape") { this.flaeche.setzeVerbindeVon(null); this.waehle(null); }
    });
  }
};

document.addEventListener("DOMContentLoaded", () => App.init());
