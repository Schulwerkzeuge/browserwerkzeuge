/* Vokabeltrainer · SPDX-License-Identifier: Apache-2.0 · © 2026 St.-Antonius-Gymnasium Lüdinghausen
 *
 * Lernende legen eigene Vokabellisten an und üben sie: Richtung wählbar, Antwort eintippen oder Karte umdrehen,
 * Karteikasten mit fünf Fächern, Vorlesen mit der Stimme des Geräts, zu jeder Vokabel ein Foto oder Symbol und
 * eine eigene Aufnahme. Listen lassen sich als Link oder Datei weitergeben. Alles bleibt im Browser.
 *
 * Aufbau – jeder Teil steht in einem eigenen Abschnitt und hat genau eine Aufgabe:
 *   Logik (ohne Oberfläche, einzeln testbar)
 *     Grundlagen    Konstanten, kleine Hilfsfunktionen, Sprachen
 *     Pruefung      Ist eine eingetippte Antwort richtig, fast richtig oder falsch?
 *     Kasten        Karteikasten: Fächer und Fälligkeit
 *     Daten         Alles, was von außen kommt, wird hier geprüft und bereinigt
 *     Abgleich      Änderungen aus zwei Tabs zusammenführen, statt sich gegenseitig zu überschreiben
 *     Weitergabe    Formate für Link und Datei
 *     Tabelle       CSV- und Textdateien einlesen
 *     Stimme        Vorlesen mit der Sprachausgabe des Geräts
 *     Bilder        Bilddateien prüfen (Größe, Format, Maße vor dem Auspacken) und verkleinert neu berechnen
 *     Medien        Fotos und Aufnahmen speichern (IndexedDB), Aufnahmen prüfen, abspielen
 *     Aufnahme      Mikrofon: eigene Aussprache aufnehmen
 *     Symbole       Emoji-Vorschläge zu einem Wort (Daten in SYMBOL_DATEN)
 *     Bildersuche   Piktogramme und Fotos aus dem Netz – nur über den eigenen Server, wenn er das anbietet
 *     Beispiel      Beispiel-Liste „At the zoo“
 *   Oberfläche
 *     App           gemeinsamer Zustand, Speichern, Ansichten wechseln, Meldungen, Dialoge
 *     Wiedergabe    Vorlesen oder Aufnahme abspielen und sichtbar machen, dass etwas läuft
 *     Uebersicht    „Meine Listen“, Listen öffnen und übernehmen, Hinweise
 *     Bearbeiten    eine Liste bearbeiten
 *     BildTon       Dialog „Bild und Ton“ zu einer Vokabel
 *     Einlesen      Dialog „Tabelle einlesen“
 *     Teilen        Liste als Link oder Datei weitergeben
 *     Einstellungen Abfrage einstellen
 *     Abfrage       Abfrage und Ende der Runde
 * Jeder Abschnitt beginnt mit einer Kopfzeile „==== name.js ====“: Die Teile werden getrennt gepflegt und beim Bau
 * in diese eine Seite eingesetzt.
 */
"use strict";

const SPEICHER = "browserwerkzeuge-vokabeln";              // localStorage: alle Listen samt Lernstand
const DESIGN = "browserwerkzeuge-theme";                   // Hell/Dunkel, gemeinsam mit den anderen Werkzeugen
const FORMAT = "browserwerkzeuge-vokabeln";                // Format im Speicher
const LISTEN_FORMAT = "browserwerkzeuge-vokabelliste";     // eine Liste ohne Lernstand (Link, Datei)
const SAMMLUNG_FORMAT = "browserwerkzeuge-vokabellisten";  // mehrere Listen in einer Datei
const TAG = 24 * 60 * 60 * 1000;
const GRENZEN = { listen: 200, karten: 2000, text: 200, name: 80 };

// Abfragearten: Fremdsprache → Deutsch, Deutsch → Fremdsprache, Bild → Fremdsprache, Hören → Fremdsprache
const RICHTUNGEN = ["fd", "df", "bf", "hf"];
const KENNUNG = /^[\w-]{1,40}$/;                           // Kennungen von Listen und Karten
const MEDIEN_ID = /^m-[0-9a-f]{24}$/;                      // Kennungen von Fotos und Aufnahmen (siehe Medien)

const $ = id => document.getElementById(id);

const ZEICHEN_ERSATZ = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = text => String(text).replace(/[&<>"']/g, z => ZEICHEN_ERSATZ[z]);

const neueId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function mischen(liste) {
  for (let i = liste.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [liste[i], liste[j]] = [liste[j], liste[i]];
  }
  return liste;
}

function tagesbeginn(zeit) {
  const d = new Date(zeit);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

// „1 Vokabel“, „3 Vokabeln“
const anzahl = (n, einzahl, mehrzahl) => `${n} ${n === 1 ? einzahl : mehrzahl}`;

/* ======== Sprachen
 * stimme: Sprachcode für die Sprachausgabe (null = keine); artikel: gehören in der Fremdsprache zur Antwort;
 * zeichen: Sonderzeichen-Leiste unter den Eingabefeldern.
 */
const SPRACHEN = {
  en: { name: "Englisch", kurz: "EN", stimme: "en", artikel: [], zeichen: "" },
  fr: { name: "Französisch", kurz: "FR", stimme: "fr", artikel: ["le", "la", "les", "l'", "un", "une", "des"],
    zeichen: "é è ê ë à â ç î ï ô û ù ü œ æ « »" },
  es: { name: "Spanisch", kurz: "ES", stimme: "es", artikel: ["el", "la", "los", "las", "un", "una", "unos", "unas"],
    zeichen: "á é í ó ú ü ñ ¿ ¡" },
  la: { name: "Latein", kurz: "LA", stimme: null, artikel: [], zeichen: "ā ē ī ō ū" },
  nb: { name: "Norwegisch", kurz: "NO", stimme: "nb", artikel: ["en", "ei", "et"], zeichen: "æ ø å Æ Ø Å" },  // Bokmål
  xx: { name: "andere Sprache", kurz: "…", stimme: null, artikel: [], zeichen: "" }
};
const istSprache = s => typeof s === "string" && Object.hasOwn(SPRACHEN, s);
// Für Überschriften: „Englisch“, bei „andere Sprache“ allgemein „Fremdsprache“
const fremdName = s => (s === "xx" ? "Fremdsprache" : SPRACHEN[s].name);
// Herkunft eines Bildes: wird an der Karte gespeichert (quelle) und beim Bild genannt
const BILDQUELLEN = {
  arasaac: {
    art: "Piktogramm", name: "ARASAAC", seite: "https://arasaac.org/",
    urheber: "Sergio Palao, Regierung von Aragón",
    lizenz: "CC BY-NC-SA 4.0", lizenzSeite: "https://creativecommons.org/licenses/by-nc-sa/4.0/deed.de"
  },
  pixabay: {
    art: "Foto", name: "Pixabay", seite: "https://pixabay.com/",
    urheber: "",                                                   // steht je Bild in quelle.urheber
    lizenz: "Pixabay-Inhaltslizenz", lizenzSeite: "https://pixabay.com/de/service/license/"
  }
};

const DEUTSCHE_ARTIKEL = ["der", "die", "das", "ein", "eine"];

const TIPPS = {
  en: "Verben gern mit (to) eintragen, z. B. „(to) feed“ – dann zählt die Antwort mit und ohne „to“.",
  fr: "Nomen mit Artikel eintragen, z. B. „le chien“ – beim Abfragen gehört der Artikel dazu.",
  es: "Nomen mit Artikel eintragen, z. B. „el perro“ – beim Abfragen gehört der Artikel dazu.",
  la: "Im Feld „Zusatz“ Stammformen oder Genitiv eintragen, z. B. „amo, amavi, amatum“ oder „-is f.“. " +
    "Längenzeichen (ā) sind beim Prüfen egal.",
  nb: "Nomen mit Artikel eintragen, z. B. „en hund“, „et hus“ – bei weiblichen Nomen gern beide Formen: " +
    "„ei jente, en jente“. Verben mit (å), z. B. „(å) spise“ – dann zählt die Antwort mit und ohne „å“.",
  xx: "Mehrere Bedeutungen mit Komma oder Semikolon trennen; eine davon genügt beim Abfragen."
};
