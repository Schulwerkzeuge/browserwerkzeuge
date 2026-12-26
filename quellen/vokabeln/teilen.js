/* ======== Teilen – Listen als Link oder Datei weitergeben
 * Link: nur Text und Symbole, steckt ganz im Link. Datei: mit Fotos und Aufnahmen; mehrere Listen in einer Datei.
 * Auf iPad und iPhone öffnet sich das Teilen-Menü, sonst wird die Datei heruntergeladen.
 * Die Knöpfe dazu gehören zur Übersicht bzw. zu „Liste bearbeiten“ und werden dort verbunden.
 */
const Teilen = {
  async alsLink(liste) {
    const paket = Weitergabe.paket(liste);
    if (!paket.karten.length) { App.meldung("Die Liste ist noch leer."); return; }
    const link = location.origin + location.pathname + "#liste=" + await Weitergabe.kodiere(paket);
    let kopiert = false;
    try { await navigator.clipboard.writeText(link); kopiert = true; } catch (e) { /* ohne Zwischenablage */ }
    const knoepfe = [{ text: "Schließen", primaer: true }];
    App.dialog("Als Link weitergeben", this.linkHtml(liste, paket, link, kopiert), knoepfe);
    const feld = $("dialog-inhalt").querySelector("textarea");
    feld.focus();
    feld.select();
  },

  linkHtml(liste, paket, link, kopiert) {
    const ohneMedien = Weitergabe.hatMedien(liste)
      ? "<p><strong>Eigene Fotos und Aufnahmen sind nicht im Link</strong> (dafür wäre er viel zu lang). " +
        "Sie gehen mit „Als Datei speichern“ mit. Symbole sind im Link enthalten.</p>"
      : "";
    return `<p>${kopiert ? "Der Link ist kopiert." : "Diesen Link kopieren:"} Wer ihn öffnet, bekommt die Liste ` +
      `„${esc(liste.name || "Ohne Namen")}“ mit ${anzahl(paket.karten.length, "Vokabel", "Vokabeln")} – ` +
      "ohne den eigenen Lernstand.</p>" +
      `<textarea readonly rows="4" aria-label="Link">${esc(link)}</textarea>${ohneMedien}` +
      '<p class="dezent klein">Die Liste steckt im Link selbst (hinter dem #) ' +
      "und wird nicht an den Server übertragen.</p>";
  },

  async alsDatei(liste) {
    const paket = await Weitergabe.paketMitMedien(liste);
    if (!paket.karten.length) { App.meldung("Die Liste ist noch leer."); return; }
    await this.gibDatei(paket, liste.name || "vokabeln");
  },

  // Angekreuzte Listen in einer Datei; ist es nur eine, im gewohnten Format einer einzelnen Liste
  async auswahl(ids) {
    const listen = App.d.listen.filter(l => ids.includes(l.id) && l.karten.some(Weitergabe.hatInhalt));
    if (!listen.length) { App.meldung("Die ausgewählten Listen sind leer."); return; }
    if (listen.length === 1) { await this.alsDatei(listen[0]); return; }
    await this.gibDatei(await Weitergabe.sammlung(listen), `${listen.length} Vokabellisten`);
  },

  // Mit vielen Fotos dauert das Zusammenstellen einen Moment: Knopf solange sperren und Bescheid geben
  async beschaeftigt(knopf, arbeit) {
    if (knopf.disabled) return;
    const text = knopf.textContent;
    knopf.disabled = true;
    knopf.textContent = "Wird vorbereitet …";
    try { await arbeit(); } finally { knopf.disabled = false; knopf.textContent = text; }
  },

  dateiname: titel => (titel.replace(/[^\wäöüÄÖÜß -]+/g, "").trim().replace(/\s+/g, "-").slice(0, 60) || "vokabeln") +
    ".vokabeln.json",

  // Datei an den Nutzer geben: auf iPad/iPhone über das Teilen-Menü, sonst als Download
  async gibDatei(paket, titel) {
    const datei = new File([JSON.stringify(paket, null, 1)], this.dateiname(titel), { type: "application/json" });
    // iPads melden sich seit iPadOS 13 als Mac – erkennbar sind sie dann nur am Touchscreen
    const istIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (istIOS && navigator.canShare && navigator.canShare({ files: [datei] })) {
      try {
        await navigator.share({ files: [datei], title: datei.name });
        return;
      } catch (e) {
        if (e && e.name === "AbortError") return;          // selbst abgebrochen; sonst unten herunterladen
      }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(datei);
    a.download = datei.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
};
