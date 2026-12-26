/* ER-Editor · Version 1.4.1 · SPDX-License-Identifier: Apache-2.0 · © 2026 St.-Antonius-Gymnasium Lüdinghausen
 * ER-Diagramme in Chen-Notation zeichnen und automatisch in ein relationales Datenbankschema überführen
 * (Primärschlüssel unterstrichen, Fremdschlüssel markiert), dazu ein SQL-Gerüst. Alles bleibt im Browser.
 */
"use strict";
const { $, esc } = Kern;
const SPEICHER = "browserwerkzeuge-er";
const FORMAT = "browserwerkzeuge-er";
const ALT_FORMAT = "anton-er";                 // Dateien, Links und Speicher aus Version 1.x – werden weiter gelesen
const SCHRIFT = "15px Arial, Helvetica, sans-serif";
const SVGSCHRIFT = 'font-family="Arial, Helvetica, sans-serif"';
const f1 = v => v.toFixed(1);

const leer = () => ({ format: FORMAT, version: 1, titel: "", fk: "pfeil", entitaeten: [], attribute: [], beziehungen: [] });

/* ------------------------------------------------------------------ Formen */
const Form = {
  entitaet(e) { return { w: Math.max(110, Kern.textBreite(e.name, "bold " + SCHRIFT) + 28), h: 42 }; },
  beziehung(r) { return { w: Math.max(100, Kern.textBreite(r.name, SCHRIFT) + 56), h: 58 }; },
  attribut(a) { return { rx: Math.max(40, Kern.textBreite(a.name, SCHRIFT) / 2 + 16), ry: 19 }; },
  // Randpunkt eines Rechtecks/einer Raute in Richtung (zx,zy)
  rand(art, x, y, g, zx, zy) {
    const dx = zx - x, dy = zy - y;
    if (!dx && !dy) return [x, y];
    if (art === "raute") { const t = 1 / (Math.abs(dx) / (g.w / 2) + Math.abs(dy) / (g.h / 2)); return [x + dx * t, y + dy * t]; }
    const t = Math.min(dx ? (g.w / 2) / Math.abs(dx) : Infinity, dy ? (g.h / 2) / Math.abs(dy) : Infinity);
    return [x + dx * t, y + dy * t];
  }
};
// Steht die Kardinalität für „viele“? (n, m, *, 1..n, 0..*, Zahlen ab 2 …)
const vielfach = k => /^(n|m|\*|[nm*]|\d*\.\.\*|[2-9]\d*|1\.\.[nm*])$/i.test(String(k || "").trim()) || /[nm*]/i.test(String(k || ""));

// Ganzes Diagramm als SVG-Text: erst alle Linien (Attribute, Beziehungen mit Kardinalität), darüber die Formen
function zeichne(m, z = {}) {
  const ent = new Map(m.entitaeten.map(e => [e.id, e])), rel = new Map(m.beziehungen.map(r => [r.id, r]));
  const linien = [], formen = [];
  const besitzer = id => ent.get(id) || rel.get(id);
  // Attribute: Linie zum Besitzer
  m.attribute.forEach(a => {
    const b = besitzer(a.an); if (!b) return;
    linien.push(`<line x1="${f1(a.x)}" y1="${f1(a.y)}" x2="${f1(b.x)}" y2="${f1(b.y)}" stroke="#000" stroke-width="1.3" class="e-linie"/>`);
  });
  // Beziehungen: Linien zu beiden Entitätstypen, Kardinalität am Entitätstyp
  m.beziehungen.forEach(r => {
    const A = ent.get(r.a), B = ent.get(r.b); if (!A || !B) return;
    const kl = "e-linie" + (z.auswahl === "r:" + r.id ? " markiert" : "");
    [[A, r.kardA, -1], [B, r.kardB, 1]].forEach(([E, kard, seite]) => {
      const g = Form.entitaet(E), rekursiv = r.a === r.b;
      const dx0 = E.x - r.x, dy0 = E.y - r.y, l0 = Math.hypot(dx0, dy0) || 1;
      const ox = rekursiv ? -dy0 / l0 * seite * 14 : 0, oy = rekursiv ? dx0 / l0 * seite * 14 : 0;   // rekursiv: zwei Linien nebeneinander
      const p = Form.rand("rechteck", E.x + ox, E.y + oy, g, r.x + ox, r.y + oy);
      linien.push(`<line x1="${f1(r.x + ox)}" y1="${f1(r.y + oy)}" x2="${f1(p[0])}" y2="${f1(p[1])}" stroke="#000" stroke-width="1.5" class="${kl}"/>`);
      if (kard) {
        const dx = r.x + ox - p[0], dy = r.y + oy - p[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
        let nx = -uy, ny = ux; if (ny > 0.01 || (Math.abs(ny) <= 0.01 && nx < 0)) { nx = -nx; ny = -ny; }   // möglichst oberhalb/rechts der Linie
        const lx = p[0] + ux * 16 + nx * 11, ly = p[1] + uy * 16 + ny * 11;
        linien.push(`<text x="${f1(lx)}" y="${f1(ly)}" ${SVGSCHRIFT} font-size="15" font-weight="bold" text-anchor="middle" dominant-baseline="central" fill="#000" stroke="#fff" stroke-width="4" paint-order="stroke" class="e-kard">${esc(kard)}</text>`);
      }
    });
  });
  const markiert = id => (z.auswahl === id ? " markiert" : "") + (z.verbindeVon === id ? " verbinde" : "");
  m.entitaeten.forEach(e => {
    const g = Form.entitaet(e);
    formen.push(`<g data-ziel="e:${e.id}" data-knoten data-ziehbar><rect x="${f1(e.x - g.w / 2)}" y="${f1(e.y - g.h / 2)}" width="${f1(g.w)}" height="${g.h}" fill="#fff" stroke="#000" stroke-width="1.6" class="e-form${markiert("e:" + e.id)}"/>` +
      `<text x="${f1(e.x)}" y="${f1(e.y)}" ${SVGSCHRIFT} font-size="15" font-weight="bold" text-anchor="middle" dominant-baseline="central" fill="#000" class="e-text">${esc(e.name)}</text></g>`);
  });
  m.beziehungen.forEach(r => {
    const g = Form.beziehung(r), hw = g.w / 2, hh = g.h / 2;
    formen.push(`<g data-ziel="r:${r.id}" data-ziehbar><polygon points="${f1(r.x)},${f1(r.y - hh)} ${f1(r.x + hw)},${f1(r.y)} ${f1(r.x)},${f1(r.y + hh)} ${f1(r.x - hw)},${f1(r.y)}" fill="#fff" stroke="#000" stroke-width="1.6" class="e-form${markiert("r:" + r.id)}"/>` +
      `<text x="${f1(r.x)}" y="${f1(r.y)}" ${SVGSCHRIFT} font-size="15" text-anchor="middle" dominant-baseline="central" fill="#000" class="e-text">${esc(r.name)}</text></g>`);
  });
  m.attribute.forEach(a => {
    const g = Form.attribut(a), w = Kern.textBreite(a.name, SCHRIFT);
    formen.push(`<g data-ziel="a:${a.id}" data-ziehbar><ellipse cx="${f1(a.x)}" cy="${f1(a.y)}" rx="${f1(g.rx)}" ry="${g.ry}" fill="#fff" stroke="#000" stroke-width="1.4" class="e-form${markiert("a:" + a.id)}"/>` +
      `<text x="${f1(a.x)}" y="${f1(a.y)}" ${SVGSCHRIFT} font-size="15" text-anchor="middle" dominant-baseline="central" fill="#000" class="e-text">${esc(a.name)}</text>` +
      (a.schluessel ? `<line x1="${f1(a.x - w / 2)}" y1="${f1(a.y + 9)}" x2="${f1(a.x + w / 2)}" y2="${f1(a.y + 9)}" stroke="#000" stroke-width="1.3" class="e-linie"/>` : "") + "</g>");
  });
  const sel = m.entitaeten.find(e => z.auswahl === "e:" + e.id);
  const f = v => v.toFixed(1);
  if (sel) {
    const g = Form.entitaet(sel), k = Math.min(1.6, Math.max(1, 1 / (z.skala || 1)));
    formen.push(Kern.griff("e:" + sel.id, sel.x + g.w / 2 + 6 * k, sel.y - g.h / 2 - 6 * k, z.skala || 1));
  }
  if (m.titel.trim()) {
    const alle = [...m.entitaeten, ...m.beziehungen, ...m.attribute];
    if (alle.length) formen.push(`<text x="${Math.min(...alle.map(o => o.x)) - 60}" y="${Math.min(...alle.map(o => o.y)) - 50}" ${SVGSCHRIFT} font-size="16" font-weight="bold" fill="#000" class="e-text">${esc(m.titel)}</text>`);
  }
  return linien.join("") + formen.join("");
}

/* ------------------------------------------------------------------ Überführung ins Relationenschema */
// Wörter, die in SQL eine feste Bedeutung haben und deshalb nicht als Name taugen (Auswahl der häufigsten)
const RESERVIERT = new Set(("ADD ALL ALTER AND ANY AS ASC BETWEEN BY CASE CHECK COLUMN CONSTRAINT CREATE CROSS DEFAULT DELETE DESC " +
  "DISTINCT DROP ELSE END EXISTS FOREIGN FROM FULL GRANT GROUP HAVING IN INDEX INNER INSERT INTO IS JOIN KEY LEFT LIKE LIMIT " +
  "NOT NULL ON OR ORDER OUTER PRIMARY REFERENCES RIGHT ROW ROWS SELECT SET TABLE THEN TO UNION UNIQUE UPDATE USER VALUES " +
  "WHEN WHERE").split(" "));
const Schema = {
  /* Ins Relationenschema überführen: jeder Entitätstyp wird eine Tabelle; n:m-Beziehungen bekommen eine eigene Tabelle
     mit beiden Schlüsseln, bei 1:n (und 1:1) wandert der Schlüssel als Fremdschlüssel auf die n-Seite. */
  erzeuge(m) {
    const warn = [], tab = new Map();
    const attrVon = id => m.attribute.filter(a => a.an === id);
    const ent = new Map(m.entitaeten.map(e => [e.id, e]));
    m.entitaeten.forEach(e => {
      const sp = attrVon(e.id).map(a => ({ name: a.name, pk: !!a.schluessel, fk: null }));
      if (!sp.some(s => s.pk)) warn.push(`„${e.name}“ hat keinen Primärschlüssel – bitte ein Attribut als Schlüssel markieren.`);
      tab.set(e.id, { name: e.name, spalten: sp });
    });
    const schluessel = id => (tab.get(id) || { spalten: [] }).spalten.filter(s => s.pk && !s.fk);
    const fkName = (ziel, key, refName) => ziel.spalten.some(s => s.name === key) ? refName + key.charAt(0).toUpperCase() + key.slice(1) : key;
    m.beziehungen.forEach(r => {
      const A = ent.get(r.a), B = ent.get(r.b); if (!A || !B) return;
      const va = vielfach(r.kardA), vb = vielfach(r.kardB), rAttr = attrVon(r.id);
      if (!String(r.kardA || "").trim() || !String(r.kardB || "").trim()) warn.push(`Bei „${r.name}“ fehlt eine Kardinalität.`);
      if (va && vb) {                                    // n:m → eigene Tabelle
        const t = { name: r.name || `${A.name}_${B.name}`, spalten: [] };
        [[A, r.a], [B, r.b]].forEach(([E, id], i) => schluessel(id).forEach(k => {
          let n = fkName(t, k.name, E.name); if (t.spalten.some(s => s.name === n)) n = n + (i + 1);
          t.spalten.push({ name: n, pk: true, fk: E.name, gruppe: r.id + ":" + i, bezug: k.name });
        }));
        rAttr.forEach(a => t.spalten.push({ name: a.name, pk: !!a.schluessel, fk: null }));
        tab.set(r.id, t);
      } else {                                           // 1:n bzw. 1:1 → Fremdschlüssel auf der n-Seite
        const [ziel, ref] = va && !vb ? [r.a, r.b] : [r.b, r.a];
        if (!va && !vb && r.a !== r.b) warn.push(`„${r.name}“ ist 1:1 – der Fremdschlüssel steht bei „${ent.get(ziel).name}“, er könnte auch auf der anderen Seite stehen.`);
        const zt = tab.get(ziel), refE = ent.get(ref);
        schluessel(ref).forEach(k => zt.spalten.push({ name: fkName(zt, k.name, refE.name), pk: false, fk: refE.name, gruppe: r.id, bezug: k.name }));
        rAttr.forEach(a => zt.spalten.push({ name: a.name, pk: false, fk: null }));
      }
    });
    // reservierte Wörter und doppelte Tabellen- oder Spaltennamen melden
    [...tab.values()].flatMap(t => [t.name, ...t.spalten.map(c => c.name)]).filter(n => RESERVIERT.has(String(n).trim().toUpperCase()))
      .filter((n, i, a) => a.indexOf(n) === i)
      .forEach(n => warn.push(`„${n}“ ist in SQL ein reserviertes Wort – im SQL-Gerüst heißt es deshalb „${n.trim()}_“. Besser umbenennen.`));
    const tabNamen = [...tab.values()].map(t => t.name);
    [...new Set(tabNamen.filter((n, i) => tabNamen.indexOf(n) !== i))].forEach(n => warn.push(`Der Name „${n}“ kommt mehrfach als Tabelle vor – bitte umbenennen.`));
    tab.forEach(t => {
      const sp = t.spalten.map(c => c.name);
      const doppelte = [...new Set(sp.filter((n, i) => sp.indexOf(n) !== i))];
      doppelte.forEach(n => warn.push(`In „${t.name}“ gibt es die Spalte „${n}“ mehrfach.`));
    });
    return { tabellen: [...tab.values()], warn };
  },
  html(s, fk) {
    return s.tabellen.map(t => `<div class="relation"><strong>${esc(t.name)}</strong>(` + t.spalten.map(c => {
      let n = esc(c.name);
      if (c.fk) n = fk === "pfeil" ? "↑" + n : fk === "kursiv" ? `<i>${n}</i>` : n + " (FK)";
      return c.pk ? `<u>${n}</u>` : n;
    }).join(", ") + ")</div>").join("");
  },
  text(s, fk) {
    return s.tabellen.map(t => `${t.name}(` + t.spalten.map(c => {
      let n = c.name;
      if (c.fk) n = fk === "pfeil" ? "↑" + n : fk === "kursiv" ? n : n + " (FK)";
      return c.pk ? `_${n}_` : n;
    }).join(", ") + ")").join("\n");
  },
  typ(name) {
    if (/(id|nr|nummer|anzahl|alter|menge|jahr)$/i.test(name)) return "INTEGER";
    if (/datum|date|tag$/i.test(name)) return "DATE";
    if (/(preis|betrag|gewicht|note)$/i.test(name)) return "DECIMAL(8,2)";
    return "VARCHAR(100)";
  },
  // Name für SQL: Leer- und Sonderzeichen werden zu _, Umlaute bleiben (MySQL/MariaDB, PostgreSQL und SQLite erlauben
  // sie ohne Anführungszeichen). Reservierte Wörter bekommen ein _ angehängt. Anführungszeichen vermeiden wir bewusst:
  // "…" bedeutet in MySQL/MariaDB einen Text, keinen Namen – das SQL ließe sich dort nicht ausführen.
  sqlName(t) {
    let n = String(t).trim().replace(/[^\p{L}\p{N}_]+/gu, "_").replace(/^_+|_+$/g, "") || "_";
    if (/^\d/.test(n)) n = "_" + n;
    return RESERVIERT.has(n.toUpperCase()) ? n + "_" : n;
  },

  // CREATE TABLE je Tabelle, mit Primär- und Fremdschlüsseln
  sql(s) {
    const n = t => this.sqlName(t);
    // referenzierte Tabellen zuerst anlegen (sonst lehnt z. B. MySQL/MariaDB die Fremdschlüssel ab)
    const fertig = new Set(), reihe = [];
    const besuche = t => { if (fertig.has(t)) return; fertig.add(t);
      t.spalten.filter(c => c.fk).forEach(c => { const z = s.tabellen.find(x => x.name === c.fk); if (z && z !== t) besuche(z); }); reihe.push(t); };
    s.tabellen.forEach(besuche);
    return reihe.map(t => {
      const z = t.spalten.map(c => `  ${n(c.name)} ${this.typ(c.bezug || c.name)}${c.pk ? " NOT NULL" : ""}`);
      const p = t.spalten.filter(c => c.pk).map(c => n(c.name));
      if (p.length) z.push(`  PRIMARY KEY (${p.join(", ")})`);
      const gruppen = new Map();                        // ein Fremdschlüssel je Beziehung und Seite
      t.spalten.filter(c => c.fk).forEach(c => { const g = c.gruppe || c.fk, e = gruppen.get(g) || { ref: c.fk, spalten: [], bezug: [] };
        e.spalten.push(c.name); e.bezug.push(c.bezug || c.name); gruppen.set(g, e); });
      gruppen.forEach(({ ref, spalten, bezug }) => z.push(`  FOREIGN KEY (${spalten.map(n).join(", ")}) REFERENCES ${n(ref)}(${bezug.map(n).join(", ")})`));
      return `CREATE TABLE ${n(t.name)} (\n${z.join(",\n")}\n);`;
    }).join("\n\n");
  }
};

/* ------------------------------------------------------------------ Beispiele */
const E = (id, name, x, y) => ({ id, name, x, y });
const A = (id, name, an, x, y, schluessel = false) => ({ id, name, an, x, y, schluessel });
const R = (id, name, a, b, kardA, kardB, x, y) => ({ id, name, a, b, kardA, kardB, x, y });
const BEISPIELE = {
  schule: { titel: "Schule", entitaeten: [E("e1", "Klasse", 120, 200), E("e2", "Schueler", 440, 200), E("e3", "Kurs", 760, 200)],
    beziehungen: [R("r1", "gehört zu", "e1", "e2", "1", "n", 280, 200), R("r2", "belegt", "e2", "e3", "n", "m", 600, 200)],
    attribute: [A("a1", "Bezeichnung", "e1", 60, 110, true), A("a2", "Raum", "e1", 160, 300), A("a3", "SchuelerID", "e2", 380, 105, true),
      A("a4", "Name", "e2", 500, 105), A("a5", "Vorname", "e2", 440, 300), A("a6", "KursID", "e3", 720, 105, true), A("a7", "Fach", "e3", 830, 110),
      A("a8", "Note", "r2", 600, 300)] },
  bibliothek: {
    titel: "Bibliothek",
    entitaeten: [E("e1", "Leser", 120, 220), E("e2", "Buch", 460, 220), E("e3", "Verlag", 800, 220)],
    beziehungen: [R("r1", "leiht", "e1", "e2", "n", "m", 290, 220), R("r2", "erscheint bei", "e2", "e3", "n", "1", 630, 220)],
    attribute: [
      A("a1", "LeserNr", "e1", 70, 125, true), A("a2", "Name", "e1", 160, 320),
      A("a3", "ISBN", "e2", 410, 125, true), A("a4", "Titel", "e2", 520, 125), A("a5", "Erscheinungsjahr", "e2", 470, 320),
      A("a6", "VerlagID", "e3", 760, 125, true), A("a7", "Ort", "e3", 850, 320),
      A("a8", "Ausleihdatum", "r1", 290, 320)
    ]
  }
};

/* ------------------------------------------------------------------ Anwendung */
const App = {
  m: leer(), auswahl: null, modus: "auswahl",

  // Start: Gespeichertes laden, Zeichenfläche (Ziehen, Zoomen, Verbinden, Tastatur) einrichten, Link prüfen
  init() {
    Kern.design("btn-design");
    this.verlauf = new Kern.Verlauf(() => JSON.stringify(this.m), s => { this.m = JSON.parse(s); this.pruefeAuswahl(); this.aktualisiere(); });
    const g = Kern.speicher.lies(SPEICHER);
    if (g && (g.format === FORMAT || g.format === ALT_FORMAT)) this.m = this.vervollstaendige(g);
    this.flaeche = new Kern.Flaeche($("zeichnung"), {
      modus: () => this.modus,
      onKlick: z => this.waehle(z ? z.id : null),
      onDoppel: (z, p) => {
        if (!z) { this.neueEntitaet(p.x, p.y); return; }
        this.waehle(z.id); const f = $("eigenschaften").querySelector("input"); if (f) { f.focus(); f.select(); }
      },
      onZiehStart: () => this.verlauf.merke(),
      onZiehen: (z, dx, dy) => {
        const o = this.objekt(z.id); if (!o) return;
        o.x += dx; o.y += dy;
        if (!z.id.startsWith("a:")) this.m.attribute.filter(a => a.an === o.id).forEach(a => { a.x += dx; a.y += dy; });   // Attribute wandern mit
        this.zeichneNur();
      },
      onZiehEnde: () => {
        [...this.m.entitaeten, ...this.m.beziehungen, ...this.m.attribute].forEach(o => { o.x = Math.round(o.x); o.y = Math.round(o.y); });
        this.speichere();
        this.knoepfe();
      },
      onVerbinde: (von, nach) => this.verbinde(von, nach),
      onVerbindeStart: () => this.zeichneNur(),
      beschreibe: zid => {
        const o = this.objekt(zid); if (!o) return "";
        const name = o.name || "ohne Namen";
        if (zid[0] === "e") return `Entitätstyp ${name}`;
        if (zid[0] === "a") return `Attribut ${name}${o.schluessel ? ", Primärschlüssel" : ""}`;
        const e = id => (this.m.entitaeten.find(x => x.id === id) || {}).name || "?";
        return `Beziehungstyp ${name} zwischen ${e(o.a)} (${o.kardA || "?"}) und ${e(o.b)} (${o.kardB || "?"})`;
      },
      onZoom: () => { if (this.auswahl && this.auswahl.startsWith("e:")) this.zeichneNur(); }
    });
    this.binde();
    this.aktualisiere();
    requestAnimationFrame(() => this.flaeche.einpassen());
    this.ladeAusLink();
    window.addEventListener("hashchange", () => this.ladeAusLink());   // Link in schon geöffnetem Tab
  },
  vervollstaendige(d) {                         // Daten von außen streng prüfen (Dateien, Links, Speicher)
    const P = Kern.pruefe, m = leer();
    d = d && typeof d === "object" ? d : {};
    m.titel = P.text(d.titel).slice(0, 200); m.fk = P.wahl(d.fk, ["pfeil", "kursiv", "fk"], "pfeil");
    const ids = new Set(), neu = id => P.id(id) && !ids.has(id) && ids.add(id);
    m.entitaeten = P.liste(d.entitaeten)
      .filter(e => neu(e.id))
      .slice(0, 300)
      .map(e => ({ id: e.id, name: P.text(e.name).slice(0, 80), x: P.zahl(e.x), y: P.zahl(e.y) }));
    const ent = new Set(m.entitaeten.map(e => e.id));
    m.beziehungen = P.liste(d.beziehungen)
      .filter(b => neu(b.id) && ent.has(b.a) && ent.has(b.b))
      .slice(0, 300)
      .map(b => ({
        id: b.id, name: P.text(b.name).slice(0, 80), a: b.a, b: b.b,
        kardA: P.text(b.kardA).slice(0, 12), kardB: P.text(b.kardB).slice(0, 12), x: P.zahl(b.x), y: P.zahl(b.y)
      }));
    const besitzer = new Set([...ent, ...m.beziehungen.map(b => b.id)]);
    m.attribute = P.liste(d.attribute).filter(a => neu(a.id) && besitzer.has(a.an)).slice(0, 2000)
      .map(a => ({ id: a.id, name: P.text(a.name).slice(0, 80), an: a.an, x: P.zahl(a.x), y: P.zahl(a.y), schluessel: !!a.schluessel }));
    return m;
  },
  objekt(zid) {
    if (!zid) return null;
    const [art, id] = [zid[0], zid.slice(2)];
    const liste = art === "e" ? this.m.entitaeten : art === "r" ? this.m.beziehungen : art === "a" ? this.m.attribute : [];
    return liste.find(o => o.id === id) || null;
  },
  neueId(p) {
    const alle = [...this.m.entitaeten, ...this.m.beziehungen, ...this.m.attribute];
    let n = 1;
    while (alle.some(x => x.id === p + n)) n++;
    return p + n;
  },
  pruefeAuswahl() { if (this.auswahl && !this.objekt(this.auswahl)) this.auswahl = null; },
  aendere(f) { this.verlauf.merke(); f(); this.aktualisiere(); },
  speichere() { Kern.speicher.schreib(SPEICHER, this.m); },

  zeichneNur() {
    this.flaeche.inhalt(zeichne(this.m, {
      auswahl: this.auswahl,
      verbindeVon: this.flaeche.verbindeVon ? this.flaeche.verbindeVon.id : null,
      skala: this.flaeche.s
    }));
    $("modus-hinweis").hidden = this.modus !== "verbinden" && !this.flaeche.verbindeVon;
    $("modus-hinweis").textContent = this.flaeche.verbindeVon ? "Jetzt den zweiten Entitätstyp antippen" : "Beziehung: von Entitätstyp zu Entitätstyp ziehen oder nacheinander antippen";
  },
  aktualisiere() { this.zeichneNur(); this.zeigeEigenschaften(); this.zeigeSchema(); this.knoepfe(); this.speichere(); },
  knoepfe() {
    const o = this.objekt(this.auswahl);
    $("btn-loeschen").disabled = !o;
    $("btn-attribut").disabled = !o || this.auswahl.startsWith("a:");
    $("btn-rueck").disabled = !this.verlauf.zurueck.length;
    $("btn-vor").disabled = !this.verlauf.vor.length;
    $("btn-verbinden").classList.toggle("aktiv", this.modus === "verbinden");
  },
  waehle(zid) { this.auswahl = zid; this.zeichneNur(); this.zeigeEigenschaften(); this.knoepfe(); },

  /* ---------- Bearbeiten */
  neueEntitaet(x, y) {
    if (x === undefined) {
      const mi = this.flaeche.mitte(); x = mi.x; y = mi.y;
      while (this.m.entitaeten.some(e => Math.abs(e.x - x) < 140 && Math.abs(e.y - y) < 60)) { x += 180; }
    }
    let n = 1; while (this.m.entitaeten.some(e => e.name === "Entitaet" + n)) n++;
    const e = { id: this.neueId("e"), name: "Entitaet" + n, x: Math.round(x), y: Math.round(y) };
    this.aendere(() => { this.m.entitaeten.push(e); this.auswahl = "e:" + e.id; });
    const f = $("eigenschaften").querySelector("input"); if (f) { f.focus(); f.select(); }
  },
  neuesAttribut(besitzerId, name = "", schluessel = false) {
    const b = this.objekt(besitzerId); if (!b) return;
    const vorhandene = this.m.attribute.filter(a => a.an === b.id);
    const winkel = [-90, -50, -130, -15, -165, 25, 155, 60, 120, 90][vorhandene.length % 10] * Math.PI / 180;
    const r = besitzerId.startsWith("e:") ? 105 : 95;
    const a = {
      id: this.neueId("a"), name: name || "Attribut" + (vorhandene.length + 1), an: b.id,
      x: Math.round(b.x + Math.cos(winkel) * r * 1.3), y: Math.round(b.y + Math.sin(winkel) * r * 0.85),
      schluessel: schluessel || (!vorhandene.length && besitzerId.startsWith("e:"))
    };
    this.aendere(() => this.m.attribute.push(a));
    const felder = $("eigenschaften").querySelectorAll(".attr-zeile input[type=text]");
    if (felder.length) { felder[felder.length - 1].focus(); felder[felder.length - 1].select(); }
  },
  verbinde(von, nach) {
    this.modus = "auswahl";                       // Verbinden gilt nur für einen Übergang
    const A = this.objekt(von), B = this.objekt(nach);
    if (!A || !B || !von.startsWith("e:") || !nach.startsWith("e:")) { Kern.meldung("Beziehungen verbinden zwei Entitätstypen."); return; }
    const r = { id: this.neueId("r"), name: "Beziehung", a: A.id, b: B.id, kardA: "1", kardB: "n",
      x: A === B ? A.x + 160 : Math.round((A.x + B.x) / 2), y: A === B ? A.y : Math.round((A.y + B.y) / 2) };
    if (A !== B && this.m.entitaeten.some(e => e !== A && e !== B && Math.abs(e.x - r.x) < 110 && Math.abs(e.y - r.y) < 55)) {
      const dx = B.x - A.x, dy = B.y - A.y, l = Math.hypot(dx, dy) || 1;     // senkrecht zur Verbindung ausweichen
      r.x = Math.round(r.x - dy / l * 80); r.y = Math.round(r.y + dx / l * 80);
    }
    this.aendere(() => { this.m.beziehungen.push(r); this.auswahl = "r:" + r.id; });
    const f = $("eigenschaften").querySelector("input"); if (f) { f.focus(); f.select(); }
  },
  loesche() {
    const o = this.objekt(this.auswahl); if (!o) return;
    const art = this.auswahl[0];
    this.aendere(() => {
      if (art === "a") this.m.attribute = this.m.attribute.filter(a => a !== o);
      if (art === "r") { this.m.beziehungen = this.m.beziehungen.filter(r => r !== o); this.m.attribute = this.m.attribute.filter(a => a.an !== o.id); }
      if (art === "e") {
        const weg = new Set([o.id, ...this.m.beziehungen.filter(r => r.a === o.id || r.b === o.id).map(r => r.id)]);
        this.m.entitaeten = this.m.entitaeten.filter(e => e !== o);
        this.m.beziehungen = this.m.beziehungen.filter(r => !weg.has(r.id));
        this.m.attribute = this.m.attribute.filter(a => !weg.has(a.an));
      }
      this.auswahl = null;
    });
  },

  /* ---------- Eigenschaften */
  feld(text, wert, setzen, hinweis = "", liste = null) {
    const h = document.createElement("div"); h.className = "feld";
    const id = "f" + Math.random().toString(36).slice(2, 8);
    h.innerHTML = `<label for="${id}">${esc(text)}</label><input id="${id}" type="text" spellcheck="false" autocomplete="off"${liste ? ` list="${liste}"` : ""}>${hinweis ? `<small class="dezent">${hinweis}</small>` : ""}`;
    const e = h.querySelector("input"); e.value = wert || "";
    this.bindeEingabe(e, setzen);
    return h;
  },
  bindeEingabe(e, setzen) {
    let gemerkt = false;
    e.addEventListener("focus", () => { gemerkt = false; });
    e.addEventListener("input", () => {
      if (!gemerkt) { this.verlauf.merke(); gemerkt = true; }
      setzen(e.value);
      this.zeichneNur();
      this.zeigeSchema();
      this.knoepfe();
      this.speichere();
    });
    e.addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); e.blur(); } });
  },
  knopf(text, aktion, titel = "") {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    if (titel) b.title = titel;
    b.addEventListener("click", aktion);
    return b;
  },
  // Attribute eines Entitäts- oder Beziehungstyps: je Zeile Schlüssel-Haken, Name und Löschknopf
  attributListe(besitzerId) {
    const b = this.objekt(besitzerId), box = document.createElement("div");
    box.innerHTML = `<label class="feld-titel">Attribute <span class="dezent">(Haken = Schlüssel)</span></label>`;
    this.m.attribute.filter(a => a.an === b.id).forEach(a => {
      const z = document.createElement("div"); z.className = "attr-zeile";
      z.innerHTML = `<input type="checkbox" title="Primärschlüssel" aria-label="Primärschlüssel" ${a.schluessel ? "checked" : ""}><input type="text" aria-label="Name des Attributs" spellcheck="false" autocomplete="off">`;
      const [haken, eingabe] = z.querySelectorAll("input");
      eingabe.value = a.name;
      this.bindeEingabe(eingabe, v => { a.name = v; });
      haken.addEventListener("change", () => this.aendere(() => { a.schluessel = haken.checked; }));
      z.appendChild(this.knopf("×", () => this.aendere(() => { this.m.attribute = this.m.attribute.filter(x => x !== a); }), "Attribut löschen"));
      box.appendChild(z);
    });
    box.appendChild(this.knopf("＋ Attribut", () => this.neuesAttribut(besitzerId)));
    return box;
  },
  // Seitenleiste passend zur Auswahl: Entitätstyp, Beziehungstyp, Attribut oder das ganze Diagramm
  zeigeEigenschaften() {
    const p = $("eigenschaften"); p.innerHTML = "";
    const h = document.createElement("h2"); p.appendChild(h);
    const o = this.objekt(this.auswahl), art = this.auswahl && this.auswahl[0];
    const zeile = (...k) => { const z = document.createElement("div"); z.className = "zeile"; k.forEach(x => z.appendChild(x)); p.appendChild(z); };
    if (o && art === "e") {
      h.textContent = "Entitätstyp";
      p.appendChild(this.feld("Name", o.name, v => { o.name = v; }));
      p.appendChild(this.attributListe(this.auswahl));
      const verbindeVonHier = () => { this.flaeche.setzeVerbindeVon({ id: "e:" + o.id }); this.knoepfe(); this.zeichneNur(); };
      zeile(this.knopf("Beziehung von hier …", verbindeVonHier), this.knopf("Löschen", () => this.loesche()));
    } else if (o && art === "r") {
      const n = id => (this.m.entitaeten.find(e => e.id === id) || {}).name;
      h.textContent = "Beziehungstyp";
      p.appendChild(this.feld("Name", o.name, v => { o.name = v; }));
      const r = document.createElement("div"); r.className = "zwei-felder";
      r.appendChild(this.feld(`Kardinalität bei ${n(o.a)}`, o.kardA, v => { o.kardA = v; }, "", "kard-liste"));
      r.appendChild(this.feld(`Kardinalität bei ${n(o.b)}`, o.kardB, v => { o.kardB = v; }, "", "kard-liste"));
      p.appendChild(r);
      const t = document.createElement("p"); t.className = "dezent klein";
      t.textContent = `Gelesen: Ein(e) ${n(o.a)} … ${o.kardB || "?"} ${n(o.b)} – ein(e) ${n(o.b)} … ${o.kardA || "?"} ${n(o.a)}.`;
      p.appendChild(t);
      p.appendChild(this.attributListe(this.auswahl));
      const tausche = () => this.aendere(() => { [o.kardA, o.kardB] = [o.kardB, o.kardA]; });
      zeile(this.knopf("Kardinalitäten tauschen", tausche), this.knopf("Löschen", () => this.loesche()));
    } else if (o && art === "a") {
      h.textContent = "Attribut";
      p.appendChild(this.feld("Name", o.name, v => { o.name = v; }));
      const l = document.createElement("label"); l.className = "haken";
      l.innerHTML = `<input type="checkbox" ${o.schluessel ? "checked" : ""}> Primärschlüssel (unterstrichen)`;
      l.querySelector("input").addEventListener("change", ev => this.aendere(() => { o.schluessel = ev.target.checked; }));
      p.appendChild(l);
      zeile(this.knopf("Löschen", () => this.loesche()));
    } else {
      h.textContent = "ER-Diagramm";
      p.appendChild(this.feld("Titel", this.m.titel, v => { this.m.titel = v; }));
      const t = document.createElement("p"); t.className = "dezent klein";
      t.innerHTML = "Doppelt auf die Fläche tippen: neuer Entitätstyp. Beziehung: Entitätstyp antippen und am blauen Pfeil zum anderen Entitätstyp ziehen – die Raute entsteht in der Mitte. " +
        "Attribute über das Feld rechts oder <strong>＋ Attribut</strong> anlegen. Die Kardinalität steht jeweils beim Entitätstyp, zu dem sie gehört (Chen-Notation).";
      p.appendChild(t);
    }
  },

  /* ---------- Schema */
  zeigeSchema() {
    const s = Schema.erzeuge(this.m);
    $("schema").innerHTML = s.tabellen.length ? Schema.html(s, this.m.fk) : '<span class="dezent">Noch keine Entitätstypen.</span>';
    $("schema-warn").innerHTML = s.warn.map(w => `<li>${esc(w)}</li>`).join("");
    $("fk-art").value = this.m.fk;
    if ($("sql-bereich").open) $("sql-text").textContent = Schema.sql(s) || "-- Noch keine Tabellen";
  },
  async kopiereSchema() {
    const s = Schema.erzeuge(this.m);
    Kern.meldung(await Kern.kopiereFormatiert(`<div style="font-family:Arial,sans-serif">${Schema.html(s, this.m.fk).replace(/<div class="relation">/g, "<p>").replace(/<\/div>/g, "</p>")}</div>`, Schema.text(s, this.m.fk))
      ? "Schema kopiert – in Word bleiben die Unterstreichungen erhalten." : "Kopieren war nicht möglich.");
  },

  /* ---------- Dateien */
  exportBild() { return Kern.bildAus(zeichne(this.m, {})); },
  neu() {
    const los = () => this.aendere(() => { const fk = this.m.fk; this.m = leer(); this.m.fk = fk; this.auswahl = null; });
    if (!this.m.entitaeten.length) return los();
    Kern.dialog("Neues ER-Diagramm", "<p>Das aktuelle Diagramm wird geleert. Mit „Rückgängig“ holen Sie es zurück.</p>", [{ text: "Abbrechen" }, { text: "Leeren", primaer: true, aktion: los }]);
  },
  lade(d, meldung) {
    if (!d || (d.format !== FORMAT && d.format !== ALT_FORMAT)) throw new Error("Format");
    const neu = this.vervollstaendige(d);
    zeichne(neu, {}); Schema.erzeuge(neu);            // Probezeichnung: Fehler hier ändern noch nichts
    this.aendere(() => { this.m = neu; this.auswahl = null; });
    requestAnimationFrame(() => this.flaeche.einpassen());
    if (meldung) Kern.meldung(meldung);
  },
  async ladeAusLink() {
    const t = location.hash.match(/^#e=(.+)$/); if (!t) return;
    history.replaceState(null, "", location.pathname + location.search);
    let daten;
    try { daten = await Kern.dekodiere(t[1]); } catch (e) { Kern.meldung("Der Link enthält kein lesbares ER-Diagramm."); return; }
    Kern.linkOeffnen(!this.m.entitaeten.length, () => {
      try { this.lade(daten, "Geteiltes Diagramm geöffnet – „Rückgängig“ stellt Ihr vorheriges wieder her."); }
      catch (e) { Kern.meldung("Der Link enthält kein lesbares ER-Diagramm."); }
    });
  },
  async teile() {
    const link = location.origin + location.pathname + "#e=" + await Kern.kodiere(this.m);
    const ok = await Kern.kopiere(link);
    Kern.dialog("Link teilen", `<p>${ok ? "Der Link ist kopiert." : "Kopieren Sie den Link:"} Wer ihn öffnet, sieht dieses Diagramm.</p><textarea readonly rows="4" class="link-feld" aria-label="Link">${esc(link)}</textarea>` +
      `<p class="dezent klein">Das Diagramm steckt im Link selbst (nach dem #) und wird nie an den Server übertragen.</p>`, [{ text: "Schließen", primaer: true }]);
  },

  // Knöpfe, Auswahllisten und Tastenkürzel anmelden
  binde() {
    $("btn-entitaet").addEventListener("click", () => this.neueEntitaet());
    $("btn-attribut").addEventListener("click", () => { if (this.auswahl && !this.auswahl.startsWith("a:")) this.neuesAttribut(this.auswahl); });
    $("btn-verbinden").addEventListener("click", () => {
      this.modus = this.modus === "verbinden" ? "auswahl" : "verbinden";
      this.flaeche.setzeVerbindeVon(null);
      this.knoepfe();
      this.zeichneNur();
    });
    $("btn-loeschen").addEventListener("click", () => this.loesche());
    $("btn-rueck").addEventListener("click", () => this.verlauf.rueckgaengig());
    $("btn-vor").addEventListener("click", () => this.verlauf.wiederholen());
    $("btn-neu").addEventListener("click", () => this.neu());
    $("btn-oeffnen").addEventListener("click", async () => {
      const d = await Kern.oeffneDatei(".er,.json,application/json"); if (!d) return;
      try { this.lade(JSON.parse(d.text), `„${d.name}“ geöffnet.`); } catch (e) { Kern.meldung("Diese Datei ist kein ER-Diagramm dieses Editors."); }
    });
    $("btn-speichern").addEventListener("click", () => {
      const name = Kern.dateiname(this.m.titel || "er-diagramm", "er");
      Kern.speichereDatei(name, JSON.stringify(this.m, null, 1), "application/json");
    });
    $("beispiele").addEventListener("change", ev => {
      const b = Object.hasOwn(BEISPIELE, ev.target.value) ? BEISPIELE[ev.target.value] : null; ev.target.value = "";
      if (b) this.lade(JSON.parse(JSON.stringify(Object.assign(leer(), b, { fk: this.m.fk }))), "Beispiel geladen – „Rückgängig“ stellt Ihr Diagramm wieder her.");
    });
    $("btn-svg").addEventListener("click", () => Kern.exportiereSVG(this.exportBild().svg, Kern.dateiname(this.m.titel || "er-diagramm", "svg")));
    $("btn-png").addEventListener("click", async () => {
      const b = this.exportBild();
      try { await Kern.exportierePNG(b.svg, b.breite, b.hoehe, Kern.dateiname(this.m.titel || "er-diagramm", "png")); }
      catch (e) { Kern.meldung("PNG-Export war nicht möglich – bitte SVG verwenden."); }
    });
    $("btn-drucken").addEventListener("click", () => {
      const s = Schema.erzeuge(this.m);
      $("druck").innerHTML = this.exportBild().svg + `<div class="druck-schema">${Schema.html(s, this.m.fk)}</div>`; window.print();
    });
    $("btn-teilen").addEventListener("click", () => this.teile());
    $("zoom-plus").addEventListener("click", () => this.flaeche.zoom(1.25));
    $("zoom-minus").addEventListener("click", () => this.flaeche.zoom(0.8));
    $("zoom-passend").addEventListener("click", () => this.flaeche.einpassen());
    $("fk-art").addEventListener("change", ev => this.aendere(() => { this.m.fk = ev.target.value; }));
    $("btn-schema").addEventListener("click", () => this.kopiereSchema());
    $("sql-bereich").addEventListener("toggle", () => this.zeigeSchema());
    $("btn-sql").addEventListener("click", async () => {
      const kopiert = await Kern.kopiere($("sql-text").textContent);
      Kern.meldung(kopiert ? "SQL kopiert." : "Kopieren war nicht möglich.");
    });
    document.addEventListener("keydown", ev => {
      const imFeld = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName);
      const strg = ev.ctrlKey || ev.metaKey;
      if (imFeld || document.querySelector("dialog[open]")) return;
      if (strg && ev.key.toLowerCase() === "z") { ev.preventDefault(); ev.shiftKey ? this.verlauf.wiederholen() : this.verlauf.rueckgaengig(); }
      else if (strg && ev.key.toLowerCase() === "y") { ev.preventDefault(); this.verlauf.wiederholen(); }
      else if (ev.key === "Delete" || ev.key === "Backspace") { if (this.auswahl) { ev.preventDefault(); this.loesche(); } }
      else if (ev.key === "Escape") { this.modus = "auswahl"; this.flaeche.setzeVerbindeVon(null); this.waehle(null); }
    });
  }
};

document.addEventListener("DOMContentLoaded", () => App.init());
