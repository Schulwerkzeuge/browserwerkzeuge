/* UML-Editor · Version 1.4.1 · SPDX-License-Identifier: Apache-2.0 · © 2026 St.-Antonius-Gymnasium Lüdinghausen
 * UML-Klassendiagramme als Entwurfs- oder Implementationsdiagramm zeichnen, Abiturklassen (NRW) als Vorlagen,
 * Export als SVG/PNG und Java-Gerüst. Alles bleibt im Browser.
 * Technik: Klassen und Beziehungen stehen als Liste im Modell; gezeichnet wird als SVG-Text (Kasten-Größen werden mit
 * einer Canvas gemessen), Verschieben und Zoomen übernimmt Kern.Flaeche aus diagramm-kern.js.
 */
"use strict";
const { $, esc } = Kern;
const SPEICHER = "browserwerkzeuge-uml";
const FORMAT = "browserwerkzeuge-uml";
const ALT_FORMAT = "anton-uml";                 // Dateien, Links und Speicher aus Version 1.x – werden weiter gelesen
const FONT_PX = 14, ZH = 18, PAD = 6, MINB = 140;
const SCHRIFT = `${FONT_PX}px Arial, Helvetica, sans-serif`;
const SVGSCHRIFT = 'font-family="Arial, Helvetica, sans-serif"';

const ARTEN = {
  assoziation:     { name: "Assoziation",               strich: false, ende: "",          anfang: "" },
  gerichtet:       { name: "Gerichtete Assoziation",    strich: false, ende: "offen",     anfang: "" },
  aggregation:     { name: "Aggregation (◇ am Ganzen)", strich: false, ende: "",          anfang: "raute" },
  komposition:     { name: "Komposition (◆ am Ganzen)", strich: false, ende: "",          anfang: "raute-voll" },
  vererbung:       { name: "Vererbung (→ Oberklasse)",  strich: false, ende: "dreieck",   anfang: "" },
  implementierung: { name: "Implementierung (→ Interface)", strich: true, ende: "dreieck", anfang: "" },
  abhaengigkeit:   { name: "Abhängigkeit",              strich: true,  ende: "offen",     anfang: "" }
};

const leer = () => ({ format: FORMAT, version: 1, titel: "", ansicht: "implementation", klassen: [], beziehungen: [] });

/* ------------------------------------------------------------------ Abiturklassen (Dokumentation NRW, Stand 10/2021) */
const ABI = {
  "Queue<ContentType>": ["", "+ Queue()\n+ isEmpty(): boolean\n+ enqueue(pContent: ContentType): void\n+ dequeue(): void\n+ front(): ContentType"],
  "Stack<ContentType>": ["", "+ Stack()\n+ isEmpty(): boolean\n+ push(pContent: ContentType): void\n+ pop(): void\n+ top(): ContentType"],
  "List<ContentType>": ["", "+ List()\n+ isEmpty(): boolean\n+ hasAccess(): boolean\n+ next(): void\n+ toFirst(): void\n+ toLast(): void\n+ getContent(): ContentType\n+ setContent(pContent: ContentType): void\n+ append(pContent: ContentType): void\n+ insert(pContent: ContentType): void\n+ concat(pList: List<ContentType>): void\n+ remove(): void"],
  "BinaryTree<ContentType>": ["", "+ BinaryTree()\n+ BinaryTree(pContent: ContentType)\n+ BinaryTree(pContent: ContentType, pLeftTree: BinaryTree<ContentType>, pRightTree: BinaryTree<ContentType>)\n+ isEmpty(): boolean\n+ setContent(pContent: ContentType): void\n+ getContent(): ContentType\n+ setLeftTree(pTree: BinaryTree<ContentType>): void\n+ setRightTree(pTree: BinaryTree<ContentType>): void\n+ getLeftTree(): BinaryTree<ContentType>\n+ getRightTree(): BinaryTree<ContentType>"],
  "BinarySearchTree<ContentType extends ComparableContent<ContentType>>": ["", "+ BinarySearchTree()\n+ isEmpty(): boolean\n+ insert(pContent: ContentType): void\n+ search(pContent: ContentType): ContentType\n+ remove(pContent: ContentType): void\n+ getContent(): ContentType\n+ getLeftTree(): BinarySearchTree<ContentType>\n+ getRightTree(): BinarySearchTree<ContentType>"],
  "ComparableContent<ContentType>": ["", "+ isGreater(pComparableContent: ContentType): boolean\n+ isEqual(pComparableContent: ContentType): boolean\n+ isLess(pComparableContent: ContentType): boolean", "interface"],
  "Graph": ["", "+ Graph()\n+ addVertex(pVertex: Vertex): void\n+ addEdge(pEdge: Edge): void\n+ removeVertex(pVertex: Vertex): void\n+ removeEdge(pEdge: Edge): void\n+ getVertex(pID: String): Vertex\n+ getVertices(): List<Vertex>\n+ getNeighbours(pVertex: Vertex): List<Vertex>\n+ getEdges(): List<Edge>\n+ getEdges(pVertex: Vertex): List<Edge>\n+ getEdge(pVertex: Vertex, pAnotherVertex: Vertex): Edge\n+ setAllVertexMarks(pMark: boolean): void\n+ allVerticesMarked(): boolean\n+ setAllEdgeMarks(pMark: boolean): void\n+ allEdgesMarked(): boolean\n+ isEmpty(): boolean"],
  "Vertex": ["", "+ Vertex(pID: String)\n+ getID(): String\n+ setMark(pMark: boolean): void\n+ isMarked(): boolean"],
  "Edge": ["", "+ Edge(pVertex: Vertex, pAnotherVertex: Vertex, pWeight: double)\n+ setWeight(pWeight: double): void\n+ getWeight(): double\n+ getVertices(): Vertex[]\n+ setMark(pMark: boolean): void\n+ isMarked(): boolean"],
  "Client": ["", "+ Client(pServerIP: String, pServerPort: int)\n+ isConnected(): boolean\n+ send(pMessage: String): void\n+ close(): void\n+ processMessage(pMessage: String): void {abstract}", "abstrakt"],
  "Server": ["", "+ Server(pPort: int)\n+ isOpen(): boolean\n+ isConnectedTo(pClientIP: String, pClientPort: int): boolean\n+ send(pClientIP: String, pClientPort: int, pMessage: String): void\n+ sendToAll(pMessage: String): void\n+ closeConnection(pClientIP: String, pClientPort: int): void\n+ close(): void\n+ processNewConnection(pClientIP: String, pClientPort: int): void {abstract}\n+ processMessage(pClientIP: String, pClientPort: int, pMessage: String): void {abstract}\n+ processClosingConnection(pClientIP: String, pClientPort: int): void {abstract}", "abstrakt"],
  "Connection": ["", "+ Connection(pServerIP: String, pServerPort: int)\n+ send(pMessage: String): void\n+ receive(): String\n+ close(): void"],
  "DatabaseConnector": ["", "+ DatabaseConnector(pIP: String, pPort: int, pDatabase: String, pUsername: String, pPassword: String)\n+ executeStatement(pSQLStatement: String): void\n+ getCurrentQueryResult(): QueryResult\n+ getErrorMessage(): String\n+ close(): void"],
  "QueryResult": ["", "+ getData(): String[][]\n+ getColumnNames(): String[]\n+ getColumnTypes(): String[]\n+ getRowCount(): int\n+ getColumnCount(): int"]
};

/* ------------------------------------------------------------------ Mitglieder lesen */
const Mitglied = {
  // "- name: String", "+ getName(): String", "+ setName(pName: String): void {abstract}"
  lies(zeile) {
    const abstrakt = /\{abstract\}\s*$/i.test(zeile);
    const z = zeile.replace(/\{abstract\}\s*$/i, "").trim();
    const m = z.match(/^([+\-#~])?\s*([\wÄÖÜäöüß$]+)\s*(?:\((.*)\))?\s*(?::\s*(.+))?$/);
    if (!m) return { roh: z, abstrakt };
    return { sicht: m[1] || "", name: m[2], methode: m[3] !== undefined, params: (m[3] || "").trim(), typ: (m[4] || "").trim(), abstrakt, roh: z };
  },
  params(text) {                                       // "pA: int, pB: List<X>" → [{name, typ}]
    const teile = []; let tiefe = 0, akt = "";
    for (const c of text) { if (c === "<") tiefe++; if (c === ">") tiefe--; if (c === "," && !tiefe) { teile.push(akt); akt = ""; } else akt += c; }
    if (akt.trim()) teile.push(akt);
    return teile.map(t => { const [n, ...r] = t.split(":"); return { name: n.trim(), typ: r.join(":").trim() }; });
  },
  entwurf(zeile) {                                     // ohne Sichtbarkeit und Datentypen
    const m = this.lies(zeile);
    if (!m.name) return m.roh;
    return m.methode ? `${m.name}(${this.params(m.params).map(p => p.name).join(", ")})` : m.name;
  }
};

/* ------------------------------------------------------------------ Größen und Zeichnen */
const zeilen = t => String(t || "").split("\n").map(z => z.trimEnd()).filter(z => z.trim());
function inhalt(k, ansicht) {
  const f = ansicht === "entwurf" ? z => Mitglied.entwurf(z) : z => z.replace(/\s*\{abstract\}\s*$/i, "");
  return { attr: zeilen(k.attribute).map(z => ({ t: f(z), abstrakt: false })),
           meth: zeilen(k.methoden).map(z => ({ t: f(z), abstrakt: /\{abstract\}\s*$/i.test(z) })) };
}
function kasten(k, ansicht) {
  const i = inhalt(k, ansicht);
  const kopf = [...(k.art === "interface" ? ["«interface»"] : k.art === "abstrakt" ? ["«abstract»"] : []), k.name || "Klasse"];
  const breite = Math.max(MINB, ...kopf.map(t => Kern.textBreite(t, "bold " + SCHRIFT) + 2 * PAD + 8),
    ...[...i.attr, ...i.meth].map(z => Kern.textBreite(z.t, SCHRIFT) + 2 * PAD + 4));
  const kh = kopf.length * ZH + 2 * PAD, ah = Math.max(1, i.attr.length) * ZH + PAD, mh = Math.max(1, i.meth.length) * ZH + PAD;
  return { w: Math.ceil(breite), h: kh + ah + mh, kh, ah, mh, kopf, i };
}
function randpunkt(k, g, zx, zy) {                    // Schnittpunkt der Linie Mitte→(zx,zy) mit dem Kasten
  const cx = k.x + g.w / 2, cy = k.y + g.h / 2, dx = zx - cx, dy = zy - cy;
  if (!dx && !dy) return [cx, cy];
  const t = Math.min(dx ? (g.w / 2) / Math.abs(dx) : Infinity, dy ? (g.h / 2) / Math.abs(dy) : Infinity);
  return [cx + dx * t, cy + dy * t];
}
const zahl = v => v.toFixed(1);
function spitze(art, x, y, ux, uy, kl) {               // Ende bei (x,y), Richtung (ux,uy) zeigt auf den Kasten
  const nx = -uy, ny = ux;
  if (art === "offen") return `<path d="M${zahl(x - ux * 13 + nx * 6)} ${zahl(y - uy * 13 + ny * 6)} L${zahl(x)} ${zahl(y)} L${zahl(x - ux * 13 - nx * 6)} ${zahl(y - uy * 13 - ny * 6)}" fill="none" stroke="#000" stroke-width="1.5" class="${kl}"/>`;
  if (art === "dreieck") return `<polygon points="${zahl(x)},${zahl(y)} ${zahl(x - ux * 16 + nx * 9)},${zahl(y - uy * 16 + ny * 9)} ${zahl(x - ux * 16 - nx * 9)},${zahl(y - uy * 16 - ny * 9)}" fill="#fff" stroke="#000" stroke-width="1.5" class="u-hohl ${kl}"/>`;
  if (art === "raute" || art === "raute-voll") {
    const voll = art === "raute-voll";
    return `<polygon points="${zahl(x)},${zahl(y)} ${zahl(x - ux * 11 + nx * 6)},${zahl(y - uy * 11 + ny * 6)} ${zahl(x - ux * 22)},${zahl(y - uy * 22)} ${zahl(x - ux * 11 - nx * 6)},${zahl(y - uy * 11 - ny * 6)}" fill="${voll ? "#000" : "#fff"}" stroke="#000" stroke-width="1.5" class="${voll ? "u-voll" : "u-hohl"} ${kl}"/>`;
  }
  return "";
}
function text(x, y, t, anker = "middle", kl = "u-text", extra = "") {
  return `<text x="${zahl(x)}" y="${zahl(y)}" ${SVGSCHRIFT} font-size="${FONT_PX}" text-anchor="${anker}" fill="#000" class="${kl}"${extra}>${esc(t)}</text>`;
}
function halo(x, y, t, anker = "middle") {
  return `<text x="${zahl(x)}" y="${zahl(y)}" ${SVGSCHRIFT} font-size="13" text-anchor="${anker}" dominant-baseline="middle" fill="#000" stroke="#fff" stroke-width="4" paint-order="stroke" class="u-halo">${esc(t)}</text>`;
}

/* Ganzes Diagramm als SVG-Text: erst die Beziehungen (mehrere zwischen denselben Klassen leicht versetzt, reflexive als
   Bogen; Pfeilspitzen, Rollennamen, Kardinalitäten), darüber die Klassen-Kästen, zuletzt Griff und Titel. */
function zeichne(m, z = {}) {
  const groessen = new Map(m.klassen.map(k => [k.id, kasten(k, m.ansicht)]));
  const pos = new Map(m.klassen.map(k => [k.id, k]));
  const teile = [];
  // Beziehungen: parallele Linien zwischen denselben Klassen leicht versetzen
  const paare = new Map();
  m.beziehungen.forEach(b => { const s = [b.von, b.nach].sort().join("|"); paare.set(s, [...(paare.get(s) || []), b.id]); });
  m.beziehungen.forEach(b => {
    const ka = pos.get(b.von), kb = pos.get(b.nach); if (!ka || !kb) return;
    const ga = groessen.get(b.von), gb = groessen.get(b.nach), art = ARTEN[b.art] || ARTEN.assoziation;
    const kl = "u-linie" + (z.auswahl === "b:" + b.id ? " markiert" : "");
    let d, s, e, ux, uy;
    if (ka === kb) {                                    // reflexive Beziehung: Bogen oben rechts
      const x = ka.x + ga.w, y = ka.y;
      s = [x - 30, y]; e = [x, y + 24];
      d = `M${zahl(s[0])} ${zahl(s[1])} C${zahl(s[0])} ${zahl(y - 46)} ${zahl(x + 46)} ${zahl(e[1])} ${zahl(e[0])} ${zahl(e[1])}`;
      ux = -1; uy = 0;
      teile.push(`<g data-ziel="b:${b.id}"><path d="${d}" fill="none" stroke="transparent" stroke-width="14"/><path d="${d}" fill="none" stroke="#000" stroke-width="1.5"${art.strich ? ' stroke-dasharray="6 4"' : ""} class="${kl}"/>` +
        spitze(art.ende, e[0], e[1], ux, uy, kl) + spitze(art.anfang, s[0], s[1], 0, 1, kl) +
        (b.beschriftung ? halo(x + 30, y - 26, b.beschriftung) : "") +
        (b.kardNach ? halo(e[0] + 10, e[1] + 12, b.kardNach, "start") : "") +
        (b.kardVon ? halo(s[0] - 14, s[1] - 12, b.kardVon, "end") : "") + "</g>");
      return;
    }
    const liste = paare.get([b.von, b.nach].sort().join("|")), nr = liste.indexOf(b.id), versatz = (nr - (liste.length - 1) / 2) * 18;
    const ca = [ka.x + ga.w / 2, ka.y + ga.h / 2], cb = [kb.x + gb.w / 2, kb.y + gb.h / 2];
    const L = Math.hypot(cb[0] - ca[0], cb[1] - ca[1]) || 1;
    const vx = (cb[0] - ca[0]) / L, vy = (cb[1] - ca[1]) / L, px = -vy * versatz, py = vx * versatz;
    s = randpunkt(ka, ga, cb[0] + px, cb[1] + py); e = randpunkt(kb, gb, ca[0] + px, ca[1] + py);
    s = [s[0] + px, s[1] + py]; e = [e[0] + px, e[1] + py];
    ux = vx; uy = vy;
    d = `M${zahl(s[0])} ${zahl(s[1])} L${zahl(e[0])} ${zahl(e[1])}`;
    const nx = -uy, ny = ux, seite = ny > 0 ? -1 : 1;
    let g = `<g data-ziel="b:${b.id}"><path d="${d}" fill="none" stroke="transparent" stroke-width="14"/>` +
      `<path d="${d}" fill="none" stroke="#000" stroke-width="1.5"${art.strich ? ' stroke-dasharray="6 4"' : ""} class="${kl}"/>` +
      spitze(art.ende, e[0], e[1], ux, uy, kl) + spitze(art.anfang, s[0], s[1], -ux, -uy, kl);
    if (b.beschriftung) {                              // Rollenname gehört ans Ende, auf die andere Seite als die Kardinalität
      const amEnde = ["gerichtet", "aggregation", "komposition", "assoziation"].includes(b.art);
      const lx = amEnde ? e[0] - ux * 34 + nx * 13 * seite : (s[0] + e[0]) / 2 + nx * 12 * seite;
      const ly = amEnde ? e[1] - uy * 34 + ny * 13 * seite : (s[1] + e[1]) / 2 + ny * 12 * seite;
      g += halo(lx, ly, b.beschriftung);
    }
    if (b.kardVon) g += halo(s[0] + ux * 30 - nx * 12 * seite, s[1] + uy * 30 - ny * 12 * seite, b.kardVon);
    if (b.kardNach) g += halo(e[0] - ux * 30 - nx * 12 * seite, e[1] - uy * 30 - ny * 12 * seite, b.kardNach);
    teile.push(g + "</g>");
  });
  // Klassen
  m.klassen.forEach(k => {
    const g = groessen.get(k.id), x = k.x, y = k.y;
    const kl = "u-kasten" + (z.auswahl === "k:" + k.id ? " markiert" : "") + (z.verbindeVon === "k:" + k.id ? " verbinde" : "");
    let s = `<g data-ziel="k:${k.id}" data-knoten data-ziehbar>` +
      `<rect x="${x}" y="${y}" width="${g.w}" height="${g.h}" fill="#fff" stroke="#000" stroke-width="1.5" class="${kl}"/>` +
      `<line x1="${x}" y1="${y + g.kh}" x2="${x + g.w}" y2="${y + g.kh}" stroke="#000" stroke-width="1.2" class="u-trenn"/>` +
      `<line x1="${x}" y1="${y + g.kh + g.ah}" x2="${x + g.w}" y2="${y + g.kh + g.ah}" stroke="#000" stroke-width="1.2" class="u-trenn"/>`;
    g.kopf.forEach((t, i) => {
      const name = i === g.kopf.length - 1;
      s += text(x + g.w / 2, y + PAD + i * ZH + ZH * 0.75, t, "middle", "u-text",
        name ? ` font-weight="bold"${k.art === "abstrakt" || k.art === "interface" ? ' font-style="italic"' : ""}` : ' font-size="12"');
    });
    g.i.attr.forEach((a, i) => { s += text(x + PAD, y + g.kh + PAD / 2 + i * ZH + ZH * 0.75, a.t, "start"); });
    g.i.meth.forEach((a, i) => {
      const zeileY = y + g.kh + g.ah + PAD / 2 + i * ZH + ZH * 0.75;
      s += text(x + PAD, zeileY, a.t, "start", "u-text", a.abstrakt ? ' font-style="italic"' : "");
    });
    teile.push(s + "</g>");
  });
  const sel = m.klassen.find(k => z.auswahl === "k:" + k.id);
  const f = v => v.toFixed(1);
  if (sel) {
    const g = groessen.get(sel.id), k = Math.min(1.6, Math.max(1, 1 / (z.skala || 1)));
    teile.push(Kern.griff("k:" + sel.id, sel.x + g.w + 6 * k, sel.y - 6 * k, z.skala || 1));
  }
  if (m.titel.trim() && m.klassen.length) {
    const minX = Math.min(...m.klassen.map(k => k.x)), minY = Math.min(...m.klassen.map(k => k.y));
    teile.push(`<text x="${minX}" y="${minY - 22}" ${SVGSCHRIFT} font-size="16" font-weight="bold" fill="#000" class="u-text">${esc(m.titel)}</text>`);
  }
  return teile.join("");
}

/* ------------------------------------------------------------------ Java-Gerüst */
const Java = {
  sicht: { "+": "public", "-": "private", "#": "protected", "~": "" },
  standard(typ) {
    if (/^(int|long|short|byte)$/.test(typ)) return "0";
    if (/^(double|float)$/.test(typ)) return "0.0";
    if (typ === "boolean") return "false";
    if (typ === "char") return "' '";
    return "null";
  },
  vielfach(k) {                                   // „*“, „n“, „1..*“, „0..10“, „3“ … = mehrere
    const t = String(k || "").trim().toLowerCase(); if (!t) return false;
    const ober = t.includes("..") ? t.split("..").pop().trim() : t;
    return /^[*nm]$/.test(ober) || (/^\d+$/.test(ober) && +ober > 1);
  },
  // Aufruf des Oberklassen-Konstruktors, falls die Oberklasse keinen parameterlosen hat (sonst übersetzt Java nicht).
  // Argumente: gleichnamige Parameter des eigenen Konstruktors, sonst Standardwerte (0, false, null …).
  superAufruf(oberklasse, eigeneParams) {
    if (!oberklasse) return "";
    const grundname = String(oberklasse.name).replace(/<.*$/, "").trim();
    const konstruktoren = zeilen(oberklasse.methoden).map(z => Mitglied.lies(z)).filter(mm => mm.name === grundname && mm.methode);
    if (!konstruktoren.length || konstruktoren.some(k => !k.params.trim())) return "";
    const eigene = new Set(eigeneParams.map(p => p.name));
    const args = Mitglied.params(konstruktoren[0].params).map(p => (eigene.has(p.name) ? p.name : this.standard(p.typ)));
    return `super(${args.join(", ")});`;
  },

  /* Java-Gerüst aller Klassen: Kopf mit extends/implements, Attribute, Referenzattribute aus gerichteten Beziehungen
     (Rollenname), Methoden mit leerem Rumpf und passendem return. Abiturklassen werden nicht neu geschrieben. */
  erzeuge(m) {
    const name = id => (m.klassen.find(k => k.id === id) || {}).name || "Object";
    const grund = n => String(n).replace(/<.*$/, "").trim();
    const abi = new Set(Object.keys(ABI).map(grund));
    return m.klassen.map(k => {
      if (abi.has(grund(k.name))) return `// ${k.name}: Abiturklasse – liegt bereits vor und wird nicht neu geschrieben.`;
      const ober = m.beziehungen.filter(b => b.von === k.id && b.art === "vererbung").map(b => name(b.nach));
      const oberklasse = m.klassen.find(x => m.beziehungen.some(b => b.von === k.id && b.art === "vererbung" && b.nach === x.id));
      const schnitt = m.beziehungen.filter(b => b.von === k.id && b.art === "implementierung").map(b => name(b.nach));
      const istI = k.art === "interface";
      const abstrakteMethode = zeilen(k.methoden).some(z => /\{abstract\}\s*$/i.test(z));
      const abstrakt = k.art === "abstrakt" || (!istI && abstrakteMethode);
      const kopf = `public ${abstrakt && !istI ? "abstract " : ""}${istI ? "interface" : "class"} ${k.name || "Klasse"}` +
        (ober.length ? ` extends ${istI ? ober.join(", ") : ober[0]}` : "") + (schnitt.length && !istI ? ` implements ${schnitt.join(", ")}` : "");
      const aus = [];
      if (!istI && ober.length > 1) aus.push(`// Hinweis: Java erlaubt nur eine Oberklasse – ${ober.slice(1).join(", ")} wurde weggelassen.`);
      if (k.art !== "abstrakt" && !istI && abstrakteMethode) aus.push("// Hinweis: Die Klasse enthält abstrakte Methoden und ist deshalb abstrakt.");
      aus.push(kopf + " {");
      const attr = zeilen(k.attribute).map(z => Mitglied.lies(z));
      const vorhanden = new Set(attr.map(a => a.name));
      attr.forEach(a => {
        if (!a.name) { aus.push(`    // ${a.roh}`); return; }
        const s = this.sicht[a.sicht] ?? "private";
        const [typ, ...rest] = (a.typ || "Object").split("="), init = rest.join("=").trim();
        if (istI) {
          aus.push(`    public static final ${typ.trim()} ${a.name.toUpperCase()} = ${init || "/* Wert */ " + this.standard(typ.trim())};   // Interfaces haben nur Konstanten`);
          return;
        }
        aus.push(`    ${s ? s + " " : ""}${typ.trim()} ${a.name}${init ? " = " + init : ""};`);
      });
      // Referenzattribute aus gerichteten Beziehungen (Rollenname an der Linie)
      m.beziehungen.filter(b => b.von === k.id && ["gerichtet", "aggregation", "komposition"].includes(b.art) && b.beschriftung).forEach(b => {
        const n = b.beschriftung.replace(/^[+\-#~]\s*/, "").trim();
        if (!/^[A-Za-z_]\w*$/.test(n) || vorhanden.has(n)) return;
        const s = this.sicht[(b.beschriftung.trim()[0] || "")] ?? "private";
        aus.push(`    ${s ? s + " " : ""}${this.vielfach(b.kardNach) ? `List<${name(b.nach)}>` : name(b.nach)} ${n};`);
      });
      const meth = zeilen(k.methoden).map(z => Mitglied.lies(z));
      if (aus.length > aus.indexOf(kopf + " {") + 1 && meth.length) aus.push("");
      meth.forEach((mm, i) => {
        if (!mm.name) { aus.push(`    // ${mm.roh}`); return; }
        const p = Mitglied.params(mm.params).map(x => `${x.typ || "Object"} ${x.name}`).join(", ");
        const konstruktor = mm.name === grund(k.name);
        const s = this.sicht[mm.sicht] ?? "public";
        const typ = konstruktor ? "" : (mm.typ || "void") + " ";
        if (istI) { aus.push(`    ${typ}${mm.name}(${p});`); return; }
        if (mm.abstrakt) { aus.push(`    ${s ? s + " " : ""}abstract ${typ}${mm.name}(${p});`); return; }
        aus.push(`    ${s ? s + " " : ""}${typ}${mm.name}(${p}) {`);
        const sup = konstruktor && !istI ? this.superAufruf(oberklasse, Mitglied.params(mm.params)) : "";
        if (sup) aus.push(`        ${sup}`);
        if (!konstruktor && mm.typ && mm.typ !== "void") aus.push(`        return ${this.standard(mm.typ)};`);
        aus.push("    }");
        if (i < meth.length - 1) aus.push("");
      });
      aus.push("}");
      return aus.join("\n");
    }).join("\n\n");
  }
};

/* ------------------------------------------------------------------ Beispiele */
const K = (id, name, x, y, attribute = "", methoden = "", art = "klasse") => ({ id, name, x, y, art, attribute, methoden });
const B = (id, von, nach, art, beschriftung = "", kardVon = "", kardNach = "") => ({ id, von, nach, art, beschriftung, kardVon, kardNach });
const BEISPIELE = {
  praxis: { titel: "Arztpraxis mit Warteschlange", klassen: [
      K("k1", "Arztpraxis", 60, 80, "", "+ Arztpraxis()\n+ patientKommt(pName: String): void\n+ naechsterPatient(): String"),
      K("k2", "Queue<Patient>", 420, 70, "", "+ Queue()\n+ isEmpty(): boolean\n+ enqueue(pContent: Patient): void\n+ dequeue(): void\n+ front(): Patient"),
      K("k3", "Patient", 470, 330, "- name: String\n- ankunft: int", "+ Patient(pName: String, pAnkunft: int)\n+ getName(): String\n+ getAnkunft(): int")],
    beziehungen: [B("b1", "k1", "k2", "gerichtet", "-warteschlange", "", "1"), B("b2", "k2", "k3", "gerichtet", "", "", "*")] },
  fahrzeuge: { titel: "Vererbung", klassen: [
      K("k1", "Fahrzeug", 250, 60, "- kennzeichen: String\n- raeder: int", "+ Fahrzeug(pKennzeichen: String)\n+ getKennzeichen(): String\n+ fahre(pKm: double): void {abstract}", "abstrakt"),
      K("k2", "Auto", 100, 300, "- tankinhalt: double", "+ Auto(pKennzeichen: String)\n+ fahre(pKm: double): void\n+ tanke(pLiter: double): void"),
      K("k3", "Fahrrad", 420, 300, "- gaenge: int", "+ Fahrrad(pKennzeichen: String)\n+ fahre(pKm: double): void")],
    beziehungen: [B("b1", "k2", "k1", "vererbung"), B("b2", "k3", "k1", "vererbung")] },
  bibliothek: { titel: "Bibliothek", klassen: [
      K("k1", "Bibliothek", 60, 100, "- name: String", "+ Bibliothek(pName: String)\n+ fuegeHinzu(pBuch: Buch): void\n+ sucheTitel(pTitel: String): Buch"),
      K("k2", "Buch", 460, 100, "- titel: String\n- autor: String\n- isbn: String\n- ausgeliehen: boolean", "+ Buch(pTitel: String, pAutor: String, pIsbn: String)\n+ getTitel(): String\n+ istAusgeliehen(): boolean\n+ setAusgeliehen(pWert: boolean): void")],
    beziehungen: [B("b1", "k1", "k2", "aggregation", "-buecher", "1", "*")] }
};

/* ------------------------------------------------------------------ Anwendung */
const App = {
  m: leer(), auswahl: null, modus: "auswahl", neueArt: "gerichtet",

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
        if (!z) { this.neueKlasse(p.x, p.y); return; }
        this.waehle(z.id); const f = $("eigenschaften").querySelector("input,textarea"); if (f) { f.focus(); f.select(); }
      },
      onZiehStart: () => this.verlauf.merke(),
      onZiehen: (z, dx, dy) => { const k = this.klasse(z.id); if (k) { k.x += dx; k.y += dy; this.zeichneNur(); } },
      onZiehEnde: () => {
        this.m.klassen.forEach(k => { k.x = Math.round(k.x / 5) * 5; k.y = Math.round(k.y / 5) * 5; });
        this.zeichneNur();
        this.speichere();
        this.knoepfe();
      },
      onVerbinde: (von, nach) => this.verbinde(von, nach),
      onVerbindeStart: () => this.zeichneNur(),
      beschreibe: zid => {
        const k = this.klasse(zid);
        if (k) return `${k.art === "interface" ? "Interface" : k.art === "abstrakt" ? "Abstrakte Klasse" : "Klasse"} ${k.name || "ohne Namen"}`;
        const b = this.beziehung(zid), n = id => (this.m.klassen.find(x => x.id === id) || {}).name || "?";
        return b ? `${(ARTEN[b.art] || ARTEN.assoziation).name.replace(/ \(.*\)$/, "")} von ${n(b.von)} zu ${n(b.nach)}` : "";
      },
      onZoom: () => { if (this.auswahl && this.auswahl.startsWith("k:")) this.zeichneNur(); }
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
    m.titel = P.text(d.titel).slice(0, 200); m.ansicht = P.wahl(d.ansicht, ["implementation", "entwurf"], "implementation");
    const ids = new Set();
    m.klassen = P.liste(d.klassen)
      .filter(k => P.id(k.id) && !ids.has(k.id) && ids.add(k.id))
      .slice(0, 300)
      .map(k => ({
        id: k.id, name: P.text(k.name).slice(0, 120), x: P.zahl(k.x), y: P.zahl(k.y),
        art: P.wahl(k.art, ["klasse", "abstrakt", "interface"], "klasse"),
        attribute: P.text(k.attribute), methoden: P.text(k.methoden)
      }));
    const bids = new Set();
    m.beziehungen = P.liste(d.beziehungen).filter(b => P.id(b.id) && !bids.has(b.id) && bids.add(b.id) && ids.has(b.von) && ids.has(b.nach)).slice(0, 1000)
      .map(b => ({ id: b.id, von: b.von, nach: b.nach, art: P.wahl(b.art, Object.keys(ARTEN), "assoziation"),
        beschriftung: P.text(b.beschriftung).slice(0, 80), kardVon: P.text(b.kardVon).slice(0, 20), kardNach: P.text(b.kardNach).slice(0, 20) }));
    return m;
  },
  klasse(zid) { return zid && zid.startsWith("k:") ? this.m.klassen.find(k => k.id === zid.slice(2)) : null; },
  beziehung(zid) { return zid && zid.startsWith("b:") ? this.m.beziehungen.find(b => b.id === zid.slice(2)) : null; },
  neueId(p, l) { let n = 1; while (l.some(x => x.id === p + n)) n++; return p + n; },
  pruefeAuswahl() { if (this.auswahl && !this.klasse(this.auswahl) && !this.beziehung(this.auswahl)) this.auswahl = null; },
  aendere(f) { this.verlauf.merke(); f(); this.aktualisiere(); },
  speichere() { Kern.speicher.schreib(SPEICHER, this.m); },

  zeichneNur() {
    this.flaeche.inhalt(zeichne(this.m, {
      auswahl: this.auswahl,
      verbindeVon: this.flaeche.verbindeVon ? this.flaeche.verbindeVon.id : null,
      skala: this.flaeche.s
    }));
    $("modus-hinweis").hidden = this.modus !== "verbinden" && !this.flaeche.verbindeVon;
    $("modus-hinweis").textContent = this.flaeche.verbindeVon ? "Jetzt die Zielklasse antippen" : `${ARTEN[this.neueArt].name}: von Klasse zu Klasse ziehen oder nacheinander antippen`;
  },
  aktualisiere() { this.zeichneNur(); this.zeigeEigenschaften(); this.zeigeCode(); this.knoepfe(); this.speichere(); },
  knoepfe() {
    $("btn-loeschen").disabled = !this.auswahl;
    $("btn-rueck").disabled = !this.verlauf.zurueck.length;
    $("btn-vor").disabled = !this.verlauf.vor.length;
    $("btn-verbinden").classList.toggle("aktiv", this.modus === "verbinden");
  },
  waehle(zid) { this.auswahl = zid; this.zeichneNur(); this.zeigeEigenschaften(); this.knoepfe(); },

  /* ---------- Bearbeiten */
  freierPlatz() {                                 // freie Stelle im sichtbaren Bereich suchen
    const mi = this.flaeche.mitte();
    const belegt = (x, y) => this.m.klassen.some(k => {
      const g = kasten(k, this.m.ansicht);
      return x < k.x + g.w + 30 && x + 170 > k.x - 30 && y < k.y + g.h + 30 && y + 120 > k.y - 30;
    });
    for (let ring = 0; ring < 12; ring++)
      for (let i = 0; i < Math.max(1, ring * 8); i++) {
        const w = i / Math.max(1, ring * 8) * 2 * Math.PI;
        const x = Math.round((mi.x - 85 + Math.cos(w) * ring * 90) / 5) * 5;
        const y = Math.round((mi.y - 60 + Math.sin(w) * ring * 70) / 5) * 5;
        if (!belegt(x, y)) return [x, y];
      }
    let x = Math.round(mi.x - 70), y = Math.round(mi.y - 50);
    while (this.m.klassen.some(k => Math.abs(k.x - x) < 60 && Math.abs(k.y - y) < 40)) { x += 40; y += 40; }
    return [x, y];
  },
  neueKlasse(x, y, vorlage) {
    if (x === undefined) [x, y] = this.freierPlatz();
    let n = 1; while (this.m.klassen.some(k => k.name === "Klasse" + n)) n++;
    const k = Object.assign({
      id: this.neueId("k", this.m.klassen), name: "Klasse" + n, x: Math.round(x), y: Math.round(y),
      art: "klasse", attribute: "", methoden: ""
    }, vorlage || {});
    this.aendere(() => { this.m.klassen.push(k); this.auswahl = "k:" + k.id; });
    if (!vorlage) { const f = $("eigenschaften").querySelector("input"); if (f) { f.focus(); f.select(); } }
  },
  abiturklasse(name) {
    if (!Object.hasOwn(ABI, name)) return;
    const v = ABI[name];
    const [x, y] = this.freierPlatz();
    this.neueKlasse(x, y, { name, attribute: v[0], methoden: v[1], art: v[2] || "klasse" });
    Kern.meldung(`${name.replace(/<.*/, "")} eingefügt (nach der Dokumentation der NRW-Abiturklassen).`);
  },
  verbinde(von, nach) {
    this.modus = "auswahl";                       // Verbinden gilt nur für einen Übergang
    const a = this.klasse(von), b = this.klasse(nach); if (!a || !b) return;
    const bz = { id: this.neueId("b", this.m.beziehungen), von: a.id, nach: b.id, art: this.neueArt, beschriftung: "", kardVon: "", kardNach: "" };
    this.aendere(() => { this.m.beziehungen.push(bz); this.auswahl = "b:" + bz.id; });
  },
  loesche() {
    const k = this.klasse(this.auswahl), b = this.beziehung(this.auswahl); if (!k && !b) return;
    this.aendere(() => {
      if (k) { this.m.klassen = this.m.klassen.filter(x => x !== k); this.m.beziehungen = this.m.beziehungen.filter(x => x.von !== k.id && x.nach !== k.id); }
      if (b) this.m.beziehungen = this.m.beziehungen.filter(x => x !== b);
      this.auswahl = null;
    });
  },

  /* ---------- Eigenschaften */
  feld(text, wert, setzen, hinweis = "", art = "input", zeilenzahl = 4) {
    const h = document.createElement("div"); h.className = "feld";
    const id = "f" + Math.random().toString(36).slice(2, 8);
    const eingabe = art === "textarea"
      ? `<textarea id="${id}" rows="${zeilenzahl}" spellcheck="false" wrap="off"></textarea>`
      : `<input id="${id}" type="text" spellcheck="false" autocomplete="off">`;
    h.innerHTML = `<label for="${id}">${esc(text)}</label>${eingabe}${hinweis ? `<small class="dezent">${hinweis}</small>` : ""}`;
    const e = h.querySelector("input,textarea"); e.value = wert || "";
    let gemerkt = false;
    e.addEventListener("focus", () => { gemerkt = false; });
    e.addEventListener("input", () => {
      if (!gemerkt) { this.verlauf.merke(); gemerkt = true; }
      setzen(e.value);
      this.zeichneNur();
      this.zeigeCode();
      this.knoepfe();
      this.speichere();
    });
    if (art === "input") e.addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); e.blur(); } });
    return h;
  },
  auswahlFeld(text, wert, optionen, setzen) {
    const h = document.createElement("div"); h.className = "feld";
    const id = "f" + Math.random().toString(36).slice(2, 8);
    h.innerHTML = `<label for="${id}">${esc(text)}</label><select id="${id}"></select>`;
    const s = h.querySelector("select");
    optionen.forEach(([w, t]) => s.add(new Option(t, w, false, w === wert)));
    s.addEventListener("change", () => this.aendere(() => setzen(s.value)));
    return h;
  },
  knopf(text, aktion) { const b = document.createElement("button"); b.type = "button"; b.textContent = text; b.addEventListener("click", aktion); return b; },

  // Seitenleiste passend zur Auswahl: Klasse, Beziehung oder das ganze Diagramm
  zeigeEigenschaften() {
    const p = $("eigenschaften"); p.innerHTML = "";
    const h = document.createElement("h2"); p.appendChild(h);
    const k = this.klasse(this.auswahl), b = this.beziehung(this.auswahl);
    if (k) {
      h.textContent = "Klasse";
      p.appendChild(this.feld("Name", k.name, v => { k.name = v; }, "Generische Klassen z. B. List&lt;Schueler&gt;"));
      p.appendChild(this.auswahlFeld("Art", k.art, [["klasse", "Klasse"], ["abstrakt", "Abstrakte Klasse"], ["interface", "Interface"]], v => { k.art = v; }));
      p.appendChild(this.feld("Attribute (eins pro Zeile)", k.attribute, v => { k.attribute = v; }, "z. B. - name: String", "textarea", 4));
      p.appendChild(this.feld("Methoden (eine pro Zeile)", k.methoden, v => { k.methoden = v; }, "z. B. + getName(): String · abstrakt: … {abstract}", "textarea", 6));
      const z = document.createElement("div"); z.className = "zeile";
      z.appendChild(this.knopf("Beziehung von hier …", () => { this.flaeche.setzeVerbindeVon({ id: "k:" + k.id }); this.knoepfe(); this.zeichneNur(); }));
      z.appendChild(this.knopf("Löschen", () => this.loesche()));
      p.appendChild(z);
    } else if (b) {
      const n = id => (this.m.klassen.find(x => x.id === id) || {}).name;
      h.textContent = `${n(b.von)} → ${n(b.nach)}`;
      p.appendChild(this.auswahlFeld("Art", b.art, Object.entries(ARTEN).map(([w, a]) => [w, a.name]), v => { b.art = v; }));
      p.appendChild(this.feld("Beschriftung / Rollenname", b.beschriftung, v => { b.beschriftung = v; }, "Implementationsdiagramm: z. B. -schuelerliste – wird im Java-Gerüst zum Attribut"));
      const r = document.createElement("div"); r.className = "zwei-felder";
      r.appendChild(this.feld(`Kardinalität bei ${n(b.von)}`, b.kardVon, v => { b.kardVon = v; }));
      r.appendChild(this.feld(`Kardinalität bei ${n(b.nach)}`, b.kardNach, v => { b.kardNach = v; }, "z. B. 1, 0..1, *"));
      p.appendChild(r);
      const z = document.createElement("div"); z.className = "zeile";
      z.appendChild(this.knopf("Richtung umdrehen", () => this.aendere(() => {
        [b.von, b.nach] = [b.nach, b.von];
        [b.kardVon, b.kardNach] = [b.kardNach, b.kardVon];
      })));
      z.appendChild(this.knopf("Löschen", () => this.loesche()));
      p.appendChild(z);
    } else {
      h.textContent = "Diagramm";
      p.appendChild(this.feld("Titel", this.m.titel, v => { this.m.titel = v; }));
      const darstellungen = [["implementation", "Implementationsdiagramm (mit Datentypen)"], ["entwurf", "Entwurfsdiagramm (ohne Datentypen)"]];
      p.appendChild(this.auswahlFeld("Darstellung", this.m.ansicht, darstellungen, v => { this.m.ansicht = v; }));
      const t = document.createElement("p"); t.className = "dezent klein";
      t.innerHTML = "Doppelt auf die Fläche tippen: neue Klasse. Klasse ziehen: verschieben. Beziehungen: Art oben wählen, Klasse antippen und am blauen Pfeil zur Zielklasse ziehen. Vererbung zeigt zur Oberklasse, Aggregation/Komposition beginnt am Ganzen.";
      p.appendChild(t);
    }
  },

  zeigeCode() { if ($("code-bereich").open) $("code-text").textContent = Java.erzeuge(this.m) || "// Noch keine Klassen"; },

  /* ---------- Dateien */
  exportBild() { return Kern.bildAus(zeichne(this.m, {})); },
  neu() {
    const los = () => this.aendere(() => { const a = this.m.ansicht; this.m = leer(); this.m.ansicht = a; this.auswahl = null; });
    if (!this.m.klassen.length) return los();
    Kern.dialog("Neues Diagramm", "<p>Das aktuelle Diagramm wird geleert. Mit „Rückgängig“ holen Sie es zurück.</p>", [{ text: "Abbrechen" }, { text: "Leeren", primaer: true, aktion: los }]);
  },
  lade(d, meldung) {
    if (!d || (d.format !== FORMAT && d.format !== ALT_FORMAT)) throw new Error("Format");
    const neu = this.vervollstaendige(d);
    zeichne(neu, {});                                 // Probezeichnung: Fehler hier ändern noch nichts
    this.aendere(() => { this.m = neu; this.auswahl = null; });
    requestAnimationFrame(() => this.flaeche.einpassen());
    if (meldung) Kern.meldung(meldung);
  },
  async ladeAusLink() {
    const t = location.hash.match(/^#u=(.+)$/); if (!t) return;
    history.replaceState(null, "", location.pathname + location.search);
    let daten;
    try { daten = await Kern.dekodiere(t[1]); } catch (e) { Kern.meldung("Der Link enthält kein lesbares Diagramm."); return; }
    Kern.linkOeffnen(!this.m.klassen.length, () => {
      try { this.lade(daten, "Geteiltes Diagramm geöffnet – „Rückgängig“ stellt Ihr vorheriges wieder her."); }
      catch (e) { Kern.meldung("Der Link enthält kein lesbares Diagramm."); }
    });
  },
  async teile() {
    const link = location.origin + location.pathname + "#u=" + await Kern.kodiere(this.m);
    const ok = await Kern.kopiere(link);
    Kern.dialog("Link teilen", `<p>${ok ? "Der Link ist kopiert." : "Kopieren Sie den Link:"} Wer ihn öffnet, sieht dieses Diagramm.</p><textarea readonly rows="4" class="link-feld" aria-label="Link">${esc(link)}</textarea>` +
      `<p class="dezent klein">Das Diagramm steckt im Link selbst (nach dem #) und wird nie an den Server übertragen.</p>`, [{ text: "Schließen", primaer: true }]);
  },

  // Knöpfe, Auswahllisten und Tastenkürzel anmelden
  binde() {
    $("btn-klasse").addEventListener("click", () => this.neueKlasse());
    $("btn-verbinden").addEventListener("click", () => {
      this.modus = this.modus === "verbinden" ? "auswahl" : "verbinden";
      this.flaeche.setzeVerbindeVon(null);
      this.knoepfe();
      this.zeichneNur();
    });
    Object.entries(ARTEN).forEach(([w, a]) => $("neue-art").add(new Option(a.name, w, false, w === this.neueArt)));
    $("neue-art").addEventListener("change", ev => { this.neueArt = ev.target.value; this.knoepfe(); this.zeichneNur(); });
    Object.keys(ABI).forEach(n => $("abitur").add(new Option(n.replace(/ extends .*>>$/, ">"), n)));
    $("abitur").addEventListener("change", ev => { this.abiturklasse(ev.target.value); ev.target.value = ""; });
    $("btn-loeschen").addEventListener("click", () => this.loesche());
    $("btn-rueck").addEventListener("click", () => this.verlauf.rueckgaengig());
    $("btn-vor").addEventListener("click", () => this.verlauf.wiederholen());
    $("btn-neu").addEventListener("click", () => this.neu());
    $("btn-oeffnen").addEventListener("click", async () => {
      const d = await Kern.oeffneDatei(".uml,.json,application/json"); if (!d) return;
      try { this.lade(JSON.parse(d.text), `„${d.name}“ geöffnet.`); } catch (e) { Kern.meldung("Diese Datei ist kein Diagramm dieses Editors."); }
    });
    $("btn-speichern").addEventListener("click", () => {
      const name = Kern.dateiname(this.m.titel || "klassendiagramm", "uml");
      Kern.speichereDatei(name, JSON.stringify(this.m, null, 1), "application/json");
    });
    $("beispiele").addEventListener("change", ev => {
      const b = Object.hasOwn(BEISPIELE, ev.target.value) ? BEISPIELE[ev.target.value] : null; ev.target.value = "";
      if (b) {
        const kopie = JSON.parse(JSON.stringify(Object.assign(leer(), b, { ansicht: this.m.ansicht })));
        this.lade(kopie, "Beispiel geladen – „Rückgängig“ stellt Ihr Diagramm wieder her.");
      }
    });
    $("btn-svg").addEventListener("click", () => Kern.exportiereSVG(this.exportBild().svg, Kern.dateiname(this.m.titel || "klassendiagramm", "svg")));
    $("btn-png").addEventListener("click", async () => {
      const b = this.exportBild();
      try { await Kern.exportierePNG(b.svg, b.breite, b.hoehe, Kern.dateiname(this.m.titel || "klassendiagramm", "png")); }
      catch (e) { Kern.meldung("PNG-Export war nicht möglich – bitte SVG verwenden."); }
    });
    $("btn-drucken").addEventListener("click", () => { $("druck").innerHTML = this.exportBild().svg; window.print(); });
    $("btn-teilen").addEventListener("click", () => this.teile());
    $("zoom-plus").addEventListener("click", () => this.flaeche.zoom(1.25));
    $("zoom-minus").addEventListener("click", () => this.flaeche.zoom(0.8));
    $("zoom-passend").addEventListener("click", () => this.flaeche.einpassen());
    $("code-bereich").addEventListener("toggle", () => this.zeigeCode());
    $("btn-code-kopieren").addEventListener("click", async () => {
      const kopiert = await Kern.kopiere($("code-text").textContent);
      Kern.meldung(kopiert ? "Code kopiert." : "Kopieren war nicht möglich.");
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
