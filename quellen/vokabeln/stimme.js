/* ======== Stimme – Vorlesen mit der Sprachausgabe des Geräts
 * Genommen werden nur Stimmen, die auf dem Gerät selbst laufen. Chrome und Edge bieten zusätzlich Online-Stimmen an,
 * die den Text an einen fremden Server schicken – die bleiben bewusst ungenutzt.
 */
const Stimme = {
  verfuegbar: typeof speechSynthesis !== "undefined",

  // Safari (iPad, iPhone, Mac) meldet seine Stimmen oft spät oder gar nicht und führt Spaß- und nicht geladene
  // Stimmen mit auf, die stumm bleiben. Dort wird nur die Sprache angegeben; das Gerät nimmt seine Standardstimme.
  apple: /Apple/.test(navigator.vendor || ""),
  // Firefox und Safari bieten nur Stimmen des Systems an. Firefox meldet die Stimmen von speech-dispatcher (Linux)
  // aber als „nicht lokal“ – dort zählen deshalb alle.
  nurSystem: /Apple/.test(navigator.vendor || "") || /\bFirefox\//.test(navigator.userAgent),
  STANDARD: { en: "en-GB", fr: "fr-FR", es: "es-ES", nb: "nb-NO" },   // Sprache, wenn keine Stimme gewählt wird
  AUCH: { nb: ["no"] },        // ältere Systeme melden norwegische Stimmen (Bokmål) als „no“ statt „nb“

  // Stimmen der Sprache; manche Systeme schreiben „en_GB“ statt „en-GB“
  passende(code) {
    const codes = [code, ...(Object.hasOwn(this.AUCH, code) ? this.AUCH[code] : [])];
    const sprache = v => String(v.lang).toLowerCase().replace("_", "-");
    return speechSynthesis.getVoices().filter(v => codes.some(c => sprache(v).startsWith(c)));
  },

  stimme(sprache) {
    const code = istSprache(sprache) && SPRACHEN[sprache].stimme;
    if (!this.verfuegbar || !code) return null;
    return this.passende(code).find(v => v.localService || this.nurSystem) || null;
  },

  // Safari ohne gemeldete Stimmen: trotzdem sprechen, nur mit Sprachangabe
  ohneListe(sprache) {
    const code = istSprache(sprache) && SPRACHEN[sprache].stimme;
    return this.verfuegbar && this.apple && !!code && !speechSynthesis.getVoices().length;
  },

  kann(sprache) {
    return !!this.stimme(sprache) || this.ohneListe(sprache);
  },

  // Warum es keine Stimme gibt – damit niemand rätseln muss
  grund(sprache) {
    const s = SPRACHEN[sprache];
    if (!this.verfuegbar) return "Dieser Browser kann nicht vorlesen.";
    if (!s.stimme) return `Für ${s.name} gibt es keine Gerätestimme – dafür eigene Aufnahmen verwenden.`;
    if (!speechSynthesis.getVoices().length) return "Der Browser meldet keine Stimmen.";
    if (this.passende(s.stimme).length) {
      return `Für ${s.name} bietet der Browser nur Online-Stimmen an. ` +
        "Die nutzt der Trainer nicht, damit keine Wörter an fremde Server gehen.";
    }
    return `Für ${s.name} ist auf diesem Gerät keine Stimme installiert.`;
  },

  // Nur abbrechen, wenn wirklich etwas läuft: Safari verschluckt sonst das direkt folgende speak()
  stoppe() {
    if (this.verfuegbar && (speechSynthesis.speaking || speechSynthesis.pending)) speechSynthesis.cancel();
  },

  // „fertig“ wird gerufen, wenn das Vorlesen endet, abbricht oder gar nicht erst möglich ist
  sprich(text, sprache, fertig = () => {}) {
    const stimme = this.stimme(sprache);
    if (!text || (!stimme && !this.ohneListe(sprache))) { fertig(); return; }
    this.stoppe();
    const satz = new SpeechSynthesisUtterance(String(text).replace(/\([^)]*\)/g, " "));   // „(to) feed“ → „feed“
    if (stimme && !this.apple) {
      satz.voice = stimme;
      satz.lang = stimme.lang;
    } else {
      const code = SPRACHEN[sprache].stimme;
      satz.lang = this.STANDARD[code] || code;
    }
    satz.rate = 0.9;
    satz.onend = satz.onerror = fertig;
    speechSynthesis.speak(satz);
  }
};
