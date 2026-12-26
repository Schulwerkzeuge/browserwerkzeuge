/* ======== Wiedergabe – Fremdwort hörbar machen
 * Zuerst die eigene Aufnahme, sonst die Stimme des Geräts. Solange etwas läuft, werden alle Lautsprecher-Knöpfe
 * zu Stopp-Knöpfen (■) mit pulsierendem Rand; ein Tippen hält an.
 */
const Wiedergabe = {
  spielt: false,
  nummer: 0,                 // jede Wiedergabe bekommt eine Nummer; Rückmeldungen älterer zählen nicht mehr
  KNOEPFE: ["btn-frage-vorlesen", "btn-loesung-vorlesen", "btn-hoeren", "md-abspielen"],

  hoerbar: (karte, sprache) => !!karte.ton || Stimme.kann(sprache),

  spreche(karte, sprache) {
    this.verstumme();
    const nummer = this.nummer;
    const fertig = () => { if (nummer === this.nummer) this.zeige(false); };
    this.zeige(true);
    if (!karte.ton) { Stimme.sprich(karte.fremd, sprache, fertig); return; }
    Medien.spiele(karte.ton, fertig).then(gestartet => {
      if (!gestartet) Stimme.sprich(karte.fremd, sprache, fertig);   // Aufnahme nicht abspielbar: Gerätestimme
    });
  },

  spieleOderStoppe(karte, sprache) {
    if (this.spielt) this.verstumme();
    else this.spreche(karte, sprache);
  },

  verstumme() {
    this.nummer++;
    this.zeige(false);
    Stimme.stoppe();
    Medien.halteAn();
  },

  // Knöpfe umbeschriften; der Text in Ruhe steht in data-ruhe (beim ersten Mal aus dem Knopf übernommen).
  // Nur Knöpfe ohne Wörter (🔊) brauchen einen eigenen Namen für Screenreader, sonst gilt der sichtbare Text.
  zeige(an) {
    this.spielt = an;
    document.body.classList.toggle("spielt", an);
    for (const id of this.KNOEPFE) {
      const knopf = $(id), nurSymbol = knopf.classList.contains("vorlesen");
      if (!knopf.dataset.ruhe) knopf.dataset.ruhe = knopf.textContent;
      knopf.textContent = an ? (nurSymbol ? "■" : "■ Stopp") : knopf.dataset.ruhe;
      if (!nurSymbol) continue;
      knopf.setAttribute("aria-label", an ? "Wiedergabe anhalten" : knopf.dataset.ruheLabel);
      knopf.title = an ? "Wiedergabe anhalten" : "Vorlesen";
    }
  }
};
