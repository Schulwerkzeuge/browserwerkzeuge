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

  // Welche Richtungen zählen für den Lernstand einer Liste? Die schon geübten Hauptrichtungen – wer nur eine übt,
  // kann auch 100 % erreichen. Bild und Hören sind Zugaben und zählen nur, wenn sonst nichts geübt wurde.
  geuebte(karten) {
    const geuebt = RICHTUNGEN.filter(r => karten.some(k => k.stand[r]));
    const haupt = geuebt.filter(r => r === "fd" || r === "df");
    return haupt.length ? haupt : geuebt;
  },

  // Anteil gelernter Karten (Fach 4 oder 5) in den geübten Richtungen
  gelernt(karten) {
    const richtungen = this.geuebte(karten);
    if (!richtungen.length) return 0;
    const gelernt = k => richtungen.filter(r => k.stand[r] && k.stand[r].fach >= 4).length;
    return karten.reduce((summe, k) => summe + gelernt(k), 0) / (richtungen.length * karten.length);
  },

  // Fällig ist eine Karte in den eingestellten Richtungen und in denen, in denen sie schon geübt wurde.
  // „moeglich(richtung, karte)“ sagt, ob die Richtung bei dieser Karte geht (Bild, Ton).
  anzahlFaellig(karten, eingestellt, moeglich, jetzt = Date.now()) {
    const faellig = (k, r) => (eingestellt.includes(r) || !!k.stand[r]) && moeglich(r, k) &&
      this.faellig(k.stand[r], jetzt);
    return karten.filter(k => RICHTUNGEN.some(r => faellig(k, r))).length;
  },

  // Fach der schwächsten geübten Richtung – das zeigen die Punkte in der Liste
  schwaecheresFach: (karte, richtungen) =>
    (richtungen.length ? Math.min(...richtungen.map(r => (karte.stand[r] && karte.stand[r].fach) || 0)) : 0)
};
