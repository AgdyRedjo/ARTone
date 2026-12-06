// lf100Ble.js — Protokol Asli MVSilicon BP1048 BLE (AGDYREDJO AUDIO - AR Tone)
class LF100BleController {
  constructor() {
    this.device = null;
    this.server = null;
    this.txChar = null; // 0xab02 (Write With Response)
    this.rxChar = null; // 0xab03 (Notify)
    this.isConnected = false;
    this.sendTimer = null;

    // Template 10-Band Music Pre EQ (0x93) asli BP1048:
    // Band 0..2 (f0-f2) dikunci aman sesuai karakteristik firmware BP1048
    // Band 3..9 (f3-f9) = 31Hz, 62Hz, 125Hz, 250Hz, 500Hz, 2800Hz, 16000Hz
    this.bands = [
      { enable: 1, freq: 125,   q: 1.23, gain: 0.0 },   // f0 (Locked flat)
      { enable: 1, freq: 1000,  q: 0.72, gain: 1.28 },  // f1 (Locked)
      { enable: 1, freq: 8000,  q: 0.72, gain: 1.28 },  // f2 (Locked)
      { enable: 1, freq: 31,    q: 0.72, gain: 0.0 },   // f3 -> Sub-Bass
      { enable: 1, freq: 62,    q: 0.72, gain: 0.0 },   // f4 -> Deep Bass
      { enable: 1, freq: 125,   q: 1.23, gain: 0.0 },   // f5 -> Punch Bass
      { enable: 1, freq: 250,   q: 1.23, gain: 0.0 },   // f6 -> Low-Mid
      { enable: 1, freq: 500,   q: 1.23, gain: 0.0 },   // f7 -> Mid
      { enable: 1, freq: 2800,  q: 0.87, gain: 0.0 },   // f8 -> Presence / Vocal
      { enable: 1, freq: 16000, q: 0.82, gain: 0.0 }    // f9 -> Treble / Air
    ];

    this.preGainDb = 0.0;
    this.bassBoostDb = 0.0;
    this.trebleBoostDb = 0.0;
    this.isBypass = false;
  }

  async connect() {
    if (!navigator.bluetooth) {
      throw new Error("Browser tidak mendukung Web Bluetooth.");
    }

    this.device = await navigator.bluetooth.requestDevice({
      filters: [{ namePrefix: "AGDY" }, { namePrefix: "LF" }],
      optionalServices: [0xab00]
    });

    this.device.addEventListener("gattserverdisconnected", () => {
      this.isConnected = false;
      this.txChar = null;
      this.rxChar = null;
      window.dispatchEvent(new CustomEvent("agdy-ble-status", { detail: { connected: false } }));
    });

    this.server = await this.device.gatt.connect();
    const service = await this.server.getPrimaryService(0xab00);

    this.txChar = await service.getCharacteristic(0xab02);
    this.rxChar = await service.getCharacteristic(0xab03);

    await this.rxChar.startNotifications();
    this.rxChar.addEventListener("characteristicvaluechanged", (e) => {
      const bytes = Array.from(new Uint8Array(e.target.value.buffer));
      const hex = bytes.map((b) => b.toString(16).padStart(2, "0")).join(" ");
      console.log(`DSP RX [ab03]: ${hex}`);
    });

    this.isConnected = true;
    window.dispatchEvent(new CustomEvent("agdy-ble-status", { detail: { connected: true, name: this.device.name } }));

    // Handshake wajib MVSilicon untuk membuka jalur status & perintah
    await this.sendPacket([0x00, 0x80, 0x00]);
    return true;
  }

  disconnect() {
    if (this.device && this.device.gatt.connected) {
      this.device.gatt.disconnect();
    }
  }

  async sendPacket(byteArray) {
    if (!this.txChar) return;
    const payload = new Uint8Array(byteArray);
    const hex = Array.from(payload).map((b) => b.toString(16).padStart(2, "0")).join(" ");
    console.log(`DSP TX [ab02]: ${hex}`);
    await this.txChar.writeValueWithResponse(payload);
  }

  // Konversi angka bertanda (int16 Little-Endian) untuk Gain dB (skala x100)
  _packInt16LE(val) {
    const clamped = Math.max(-32768, Math.min(32767, Math.round(val)));
    const v = clamped < 0 ? 0x10000 + clamped : clamped;
    return [v & 0xff, (v >> 8) & 0xff];
  }

  // Konversi angka tak bertanda (uint16 Little-Endian) untuk Frekuensi & Q
  _packUint16LE(val) {
    const v = Math.max(0, Math.min(65535, Math.round(val)));
    return [v & 0xff, (v >> 8) & 0xff];
  }

  // Susun paket 109-byte modul 0x93 (Music Pre EQ) persis hasil tangkapan Wireshark
  buildEqPacket() {
    const pkt = [0x00, 0x93, 0xff, 0x01, 0x00, 0x00];

    // Pre-Gain (default 0x04fd = 1277, disesuaikan jika slider Preamp diubah)
    const preRaw = this.isBypass ? 1277 : Math.round(1277 + this.preGainDb * 100);
    pkt.push(...this._packInt16LE(preRaw));

    for (let i = 0; i < 10; i++) {
      const b = this.bands[i];
      let effectiveGain = b.gain;

      if (!this.isBypass) {
        // Tambahkan kontribusi knob Bass ke f3 (31Hz) & f4 (62Hz)
        if (i === 3) effectiveGain += this.bassBoostDb * 0.8;
        if (i === 4) effectiveGain += this.bassBoostDb;
        // Tambahkan kontribusi knob Treble ke f8 (2.8kHz) & f9 (16kHz)
        if (i === 8) effectiveGain += this.trebleBoostDb * 0.5;
        if (i === 9) effectiveGain += this.trebleBoostDb;
      } else {
        effectiveGain = i === 1 || i === 2 ? b.gain : 0.0;
      }

      // Batas aman dB agar tidak clipping parah (-12 dB s.d. +18 dB)
      effectiveGain = Math.max(-12.0, Math.min(18.0, effectiveGain));

      // Header band (4 byte): Band 0 pakai [0x00, 0x01, 0x00, 0x00, 0x00], Band 1..9 pakai [0x01, 0x00, 0x00, 0x00]
      if (i === 0) {
        pkt.push(0x00, 0x01, 0x00, 0x00, 0x00);
      } else {
        pkt.push(b.enable ? 0x01 : 0x00, 0x00, 0x00, 0x00);
      }

      // Frekuensi (2 byte LE), Q * 1000 (2 byte LE), Gain * 100 (2 byte LE)
      pkt.push(...this._packUint16LE(b.freq));
      pkt.push(...this._packUint16LE(b.q * 1000));
      pkt.push(...this._packInt16LE(effectiveGain * 100));
    }

    return pkt;
  }

  // Kirim pembaruan EQ dengan debounce 60ms agar geseran slider tetap mulus
  syncEq() {
    if (!this.isConnected) return;
    clearTimeout(this.sendTimer);
    this.sendTimer = setTimeout(() => {
      const packet = this.buildEqPacket();
      this.sendPacket(packet).catch((err) => console.warn("Gagal kirim EQ:", err));
    }, 60);
  }

  // API publik untuk dipanggil dari UI AR Tone
  setBandGain(bandIndex, dbValue) {
    if (bandIndex >= 3 && bandIndex <= 9) {
      this.bands[bandIndex].gain = parseFloat(dbValue) || 0;
      this.syncEq();
    }
  }

  setPreamp(dbValue) {
    this.preGainDb = parseFloat(dbValue) || 0;
    this.syncEq();
  }

  setBass(dbValue) {
    this.bassBoostDb = parseFloat(dbValue) || 0;
    this.syncEq();
  }

  setTreble(dbValue) {
    this.trebleBoostDb = parseFloat(dbValue) || 0;
    this.syncEq();
  }

  setBypass(active) {
    this.isBypass = Boolean(active);
    this.syncEq();
  }

  applyPreset(presetName) {
    this.isBypass = false;
    const presets = {
      dangdut: [12.0, 15.0, 6.0, 2.0, -3.0, 2.5, 4.5], // f3..f9: Sub tebal, low-mid bersih, vokal/kendang crisp
      vokal:   [-2.0, 0.0, 1.0, 2.0, 3.5, 5.0, 3.0],   // Vokal & Film jernih
      flat:    [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]
    };
    const curve = presets[presetName] || presets.flat;
    for (let i = 0; i < 7; i++) {
      this.bands[i + 3].gain = curve[i];
    }
    this.syncEq();
  }
}

window.lf100Ble = new LF100BleController();