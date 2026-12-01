/* ======== Aufnahme – Aussprache mit dem Mikrofon aufnehmen
 * Höchstens TON.sekunden lang. Das Mikrofon ist nur während der Aufnahme eingeschaltet.
 * Die Website muss das Mikrofon erlauben (Kopfzeile Permissions-Policy: microphone=(self)).
 */
const Aufnahme = {
  laeuft: null,                                             // { recorder, timer } während einer Aufnahme

  moeglich() {
    if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder)) return false;
    const regel = document.permissionsPolicy || document.featurePolicy;
    return !(regel && regel.allowsFeature && !regel.allowsFeature("microphone"));
  },

  // Chrome und Firefox nehmen WebM/Opus auf, Safari MP4/AAC
  format() {
    const kandidaten = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg;codecs=opus"];
    return kandidaten.find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || "";
  },

  rekorder(strom, format) {
    try {
      if (!format) return new MediaRecorder(strom);
      return new MediaRecorder(strom, { mimeType: format, audioBitsPerSecond: 48000 });
    } catch (e) {
      strom.getTracks().forEach(t => t.stop());           // Mikrofon nicht eingeschaltet lassen
      throw e;
    }
  },

  // Startet die Aufnahme. Nach stoppe() – oder spätestens nach TON.sekunden – bekommt „beiStopp“ den Blob.
  async starte(beiStopp) {
    const strom = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true }
    });
    const format = this.format();
    const recorder = this.rekorder(strom, format);
    const teile = [];
    recorder.ondataavailable = e => { if (e.data && e.data.size) teile.push(e.data); };
    recorder.onstop = () => {
      strom.getTracks().forEach(t => t.stop());
      clearTimeout(this.laeuft && this.laeuft.timer);
      this.laeuft = null;
      const typ = (recorder.mimeType || format || "audio/webm").split(";")[0];
      beiStopp(new Blob(teile, { type: typ }));
    };
    recorder.start();
    this.laeuft = { recorder, timer: setTimeout(() => this.stoppe(), TON.sekunden * 1000) };
  },

  stoppe() {
    if (this.laeuft && this.laeuft.recorder.state !== "inactive") this.laeuft.recorder.stop();
  }
};
