/* ======== Abfrage – üben und Ende der Runde
 * Eine Runde besteht aus Fragen { karte, liste, richtung }. Nicht gewusste Karten kommen am Ende der Runde noch
 * einmal dran; der Karteikasten zählt aber nur die erste Antwort.
 */
const RICHTUNG_TEXT = {
  fd: name => `${name} → Deutsch`,
  df: name => `Deutsch → ${name}`,
  bf: name => `Bild → ${name}`,
  hf: name => `Hören → ${name} (Diktat)`
};
// für lang="…" (Aussprache, Rechtschreibprüfung)
const SPRACHCODE = { en: "en", fr: "fr", es: "es", la: "la", nb: "nb" };

const Abfrage = {
  runde: null,               // { ids, fragen, nr, gesamt, richtig, falsch, ohneWertung, wiederholt }

  frage() {
    return this.runde.fragen[this.runde.nr];
  },

  // „Bild →“ geht nur bei Karten mit Bild oder Symbol, „Hören →“ nur bei hörbaren Karten
  moeglich(richtung, karte, sprache) {
    if (richtung === "bf") return !!(karte.bild || karte.symbol);
    if (richtung === "hf") return Wiedergabe.hoerbar(karte, sprache);
    return true;
  },

  // Je Karte eine der gewählten Richtungen, nur vollständige Karten, bei „nur fällige“ nur fällige Richtungen
  stelleZusammen(ids, e, jetzt = Date.now()) {
    const fragen = [];
    for (const liste of ids.map(id => App.liste(id)).filter(Boolean)) {
      for (const karte of liste.karten) {
        if (!karte.fremd.trim() || !karte.deutsch.trim()) continue;
        let richtungen = e.richtungen.filter(r => this.moeglich(r, karte, liste.sprache));
        if (e.auswahl === "faellig") richtungen = richtungen.filter(r => Kasten.faellig(karte.stand[r], jetzt));
        if (!richtungen.length) continue;
        const richtung = richtungen[Math.floor(Math.random() * richtungen.length)];
        fragen.push({ karte, liste, richtung });
      }
    }
    mischen(fragen);
    return e.umfang ? fragen.slice(0, e.umfang) : fragen;
  },

  // vorgabe: feste Fragen (z. B. „Falsche noch einmal üben“); ohneWertung: Karteikasten bleibt unverändert
  starte(ids, ohneWertung = false, vorgabe = null) {
    const e = App.d.einstellungen;
    const fragen = vorgabe || this.stelleZusammen(ids, e);
    if (!fragen.length) { this.nichtsZuUeben(ids); return; }
    this.runde = {
      ids, fragen, ohneWertung,
      nr: 0, gesamt: fragen.length, richtig: 0,
      falsch: [],                  // beim ersten Mal nicht gewusst
      wiederholt: new Set()        // schon ans Ende der Runde gehängt
    };
    for (const f of fragen) {                              // Fotos und Aufnahmen vorab bereitlegen
      if (f.karte.ton) Medien.url(f.karte.ton);
      if (f.karte.bild) Medien.url(f.karte.bild);
    }
    App.zeige("abfrage");
    $("abfrage-tasten").textContent = e.antwort === "tippen"
      ? "Eingabetaste: prüfen bzw. weiter." : "Leertaste: Lösung zeigen · G: gewusst · N: nicht gewusst.";
    this.zeigeFrage();
  },

  // Erklären, warum es keine Fragen gibt: Liste leer, Abfrageart passt nicht oder heute nichts fällig
  nichtsZuUeben(ids) {
    const e = App.d.einstellungen;
    const leer = !this.stelleZusammen(ids, { ...e, richtungen: ["fd"], auswahl: "alle" }).length;
    const passend = !leer && this.stelleZusammen(ids, { ...e, auswahl: "alle" }).length > 0;
    if (!passend) {
      App.dialog("Nichts zu üben", leer ? "<p>Die Liste enthält noch keine vollständige Vokabel.</p>"
        : "<p>Für die gewählte Art der Abfrage passt keine Vokabel (z. B. fehlen Bilder oder Aufnahmen).</p>",
      [{ text: "OK", primaer: true }]);
      return;
    }
    const text = "<p>In der gewählten Art der Abfrage ist heute nichts fällig – sehr gut! " +
      "Trotzdem üben, z. B. vor einem Test?</p>";
    App.dialog("Nichts zu üben", text, [
      { text: "Nein" },
      { text: "Alle üben", primaer: true, aktion: () => { e.auswahl = "alle"; App.speichere(); this.starte(ids); } }]);
  },

  /* ---------------------------------------------------------------- Eine Frage */
  zeigeFrage() {
    Wiedergabe.verstumme();                                // was von der letzten Frage noch läuft, endet hier
    const r = this.runde, f = this.frage(), e = App.d.einstellungen;
    $("fortschritt-balken").style.width = `${Math.round(100 * r.nr / r.fragen.length)}%`;
    $("fortschritt-text").textContent = `${Math.min(r.nr + 1, r.fragen.length)} von ${r.fragen.length}`;
    $("frage-richtung").textContent = RICHTUNG_TEXT[f.richtung](fremdName(f.liste.sprache));
    this.zeigeFrageText(f);
    this.zeigeFrageBild(f.richtung === "bf" || e.bildZeigen ? f.karte : null);
    $("ergebnis").hidden = true;
    this.bereiteAntwortVor(f, e.antwort === "tippen");
    if (f.richtung === "hf" || (f.richtung === "fd" && e.vorlesen)) Wiedergabe.spreche(f.karte, f.liste.sprache);
  },

  // Bei „Fremdsprache → Deutsch“ steht das Fremdwort da, bei „Deutsch →“ die Bedeutung, bei Bild und Hören nichts
  zeigeFrageText(f) {
    const text = { fd: f.karte.fremd, df: f.karte.deutsch }[f.richtung] || "";
    $("frage-text").textContent = text;
    $("frage-text").parentElement.hidden = !text;
    $("frage-text").lang = f.richtung === "fd" ? SPRACHCODE[f.liste.sprache] || "" : "de";
    $("btn-frage-vorlesen").hidden = !(f.richtung === "fd" && Wiedergabe.hoerbar(f.karte, f.liste.sprache));
    $("btn-hoeren").hidden = f.richtung !== "hf";
  },

  // Foto oder Symbol über der Frage (bei „Bild →“ ist es die Frage selbst)
  async zeigeFrageBild(karte) {
    const ziel = $("frage-bild"), quelle = $("frage-quelle");
    ziel.hidden = !karte || (!karte.bild && !karte.symbol);
    ziel.innerHTML = "";
    quelle.hidden = true;
    if (ziel.hidden) return;
    if (!karte.bild) {
      ziel.innerHTML = `<span class="symbol" role="img" aria-label="Symbol zur Vokabel">${esc(karte.symbol)}</span>`;
      return;
    }
    const img = document.createElement("img");
    img.alt = "Bild zur Vokabel";
    ziel.appendChild(img);
    quelle.textContent = Bildersuche.nennung(karte.quelle);       // Herkunft bei Bildern aus dem Netz
    quelle.hidden = !quelle.textContent;
    img.src = await Medien.url(karte.bild);
  },

  bereiteAntwortVor(f, tippen) {
    const aufDeutsch = f.richtung === "fd", sprache = f.liste.sprache, feld = $("antwort");
    $("tipp-bereich").hidden = !tippen;
    $("karte-bereich").hidden = tippen;
    feld.value = "";
    feld.className = "";
    feld.disabled = false;
    feld.lang = aufDeutsch ? "de" : SPRACHCODE[sprache] || "";
    feld.placeholder = aufDeutsch ? "auf Deutsch" : `auf ${sprache === "xx" ? "…" : SPRACHEN[sprache].name}`;
    App.zeichenLeiste($("zeichen-abfrage"), aufDeutsch ? "" : SPRACHEN[sprache].zeichen);
    $("btn-pruefen").disabled = false;
    $("btn-weiss-nicht").disabled = false;
    if (tippen) feld.focus(); else $("btn-umdrehen").focus();
  },

  /* ---------------------------------------------------------------- Antworten */
  // Eingetippte Antwort prüfen (oder „Weiß ich nicht“)
  pruefe(weissNicht = false) {
    const f = this.frage(), deutsch = f.richtung === "fd";
    const loesung = deutsch ? f.karte.deutsch : f.karte.fremd;
    const urteil = weissNicht ? { status: "falsch", hinweis: "" }
      : Pruefung.pruefe($("antwort").value, loesung, f.liste.sprache, deutsch);
    ["antwort", "btn-pruefen", "btn-weiss-nicht"].forEach(id => { $(id).disabled = true; });
    $("antwort").className = urteil.status;
    const falschText = weissNicht ? "Lösung:" : `${urteil.hinweis || "Leider falsch."} Richtig ist:`;
    this.zeigeLoesung(urteil.status, { richtig: "Richtig!", fast: urteil.hinweis, falsch: falschText }[urteil.status]);
    // Bei „fast“ entscheiden die Lernenden selbst. Der Fokus liegt auf „falsch“,
    // damit zweimal Eingabe nichts durchwinkt.
    if (urteil.status === "fast") {
      $("knoepfe-fast").hidden = false;
      $("btn-fast-falsch").focus();
    } else {
      this.werte(urteil.status === "richtig");
      $("knoepfe-weiter").hidden = false;
      $("btn-weiter").focus();
    }
  },

  zeigeLoesung(status, text) {
    const f = this.frage(), k = f.karte, deutsch = f.richtung === "fd", sprache = f.liste.sprache;
    $("ergebnis").hidden = false;
    $("ergebnis").className = "ergebnis " + status;
    $("ergebnis-urteil").textContent = text;
    $("ergebnis-loesung").textContent = deutsch ? k.deutsch : k.fremd;
    $("ergebnis-loesung").lang = deutsch ? "de" : SPRACHCODE[sprache] || "";
    const bedeutungFehlte = f.richtung === "bf" || f.richtung === "hf";
    $("ergebnis-deutsch").textContent = bedeutungFehlte ? k.deutsch : "";
    $("btn-loesung-vorlesen").hidden = deutsch || !Wiedergabe.hoerbar(k, sprache);
    $("ergebnis-zusatz").textContent = k.zusatz;
    ["knoepfe-weiter", "knoepfe-fast", "knoepfe-selbst"].forEach(id => { $(id).hidden = true; });
    if (!deutsch && f.richtung !== "hf" && App.d.einstellungen.vorlesen) Wiedergabe.spreche(k, sprache);
  },

  umdrehen() {
    $("karte-bereich").hidden = true;
    this.zeigeLoesung("offen", "Gewusst?");
    $("knoepfe-selbst").hidden = false;
    $("btn-gewusst").focus();
  },

  // Nur die erste Antwort zählt für den Karteikasten; nicht Gewusstes kommt am Ende der Runde noch einmal
  werte(gewusst) {
    const r = this.runde, f = this.frage();
    if (r.wiederholt.has(f)) return;
    if (gewusst) r.richtig++;
    else r.falsch.push(f);
    if (!r.ohneWertung) {
      f.karte.stand[f.richtung] = Kasten.nachAntwort(f.karte.stand[f.richtung], gewusst);
      App.speichere();
    }
    if (!gewusst) { r.wiederholt.add(f); r.fragen.push(f); }
  },

  weiter() {
    this.runde.nr++;
    if (this.runde.nr >= this.runde.fragen.length) this.zeigeEnde();
    else this.zeigeFrage();
  },

  entscheide(gewusst) {
    this.werte(gewusst);
    this.weiter();
  },

  /* ---------------------------------------------------------------- Ende der Runde */
  zeigeEnde() {
    const r = this.runde, e = App.d.einstellungen;
    App.zeige("ende");
    $("ende-titel").textContent = r.richtig === r.gesamt ? "Alles gewusst!" : `${r.richtig} von ${r.gesamt} gewusst`;
    $("ende-text").textContent = r.falsch.length ? "Diese Vokabeln waren beim ersten Mal noch nicht sicher:" : "";
    $("ende-falsch").innerHTML = r.falsch
      .map(f => `<li><strong>${esc(f.karte.fremd)}</strong> – ${esc(f.karte.deutsch)}</li>`).join("");
    $("btn-falsche-ueben").hidden = !r.falsch.length;
    // Fällig in den gewählten Abfragearten (bei „Bild →“ also nur Vokabeln mit Bild)
    const rest = this.stelleZusammen(r.ids, { ...e, auswahl: "faellig", umfang: 0 }).length;
    $("btn-weiter-ueben").hidden = e.auswahl === "faellig" && rest === 0;
    $("ende-kasten").textContent = r.ohneWertung ? "Diese Runde hat den Karteikasten nicht verändert."
      : this.restText(rest, r.ids);
    ($("btn-falsche-ueben").hidden ? $("btn-weiter-ueben") : $("btn-falsche-ueben")).focus();
  },

  // Passt zur Zahl in der Übersicht: Dort zählen auch früher geübte Richtungen, die gerade nicht gewählt sind
  restText(rest, ids) {
    if (rest) return `Noch ${anzahl(rest, "fällige Vokabel", "fällige Vokabeln")} in diesen Listen.`;
    const andere = ids.map(id => App.liste(id)).filter(Boolean)
      .reduce((summe, liste) => summe + Uebersicht.anzahlFaellig(liste), 0);
    return andere ? `In dieser Art der Abfrage ist heute nichts mehr fällig, in einer anderen noch ${andere}.`
      : "Für heute ist in diesen Listen nichts mehr fällig.";
  },

  uebeFalsche() {
    const r = this.runde;
    this.starte(r.ids, true, mischen(r.falsch.map(f => ({ karte: f.karte, liste: f.liste, richtung: f.richtung }))));
  },

  /* ---------------------------------------------------------------- Ereignisse */
  binde() {
    const klick = (id, f) => $(id).addEventListener("click", f);
    klick("btn-pruefen", () => this.pruefe());
    klick("btn-weiss-nicht", () => this.pruefe(true));
    $("antwort").addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); this.pruefe(); } });
    klick("btn-weiter", () => this.weiter());
    klick("btn-fast-richtig", () => this.entscheide(true));
    klick("btn-fast-falsch", () => this.entscheide(false));
    klick("btn-umdrehen", () => this.umdrehen());
    klick("btn-gewusst", () => this.entscheide(true));
    klick("btn-nicht-gewusst", () => this.entscheide(false));
    for (const id of ["btn-frage-vorlesen", "btn-loesung-vorlesen", "btn-hoeren"]) {
      klick(id, () => Wiedergabe.spieleOderStoppe(this.frage().karte, this.frage().liste.sprache));
    }
    klick("btn-abbrechen", () => Uebersicht.zeige());
    klick("btn-falsche-ueben", () => this.uebeFalsche());
    klick("btn-weiter-ueben", () => this.starte(this.runde.ids));
    document.addEventListener("keydown", ev => this.taste(ev));
  },

  // Tasten außerhalb des Eingabefelds: Leertaste dreht die Karte um, G/N = gewusst/nicht gewusst
  taste(ev) {
    if ($("ansicht-abfrage").hidden || ev.target.matches("input,textarea,select") || $("dialog").open) return;
    if (ev.ctrlKey || ev.metaKey) return;
    const k = ev.key.toLowerCase();
    if (!$("karte-bereich").hidden && k === " ") { ev.preventDefault(); this.umdrehen(); }
    else if (!$("knoepfe-selbst").hidden && (k === "g" || k === "n")) this.entscheide(k === "g");
  }
};
