/* ======== Kasten – der Karteikasten
 * Stand je Karte und Richtung: { fach: 0–5, faellig: Zeitpunkt } oder null (noch nie abgefragt).
 * Gewusst: ein Fach weiter. Nicht gewusst: zurück in Fach 1.
 * Fällig wird die Karte nach INTERVALLE[fach] Tagen, gerechnet ab Tagesbeginn – wer abends übt,
 * ist morgens wieder dran.
 */
const Kasten = {
  INTERVALLE: [0, 1, 2, 4, 8, 16],                          // Tage bis zur nächsten Abfrage, je Fach

  leer: () => ({ fd: null, df: null, bf: null, hf: null }),

  faellig: (stand, jetzt = Date.now()) => !stand || !stand.faellig || stand.faellig <= jetzt,

  nachAntwort(stand, gewusst, jetzt = Date.now()) {
    const bisher = (stand && stand.fach) || 0;
    const fach = gewusst ? Math.min(5, bisher + 1) : 1;
    return { fach, faellig: tagesbeginn(jetzt) + this.INTERVALLE[fach] * TAG };
  },

  // Anteil gelernter Karten (Fach 4 oder 5) in den beiden Hauptrichtungen; Bild und Hören sind Zugaben
  gelernt(karten) {
    if (!karten.length) return 0;
    const gelernt = k => ["fd", "df"].filter(r => k.stand[r] && k.stand[r].fach >= 4).length;
    return karten.reduce((summe, k) => summe + gelernt(k), 0) / (2 * karten.length);
  },

  anzahlFaellig(karten, jetzt = Date.now()) {
    const faellig = k => this.faellig(k.stand.fd, jetzt) || this.faellig(k.stand.df, jetzt);
    return karten.filter(k => k.fremd && k.deutsch && faellig(k)).length;
  },

  // Fach der schwächeren Hauptrichtung – das zeigen die Punkte in der Liste
  schwaecheresFach: karte => Math.min(...["fd", "df"].map(r => (karte.stand[r] && karte.stand[r].fach) || 0))
};
