/* Graphen und Bäume · Version 1.0.8 · SPDX-License-Identifier: Apache-2.0 · © 2026 St.-Antonius-Gymnasium Lüdinghausen
 * Graphen frei zeichnen (gerichtet oder ungerichtet, mit oder ohne Gewichte) und Binärbäume aufbauen, die das Werkzeug
 * selbst anordnet. Dazu Adjazenzmatrix, Adjazenzliste, Traversierungen und Java-Code mit den Klassen der Abiturvorgaben
 * NRW (Graph, Vertex, Edge, BinaryTree). Alles bleibt im Browser.
 * Technik: Graph und Baum stehen nebeneinander im Modell. Der Graph wird frei gezeichnet (Kern.Flaeche), der Baum wird
 * berechnet angeordnet (ordneBaum); beides wird als SVG-Text gezeichnet.
 */
"use strict";
const { $, esc } = Kern;
const SPEICHER = "browserwerkzeuge-graph";
const FORMAT = "browserwerkzeuge-graph";
const R = 22;                                   // Radius eines Knotens
const DY = 72;                                  // Abstand der Ebenen im Baum
const SCHRIFT = 'font-family="Arial, Helvetica, sans-serif"';
const MESS_SCHRIFT = "15px Arial, Helvetica, sans-serif";

const leer = () => ({
  format: FORMAT, version: 1, art: "graph", titel: "",
  gerichtet: false, gewichtet: false, knoten: [], kanten: [],          // Graph
  baum: { titel: "", wurzel: null, knoten: [], leereZeigen: false }    // Binärbaum: knoten = {id, wert, links, rechts}
});
const f1 = v => (+v).toFixed(1);

/* ------------------------------------------------------------------ Graph: Logik */
const Graph = {
  name: (m, id) => (m.knoten.find(k => k.id === id) || { name: "?" }).name,
  // Gewicht als Zahl (Komma oder Punkt); leer oder unlesbar: null
  zahl(gewicht) {
    const t = String(gewicht ?? "").trim().replace(",", ".");
    return t !== "" && Number.isFinite(+t) ? +t : null;
  },
  gegenkante: (m, e) => m.kanten.some(x => x !== e && x.von === e.nach && x.nach === e.von),
  // Kante zwischen a und b in der gewünschten Richtung (ungerichtet: in beiden Richtungen)
  kanteZwischen(m, a, b) {
    return m.kanten.find(e => (e.von === a && e.nach === b) || (!m.gerichtet && e.von === b && e.nach === a));
  },
  nachbarn(m, id) {
    const aus = [];
    m.kanten.forEach(e => {
      if (e.von === id) aus.push({ id: e.nach, e });
      else if (!m.gerichtet && e.nach === id) aus.push({ id: e.von, e });
    });
    return aus;
  },
  zusammenhaengend(m) {                          // Richtungen werden dabei nicht beachtet
    if (m.knoten.length < 2) return true;
    const gesehen = new Set([m.knoten[0].id]), offen = [m.knoten[0].id];
    while (offen.length) {
      const q = offen.pop();
      m.kanten.forEach(e => {
        const anders = e.von === q ? e.nach : e.nach === q ? e.von : null;
        if (anders && !gesehen.has(anders)) { gesehen.add(anders); offen.push(anders); }
      });
    }
    return gesehen.size === m.knoten.length;
  },
  matrix(m) {
    const zelle = (a, b) => {
      const e = m.kanten.find(x => x.von === a.id && x.nach === b.id) || (!m.gerichtet && m.kanten.find(x => x.von === b.id && x.nach === a.id));
      if (!e) return m.gewichtet ? "–" : "0";
      return m.gewichtet ? (String(e.gewicht).trim() || "?") : "1";
    };
    return { kopf: ["", ...m.knoten.map(k => k.name)], zeilen: m.knoten.map(a => [a.name, ...m.knoten.map(b => zelle(a, b))]) };
  },
  liste(m) {
    return m.knoten.map(k => {
      const n = this.nachbarn(m, k.id).map(x => this.name(m, x.id) + (m.gewichtet ? ` (${String(x.e.gewicht).trim() || "?"})` : ""));
      return `${k.name} → ${n.length ? n.join(", ") : "–"}`;
    });
  }
};

/* ------------------------------------------------------------------ Binärbaum: Logik */
const Baum = {
  knoten: (b, id) => b.knoten.find(k => k.id === id),
  // Werte vergleichen wie ein Suchbaum: Zahlen nach Größe, sonst alphabetisch
  vergleiche(a, b) {
    const za = Graph.zahl(a), zb = Graph.zahl(b);
    if (za !== null && zb !== null) return Math.sign(za - zb);
    return Math.sign(Baum.sortierer.compare(String(a), String(b)));
  },
  sortierer: new Intl.Collator("de"),
  // Traversierungen liefern die Knoten in der jeweiligen Reihenfolge
  preorder(b, id = b.wurzel, aus = []) {
    const k = this.knoten(b, id); if (!k) return aus;
    aus.push(k); this.preorder(b, k.links, aus); this.preorder(b, k.rechts, aus); return aus;
  },
  inorder(b, id = b.wurzel, aus = []) {
    const k = this.knoten(b, id); if (!k) return aus;
    this.inorder(b, k.links, aus); aus.push(k); this.inorder(b, k.rechts, aus); return aus;
  },
  postorder(b, id = b.wurzel, aus = []) {
    const k = this.knoten(b, id); if (!k) return aus;
    this.postorder(b, k.links, aus); this.postorder(b, k.rechts, aus); aus.push(k); return aus;
  },
  levelorder(b) {
    const aus = [], schlange = b.wurzel ? [b.wurzel] : [];
    while (schlange.length) {
      const k = this.knoten(b, schlange.shift()); if (!k) continue;
      aus.push(k);
      if (k.links) schlange.push(k.links);
      if (k.rechts) schlange.push(k.rechts);
    }
    return aus;
  },
  ebenen(b, id = b.wurzel) {
    const k = this.knoten(b, id);
    return k ? 1 + Math.max(this.ebenen(b, k.links), this.ebenen(b, k.rechts)) : 0;
  },
  vater: (b, id) => b.knoten.find(k => k.links === id || k.rechts === id),
  teilbaum(b, id) { return this.preorder(b, id).map(k => k.id); },
  // Ist der Baum ein binärer Suchbaum? Dann ist die Inorder-Folge streng aufsteigend.
  suchbaumFehler(b) {
    const folge = this.inorder(b);
    for (let i = 1; i < folge.length; i++) {
      if (this.vergleiche(folge[i - 1].wert, folge[i].wert) >= 0) return [folge[i - 1], folge[i]];
    }
    return null;
  },
  // Wert wie BinarySearchTree.insert einfügen; liefert den neuen Knoten oder null, wenn der Wert schon vorhanden ist
  fuegeEin(b, wert, neueId) {
    if (!b.wurzel) { const k = { id: neueId(), wert, links: null, rechts: null }; b.knoten.push(k); b.wurzel = k.id; return k; }
    let k = this.knoten(b, b.wurzel);
    for (;;) {
      const v = this.vergleiche(wert, k.wert);
      if (v === 0) return null;
      const seite = v < 0 ? "links" : "rechts";
      if (!k[seite]) {
        const neu = { id: neueId(), wert, links: null, rechts: null };
        b.knoten.push(neu); k[seite] = neu.id; return neu;
      }
      k = this.knoten(b, k[seite]);
    }
  }
};

/* ------------------------------------------------------------------ Zeichnen */
function breite(text) { return Math.max(2 * R, Kern.textBreite(String(text), MESS_SCHRIFT) + 18); }

function pfeilspitze(x, y, wx, wy, klasse) {            // Spitze bei (x,y), Richtung (wx,wy)
  const l = Math.hypot(wx, wy) || 1, ux = wx / l, uy = wy / l, b = 11, h = 5;
  const p = [[x, y], [x - ux * b - uy * h, y - uy * b + ux * h], [x - ux * b + uy * h, y - uy * b - ux * h]];
  return `<polygon points="${p.map(q => q.map(f1).join(",")).join(" ")}" fill="#000" class="${klasse}"/>`;
}
function beschriftung(x, y, text, klasse = "g-text") {
  return `<text x="${f1(x)}" y="${f1(y)}" ${SCHRIFT} font-size="15" text-anchor="middle" dominant-baseline="middle" fill="#000" ` +
    `stroke="#fff" stroke-width="4" paint-order="stroke" stroke-linejoin="round" class="${klasse}">${esc(text)}</text>`;
}
// Knoten als Kreis, bei längeren Namen als Kapsel
function knotenform(x, y, text, klasse, attribute = "") {
  const w = breite(text), kl = "g-knoten" + (klasse ? " " + klasse : "");
  const form = w <= 2 * R
    ? `<circle cx="${f1(x)}" cy="${f1(y)}" r="${R}" fill="#fff" stroke="#000" stroke-width="1.6" class="${kl}"/>`
    : `<rect x="${f1(x - w / 2)}" y="${f1(y - R)}" width="${f1(w)}" height="${2 * R}" rx="${R}" fill="#fff" stroke="#000" stroke-width="1.6" class="${kl}"/>`;
  return `<g ${attribute}>${form}<text x="${f1(x)}" y="${f1(y)}" ${SCHRIFT} font-size="15" text-anchor="middle" dominant-baseline="central" ` +
    `fill="#000" class="g-name">${esc(text)}</text></g>`;
}
// Abstand von der Knotenmitte bis zum Rand in Richtung (ux, uy)
function randAbstand(k, ux, uy) {
  const hw = breite(k.name) / 2;
  if (hw <= R) return R;
  return Math.min(Math.abs(ux) > 1e-6 ? hw / Math.abs(ux) : Infinity, Math.abs(uy) > 1e-6 ? R / Math.abs(uy) : Infinity);
}
function titelText(titel, x, y) {
  return String(titel || "").trim() ? `<text x="${f1(x)}" y="${f1(y)}" ${SCHRIFT} font-size="16" font-weight="bold" fill="#000" class="g-titel">${esc(titel)}</text>` : "";
}

/* ---------- Graph */
function zeichneKante(m, e, a, b, markiert) {
  const kl = "g-kante" + (markiert ? " markiert" : "");
  const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, nx = -uy, ny = ux;
  let pfad, spitze = "", lx, ly;
  if (Graph.gegenkante(m, e)) {                   // Hin- und Rückweg: zwei Bögen
    const k = 26, mx = (a.x + b.x) / 2 + nx * k, my = (a.y + b.y) / 2 + ny * k;
    const ra = randAbstand(a, mx - a.x, my - a.y) / (Math.hypot(mx - a.x, my - a.y) || 1);
    const rb = randAbstand(b, mx - b.x, my - b.y) / (Math.hypot(mx - b.x, my - b.y) || 1);
    const s = [a.x + (mx - a.x) * ra, a.y + (my - a.y) * ra], z = [b.x + (mx - b.x) * rb, b.y + (my - b.y) * rb];
    pfad = `M${f1(s[0])} ${f1(s[1])} Q${f1(mx)} ${f1(my)} ${f1(z[0])} ${f1(z[1])}`;
    if (m.gerichtet) spitze = pfeilspitze(z[0], z[1], z[0] - mx, z[1] - my, kl);
    lx = (s[0] + 2 * mx + z[0]) / 4 + nx * 12; ly = (s[1] + 2 * my + z[1]) / 4 + ny * 12;
  } else {
    const s = [a.x + ux * randAbstand(a, ux, uy), a.y + uy * randAbstand(a, ux, uy)];
    const z = [b.x - ux * randAbstand(b, -ux, -uy), b.y - uy * randAbstand(b, -ux, -uy)];
    pfad = `M${f1(s[0])} ${f1(s[1])} L${f1(z[0])} ${f1(z[1])}`;
    if (m.gerichtet) spitze = pfeilspitze(z[0], z[1], ux, uy, kl);
    const seite = ny > 0.2 || (Math.abs(ny) <= 0.2 && nx < 0) ? -1 : 1;     // Gewicht möglichst oberhalb
    lx = (a.x + b.x) / 2 + nx * 13 * seite; ly = (a.y + b.y) / 2 + ny * 13 * seite;
  }
  const gewicht = m.gewichtet ? beschriftung(lx, ly, String(e.gewicht).trim() || "?", "g-text" + (markiert ? " hervor" : "")) : "";
  return `<g data-ziel="e:${esc(e.id)}"><path d="${pfad}" fill="none" stroke="transparent" stroke-width="16"/>` +
    `<path d="${pfad}" fill="none" stroke="#000" stroke-width="1.6" class="${kl}"/>${spitze}${gewicht}</g>`;
}

// Graph als SVG-Text: erst alle Kanten, darüber die Knoten, dazu Griff der Auswahl und Titel
function zeichneGraph(m, z = {}) {
  const pos = new Map(m.knoten.map(k => [k.id, k])), teile = [];
  m.kanten.forEach(e => {
    const a = pos.get(e.von), b = pos.get(e.nach);
    if (a && b) teile.push(zeichneKante(m, e, a, b, z.auswahl === "e:" + e.id));
  });
  m.knoten.forEach(k => {
    const kl = [z.auswahl === "k:" + k.id ? "markiert" : "", z.verbindeVon === "k:" + k.id ? "verbinde" : ""].join(" ").trim();
    teile.push(knotenform(k.x, k.y, k.name, kl, `data-ziel="k:${esc(k.id)}" data-knoten data-ziehbar`));
  });
  const sel = m.knoten.find(k => z.auswahl === "k:" + k.id);
  if (sel) {
    const abstand = (breite(sel.name) / 2 * 0.72 + 12) * Math.min(Math.max(1, 1 / (z.skala || 1)), 1.6);
    teile.push(Kern.griff("k:" + sel.id, sel.x + abstand, sel.y - abstand, z.skala || 1));
  }
  if (m.knoten.length) {
    teile.push(titelText(m.titel, Math.min(...m.knoten.map(k => k.x - breite(k.name) / 2)), Math.min(...m.knoten.map(k => k.y)) - R - 22));
  }
  return teile.join("");
}

/* ---------- Binärbaum: Anordnung nach der Inorder-Reihenfolge – jeder Knoten (und jeder gezeigte leere Teilbaum)
 * bekommt eine eigene Spalte, so breit wie er selbst. So überschneidet sich nie etwas. */
const LUECKE = 12, LEER = 16;
// Lage aller Knoten berechnen (siehe oben); leere Teilbäume bekommen einen kleinen Platzhalter
function ordneBaum(b) {
  const pos = new Map(), leere = [];
  let rand = 0;                                         // rechter Rand der zuletzt vergebenen Spalte
  const spalte = w => { const x = rand + w / 2; rand += w + LUECKE; return x; };
  const besuche = (id, tiefe) => {
    const k = Baum.knoten(b, id);
    const kind = (kid, seite) => {
      if (kid) besuche(kid, tiefe + 1);
      else if (b.leereZeigen) leere.push({ vater: k.id, seite, x: spalte(LEER), y: (tiefe + 1) * DY });
    };
    kind(k.links, "links");
    pos.set(k.id, { x: spalte(Math.max(breite(k.wert), 2 * R + 8)), y: tiefe * DY });
    kind(k.rechts, "rechts");
  };
  if (Baum.knoten(b, b.wurzel)) besuche(b.wurzel, 0);
  return { pos, leere };
}

function plusKnopf(x, y, ziel, text) {
  return `<g class="g-plus" data-ziel="${ziel}"><circle cx="${f1(x)}" cy="${f1(y)}" r="${R - 3}" stroke-width="1.6"/>` +
    `<text x="${f1(x)}" y="${f1(y)}" ${SCHRIFT} font-size="20" text-anchor="middle" dominant-baseline="central">＋</text>` +
    (text ? `<text x="${f1(x)}" y="${f1(y + R + 12)}" ${SCHRIFT} font-size="12" text-anchor="middle">${esc(text)}</text>` : "") + "</g>";
}

// Binärbaum als SVG-Text: Linien zu den Kindern, Knoten als Kreise, leere Teilbäume als kleine Kästchen
function zeichneBaum(m, z = {}) {
  const b = m.baum, { pos, leere } = ordneBaum(b), linien = [], knoten = [];
  const linie = (p, q) => `<line x1="${f1(p.x)}" y1="${f1(p.y)}" x2="${f1(q.x)}" y2="${f1(q.y)}" ` +
    'stroke="#000" stroke-width="1.6" class="g-kante"/>';
  b.knoten.forEach(k => {
    const p = pos.get(k.id); if (!p) return;
    [k.links, k.rechts].forEach(c => { if (c && pos.get(c)) linien.push(linie(p, pos.get(c))); });
    knoten.push(knotenform(p.x, p.y, k.wert, z.auswahl === "b:" + k.id ? "markiert" : "", `data-ziel="b:${esc(k.id)}"`));
  });
  leere.forEach(l => {                             // leere Teilbäume; beim Bearbeiten legt Antippen dort ein Kind an
    linien.push(linie(pos.get(l.vater), l));
    const ziel = z.bearbeiten ? ` data-ziel="plus:${l.seite}:${esc(l.vater)}"` : "";
    knoten.push(`<g${ziel}><rect x="${f1(l.x - 7)}" y="${f1(l.y - 7)}" width="14" height="14" fill="#fff" stroke="#000" stroke-width="1.4" class="g-leer"/>` +
      (ziel ? `<rect x="${f1(l.x - 18)}" y="${f1(l.y - 18)}" width="36" height="36" fill="transparent"/>` : "") + "</g>");
  });
  const sel = b.knoten.find(k => z.auswahl === "b:" + k.id), plus = [];
  if (sel && !b.leereZeigen) {                     // Stellen für neue Kinder neben dem gewählten Knoten
    const p = pos.get(sel.id), versatz = breite(sel.wert) / 2 + 8;
    if (!sel.links) plus.push(plusKnopf(p.x - versatz, p.y + DY, "plus:links:" + sel.id));
    if (!sel.rechts) plus.push(plusKnopf(p.x + versatz, p.y + DY, "plus:rechts:" + sel.id));
  }
  if (z.bearbeiten && !b.wurzel) plus.push(plusKnopf(0, 0, "plus:wurzel", "Wurzel"));
  const xs = [...pos.values()].map(p => p.x);
  const titel = xs.length ? titelText(b.titel, Math.min(...xs) - R, -R - 24) : "";
  return titel + linien.join("") + knoten.join("") + plus.join("");
}

function zeichne(m, z = {}) { return m.art === "baum" ? zeichneBaum(m, z) : zeichneGraph(m, z); }

/* ------------------------------------------------------------------ Java-Code (Klassen der Abiturvorgaben NRW) */
const JAVA_WORTE = new Set(("abstract assert boolean break byte case catch char class const continue default do double else enum extends final " +
  "finally float for goto if implements import instanceof int interface long native new package private protected public return short static " +
  "strictfp super switch synchronized this throw throws transient try void volatile while true false null var record yield graph").split(" "));
const Java = {
  text: s => '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"',
  // Variablennamen für die Knoten: der Name selbst, wenn er sich eignet, sonst v1, v2, …
  variablen(m) {
    const vergeben = new Set(), aus = new Map();
    m.knoten.forEach((k, i) => {
      let n = k.name.trim();
      n = n && /^[A-Za-zÄÖÜäöüß_][A-Za-z0-9ÄÖÜäöüß_]*$/.test(n) ? n.charAt(0).toLowerCase() + n.slice(1) : "";
      if (!n || JAVA_WORTE.has(n) || vergeben.has(n)) n = "v" + (i + 1);
      while (vergeben.has(n)) n += "_";
      vergeben.add(n); aus.set(k.id, n);
    });
    return aus;
  },
  // Java-Code, der den gezeichneten Graphen mit Graph, Vertex und Edge nachbaut
  graph(m) {
    const v = this.variablen(m), zeilen = [];
    zeilen.push("// Erzeugt den gezeichneten Graphen. Benötigt die Klassen Graph, Vertex, Edge und List der Abiturvorgaben NRW.");
    if (m.gerichtet) zeilen.push("// Achtung: Die Klasse Graph ist ungerichtet – die Pfeilrichtungen gehen verloren.");
    if (!m.gewichtet) zeilen.push("// Der Graph ist ungewichtet; jede Kante bekommt das Gewicht 1.");
    const namen = m.knoten.map(k => k.name), doppelt = [...new Set(namen.filter((n, i) => namen.indexOf(n) !== i))];
    if (doppelt.length) {
      zeilen.push(`// Achtung: ${doppelt.map(n => `„${n}“`).join(", ")} kommt mehrfach vor – addVertex fügt jeweils nur den ersten Knoten ein.`);
    }
    zeilen.push("public Graph erzeugeGraph() {", "    Graph graph = new Graph();");
    m.knoten.forEach(k => zeilen.push(`    Vertex ${v.get(k.id)} = new Vertex(${this.text(k.name)});`));
    m.knoten.forEach(k => zeilen.push(`    graph.addVertex(${v.get(k.id)});`));
    const paare = new Set();
    m.kanten.forEach(e => {
      const paar = [e.von, e.nach].sort().join("|");
      if (paare.has(paar)) {
        zeilen.push(`    // ${Graph.name(m, e.von)} – ${Graph.name(m, e.nach)} gibt es schon: Graph erlaubt nur eine Kante je Knotenpaar`);
        return;
      }
      paare.add(paar);
      const g = m.gewichtet ? Graph.zahl(e.gewicht) : 1;
      zeilen.push(`    graph.addEdge(new Edge(${v.get(e.von)}, ${v.get(e.nach)}, ${g === null ? "0 /* Gewicht fehlt */" : g}));`);
    });
    zeilen.push("    return graph;", "}");
    return zeilen.join("\n");
  },
  // Java-Code für den Baum: Teilbäume von unten nach oben (Postorder) erzeugen, dann zusammensetzen
  baum(m) {
    const b = m.baum, folge = Baum.postorder(b);
    const zahlen = folge.length && folge.every(k => /^-?\d{1,9}$/.test(String(k.wert).trim()));
    const typ = zahlen ? "Integer" : "String", wert = k => zahlen ? String(k.wert).trim() : this.text(k.wert);
    const namen = new Map(folge.map((k, i) => [k.id, "b" + (i + 1)]));
    const teil = id => id ? namen.get(id) : "new BinaryTree<>()";
    const zeilen = ["// Erzeugt den gezeichneten Binärbaum von unten nach oben. Benötigt die Klasse BinaryTree der Abiturvorgaben NRW.",
      `public BinaryTree<${typ}> erzeugeBaum() {`];
    if (!folge.length) zeilen.push(`    return new BinaryTree<>();       // leerer Baum`);
    folge.forEach(k => {
      const rumpf = k.links || k.rechts ? `new BinaryTree<>(${wert(k)}, ${teil(k.links)}, ${teil(k.rechts)})` : `new BinaryTree<>(${wert(k)})`;
      zeilen.push(`    BinaryTree<${typ}> ${namen.get(k.id)} = ${rumpf};`);
    });
    if (folge.length) zeilen.push(`    return ${namen.get(b.wurzel)};`);
    zeilen.push("}");
    return zeilen.join("\n");
  }
};

/* ------------------------------------------------------------------ Beispiele */
const K = (id, name, x, y) => ({ id, name, x, y });
const E = (id, von, nach, gewicht = "") => ({ id, von, nach, gewicht });
const BEISPIELE = {
  wege: { art: "graph", titel: "Wegenetz", gewichtet: true, gerichtet: false,
    knoten: [K("k1", "A", 0, 120), K("k2", "B", 150, 20), K("k3", "C", 150, 220), K("k4", "D", 320, 20), K("k5", "E", 320, 220), K("k6", "F", 460, 120)],
    kanten: [E("e1", "k1", "k2", "4"), E("e2", "k1", "k3", "2"), E("e3", "k2", "k3", "1"), E("e4", "k2", "k4", "5"), E("e5", "k3", "k5", "8"),
      E("e6", "k3", "k4", "10"), E("e7", "k4", "k5", "2"), E("e8", "k4", "k6", "6"), E("e9", "k5", "k6", "3")] },
  freunde: { art: "graph", titel: "Wer ist mit wem befreundet?", gewichtet: false, gerichtet: false,
    knoten: [K("k1", "Ali", 0, 0), K("k2", "Ben", 170, 0), K("k3", "Cem", 85, 130), K("k4", "Dana", 300, 120),
      K("k5", "Eva", 430, 0), K("k6", "Finn", 430, 200)],
    kanten: [E("e1", "k1", "k2"), E("e2", "k1", "k3"), E("e3", "k2", "k3"), E("e4", "k3", "k4"), E("e5", "k4", "k5"), E("e6", "k4", "k6")] },
  aufgaben: { art: "graph", titel: "Einbahnstraßen", gewichtet: true, gerichtet: true,
    knoten: [K("k1", "A", 0, 100), K("k2", "B", 160, 0), K("k3", "C", 160, 200), K("k4", "D", 330, 100), K("k5", "E", 480, 100)],
    kanten: [E("e1", "k1", "k2", "3"), E("e2", "k1", "k3", "6"), E("e3", "k2", "k4", "4"), E("e4", "k3", "k4", "2"), E("e5", "k4", "k5", "5"),
      E("e6", "k2", "k3", "2"), E("e7", "k4", "k2", "1")] },
  suchbaum: { art: "baum", baum: { titel: "Binärer Suchbaum" }, werte: "50 30 70 20 40 60 80 35 65" },
  woerter: { art: "baum", baum: { titel: "Wörter alphabetisch" }, werte: "Mond Apfel Zebra Igel Baum Pilz Kiwi" },
  term: { art: "baum",
    baum: { titel: "Rechenbaum für (3 + 4) * 2", wurzel: "b1",
      knoten: [{ id: "b1", wert: "*", links: "b2", rechts: "b3" }, { id: "b2", wert: "+", links: "b4", rechts: "b5" },
      { id: "b3", wert: "2", links: null, rechts: null }, { id: "b4", wert: "3", links: null, rechts: null },
      { id: "b5", wert: "4", links: null, rechts: null }] } }
};

/* ------------------------------------------------------------------ Daten von außen streng prüfen (Dateien, Links, Speicher) */
function vervollstaendige(d) {
  const P = Kern.pruefe, m = leer();
  d = d && typeof d === "object" ? d : {};
  m.art = P.wahl(d.art, ["graph", "baum"], "graph");
  m.titel = P.text(d.titel).slice(0, 200);
  m.gerichtet = !!d.gerichtet; m.gewichtet = !!d.gewichtet;
  const ids = new Set();
  m.knoten = P.liste(d.knoten).filter(k => P.id(k.id) && !ids.has(k.id) && ids.add(k.id)).slice(0, 300)
    .map(k => ({ id: k.id, name: P.text(k.name).slice(0, 40), x: P.zahl(k.x), y: P.zahl(k.y) }));
  const eids = new Set(), paare = new Set();
  m.kanten = P.liste(d.kanten).filter(e => P.id(e.id) && !eids.has(e.id) && ids.has(e.von) && ids.has(e.nach) && e.von !== e.nach)
    .filter(e => { const p = e.von + ">" + e.nach; if (paare.has(p)) return false; paare.add(p); eids.add(e.id); return true; })
    .slice(0, 2000).map(e => ({ id: e.id, von: e.von, nach: e.nach, gewicht: P.text(e.gewicht).slice(0, 20) }));
  m.baum = pruefeBaum(d.baum);
  return m;
}
// Nur was von der Wurzel aus als echter Baum erreichbar ist, bleibt erhalten (keine Kreise, kein Knoten mit zwei Vätern)
function pruefeBaum(d) {
  const P = Kern.pruefe, b = leer().baum;
  d = d && typeof d === "object" ? d : {};
  b.leereZeigen = !!d.leereZeigen;
  b.titel = P.text(d.titel).slice(0, 200);
  const roh = new Map();
  P.liste(d.knoten).forEach(k => { if (P.id(k.id) && !roh.has(k.id)) roh.set(k.id, k); });
  if (!roh.has(d.wurzel)) return b;
  const gesehen = new Set(), offen = [d.wurzel];
  gesehen.add(d.wurzel);
  while (offen.length && b.knoten.length < 500) {
    const k = roh.get(offen.shift()), neu = { id: k.id, wert: P.text(k.wert).slice(0, 40), links: null, rechts: null };
    ["links", "rechts"].forEach(s => {
      if (roh.has(k[s]) && !gesehen.has(k[s]) && gesehen.size < 500) { gesehen.add(k[s]); neu[s] = k[s]; offen.push(k[s]); }
    });
    b.knoten.push(neu);
  }
  b.wurzel = d.wurzel;
  return b;
}

/* ------------------------------------------------------------------ Anwendung */
const App = {
  m: leer(), auswahl: null, modus: "auswahl",

  // Start: Gespeichertes laden, Zeichenfläche einrichten, Link prüfen
  init() {
    Kern.design("btn-design");
    this.verlauf = new Kern.Verlauf(() => JSON.stringify(this.m), s => {
      this.m = JSON.parse(s);
      this.pruefeAuswahl();
      this.aktualisiere();
    });
    const g = Kern.speicher.lies(SPEICHER);
    if (g && g.format === FORMAT) this.m = vervollstaendige(g);
    this.flaeche = new Kern.Flaeche($("zeichnung"), this.flaechenOptionen());
    this.binde();
    this.aktualisiere();
    requestAnimationFrame(() => this.flaeche.einpassen());
    this.ladeAusLink();
    window.addEventListener("hashchange", () => this.ladeAusLink());   // Link in schon geöffnetem Tab
  },

  // Wie die Zeichenfläche auf Klicks, Ziehen und Verbinden reagiert (im Baum gibt es nur Auswählen)
  flaechenOptionen() {
    return {
      modus: () => this.istBaum() ? "auswahl" : this.modus,
      onKlick: z => this.klick(z),
      onDoppel: (z, p) => this.doppel(z, p),
      onZiehStart: () => this.verlauf.merke(),
      onZiehen: (z, dx, dy) => {
        const k = this.graphKnoten(z.id); if (!k) return;
        k.x += dx; k.y += dy; this.zeichneNur();
      },
      onZiehEnde: () => { this.m.knoten.forEach(k => { k.x = Math.round(k.x); k.y = Math.round(k.y); }); this.speichere(); this.knoepfe(); },
      onVerbinde: (von, nach) => this.verbinde(von, nach),
      onVerbindeStart: () => this.zeichneNur(),
      beschreibe: zid => this.beschreibe(zid),
      onZoom: () => { if (this.graphKnoten(this.auswahl)) this.zeichneNur(); }
    };
  },
  beschreibe(zid) {                              // für Screenreader bei Tastaturbedienung
    const k = this.graphKnoten(zid), e = this.kante(zid), b = this.baumKnoten(zid);
    if (k) return `Knoten ${k.name || "ohne Namen"}, ${Graph.nachbarn(this.m, k.id).length} Nachbarn`;
    if (e) return `Kante ${Graph.name(this.m, e.von)} ${this.m.gerichtet ? "nach" : "und"} ${Graph.name(this.m, e.nach)}` +
      (this.m.gewichtet ? `, Gewicht ${e.gewicht || "fehlt"}` : "");
    if (b) return `Baumknoten ${b.wert || "ohne Wert"}${b.links ? ", hat linkes Kind" : ""}${b.rechts ? ", hat rechtes Kind" : ""}`;
    if (zid === "plus:wurzel") return "Wurzel anlegen";
    if (zid && zid.startsWith("plus:")) return `${zid.split(":")[1] === "links" ? "Linkes" : "Rechtes"} Kind anhängen`;
    return "";
  },

  istBaum() { return this.m.art === "baum"; },
  graphKnoten(zid) { return zid && zid.startsWith("k:") ? this.m.knoten.find(k => k.id === zid.slice(2)) : null; },
  kante(zid) { return zid && zid.startsWith("e:") ? this.m.kanten.find(e => e.id === zid.slice(2)) : null; },
  baumKnoten(zid) { return zid && zid.startsWith("b:") ? Baum.knoten(this.m.baum, zid.slice(2)) : null; },
  neueId(praefix, liste) { let n = 1; while (liste.some(x => x.id === praefix + n)) n++; return praefix + n; },
  pruefeAuswahl() {
    const passt = this.istBaum() ? this.baumKnoten(this.auswahl) : this.graphKnoten(this.auswahl) || this.kante(this.auswahl);
    if (!passt) this.auswahl = null;
  },

  aendere(f) { this.verlauf.merke(); f(); this.aktualisiere(); },
  speichere() { Kern.speicher.schreib(SPEICHER, this.m); },

  zeichneNur() {
    this.flaeche.inhalt(zeichne(this.m, { auswahl: this.auswahl, bearbeiten: true,
      verbindeVon: this.flaeche.verbindeVon ? this.flaeche.verbindeVon.id : null, skala: this.flaeche.s }));
    const verbinden = !this.istBaum() && (this.modus === "verbinden" || this.flaeche.verbindeVon);
    $("modus-hinweis").hidden = !verbinden;
    $("modus-hinweis").textContent = this.flaeche.verbindeVon ? "Jetzt den zweiten Knoten antippen"
      : "Kante: von Knoten zu Knoten ziehen oder nacheinander antippen";
  },
  aktualisiere() {
    this.zeichneNur();
    this.zeigeEigenschaften();
    this.zeigeDarstellung();
    this.zeigeArt();
    this.knoepfe();
    this.speichere();
  },
  zeigeArt() {
    const baum = this.istBaum();
    $("art-graph").setAttribute("aria-pressed", String(!baum)); $("art-graph").classList.toggle("aktiv", !baum);
    $("art-baum").setAttribute("aria-pressed", String(baum)); $("art-baum").classList.toggle("aktiv", baum);
    $("gruppe-graph").hidden = baum; $("gruppe-baum").hidden = !baum; $("bereich-werte").hidden = !baum;
    $("zeichnung").setAttribute("aria-label", baum ? "Binärbaum" : "Graph");
    $("darstellung-titel").textContent = baum ? "Traversierungen, Eigenschaften und Java-Code" : "Adjazenzmatrix, Adjazenzliste und Java-Code";
    $("so-gehts").innerHTML = '<h2 style="color:var(--text)">So geht\'s</h2>' + (baum
      ? "Den Baum ordnet das Werkzeug selbst an. Auf das <strong>＋</strong> tippen legt die Wurzel an; einen Knoten antippen und dann das " +
        "<strong>＋</strong> links oder rechts darunter (oder die Tasten L und R) hängt ein Kind an. Werte für einen Suchbaum lassen sich auch " +
        "unter der Zeichnung der Reihe nach einfügen. Ihr Baum wird automatisch in diesem Browser gespeichert."
      : "Doppelt auf die Fläche tippen legt einen Knoten an. Knoten lassen sich jederzeit verschieben. Für eine Kante den Knoten antippen und " +
        "am <strong>blauen Pfeil</strong> zum zweiten Knoten ziehen – oder Pfeil und Knoten nacheinander antippen. Hintergrund ziehen verschiebt " +
        "die Ansicht, zwei Finger oder das Mausrad zoomen. Ihr Graph wird automatisch in diesem Browser gespeichert.");
  },
  knoepfe() {
    const b = this.baumKnoten(this.auswahl);
    $("btn-loeschen").disabled = !this.auswahl;
    $("btn-rueck").disabled = !this.verlauf.zurueck.length;
    $("btn-vor").disabled = !this.verlauf.vor.length;
    $("btn-verbinden").classList.toggle("aktiv", this.modus === "verbinden");
    $("btn-links").disabled = !!(b ? b.links : this.m.baum.wurzel);
    $("btn-rechts").disabled = !b || !!b.rechts;
    $("btn-links").textContent = b || this.m.baum.wurzel ? "＋ links" : "＋ Wurzel";
  },
  waehle(zid) { this.auswahl = zid; this.zeichneNur(); this.zeigeEigenschaften(); this.knoepfe(); },
  setzeArt(art) {
    if (this.m.art === art) return;
    this.aendere(() => { this.m.art = art; this.auswahl = null; this.modus = "auswahl"; this.flaeche.setzeVerbindeVon(null); });
    requestAnimationFrame(() => this.flaeche.einpassen());
  },

  /* ---------- Antippen */
  klick(z) {
    if (z && z.id.startsWith("plus:")) {
      const [, seite, id] = z.id.split(":");
      if (seite === "wurzel") this.neueWurzel(); else this.neuesKind(id, seite);
      return;
    }
    this.waehle(z ? z.id : null);
  },
  doppel(z, p) {
    if (z && z.id.startsWith("plus:")) { this.klick(z); return; }      // auch Eingabetaste auf einem ＋
    if (this.istBaum()) {
      if (!z && !this.m.baum.wurzel) this.neueWurzel();
      else if (z) { this.waehle(z.id); this.fokusFeld(); }
      else Kern.meldung("Einen Knoten wählen und mit L oder R ein Kind anhängen.");
      return;
    }
    if (!z) { this.neuerKnoten(p.x, p.y); return; }
    this.waehle(z.id); this.fokusFeld();
  },
  fokusFeld() { const f = $("eigenschaften").querySelector("input"); if (f) { f.focus(); f.select(); } },

  /* ---------- Graph bearbeiten */
  naechsterName() {
    for (let c = 65; c <= 90; c++) { const n = String.fromCharCode(c); if (!this.m.knoten.some(k => k.name === n)) return n; }
    let n = 1; while (this.m.knoten.some(k => k.name === "K" + n)) n++; return "K" + n;
  },
  neuerKnoten(x, y) {
    if (x === undefined) {
      const mi = this.flaeche.mitte(); x = mi.x; y = mi.y;
      while (this.m.knoten.some(k => Math.hypot(k.x - x, k.y - y) < 2.5 * R)) { x += 70; if (x > mi.x + 400) { x = mi.x - 140; y += 90; } }
    }
    const k = { id: this.neueId("k", this.m.knoten), name: this.naechsterName(), x: Math.round(x), y: Math.round(y) };
    this.aendere(() => { this.m.knoten.push(k); this.auswahl = "k:" + k.id; });
  },
  verbinde(von, nach) {
    this.modus = "auswahl";                          // Verbinden gilt nur für eine Kante
    const a = this.graphKnoten(von), b = this.graphKnoten(nach);
    if (!a || !b) return;
    if (a === b) { Kern.meldung("Eine Kante verbindet zwei verschiedene Knoten."); this.knoepfe(); this.zeichneNur(); return; }
    const da = Graph.kanteZwischen(this.m, a.id, b.id);
    if (da) { this.waehle("e:" + da.id); Kern.meldung("Diese Kante gibt es schon."); return; }
    const e = { id: this.neueId("e", this.m.kanten), von: a.id, nach: b.id, gewicht: "" };
    this.aendere(() => { this.m.kanten.push(e); this.auswahl = "e:" + e.id; });
    if (this.m.gewichtet) this.fokusFeld();
  },

  /* ---------- Baum bearbeiten */
  neueWurzel() {
    if (this.m.baum.wurzel) return;
    const k = { id: this.neueId("b", this.m.baum.knoten), wert: "", links: null, rechts: null };
    this.aendere(() => { this.m.baum.knoten.push(k); this.m.baum.wurzel = k.id; this.auswahl = "b:" + k.id; });
    this.fokusFeld();
  },
  neuesKind(vaterId, seite) {
    const v = Baum.knoten(this.m.baum, vaterId);
    if (!v || v[seite]) return;
    const k = { id: this.neueId("b", this.m.baum.knoten), wert: "", links: null, rechts: null };
    this.aendere(() => { this.m.baum.knoten.push(k); v[seite] = k.id; this.auswahl = "b:" + k.id; });
    this.fokusFeld();
  },
  kindTaste(seite) {
    const b = this.baumKnoten(this.auswahl);
    if (b) this.neuesKind(b.id, seite);
    else if (!this.m.baum.wurzel) this.neueWurzel();
  },
  // Mehrere Werte nacheinander in den Suchbaum einfügen; Doppelte werden gemeldet und übersprungen
  fuegeWerteEin() {
    // Getrennt wird an Leerzeichen und Semikolons; Kommas trennen „50,30,70“ oder „50, 30“ – „2,5“ zwischen Leerzeichen bleibt eine Zahl
    const eingabe = $("werte").value.trim();
    const werte = eingabe.split(/\s/.test(eingabe) ? /[\s;]+|,(?=\s)/ : /[;,]/).map(w => w.trim()).filter(Boolean).slice(0, 200);
    if (!werte.length) { Kern.meldung("Bitte Werte eingeben, z. B. 50 30 70."); return; }
    const doppelt = [], warSuchbaum = !Baum.suchbaumFehler(this.m.baum);
    let letzter = null;
    this.aendere(() => {
      werte.forEach(w => {
        const k = Baum.fuegeEin(this.m.baum, w.slice(0, 40), () => this.neueId("b", this.m.baum.knoten));
        if (k) letzter = k; else doppelt.push(w);
      });
      if (letzter) this.auswahl = "b:" + letzter.id;
    });
    $("werte").value = "";
    requestAnimationFrame(() => this.flaeche.einpassen());
    const n = werte.length - doppelt.length;
    Kern.meldung(`${n} ${n === 1 ? "Wert" : "Werte"} eingefügt` + (doppelt.length ? ` – schon vorhanden: ${doppelt.join(", ")}` : "") + "." +
      (warSuchbaum ? "" : " Hinweis: Der Baum war schon vorher kein Suchbaum; eingefügt wurde trotzdem nach der Suchbaum-Regel."));
  },

  /* ---------- Löschen */
  loesche() {
    const k = this.graphKnoten(this.auswahl), e = this.kante(this.auswahl), b = this.baumKnoten(this.auswahl);
    if (k) this.aendere(() => {
      this.m.knoten = this.m.knoten.filter(x => x !== k);
      this.m.kanten = this.m.kanten.filter(x => x.von !== k.id && x.nach !== k.id);
      this.auswahl = null;
    });
    else if (e) this.aendere(() => { this.m.kanten = this.m.kanten.filter(x => x !== e); this.auswahl = null; });
    else if (b) this.loescheTeilbaum(b);
  },
  loescheTeilbaum(b) {
    const bm = this.m.baum, weg = new Set(Baum.teilbaum(bm, b.id)), vater = Baum.vater(bm, b.id);
    this.aendere(() => {
      bm.knoten = bm.knoten.filter(x => !weg.has(x.id));
      if (vater) { if (vater.links === b.id) vater.links = null; else vater.rechts = null; } else bm.wurzel = null;
      this.auswahl = vater ? "b:" + vater.id : null;
    });
    if (weg.size > 1) Kern.meldung(`Teilbaum mit ${weg.size} Knoten gelöscht – „Rückgängig“ holt ihn zurück.`);
  },

  /* ---------- Eigenschaften */
  feld(text, wert, setzen, hinweis = "") {
    const h = document.createElement("div"); h.className = "feld";
    const id = "f" + Math.random().toString(36).slice(2, 8);
    h.innerHTML = `<label for="${id}">${esc(text)}</label><input id="${id}" type="text" spellcheck="false" autocomplete="off">` +
      (hinweis ? `<small class="dezent">${hinweis}</small>` : "");
    const e = h.querySelector("input"); e.value = wert || "";
    let gemerkt = false;
    e.addEventListener("focus", () => { gemerkt = false; });
    e.addEventListener("input", () => {
      if (!gemerkt) { this.verlauf.merke(); gemerkt = true; }
      setzen(e.value.slice(0, 40));
      this.zeichneNur(); this.zeigeDarstellung(); this.knoepfe(); this.speichere();
    });
    e.addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); e.blur(); } });
    return h;
  },
  haken(text, wert, setzen) {
    const l = document.createElement("label"); l.className = "haken";
    l.innerHTML = `<input type="checkbox" ${wert ? "checked" : ""}> ${esc(text)}`;
    l.querySelector("input").addEventListener("change", ev => this.aendere(() => setzen(ev.target.checked)));
    return l;
  },
  knopf(text, aktion, gesperrt = false) {
    const b = document.createElement("button"); b.type = "button"; b.textContent = text; b.disabled = gesperrt;
    b.addEventListener("click", aktion); return b;
  },
  zeile(...knoepfe) { const z = document.createElement("div"); z.className = "zeile"; z.append(...knoepfe); return z; },
  hinweis(html) { const t = document.createElement("p"); t.className = "dezent klein"; t.innerHTML = html; return t; },

  zeigeEigenschaften() {
    const p = $("eigenschaften"); p.innerHTML = "";
    const h = document.createElement("h2"); p.appendChild(h);
    const k = this.graphKnoten(this.auswahl), e = this.kante(this.auswahl), b = this.baumKnoten(this.auswahl);
    if (k) this.eigenschaftenKnoten(p, h, k);
    else if (e) this.eigenschaftenKante(p, h, e);
    else if (b) this.eigenschaftenBaumknoten(p, h, b);
    else if (this.istBaum()) this.eigenschaftenBaum(p, h);
    else this.eigenschaftenGraph(p, h);
  },
  eigenschaftenGraph(p, h) {
    h.textContent = "Graph";
    p.appendChild(this.feld("Titel", this.m.titel, v => { this.m.titel = v; }));
    p.appendChild(this.haken("gerichtet (Kanten mit Pfeil)", this.m.gerichtet, v => { this.m.gerichtet = v; }));
    p.appendChild(this.haken("gewichtet (Kanten mit Zahl)", this.m.gewichtet, v => { this.m.gewichtet = v; }));
    p.appendChild(this.hinweis("Doppelt auf die Fläche tippen: neuer Knoten. Knoten antippen: bearbeiten, ziehen: verschieben. " +
      "Kante: Knoten antippen und am blauen Pfeil zum zweiten Knoten ziehen."));
  },
  eigenschaftenKnoten(p, h, k) {
    h.textContent = "Knoten";
    p.appendChild(this.feld("Name", k.name, v => { k.name = v; }));
    const n = Graph.nachbarn(this.m, k.id).map(x => Graph.name(this.m, x.id));
    p.appendChild(this.hinweis(n.length ? `Nachbarn: ${esc(n.join(", "))}` : "Noch keine Kanten."));
    p.appendChild(this.zeile(
      this.knopf("Kante von hier …", () => { this.flaeche.setzeVerbindeVon({ id: "k:" + k.id }); this.knoepfe(); this.zeichneNur(); }),
      this.knopf("Löschen", () => this.loesche())));
  },
  eigenschaftenKante(p, h, e) {
    h.textContent = `Kante ${Graph.name(this.m, e.von)} ${this.m.gerichtet ? "→" : "–"} ${Graph.name(this.m, e.nach)}`;
    if (this.m.gewichtet) p.appendChild(this.feld("Gewicht", e.gewicht, v => { e.gewicht = v; }, "z. B. 4 oder 2,5"));
    else p.appendChild(this.hinweis("Gewichte lassen sich einschalten, wenn nichts ausgewählt ist: „gewichtet“."));
    const knoepfe = [];
    if (this.m.gerichtet && !Graph.gegenkante(this.m, e)) {
      knoepfe.push(this.knopf("Richtung umkehren", () => this.aendere(() => { [e.von, e.nach] = [e.nach, e.von]; })));
    }
    knoepfe.push(this.knopf("Löschen", () => this.loesche()));
    p.appendChild(this.zeile(...knoepfe));
  },
  eigenschaftenBaum(p, h) {
    h.textContent = "Binärbaum";
    p.appendChild(this.feld("Titel", this.m.baum.titel, v => { this.m.baum.titel = v; }));
    p.appendChild(this.haken("leere Teilbäume zeigen", this.m.baum.leereZeigen, v => { this.m.baum.leereZeigen = v; }));
    if (!this.m.baum.wurzel) p.appendChild(this.zeile(this.knopf("Wurzel anlegen", () => this.neueWurzel())));
    p.appendChild(this.hinweis("Einen Knoten antippen, um seinen Wert zu ändern oder Kinder anzuhängen."));
  },
  eigenschaftenBaumknoten(p, h, b) {
    const vater = Baum.vater(this.m.baum, b.id);
    h.textContent = vater ? `Knoten (${vater.links === b.id ? "linkes" : "rechtes"} Kind von ${vater.wert || "…"})` : "Wurzel";
    p.appendChild(this.feld("Wert", b.wert, v => { b.wert = v; }));
    const groesse = Baum.teilbaum(this.m.baum, b.id).length;
    p.appendChild(this.zeile(
      this.knopf("＋ linkes Kind", () => this.neuesKind(b.id, "links"), !!b.links),
      this.knopf("＋ rechtes Kind", () => this.neuesKind(b.id, "rechts"), !!b.rechts)));
    p.appendChild(this.zeile(
      this.knopf("Kinder tauschen", () => this.aendere(() => { [b.links, b.rechts] = [b.rechts, b.links]; }), !b.links && !b.rechts),
      this.knopf(groesse > 1 ? `Teilbaum löschen (${groesse})` : "Knoten löschen", () => this.loesche())));
  },

  /* ---------- Darstellungen und Java-Code */
  zeigeDarstellung() {
    if (!$("darstellung").open) return;
    $("darstellung-inhalt").innerHTML = this.istBaum() ? this.darstellungBaum() : this.darstellungGraph();
  },
  // Adjazenzmatrix und Adjazenzliste als Tabellen
  darstellungGraph() {
    const m = this.m;
    if (!m.knoten.length) return '<p class="dezent">Noch kein Knoten gezeichnet.</p>';
    const t = Graph.matrix(m);
    const tabelle = `<div class="tabelle-rahmen"><table class="tabelle"><tr>${t.kopf.map(k => `<th>${esc(k)}</th>`).join("")}</tr>` +
      t.zeilen.map(z => `<tr>${z.map((c, i) => i ? `<td>${esc(c)}</td>` : `<th>${esc(c)}</th>`).join("")}</tr>`).join("") + "</table></div>";
    const hinweise = [];
    if (!Graph.zusammenhaengend(m)) hinweise.push("Der Graph ist nicht zusammenhängend.");
    if (!m.gerichtet && m.kanten.some(e => Graph.gegenkante(m, e))) hinweise.push("Zwischen manchen Knoten gibt es zwei Kanten – ungerichtet zählt nur eine.");
    if (m.gewichtet && m.kanten.some(e => Graph.zahl(e.gewicht) === null)) hinweise.push("Bei manchen Kanten fehlt das Gewicht (?).");
    const namen = m.knoten.map(k => k.name);
    if (namen.some((n, i) => namen.indexOf(n) !== i)) hinweise.push("Manche Knotennamen kommen mehrfach vor.");
    return `<div><h3>Adjazenzmatrix</h3>${tabelle}<div class="zeile"><button type="button" data-kopiere="matrix">Matrix kopieren</button></div></div>` +
      `<div><h3>Adjazenzliste</h3><pre class="code" tabindex="0">${esc(Graph.liste(m).join("\n"))}</pre>` +
      `<h3>Eigenschaften</h3><ul class="liste"><li>${m.knoten.length} Knoten, ${m.kanten.length} Kanten</li>` +
      `<li>${m.gerichtet ? "gerichtet" : "ungerichtet"}, ${m.gewichtet ? "gewichtet" : "ungewichtet"}</li>` +
      hinweise.map(x => `<li>${esc(x)}</li>`).join("") + "</ul></div>" + this.javaBlock(Java.graph(m));
  },
  darstellungBaum() {
    const b = this.m.baum;
    if (!b.wurzel) return '<p class="dezent">Der Baum ist leer.</p>';
    const folge = f => esc(f.map(k => k.wert || "…").join(", "));
    const fehler = Baum.suchbaumFehler(b), blaetter = b.knoten.filter(k => !k.links && !k.rechts).length;
    const suchbaum = fehler ? `nein – ${esc(fehler[1].wert || "…")} steht in der Inorder-Folge nicht hinter ${esc(fehler[0].wert || "…")}` : "ja";
    return `<div><h3>Traversierungen</h3><ul class="liste mono">` +
      `<li>Preorder: ${folge(Baum.preorder(b))}</li><li>Inorder: ${folge(Baum.inorder(b))}</li>` +
      `<li>Postorder: ${folge(Baum.postorder(b))}</li><li>Levelorder: ${folge(Baum.levelorder(b))}</li></ul>` +
      `<h3>Eigenschaften</h3><ul class="liste"><li>${b.knoten.length} Knoten, davon ${blaetter} ${blaetter === 1 ? "Blatt" : "Blätter"}</li>` +
      `<li>${Baum.ebenen(b)} Ebenen</li><li>binärer Suchbaum: ${suchbaum}</li></ul></div>` + this.javaBlock(Java.baum(this.m));
  },
  javaBlock(code) {
    return `<div class="breit"><h3>Java-Code</h3><pre class="code" id="java" tabindex="0">${esc(code)}</pre>` +
      `<div class="zeile"><button type="button" data-kopiere="java">Code kopieren</button></div></div>`;
  },
  async kopiere(was) {
    if (was === "java") {
      const ok = await Kern.kopiere(Java[this.istBaum() ? "baum" : "graph"](this.m));
      Kern.meldung(ok ? "Code kopiert." : "Kopieren war nicht möglich.");
      return;
    }
    const t = Graph.matrix(this.m);
    const zeilen = [t.kopf, ...t.zeilen].map(z => `<tr>${z.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("");
    const html = `<table border="1" cellpadding="4" style="border-collapse:collapse">${zeilen}</table>`;
    const text = [t.kopf, ...t.zeilen].map(z => z.join("\t")).join("\n");
    Kern.meldung(await Kern.kopiereFormatiert(html, text) ? "Matrix kopiert – z. B. in Word einfügen." : "Kopieren war nicht möglich.");
  },

  /* ---------- Dateien */
  istLeer() { return !this.m.knoten.length && !this.m.baum.knoten.length; },
  exportBild() { return Kern.bildAus(zeichne(this.m, {})); },
  dateiname(endung) {
    const titel = this.istBaum() ? this.m.baum.titel : this.m.titel;
    return Kern.dateiname(titel || (this.istBaum() ? "binaerbaum" : "graph"), endung);
  },
  // „Neu“ leert nur die gerade gezeigte Zeichnung (Graph oder Baum)
  neu() {
    const baum = this.istBaum(), los = () => {
      this.aendere(() => {
        const frisch = leer();
        if (baum) this.m.baum = frisch.baum;
        else Object.assign(this.m, { titel: "", gerichtet: false, gewichtet: false, knoten: [], kanten: [] });
        this.auswahl = null;
      });
      this.flaeche.tx = 40; this.flaeche.ty = 40; this.flaeche.s = 1; this.flaeche.setze();
    };
    if (baum ? !this.m.baum.knoten.length : !this.m.knoten.length) return los();
    Kern.dialog("Neu anfangen", `<p>${baum ? "Der Baum" : "Der Graph"} wird geleert. Mit „Rückgängig“ holen Sie ihn zurück.</p>`,
      [{ text: "Abbrechen" }, { text: "Leeren", primaer: true, aktion: los }]);
  },
  // Geteilt wird nur die gerade gezeigte Zeichnung
  nurGezeigt() {
    const d = JSON.parse(JSON.stringify(this.m)), frisch = leer();
    if (this.istBaum()) Object.assign(d, { titel: "", knoten: [], kanten: [], gerichtet: false, gewichtet: false });
    else d.baum = frisch.baum;
    return d;
  },
  lade(daten, meldung) {
    if (!daten || daten.format !== FORMAT) throw new Error("Format");
    const neu = vervollstaendige(daten);
    zeichne(neu, {});                                    // Probezeichnung: Fehler hier ändern noch nichts
    this.aendere(() => { this.m = neu; this.auswahl = null; });
    requestAnimationFrame(() => this.flaeche.einpassen());
    if (meldung) Kern.meldung(meldung);
  },
  ladeBeispiel(name) {
    if (!Object.hasOwn(BEISPIELE, name)) return;
    const b = BEISPIELE[name];
    // Die jeweils andere Zeichnung bleibt erhalten.
    const d = Object.assign(JSON.parse(JSON.stringify(this.m)), JSON.parse(JSON.stringify(b)));
    if (b.art === "baum") {
      d.baum = Object.assign(leer().baum, b.baum);
      if (b.werte) b.werte.split(" ").forEach(w => Baum.fuegeEin(d.baum, w, () => "b" + (d.baum.knoten.length + 1)));
    } else d.baum = this.m.baum;
    delete d.werte;
    this.lade(d, "Beispiel geladen – „Rückgängig“ stellt Ihre Zeichnung wieder her.");
  },
  async ladeAusLink() {
    const t = location.hash.match(/^#g=(.+)$/); if (!t) return;
    history.replaceState(null, "", location.pathname + location.search);
    let daten;
    try { daten = await Kern.dekodiere(t[1]); } catch (e) { Kern.meldung("Der Link enthält keine lesbare Zeichnung."); return; }
    const baum = daten && daten.art === "baum";
    Kern.linkOeffnen(baum ? !this.m.baum.knoten.length : !this.m.knoten.length, () => {
      try { this.lade(this.ergaenze(daten), "Geteilte Zeichnung geöffnet – „Rückgängig“ stellt Ihre vorherige wieder her."); }
      catch (e) { Kern.meldung("Der Link enthält keine lesbare Zeichnung."); }
    });
  },
  // Ein geteilter Link enthält nur Graph oder Baum; die andere eigene Zeichnung bleibt beim Öffnen erhalten
  ergaenze(daten) {
    if (!daten || typeof daten !== "object") return daten;
    const d = Object.assign({}, daten);
    const m = this.m;
    if (d.art === "baum") Object.assign(d, { titel: m.titel, knoten: m.knoten, kanten: m.kanten, gerichtet: m.gerichtet, gewichtet: m.gewichtet });
    else d.baum = this.m.baum;
    return d;
  },
  async teile() {
    const link = location.origin + location.pathname + "#g=" + await Kern.kodiere(this.nurGezeigt());
    const ok = await Kern.kopiere(link);
    Kern.dialog("Link teilen", `<p>${ok ? "Der Link ist kopiert." : "Kopieren Sie den Link:"} Wer ihn öffnet, sieht diese Zeichnung.</p>` +
      `<textarea readonly rows="4" class="link-feld" aria-label="Link">${esc(link)}</textarea>` +
      `<p class="dezent klein">Die Zeichnung steckt im Link selbst (nach dem #) und wird nie an den Server übertragen.</p>`,
      [{ text: "Schließen", primaer: true }]);
  },

  /* ---------- Ereignisse */
  binde() {
    const klick = (id, f) => $(id).addEventListener("click", f);
    klick("art-graph", () => this.setzeArt("graph"));
    klick("art-baum", () => this.setzeArt("baum"));
    klick("btn-knoten", () => this.neuerKnoten());
    klick("btn-verbinden", () => {
      this.modus = this.modus === "verbinden" ? "auswahl" : "verbinden";
      this.flaeche.setzeVerbindeVon(null);
      this.knoepfe(); this.zeichneNur();
    });
    klick("btn-links", () => this.kindTaste("links"));
    klick("btn-rechts", () => this.kindTaste("rechts"));
    klick("btn-loeschen", () => this.loesche());
    klick("btn-rueck", () => this.verlauf.rueckgaengig());
    klick("btn-vor", () => this.verlauf.wiederholen());
    klick("btn-neu", () => this.neu());
    klick("btn-einfuegen", () => this.fuegeWerteEin());
    $("werte").addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); this.fuegeWerteEin(); } });
    $("beispiele").addEventListener("change", ev => { const n = ev.target.value; ev.target.value = ""; this.ladeBeispiel(n); });
    $("darstellung").addEventListener("toggle", () => this.zeigeDarstellung());
    $("darstellung-inhalt").addEventListener("click", ev => { const b = ev.target.closest("[data-kopiere]"); if (b) this.kopiere(b.dataset.kopiere); });
    this.bindeDateien();
    this.bindeTastatur();
  },
  // Öffnen, Speichern, Bild- und Code-Export, Teilen
  bindeDateien() {
    $("btn-oeffnen").addEventListener("click", async () => {
      const d = await Kern.oeffneDatei(".graph,.json,application/json"); if (!d) return;
      try { this.lade(JSON.parse(d.text), `„${d.name}“ geöffnet.`); } catch (e) { Kern.meldung("Diese Datei ist keine Zeichnung dieses Werkzeugs."); }
    });
    $("btn-speichern").addEventListener("click", () => Kern.speichereDatei(this.dateiname("graph"), JSON.stringify(this.m, null, 1), "application/json"));
    $("btn-svg").addEventListener("click", () => Kern.exportiereSVG(this.exportBild().svg, this.dateiname("svg")));
    $("btn-png").addEventListener("click", async () => {
      const b = this.exportBild();
      try { await Kern.exportierePNG(b.svg, b.breite, b.hoehe, this.dateiname("png")); }
      catch (e) { Kern.meldung("PNG-Export war nicht möglich – bitte SVG verwenden."); }
    });
    $("btn-drucken").addEventListener("click", () => { $("druck").innerHTML = this.exportBild().svg; window.print(); });
    $("btn-teilen").addEventListener("click", () => this.teile());
    $("zoom-plus").addEventListener("click", () => this.flaeche.zoom(1.25));
    $("zoom-minus").addEventListener("click", () => this.flaeche.zoom(0.8));
    $("zoom-passend").addEventListener("click", () => this.flaeche.einpassen());
  },
  bindeTastatur() {
    document.addEventListener("keydown", ev => {
      const imFeld = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName);
      const strg = ev.ctrlKey || ev.metaKey, t = ev.key.toLowerCase();
      if (imFeld || document.querySelector("dialog[open]")) return;
      if (strg && t === "z" && !ev.shiftKey) { ev.preventDefault(); this.verlauf.rueckgaengig(); }
      else if (strg && (t === "y" || (t === "z" && ev.shiftKey))) { ev.preventDefault(); this.verlauf.wiederholen(); }
      else if ((ev.key === "Delete" || ev.key === "Backspace") && this.auswahl) { ev.preventDefault(); this.loesche(); }
      else if (this.istBaum() && !strg && !ev.altKey && (t === "l" || t === "r")) { ev.preventDefault(); this.kindTaste(t === "l" ? "links" : "rechts"); }
      else if (ev.key === "Escape" && this.modus === "verbinden") {
        this.modus = "auswahl"; this.flaeche.setzeVerbindeVon(null); this.knoepfe(); this.zeichneNur();
      } else if (ev.key === "Escape" && this.auswahl) this.waehle(null);
    });
  }
};

App.init();
