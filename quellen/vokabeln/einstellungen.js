/* ======== Einstellungen – die Abfrage einstellen
 * Abfragearten (frei kombinierbar), Antwort tippen oder Karte umdrehen, nur fällige oder alle, Umfang, Bild und Ton.
 * „Bild →“ geht nur, wenn Vokabeln ein Bild oder Symbol haben; „Hören →“ nur mit Aufnahme oder Gerätestimme.
 */
const Einstellungen = {
  ids: [],                   // Listen, die geübt werden sollen

  listen() {
    return this.ids.map(id => App.liste(id)).filter(Boolean);
  },

  // Einstellungen vor dem Üben der gewählten Listen zeigen, mit den zuletzt benutzten Werten vorbelegt
  zeige(ids) {
    this.ids = ids;
    const listen = this.listen(), sprachen = [...new Set(listen.map(l => l.sprache))];
    const name = sprachen.length === 1 ? fremdName(sprachen[0]) : "Fremdsprache";
    document.querySelectorAll("[data-sprache-name]").forEach(s => { s.textContent = name; });
    $("einstellungen-listen").textContent = (listen.length === 1 ? "Liste: " : "Listen: ") +
      listen.map(l => l.name || "Ohne Namen").join(", ");
    this.fuelleFormular(App.d.einstellungen);
    this.zeigeVorlesenHinweis();
    // Zuletzt nur „Bild →“ geübt, diese Listen haben aber keine Bilder: dann wenigstens die erste Richtung
    if (!document.querySelector("[name=richtung]:checked")) {
      document.querySelector("[name=richtung][value=fd]").checked = true;
      this.zeigeRichtungHinweis();
    }
    App.zeige("einstellungen");
    $("btn-start").focus();
  },

  fuelleFormular(e) {
    document.querySelectorAll("[name=richtung]").forEach(c => { c.checked = e.richtungen.includes(c.value); });
    document.querySelector(`[name=antwort][value=${e.antwort}]`).checked = true;
    document.querySelector(`[name=auswahl][value=${e.auswahl}]`).checked = true;
    $("umfang").value = String(e.umfang);
    $("vorlesen").checked = e.vorlesen;
    $("bild-zeigen").checked = e.bildZeigen;
  },

  lies() {
    const wert = name => document.querySelector(`[name=${name}]:checked`).value;
    const richtungen = [...document.querySelectorAll("[name=richtung]:checked")].map(c => c.value);
    App.d.einstellungen = Daten.einstellungen({
      richtungen, antwort: wert("antwort"), auswahl: wert("auswahl"), umfang: Number($("umfang").value),
      vorlesen: $("vorlesen").checked, bildZeigen: $("bild-zeigen").checked
    });
    App.speichere();
  },

  // Wie viele Vokabeln haben ein Bild, sind hörbar, haben eine eigene Aufnahme?
  zaehleMedien() {
    const n = { bild: 0, ton: 0, eigen: 0 };
    for (const liste of this.listen()) {
      for (const k of liste.karten) {
        if (!k.fremd.trim() || !k.deutsch.trim()) continue;
        if (k.bild || k.symbol) n.bild++;
        if (k.ton) n.eigen++;
        if (Wiedergabe.hoerbar(k, liste.sprache)) n.ton++;
      }
    }
    return n;
  },

  // „Bild →“ und „Hören →“ nur anbieten, wenn Vokabeln mit Bild bzw. Ton (Stimme oder Aufnahme) dabei sind;
  // ohne gewählte Abfrageart lässt sich nicht starten
  zeigeRichtungHinweis() {
    const n = this.zaehleMedien(), box = r => document.querySelector(`[name=richtung][value=${r}]`);
    for (const [richtung, moeglich] of [["bf", n.bild > 0], ["hf", n.ton > 0]]) {
      box(richtung).disabled = !moeglich;
      if (!moeglich) box(richtung).checked = false;
    }
    const teile = [n.bild ? `${anzahl(n.bild, "Vokabel hat", "Vokabeln haben")} ein Bild oder Symbol.`
      : "Bilder und Symbole lassen sich beim Bearbeiten der Liste über „Bild/Ton“ hinzufügen."];
    if (!n.ton) {
      teile.push("Für „Hören“ fehlt eine Stimme auf dem Gerät – eigene Aufnahmen gehen ebenfalls über „Bild/Ton“.");
    }
    else if (n.eigen) teile.push(`${anzahl(n.eigen, "Vokabel hat", "Vokabeln haben")} eine eigene Aufnahme.`);
    const keine = !document.querySelector("[name=richtung]:checked");
    if (keine) teile.unshift("Bitte mindestens eine Art auswählen.");
    $("btn-start").disabled = keine;
    $("richtung-hinweis").textContent = teile.join(" ");
  },

  zeigeVorlesenHinweis() {
    if (!this.ids.length) return;
    const sprachen = [...new Set(this.listen().map(l => l.sprache))];
    const ohneStimme = sprachen.filter(s => !Stimme.kann(s)), eigen = this.zaehleMedien().eigen;
    $("vorlesen").disabled = ohneStimme.length === sprachen.length && !eigen;
    let text = "Vorgelesen wird mit der Stimme des Geräts.";
    if (ohneStimme.length) {
      text = ohneStimme.map(s => Stimme.grund(s)).join(" ") + (eigen ? " Eigene Aufnahmen werden abgespielt." : "");
    }
    else if (eigen) text = "Abgespielt wird die eigene Aufnahme, sonst die Stimme des Geräts.";
    $("vorlesen-hinweis").textContent = text;
    this.zeigeRichtungHinweis();
  },

  binde() {
    $("btn-start").addEventListener("click", () => { this.lies(); Abfrage.starte(this.ids); });
    for (const feld of document.querySelectorAll("[name=richtung]")) {
      feld.addEventListener("change", () => this.zeigeRichtungHinweis());
    }
  }
};
