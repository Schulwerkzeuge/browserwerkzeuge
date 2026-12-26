/* Automaten-Editor · Version 1.3.11 · SPDX-License-Identifier: Apache-2.0 · © 2026 St.-Antonius-Gymnasium Lüdinghausen
 * Endliche Automaten (DEA/NEA) zeichnen, Wörter Schritt für Schritt prüfen, Übergangstabelle,
 * Eigenschaften, reguläre Grammatik und Umwandlung NEA → DEA. Alles bleibt im Browser.
 * Technik: Zustände und Übergänge stehen als Listen im Modell. Logik rechnet ohne Oberfläche (Simulation mit Mengen
 * von Zuständen, ε-Hülle, Potenzmengenkonstruktion); App zeichnet als SVG und nutzt Kern.Flaeche zum Ziehen und Zoomen.
 */
"use strict";
const { $, esc } = Kern;
const SPEICHER = "browserwerkzeuge-automat";
const FORMAT = "browserwerkzeuge-automat";
const ALT_FORMAT = "anton-automat";                 // Dateien, Links und Speicher aus Version 1.x – werden weiter gelesen
const R = 24;                         // Radius eines Zustands
const EPS = "ε";
const SCHRIFT = 'font-family="Arial, Helvetica, sans-serif"';

const leer = () => ({ format: FORMAT, version: 1, titel: "", alphabet: "", zustaende: [], uebergaenge: [] });

/* ------------------------------------------------------------------ Logik */
const Logik = {
  zeichenVon: u => String(u.zeichen || "").split(",").map(z => z.trim()).filter(z => z.length).map(z => z === "eps" || z === "epsilon" ? EPS : z),
  alphabet(m) {
    if (String(m.alphabet || "").trim())
      return [...new Set(m.alphabet.split(",").map(z => z.trim()).filter(z => z && z !== EPS))];
    const menge = new Set();
    m.uebergaenge.forEach(u => this.zeichenVon(u).forEach(z => { if (z !== EPS) menge.add(z); }));
    return [...menge].sort();
  },
  start: m => m.zustaende.find(z => z.start),
  ziele(m, id, zeichen) {
    const aus = new Set();
    m.uebergaenge.forEach(u => { if (u.von === id && this.zeichenVon(u).includes(zeichen)) aus.add(u.nach); });
    return aus;
  },
  huelle(m, menge) {                   // ε-Hülle
    const stapel = [...menge], aus = new Set(menge);
    while (stapel.length) {
      const q = stapel.pop();
      this.ziele(m, q, EPS).forEach(p => { if (!aus.has(p)) { aus.add(p); stapel.push(p); } });
    }
    return aus;
  },
  hatEps(m) { return m.uebergaenge.some(u => this.zeichenVon(u).includes(EPS)); },
  name: (m, id) => (m.zustaende.find(z => z.id === id) || { name: "?" }).name,
  // Eigenschaften des Automaten: deterministisch? vollständig? Dazu Alphabet, fehlende Übergänge und Meldungen
  analyse(m) {
    const sigma = this.alphabet(m), meldungen = [];
    const start = this.start(m);
    let det = !!start, voll = !!start;
    if (!start) meldungen.push("Es ist kein Startzustand festgelegt.");
    if (m.zustaende.filter(z => z.start).length > 1) { det = false; meldungen.push("Es gibt mehr als einen Startzustand."); }
    if (this.hatEps(m)) { det = false; meldungen.push("Es gibt ε-Übergänge."); }
    const fehlend = [];
    m.zustaende.forEach(z => sigma.forEach(a => {
      const n = this.ziele(m, z.id, a).size;
      if (n > 1) { det = false; meldungen.push(`${z.name} hat für „${a}“ ${n} Übergänge.`); }
      if (n === 0) { voll = false; fehlend.push({ id: z.id, name: z.name, a }); }
    }));
    m.uebergaenge.forEach(u => this.zeichenVon(u).forEach(z => {
      if (z !== EPS && [...z].length > 1) meldungen.push(`„${z}“ ist mehr als ein Zeichen – Wörter werden Zeichen für Zeichen gelesen.`);
    }));
    // Erreichbarkeit
    const erreicht = new Set(start ? [start.id] : []), stapel = [...erreicht];
    while (stapel.length) {
      const q = stapel.pop();
      m.uebergaenge.forEach(u => {
        if (u.von === q && this.zeichenVon(u).length && !erreicht.has(u.nach)) { erreicht.add(u.nach); stapel.push(u.nach); }
      });
    }
    const namen = m.zustaende.map(z => z.name), doppelt = [...new Set(namen.filter((n, i) => namen.indexOf(n) !== i))];
    if (doppelt.length) meldungen.push(`Zustandsnamen kommen doppelt vor: ${doppelt.join(", ")} – Tabelle und Grammatik werden dadurch mehrdeutig.`);
    if (String(m.alphabet || "").trim()) {
      const fremd = new Set();
      m.uebergaenge.forEach(u => this.zeichenVon(u).forEach(c => { if (c !== EPS && !sigma.includes(c)) fremd.add(c); }));
      if (fremd.size) meldungen.push(`Zeichen außerhalb von Σ: ${[...fremd].join(", ")} – sie werden beim Prüfen gelesen, bei der Umwandlung in einen DEA aber nicht berücksichtigt.`);
    }
    const unerreichbar = m.zustaende.filter(z => !erreicht.has(z.id)).map(z => z.name);
    return { sigma, det, voll, fehlend, unerreichbar, meldungen: [...new Set(meldungen)] };
  },
  // Wort prüfen: liefert alle Schritte
  lauf(m, wort) {
    const start = this.start(m);
    const zeichen = wort === EPS ? [] : [...wort];
    const schritte = [];
    let aktuell = start ? this.huelle(m, new Set([start.id])) : new Set();
    schritte.push({ pos: 0, aktuell: new Set(aktuell), kanten: new Set() });
    for (let i = 0; i < zeichen.length && aktuell.size; i++) {
      const kanten = new Set(), neu = new Set();
      m.uebergaenge.forEach(u => {
        if (aktuell.has(u.von) && this.zeichenVon(u).includes(zeichen[i])) { kanten.add(u.id); neu.add(u.nach); }
      });
      aktuell = this.huelle(m, neu);
      schritte.push({ pos: i + 1, aktuell: new Set(aktuell), kanten });
    }
    const ende = schritte[schritte.length - 1];
    const fertig = ende.pos === zeichen.length;
    const akzeptiert = fertig && [...ende.aktuell].some(id => (m.zustaende.find(z => z.id === id) || {}).ende);
    return { zeichen, schritte, akzeptiert, haengen: !ende.aktuell.size, start: !!start };
  },
  // Potenzmengenkonstruktion
  alsDEA(m) {
    const sigma = this.alphabet(m), start = this.start(m);
    if (!start) return null;
    const schluessel = s => [...s].sort().join("|");
    const namen = s => s.size ? "{" + [...s].map(id => this.name(m, id)).sort().join(",") + "}" : "∅";
    const q0 = this.huelle(m, new Set(m.zustaende.filter(z => z.start).map(z => z.id)));
    const neu = leer(); neu.titel = (m.titel ? m.titel + " – " : "") + "DEA"; neu.alphabet = sigma.join(",");
    const karte = new Map(), warte = [q0], ebene = new Map([[schluessel(q0), 0]]);
    let nr = 0;
    const hole = s => {
      const k = schluessel(s);
      if (!karte.has(k)) {
        karte.set(k, { id: "z" + (++nr), name: namen(s), x: 0, y: 0, start: false,
          ende: [...s].some(id => (m.zustaende.find(z => z.id === id) || {}).ende), menge: s });
        neu.zustaende.push(karte.get(k));
      }
      return karte.get(k);
    };
    hole(q0).start = true;
    const kantenZeichen = new Map();
    while (warte.length) {
      if (neu.zustaende.length > 256) return { zuGross: true };
      const s = warte.shift(), z = hole(s);
      sigma.forEach(a => {
        const ziel = new Set();
        s.forEach(q => this.ziele(m, q, a).forEach(p => ziel.add(p)));
        const t = this.huelle(m, ziel), k = schluessel(t), istNeu = !karte.has(k);
        const zz = hole(t);
        if (istNeu) { warte.push(t); ebene.set(k, (ebene.get(schluessel(s)) || 0) + 1); }
        const kk = z.id + ">" + zz.id;
        kantenZeichen.set(kk, [...(kantenZeichen.get(kk) || []), a]);
      });
    }
    let u = 0;
    kantenZeichen.forEach((zeichen, kk) => {
      const [von, nach] = kk.split(">");
      neu.uebergaenge.push({ id: "u" + (++u), von, nach, zeichen: zeichen.join(",") });
    });
    // einfache Anordnung: Spalten nach Abstand vom Start
    const spalten = new Map();
    neu.zustaende.forEach(z => {
      const e = ebene.get(schluessel(z.menge)) || 0;
      spalten.set(e, (spalten.get(e) || 0) + 1);
      z.x = 80 + e * 170;
      z.y = 80 + (spalten.get(e) - 1) * 130 + (e % 2) * 40;
      delete z.menge;
    });
    return neu;
  },
  grammatik(m) {
    const a = this.analyse(m), start = this.start(m);
    if (!start) return "Es ist kein Startzustand festgelegt.";
    const zeilen = m.zustaende.map(z => {
      const rechts = [];
      m.uebergaenge.filter(u => u.von === z.id).forEach(u =>
        this.zeichenVon(u).forEach(c => rechts.push(c === EPS ? this.name(m, u.nach) : c + " " + this.name(m, u.nach))));
      if (z.ende) rechts.push(EPS);
      return rechts.length ? `${z.name} → ${rechts.join(" | ")}` : null;
    }).filter(Boolean);
    return `G = (N, T, P, S)\nN = {${m.zustaende.map(z => z.name).join(", ")}}\nT = {${a.sigma.join(", ")}}\nS = ${start.name}\nP:\n  ` + zeilen.join("\n  ") +
      (this.hatEps(m) ? "\n\nHinweis: ε-Übergänge ergeben Kettenregeln (A → B). Für eine streng rechtslineare Grammatik zuerst in einen DEA umwandeln." : "");
  }
};

/* ------------------------------------------------------------------ Zeichnen */
function pfeilspitze(x, y, wx, wy, klasse) {            // Spitze bei (x,y), Richtung (wx,wy)
  const l = Math.hypot(wx, wy) || 1, ux = wx / l, uy = wy / l, b = 11, h = 5;
  const p = [[x, y], [x - ux * b - uy * h, y - uy * b + ux * h], [x - ux * b + uy * h, y - uy * b - ux * h]];
  return `<polygon points="${p.map(q => q.map(v => v.toFixed(1)).join(",")).join(" ")}" fill="#000" class="${klasse}"/>`;
}
function beschriftung(x, y, text, klasse = "a-text") {
  return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" ${SCHRIFT} font-size="15" text-anchor="middle" dominant-baseline="middle" fill="#000" stroke="#fff" stroke-width="4" paint-order="stroke" stroke-linejoin="round" class="${klasse}">${esc(text)}</text>`;
}

function zeichne(m, zustand) {                              // zustand: {auswahl, aktiv:Set, kanten:Set, verbindeVon}
  const z = zustand || {}, aktiv = z.aktiv || new Set(), kanten = z.kanten || new Set();
  const pos = new Map(m.zustaende.map(q => [q.id, q]));
  const teile = [];
  // Übergänge
  m.uebergaenge.forEach(u => {
    const a = pos.get(u.von), b = pos.get(u.nach);
    if (!a || !b) return;
    const markiert = z.auswahl === "u:" + u.id, benutzt = kanten.has(u.id);
    const kl = "a-kante" + (markiert ? " markiert" : "") + (benutzt ? " benutzt" : "");
    const text = Logik.zeichenVon(u).join(", ") || "?";
    let pfad, spitze, lx, ly;
    if (a === b) {                                     // Schleife
      const w = ((u.winkel ?? -90) * Math.PI) / 180, s1 = w - 0.55, s2 = w + 0.55;
      const p1 = [a.x + R * Math.cos(s1), a.y + R * Math.sin(s1)], p2 = [a.x + R * Math.cos(s2), a.y + R * Math.sin(s2)];
      const c1 = [a.x + 3.3 * R * Math.cos(s1 - 0.3), a.y + 3.3 * R * Math.sin(s1 - 0.3)];
      const c2 = [a.x + 3.3 * R * Math.cos(s2 + 0.3), a.y + 3.3 * R * Math.sin(s2 + 0.3)];
      pfad = `M${p1[0].toFixed(1)} ${p1[1].toFixed(1)} C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
      spitze = pfeilspitze(p2[0], p2[1], p2[0] - c2[0], p2[1] - c2[1], kl);
      lx = a.x + 3.05 * R * Math.cos(w); ly = a.y + 3.05 * R * Math.sin(w);
    } else {
      const gegen = m.uebergaenge.some(v => v.von === u.nach && v.nach === u.von);
      const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
      if (gegen || u.bogen) {
        const k = 34, mx = (a.x + b.x) / 2 + nx * k, my = (a.y + b.y) / 2 + ny * k;
        const rich = (p, q) => { const d = Math.hypot(q[0] - p.x, q[1] - p.y) || 1; return [p.x + (q[0] - p.x) / d * R, p.y + (q[1] - p.y) / d * R]; };
        const s = rich(a, [mx, my]), e = rich(b, [mx, my]);
        pfad = `M${s[0].toFixed(1)} ${s[1].toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${e[0].toFixed(1)} ${e[1].toFixed(1)}`;
        spitze = pfeilspitze(e[0], e[1], e[0] - mx, e[1] - my, kl);
        lx = 0.25 * s[0] + 0.5 * mx + 0.25 * e[0] + nx * 13; ly = 0.25 * s[1] + 0.5 * my + 0.25 * e[1] + ny * 13;
      } else {
        const ux = dx / l, uy = dy / l, s = [a.x + ux * R, a.y + uy * R], e = [b.x - ux * R, b.y - uy * R];
        pfad = `M${s[0].toFixed(1)} ${s[1].toFixed(1)} L${e[0].toFixed(1)} ${e[1].toFixed(1)}`;
        spitze = pfeilspitze(e[0], e[1], ux, uy, kl);
        const seite = ny > 0.2 || (Math.abs(ny) <= 0.2 && nx < 0) ? -1 : 1;  // Beschriftung möglichst oberhalb
        lx = (a.x + b.x) / 2 + nx * 13 * seite; ly = (a.y + b.y) / 2 + ny * 13 * seite;
      }
    }
    teile.push(`<g data-ziel="u:${u.id}"><path d="${pfad}" fill="none" stroke="transparent" stroke-width="16" class="a-treffer"/>` +
      `<path d="${pfad}" fill="none" stroke="#000" stroke-width="1.6" class="${kl}"/>${spitze}${beschriftung(lx, ly, text, "a-text" + (markiert || benutzt ? " hervor" : ""))}</g>`);
  });
  // Zustände
  m.zustaende.forEach(q => {
    const kl = "a-zustand"
      + (z.auswahl === "z:" + q.id ? " markiert" : "")
      + (aktiv.has(q.id) ? " aktiv" : "")
      + (z.verbindeVon === "z:" + q.id ? " verbinde" : "");
    let s = `<g data-ziel="z:${q.id}" data-knoten data-ziehbar>`;
    if (q.start) {
      s += `<line x1="${q.x - R - 34}" y1="${q.y}" x2="${q.x - R - 2}" y2="${q.y}" stroke="#000" stroke-width="1.6" class="a-kante"/>` + pfeilspitze(q.x - R - 1, q.y, 1, 0, "a-kante");
    }
    s += `<circle cx="${q.x}" cy="${q.y}" r="${R}" fill="#fff" stroke="#000" stroke-width="1.6" class="${kl}"/>`;
    if (q.ende) s += `<circle cx="${q.x}" cy="${q.y}" r="${R - 4.5}" fill="none" stroke="#000" stroke-width="1.4" class="a-ring"/>`;
    const gr = q.name.length > 4 ? 12 : 15;
    s += `<text x="${q.x}" y="${q.y}" ${SCHRIFT} font-size="${gr}" text-anchor="middle" dominant-baseline="central" fill="#000" class="a-name">${esc(q.name)}</text></g>`;
    teile.push(s);
  });
  const sel = m.zustaende.find(q => z.auswahl === "z:" + q.id);
  const f = v => v.toFixed(1);
  if (sel) {
    const abstand = (R * 0.72 + 12) * Math.min(Math.max(1, 1 / (z.skala || 1)), 1.6);
    teile.push(Kern.griff("z:" + sel.id, sel.x + abstand, sel.y - abstand, z.skala || 1));
  }
  if (m.titel.trim()) {
    const minX = Math.min(...m.zustaende.map(q => q.x - R - 40), 0), minY = Math.min(...m.zustaende.map(q => q.y - R), 0);
    teile.push(`<text x="${minX}" y="${minY - 34}" ${SCHRIFT} font-size="16" font-weight="bold" fill="#000" class="a-titel">${esc(m.titel)}</text>`);
  }
  return teile.join("");
}

/* ------------------------------------------------------------------ Beispiele */
const Z = (id, name, x, y, start = false, ende = false) => ({ id, name, x, y, start, ende });
const U = (id, von, nach, zeichen, mehr = {}) => Object.assign({ id, von, nach, zeichen }, mehr);
const BEISPIELE = {
  gerade: { titel: "Gerade Anzahl von a", alphabet: "a,b",
    zustaende: [Z("z1", "q0", 120, 140, true, true), Z("z2", "q1", 320, 140)],
    uebergaenge: [U("u1", "z1", "z2", "a"), U("u2", "z2", "z1", "a"), U("u3", "z1", "z1", "b"), U("u4", "z2", "z2", "b")] },
  endetab: { titel: "Endet auf ab (NEA)", alphabet: "a,b",
    zustaende: [Z("z1", "q0", 120, 160, true), Z("z2", "q1", 290, 160), Z("z3", "q2", 460, 160, false, true)],
    uebergaenge: [U("u1", "z1", "z1", "a,b"), U("u2", "z1", "z2", "a"), U("u3", "z2", "z3", "b")] },
  drei: { titel: "Binärzahl durch 3 teilbar", alphabet: "0,1",
    zustaende: [Z("z1", "r0", 120, 160, true, true), Z("z2", "r1", 300, 160), Z("z3", "r2", 480, 160)],
    uebergaenge: [U("u1", "z1", "z1", "0"), U("u2", "z1", "z2", "1"), U("u3", "z2", "z1", "1"), U("u4", "z2", "z3", "0"),
                  U("u5", "z3", "z2", "0"), U("u6", "z3", "z3", "1")] },
  ampel: { titel: "Kennwort „ja“ erkennen (mit Fehlerzustand)", alphabet: "j,a,n",
    zustaende: [Z("z1", "s", 110, 150, true), Z("z2", "j", 270, 150), Z("z3", "ja", 430, 150, false, true), Z("z4", "F", 270, 300)],
    uebergaenge: [U("u1", "z1", "z2", "j"), U("u2", "z2", "z3", "a"), U("u3", "z1", "z4", "a,n"), U("u4", "z2", "z4", "j,n"),
                  U("u5", "z3", "z4", "j,a,n"), U("u6", "z4", "z4", "j,a,n", { winkel: 90 })] }
};

/* ------------------------------------------------------------------ Anwendung */
const App = {
  m: leer(), auswahl: null, modus: "auswahl", sim: null,

  // Start: Gespeichertes laden, Zeichenfläche (Ziehen, Zoomen, Verbinden, Tastatur) einrichten, Link prüfen
  init() {
    Kern.design("btn-design");
    this.verlauf = new Kern.Verlauf(() => JSON.stringify(this.m), s => {
      this.m = JSON.parse(s);
      this.pruefeAuswahl();
      this.stoppeSim();
      this.aktualisiere();
    });
    const g = Kern.speicher.lies(SPEICHER);
    if (g && (g.format === FORMAT || g.format === ALT_FORMAT)) this.m = this.vervollstaendige(g);
    this.flaeche = new Kern.Flaeche($("zeichnung"), {
      modus: () => this.modus,
      onKlick: z => { this.waehle(z ? z.id : null); },
      onDoppel: (z, p) => {
        if (!z) { this.neuerZustand(p.x, p.y); return; }
        this.waehle(z.id); const f = $("eigenschaften").querySelector("input"); if (f) { f.focus(); f.select(); }
      },
      onZiehStart: () => this.verlauf.merke(),
      onZiehen: (z, dx, dy) => {
        const q = this.zustand(z.id); if (!q) return;
        q.x += dx; q.y += dy; this.zeichneNur();
      },
      onZiehEnde: () => { this.m.zustaende.forEach(q => { q.x = Math.round(q.x); q.y = Math.round(q.y); }); this.speichere(); this.knoepfe(); },
      onVerbinde: (von, nach) => this.verbinde(von, nach),
      onVerbindeStart: () => this.zeichneNur(),
      beschreibe: zid => {                       // für Screenreader bei Tastaturbedienung
        const q = this.zustand(zid);
        if (q) return `Zustand ${q.name || "ohne Namen"}${q.start ? ", Startzustand" : ""}${q.ende ? ", Endzustand" : ""}`;
        const u = zid && zid.startsWith("u:") ? this.m.uebergaenge.find(x => x.id === zid.slice(2)) : null;
        return u ? `Übergang ${Logik.name(this.m, u.von)} nach ${Logik.name(this.m, u.nach)}, Zeichen ${u.zeichen || "keine"}` : "";
      },
      onZoom: () => { if (this.auswahl && this.auswahl.startsWith("z:")) this.zeichneNur(); }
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
    m.titel = P.text(d.titel); m.alphabet = P.text(d.alphabet);
    const ids = new Set();
    m.zustaende = P.liste(d.zustaende).filter(q => P.id(q.id) && !ids.has(q.id) && ids.add(q.id)).slice(0, 500)
      .map(q => ({ id: q.id, name: P.text(q.name).slice(0, 40), x: P.zahl(q.x), y: P.zahl(q.y), start: !!q.start, ende: !!q.ende }));
    const uids = new Set();
    m.uebergaenge = P.liste(d.uebergaenge).filter(u => P.id(u.id) && !uids.has(u.id) && uids.add(u.id) && ids.has(u.von) && ids.has(u.nach)).slice(0, 2000)
      .map(u => Object.assign({ id: u.id, von: u.von, nach: u.nach, zeichen: P.text(u.zeichen).slice(0, 200) },
        u.winkel != null ? { winkel: P.zahl(u.winkel, -90, -360, 360) } : {}, u.bogen ? { bogen: true } : {}));
    return m;
  },
  zustand(zid) { return zid && zid.startsWith("z:") ? this.m.zustaende.find(q => q.id === zid.slice(2)) : null; },
  kante(zid) { return zid && zid.startsWith("u:") ? this.m.uebergaenge.find(u => u.id === zid.slice(2)) : null; },
  neueId(praefix, liste) { let n = 1; while (liste.some(x => x.id === praefix + n)) n++; return praefix + n; },
  pruefeAuswahl() { if (this.auswahl && !this.zustand(this.auswahl) && !this.kante(this.auswahl)) this.auswahl = null; },

  aendere(f) { this.verlauf.merke(); f(); this.stoppeSim(); this.aktualisiere(); },
  speichere() { Kern.speicher.schreib(SPEICHER, this.m); },

  zeichneNur() {
    const s = this.sim && this.sim.ergebnis.schritte[this.sim.schritt];
    this.flaeche.inhalt(zeichne(this.m, { auswahl: this.auswahl, aktiv: s ? s.aktuell : null, kanten: s ? s.kanten : null,
      verbindeVon: this.flaeche.verbindeVon ? this.flaeche.verbindeVon.id : null, skala: this.flaeche.s }));
    $("modus-hinweis").hidden = this.modus !== "verbinden" && !this.flaeche.verbindeVon;
    $("modus-hinweis").textContent = this.flaeche.verbindeVon ? "Jetzt den Zielzustand antippen" : "Übergang: von Zustand zu Zustand ziehen oder nacheinander antippen";
  },

  aktualisiere() {
    this.zeichneNur();
    this.zeigeEigenschaften();
    this.zeigeAnalyse();
    this.zeigeSim();
    this.knoepfe();
    this.speichere();
  },

  knoepfe() {
    $("btn-loeschen").disabled = !this.auswahl;
    $("btn-rueck").disabled = !this.verlauf.zurueck.length;
    $("btn-vor").disabled = !this.verlauf.vor.length;
    $("btn-verbinden").classList.toggle("aktiv", this.modus === "verbinden");
  },

  waehle(zid) { this.auswahl = zid; this.zeichneNur(); this.zeigeEigenschaften(); this.knoepfe(); },

  /* ---------- Bearbeiten */
  naechsterName() { let n = 0; while (this.m.zustaende.some(q => q.name === "q" + n)) n++; return "q" + n; },
  neuerZustand(x, y) {
    if (x === undefined) {
      const mi = this.flaeche.mitte(); x = mi.x; y = mi.y;
      while (this.m.zustaende.some(q => Math.hypot(q.x - x, q.y - y) < 2.5 * R)) { x += 70; if (x > mi.x + 400) { x = mi.x - 140; y += 90; } }
    }
    const q = {
      id: this.neueId("z", this.m.zustaende), name: this.naechsterName(), x: Math.round(x), y: Math.round(y),
      start: !this.m.zustaende.length, ende: false
    };
    this.aendere(() => { this.m.zustaende.push(q); this.auswahl = "z:" + q.id; });
  },
  verbinde(von, nach) {
    this.modus = "auswahl";                       // Verbinden gilt nur für einen Übergang
    const a = this.zustand(von), b = this.zustand(nach);
    if (!a || !b) return;
    const da = this.m.uebergaenge.find(u => u.von === a.id && u.nach === b.id);
    if (da) { this.waehle("u:" + da.id); Kern.meldung("Diesen Übergang gibt es schon – weitere Zeichen mit Komma ergänzen."); }
    else {
      const u = { id: this.neueId("u", this.m.uebergaenge), von: a.id, nach: b.id, zeichen: "" };
      this.aendere(() => { this.m.uebergaenge.push(u); this.auswahl = "u:" + u.id; });
    }
    const f = $("eigenschaften").querySelector("input"); if (f) f.focus();
  },
  loesche() {
    const q = this.zustand(this.auswahl), u = this.kante(this.auswahl);
    if (!q && !u) return;
    this.aendere(() => {
      if (q) {
        this.m.zustaende = this.m.zustaende.filter(x => x !== q);
        this.m.uebergaenge = this.m.uebergaenge.filter(x => x.von !== q.id && x.nach !== q.id);
      }
      if (u) this.m.uebergaenge = this.m.uebergaenge.filter(x => x !== u);
      this.auswahl = null;
    });
  },

  /* ---------- Eigenschaften */
  feld(text, wert, setzen, hinweis = "", art = "input") {
    const h = document.createElement("div"); h.className = "feld";
    const id = "f" + Math.random().toString(36).slice(2, 8);
    const eingabe = art === "textarea"
      ? `<textarea id="${id}" rows="5" spellcheck="false"></textarea>`
      : `<input id="${id}" type="text" spellcheck="false" autocomplete="off">`;
    h.innerHTML = `<label for="${id}">${esc(text)}</label>${eingabe}${hinweis ? `<small class="dezent">${hinweis}</small>` : ""}`;
    const e = h.querySelector("input,textarea"); e.value = wert || "";
    let gemerkt = false;
    e.addEventListener("focus", () => { gemerkt = false; this.letztesFeld = e; });
    e.addEventListener("input", () => {
      if (!gemerkt) { this.verlauf.merke(); gemerkt = true; }
      setzen(e.value);
      this.stoppeSim();
      this.zeichneNur();
      this.zeigeAnalyse();
      this.zeigeSim();
      this.knoepfe();
      this.speichere();
    });
    e.addEventListener("keydown", ev => { if (ev.key === "Enter" && art === "input") { ev.preventDefault(); e.blur(); } });
    return h;
  },
  haken(text, wert, setzen) {
    const l = document.createElement("label"); l.className = "haken";
    l.innerHTML = `<input type="checkbox" ${wert ? "checked" : ""}> ${esc(text)}`;
    l.querySelector("input").addEventListener("change", ev => this.aendere(() => setzen(ev.target.checked)));
    return l;
  },
  knopf(text, aktion, klasse = "") {
    const b = document.createElement("button"); b.type = "button"; b.textContent = text; if (klasse) b.className = klasse;
    b.addEventListener("click", aktion); return b;
  },

  // Seitenleiste passend zur Auswahl: Zustand (Name, Start, Ende), Übergang (Zeichen) oder der ganze Automat
  zeigeEigenschaften() {
    const p = $("eigenschaften"); p.innerHTML = "";
    const h = document.createElement("h2"); p.appendChild(h);
    const q = this.zustand(this.auswahl), u = this.kante(this.auswahl);
    if (q) {
      h.textContent = "Zustand";
      p.appendChild(this.feld("Name", q.name, v => { q.name = v; }));
      p.appendChild(this.haken("Startzustand", q.start, v => { this.m.zustaende.forEach(x => { x.start = false; }); q.start = v; }));
      p.appendChild(this.haken("Endzustand (akzeptierend)", q.ende, v => { q.ende = v; }));
      const z = document.createElement("div"); z.className = "zeile";
      z.appendChild(this.knopf("Übergang von hier …", () => { this.flaeche.setzeVerbindeVon({ id: "z:" + q.id }); this.knoepfe(); this.zeichneNur(); }));
      z.appendChild(this.knopf("Löschen", () => this.loesche()));
      p.appendChild(z);
    } else if (u) {
      h.textContent = `Übergang ${Logik.name(this.m, u.von)} → ${Logik.name(this.m, u.nach)}`;
      p.appendChild(this.feld("Zeichen", u.zeichen, v => { u.zeichen = v; }, "mehrere mit Komma: a, b · leeres Wort: ε"));
      const z = document.createElement("div"); z.className = "zeile";
      z.appendChild(this.knopf("ε einfügen", () => {
        const f = p.querySelector("input"); f.focus();
        f.value = f.value.trim() ? f.value.replace(/\s*$/, "") + ", ε" : "ε"; f.dispatchEvent(new Event("input"));
      }));
      if (u.von === u.nach) {
        const s = document.createElement("select");
        const gewaehlt = String(u.winkel ?? -90);
        [["-90", "Schleife oben"], ["90", "unten"], ["180", "links"], ["0", "rechts"]]
          .forEach(([w, t]) => s.add(new Option(t, w, false, gewaehlt === w)));
        s.addEventListener("change", () => this.aendere(() => { u.winkel = +s.value; }));
        z.appendChild(s);
      } else if (!this.m.uebergaenge.some(v => v.von === u.nach && v.nach === u.von)) {
        z.appendChild(this.haken("gebogen", !!u.bogen, v => { u.bogen = v; }));
      }
      z.appendChild(this.knopf("Löschen", () => this.loesche()));
      p.appendChild(z);
    } else {
      h.textContent = "Automat";
      p.appendChild(this.feld("Titel", this.m.titel, v => { this.m.titel = v; }));
      p.appendChild(this.feld("Alphabet Σ", this.m.alphabet, v => { this.m.alphabet = v; }, "z. B. a, b – leer lassen: aus den Übergängen"));
      const t = document.createElement("p"); t.className = "dezent klein";
      t.innerHTML = "Doppelt auf die Fläche tippen: neuer Zustand. Zustand antippen: bearbeiten, ziehen: verschieben. " +
        "Übergang: Zustand antippen und am blauen Pfeil zum Zielzustand ziehen – oder Pfeil und Ziel nacheinander antippen.";
      p.appendChild(t);
    }
  },

  /* ---------- Simulation */
  stoppeSim() { this.sim = null; },
  starteSim() {
    const wort = $("wort").value.trim();
    this.sim = { wort, ergebnis: Logik.lauf(this.m, wort), schritt: 0 };
  },
  simSchritt(r) {
    if (!this.sim || this.sim.wort !== $("wort").value.trim()) {
      this.starteSim();
      if (r === 1) { this.zeichneNur(); this.zeigeSim(); return; }       // erst die Startkonfiguration zeigen
    }
    const n = this.sim.ergebnis.schritte.length - 1;
    this.sim.schritt = r === "anfang" ? 0 : r === "ende" ? n : Math.max(0, Math.min(n, this.sim.schritt + r));
    this.zeichneNur(); this.zeigeSim();
  },
  // Stand der Wortprüfung: Band mit gelesenen Zeichen, aktuelle Zustandsmenge, am Ende akzeptiert oder nicht
  zeigeSim() {
    const aus = $("sim-ausgabe");
    if (!this.sim) { aus.innerHTML = '<span class="dezent">Wort eingeben und prüfen – oder Schritt für Schritt durchlaufen.</span>'; return; }
    const e = this.sim.ergebnis, s = e.schritte[this.sim.schritt], letzter = this.sim.schritt === e.schritte.length - 1;
    const zeichen = e.zeichen.map((c, i) => `<span class="${i < s.pos ? "gelesen" : i === s.pos ? "naechstes" : ""}">${esc(c)}</span>`).join("") || `<span class="naechstes">${EPS}</span>`;
    const menge = [...s.aktuell].map(id => Logik.name(this.m, id)).sort();
    let status = `<div class="band">${zeichen}</div><div>Schritt ${this.sim.schritt} von ${e.schritte.length - 1} · ` +
      (menge.length === 1 ? `Zustand <strong>${esc(menge[0])}</strong>` : menge.length ? `Zustände <strong>{${esc(menge.join(", "))}}</strong>` : "<strong>kein Zustand</strong>") + "</div>";
    if (letzter) {
      status += !e.start ? '<div class="ergebnis schlecht">Kein Startzustand festgelegt.</div>' :
        e.akzeptiert ? '<div class="ergebnis gut">Das Wort wird akzeptiert.</div>' :
        e.haengen && s.pos > 0 ? `<div class="ergebnis schlecht">Kein Übergang für „${esc(e.zeichen[s.pos - 1])}“ – das Wort wird nicht akzeptiert.</div>` :
        '<div class="ergebnis schlecht">Das Wort wird nicht akzeptiert (kein Endzustand erreicht).</div>';
    }
    aus.innerHTML = status;
  },
  mehrfach() {
    const woerter = $("woerter").value.split("\n").map(w => w.trim()).filter(w => w.length);
    if (!woerter.length) { $("mehrfach-ausgabe").innerHTML = ""; return; }
    $("mehrfach-ausgabe").innerHTML = '<table class="tabelle"><tr><th>Wort</th><th>Ergebnis</th></tr>' +
      woerter.map(w => { const r = Logik.lauf(this.m, w); return `<tr><td class="mono">${esc(w)}</td><td class="${r.akzeptiert ? "gut" : "schlecht"}">${r.akzeptiert ? "akzeptiert" : "nicht akzeptiert"}</td></tr>`; }).join("") + "</table>";
  },

  /* ---------- Analyse */
  tabelle() {
    const a = Logik.analyse(this.m), spalten = [...a.sigma, ...(Logik.hatEps(this.m) ? [EPS] : [])];
    const zielText = (q, c) => {
      const z = [...Logik.ziele(this.m, q.id, c)].map(id => Logik.name(this.m, id));
      if (!z.length) return "–";
      return z.length > 1 ? "{" + z.join(", ") + "}" : z[0];
    };
    const zeilen = this.m.zustaende.map(q => [
      ((q.start ? "→" : "") + (q.ende ? "*" : "") + " " + q.name).trim(),
      ...spalten.map(c => zielText(q, c))
    ]);
    return { kopf: ["δ", ...spalten], zeilen };
  },
  // Bereich „Analyse“: Übergangstabelle, Eigenschaften und reguläre Grammatik (nur, wenn er aufgeklappt ist)
  zeigeAnalyse() {
    if (!$("analyse").open) return;
    const a = Logik.analyse(this.m), t = this.tabelle(), start = Logik.start(this.m);
    const ende = this.m.zustaende.filter(q => q.ende).map(q => q.name);
    $("tabelle").innerHTML = this.m.zustaende.length ? `<table class="tabelle"><tr>${t.kopf.map(k => `<th>${esc(k)}</th>`).join("")}</tr>` +
      t.zeilen.map(z => `<tr>${z.map((c, i) => i ? `<td>${esc(c)}</td>` : `<th>${esc(c)}</th>`).join("")}</tr>`).join("") + "</table><p class=\"hinweis\">→ Startzustand · * Endzustand</p>" : "";
    const fehlend = esc(a.fehlend.slice(0, 12).map(x => x.name + "/" + x.a).join(", ")) + (a.fehlend.length > 12 ? " …" : "");
    $("eigenschaften-automat").innerHTML =
      `<li>${a.det ? "✔ deterministisch (DEA)" : "✘ nicht deterministisch (NEA)"}</li>` +
      `<li>${a.voll ? "✔ vollständig" : `✘ unvollständig – es fehlen: ${fehlend}`}</li>` +
      (a.unerreichbar.length ? `<li>✘ nicht erreichbar: ${esc(a.unerreichbar.join(", "))}</li>` : "<li>✔ alle Zustände erreichbar</li>") +
      a.meldungen.map(t => `<li class="dezent">${esc(t)}</li>`).join("");
    $("formal").textContent = `A = (Q, Σ, δ, q₀, F)\nQ = {${this.m.zustaende.map(q => q.name).join(", ")}}\nΣ = {${a.sigma.join(", ")}}\n` +
      `q₀ = ${start ? start.name : "–"}\nF = {${ende.join(", ")}}\nδ: siehe Übergangstabelle`;
    $("grammatik").textContent = Logik.grammatik(this.m);
    $("btn-dea").disabled = a.det || !start;
    $("btn-vervollstaendigen").disabled = a.voll || !a.sigma.length || !this.m.zustaende.length;
  },
  // Fehlende Übergänge zu einem neuen Fangzustand F führen, der alle Zeichen auf sich selbst lenkt
  vervollstaendigen() {
    const a = Logik.analyse(this.m);
    this.aendere(() => {
      const xs = this.m.zustaende.map(q => q.x), ys = this.m.zustaende.map(q => q.y);
      let name = "F", i = 1; while (this.m.zustaende.some(q => q.name === name)) name = "F" + i++;
      const f = {
        id: this.neueId("z", this.m.zustaende), name,
        x: Math.round((Math.min(...xs) + Math.max(...xs)) / 2), y: Math.max(...ys) + 150, start: false, ende: false
      };
      this.m.zustaende.push(f);
      const proZustand = new Map();
      a.fehlend.forEach(x => proZustand.set(x.id, [...(proZustand.get(x.id) || []), x.a]));
      proZustand.forEach((cs, id) => this.m.uebergaenge.push({ id: this.neueId("u", this.m.uebergaenge), von: id, nach: f.id, zeichen: cs.join(",") }));
      this.m.uebergaenge.push({ id: this.neueId("u", this.m.uebergaenge), von: f.id, nach: f.id, zeichen: a.sigma.join(","), winkel: 90 });
      this.auswahl = "z:" + f.id;
    });
    Kern.meldung("Fehlerzustand ergänzt – „Rückgängig“ macht es rückgängig.");
  },
  inDEA() {
    const d = Logik.alsDEA(this.m);
    if (!d) return;
    if (d.zuGross) { Kern.meldung("Der DEA hätte mehr als 256 Zustände – die Umwandlung wurde abgebrochen."); return; }
    this.aendere(() => { this.m = d; this.auswahl = null; });
    requestAnimationFrame(() => this.flaeche.einpassen());
    Kern.meldung("In einen DEA umgewandelt (Potenzmengenkonstruktion). „Rückgängig“ zeigt wieder den NEA.");
  },
  async kopiereTabelle() {
    const t = this.tabelle();
    const html = `<table border="1" cellpadding="4" style="border-collapse:collapse"><tr>${t.kopf.map(k => `<th>${esc(k)}</th>`).join("")}</tr>${t.zeilen.map(z => `<tr>${z.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</table>`;
    const text = [t.kopf, ...t.zeilen].map(z => z.join("\t")).join("\n");
    Kern.meldung(await Kern.kopiereFormatiert(html, text) ? "Tabelle kopiert – z. B. in Word einfügen." : "Kopieren war nicht möglich.");
  },

  /* ---------- Dateien */
  exportBild() { return Kern.bildAus(zeichne(this.m, {})); },
  neu() {
    const los = () => {
      this.aendere(() => { this.m = leer(); this.auswahl = null; });
      this.flaeche.tx = 40;
      this.flaeche.ty = 40;
      this.flaeche.s = 1;
      this.flaeche.setze();
    };
    if (!this.m.zustaende.length) return los();
    Kern.dialog("Neuer Automat", "<p>Der aktuelle Automat wird geleert. Mit „Rückgängig“ holen Sie ihn zurück.</p>", [{ text: "Abbrechen" }, { text: "Leeren", primaer: true, aktion: los }]);
  },
  lade(daten, meldung) {
    if (!daten || (daten.format !== FORMAT && daten.format !== ALT_FORMAT)) throw new Error("Format");
    const neu = this.vervollstaendige(daten);
    zeichne(neu, {});                                 // Probezeichnung: Fehler hier ändern noch nichts
    this.aendere(() => { this.m = neu; this.auswahl = null; });
    requestAnimationFrame(() => this.flaeche.einpassen());
    if (meldung) Kern.meldung(meldung);
  },
  async ladeAusLink() {
    const t = location.hash.match(/^#a=(.+)$/); if (!t) return;
    history.replaceState(null, "", location.pathname + location.search);
    let daten;
    try { daten = await Kern.dekodiere(t[1]); } catch (e) { Kern.meldung("Der Link enthält keinen lesbaren Automaten."); return; }
    Kern.linkOeffnen(!this.m.zustaende.length, () => {
      try { this.lade(daten, "Geteilter Automat geöffnet – „Rückgängig“ stellt Ihren vorherigen wieder her."); }
      catch (e) { Kern.meldung("Der Link enthält keinen lesbaren Automaten."); }
    });
  },
  async teile() {
    const link = location.origin + location.pathname + "#a=" + await Kern.kodiere(this.m);
    const ok = await Kern.kopiere(link);
    Kern.dialog("Link teilen", `<p>${ok ? "Der Link ist kopiert." : "Kopieren Sie den Link:"} Wer ihn öffnet, sieht diesen Automaten.</p><textarea readonly rows="4" class="link-feld" aria-label="Link">${esc(link)}</textarea>` +
      `<p class="dezent klein">Der Automat steckt im Link selbst (nach dem #) und wird nie an den Server übertragen.</p>`, [{ text: "Schließen", primaer: true }]);
  },

  /* ---------- Ereignisse */
  binde() {
    $("btn-zustand").addEventListener("click", () => this.neuerZustand());
    $("btn-verbinden").addEventListener("click", () => {
      this.modus = this.modus === "verbinden" ? "auswahl" : "verbinden";
      this.flaeche.setzeVerbindeVon(null);
      this.knoepfe();
    });
    $("btn-loeschen").addEventListener("click", () => this.loesche());
    $("btn-rueck").addEventListener("click", () => this.verlauf.rueckgaengig());
    $("btn-vor").addEventListener("click", () => this.verlauf.wiederholen());
    $("btn-neu").addEventListener("click", () => this.neu());
    $("btn-oeffnen").addEventListener("click", async () => {
      const d = await Kern.oeffneDatei(".automat,.json,application/json"); if (!d) return;
      try { this.lade(JSON.parse(d.text), `„${d.name}“ geöffnet.`); } catch (e) { Kern.meldung("Diese Datei ist kein Automat dieses Editors."); }
    });
    $("btn-speichern").addEventListener("click", () => {
      const name = Kern.dateiname(this.m.titel || "automat", "automat");
      Kern.speichereDatei(name, JSON.stringify(this.m, null, 1), "application/json");
    });
    $("beispiele").addEventListener("change", ev => {
      const b = Object.hasOwn(BEISPIELE, ev.target.value) ? BEISPIELE[ev.target.value] : null; ev.target.value = "";
      if (b) this.lade(JSON.parse(JSON.stringify(Object.assign(leer(), b))), "Beispiel geladen – „Rückgängig“ stellt Ihren Automaten wieder her.");
    });
    $("btn-svg").addEventListener("click", () => Kern.exportiereSVG(this.exportBild().svg, Kern.dateiname(this.m.titel || "automat", "svg")));
    $("btn-png").addEventListener("click", async () => {
      const b = this.exportBild();
      try { await Kern.exportierePNG(b.svg, b.breite, b.hoehe, Kern.dateiname(this.m.titel || "automat", "png")); }
      catch (e) { Kern.meldung("PNG-Export war nicht möglich – bitte SVG verwenden."); }
    });
    $("btn-drucken").addEventListener("click", () => { $("druck").innerHTML = this.exportBild().svg; window.print(); });
    $("btn-teilen").addEventListener("click", () => this.teile());
    $("zoom-plus").addEventListener("click", () => this.flaeche.zoom(1.25));
    $("zoom-minus").addEventListener("click", () => this.flaeche.zoom(0.8));
    $("zoom-passend").addEventListener("click", () => this.flaeche.einpassen());

    $("btn-pruefen").addEventListener("click", () => this.simSchritt("ende"));
    $("wort").addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); this.simSchritt("ende"); } });
    $("wort").addEventListener("input", () => { this.stoppeSim(); this.zeichneNur(); this.zeigeSim(); });
    $("sim-anfang").addEventListener("click", () => this.simSchritt("anfang"));
    $("sim-zurueck").addEventListener("click", () => this.simSchritt(-1));
    $("sim-vor").addEventListener("click", () => this.simSchritt(1));
    $("sim-ende").addEventListener("click", () => this.simSchritt("ende"));
    $("btn-mehrfach").addEventListener("click", () => this.mehrfach());
    $("analyse").addEventListener("toggle", () => this.zeigeAnalyse());
    $("btn-dea").addEventListener("click", () => this.inDEA());
    $("btn-vervollstaendigen").addEventListener("click", () => this.vervollstaendigen());
    $("btn-tabelle").addEventListener("click", () => this.kopiereTabelle());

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
