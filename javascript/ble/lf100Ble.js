// javascript/ble/lf100Ble.js — Protokol Asli MVSilicon BP1048 (Low-Latency + RX Decoder)
class LF100BleController {
  constructor() {
    this.device = null;
    this.server = null;
    this.txChar = null; // 0xab02
    this.rxChar = null; // 0xab03
    this.isConnected = false;
    this.sendTimer = null;
    this.isSending = false;
    this.pendingPacket = null;

    // Struktur 10-Band Music Pre EQ (0x93) dengan Q lebih presisi agar terasa tegas
    this.bands = [
      { enable: 1, freq: 125,   q: 1.23, gain: 0.0 },   // f0 (Locked flat)
      { enable: 1, freq: 1000,  q: 0.72, gain: 1.28 },  // f1 (Locked)
      { enable: 1, freq: 8000,  q: 0.72, gain: 1.28 },  // f2 (Locked)
      { enable: 1, freq: 31,    q: 1.35, gain: 0.0 },   // f3 -> 31 Hz (Sub-Bass)
      { enable: 1, freq: 62,    q: 1.40, gain: 0.0 },   // f4 -> 62 Hz (Deep Bass)
      { enable: 1, freq: 125,   q: 1.35, gain: 0.0 },   // f5 -> 125 Hz (Punch Bass)
      { enable: 1, freq: 250,   q: 1.30, gain: 0.0 },   // f6 -> 250 Hz (Low-Mid)
      { enable: 1, freq: 500,   q: 1.30, gain: 0.0 },   // f7 -> 500 Hz (Mid)
      { enable: 1, freq: 2800,  q: 1.20, gain: 0.0 },   // f8 -> 2.8 kHz (Vocal/Presence)
      { enable: 1, freq: 16000, q: 1.10, gain: 0.0 }    // f9 -> 16 kHz (Treble/Air)
    ];

    this.preGainDb = 0.0;
    this.masterVolPercent = 80;
    this.bassBoostDb = 0.0;
    this.trebleBoostDb = 0.0;
    this.isBypass = false;

    // Menyimpan hasil pembacaan terakhir dari DSP RX [ab03]
    this.dspState = {
      rawBytes: [],
      modeCode: 0,
      hwVolStep: 0,
      hwVolMax: 32,
      hwVolPercent: 80
    };
  }

  get connected() {
    return this.isConnected;
  }

  async toggleConnection() {
    if (this.isConnected) {
      this.disconnect();
      return false;
    }
    return await this.connect();
  }

  async connect() {
    if (!navigator.bluetooth) {
      alert("Browser tidak mendukung Web Bluetooth.");
      throw new Error("Web Bluetooth tidak didukung.");
    }

    this.device = await navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: [0xab00]
    });

    this.device.addEventListener("gattserverdisconnected", () => {
      this.isConnected = false;
      this.txChar = null;
      this.rxChar = null;
      this.isSending = false;
      this.pendingPacket = null;
      this._updateUiStatus(false);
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
      this.parseStatusPacket(bytes);
    });

    this.isConnected = true;
    const labelName = this.device.name && this.device.name.trim() ? this.device.name.trim() : "AGDY";
    this._updateUiStatus(true, labelName);

    // Handshake wajib MVSilicon lalu kirim kurva awal
    await this.sendPacket([0x00, 0x80, 0x00]);
    await new Promise((r) => setTimeout(r, 50));
    await this.sendPacket(this.buildEqPacket());
    return true;
  }

  disconnect() {
    if (this.device && this.device.gatt.connected) {
      this.device.gatt.disconnect();
    }
  }

  // Tahap 2: Decoder paket balasan DSP RX [ab03] (a5 5a 80 ...)
  parseStatusPacket(bytes) {
    if (!bytes || bytes.length < 18) return;

    // Paket status utama BP1048 selalu diawali header 0xA5 0x5A 0x80
    if (bytes[0] === 0xa5 && bytes[1] === 0x5a && bytes[2] === 0x80) {
      const payloadLen = bytes[3];
      const modeCode = bytes[6] ?? 0;      // Contoh tangkapan: 0x05 (BT Mode)
      const hwVolStep = bytes[14] ?? 0;    // Contoh tangkapan: 0x17 (23 dari 32 langkah volume DSP)
      const hwVolMax = 32;
      const hwVolPercent = Math.min(100, Math.round((hwVolStep / hwVolMax) * 100));

      this.dspState = {
        rawBytes: bytes,
        payloadLen,
        modeCode,
        hwVolStep,
        hwVolMax,
        hwVolPercent
      };

      console.table({
        "Mode DSP": `0x${modeCode.toString(16).padStart(2, "0")} (${modeCode === 5 ? "Bluetooth" : modeCode === 2 ? "AUX" : "USB/Lainnya"})`,
        "Volume Hardware DSP": `${hwVolStep}/${hwVolMax} (${hwVolPercent}%)`,
        "Byte[8..17] Register": bytes.slice(8, 18).map((b) => `0x${b.toString(16).padStart(2, "0")}`).join(" ")
      });

      window.dispatchEvent(new CustomEvent("agdy-dsp-state", { detail: this.dspState }));
    }
  }

  // Meminta chip DSP mengirim ulang status terbarunya ke ab03
  async queryStatus() {
    await this.sendPacket([0x00, 0x80, 0x00]);
  }

  _updateUiStatus(connected, deviceName = "AGDY") {
    window.dispatchEvent(new CustomEvent("agdy-ble-status", { detail: { connected, name: deviceName } }));

    document.querySelectorAll("button, div, span").forEach((el) => {
      if (el.children.length === 0 && /^(hubungkan|agdy)$/i.test(el.textContent.trim())) {
        el.textContent = connected ? deviceName : "Hubungkan";
        const parentBtn = el.closest("button, .ble-pill, .status-pill") || el;
        parentBtn.classList.toggle("connected", connected);
        parentBtn.classList.toggle("active", connected);
      }
    });
  }

  async sendPacket(byteArray) {
    if (!this.txChar) return;
    if (this.isSending) {
      this.pendingPacket = byteArray;
      return;
    }

    this.isSending = true;
    try {
      const payload = new Uint8Array(byteArray);
      const hex = Array.from(payload).map((b) => b.toString(16).padStart(2, "0")).join(" ");
      console.log(`DSP TX [ab02]: ${hex}`);
      await this.txChar.writeValueWithResponse(payload);
    } finally {
      this.isSending = false;
      if (this.pendingPacket) {
        const next = this.pendingPacket;
        this.pendingPacket = null;
        await this.sendPacket(next);
      }
    }
  }

  _packInt16LE(val) {
    const clamped = Math.max(-32768, Math.min(32767, Math.round(val)));
    const v = clamped < 0 ? 0x10000 + clamped : clamped;
    return [v & 0xff, (v >> 8) & 0xff];
  }

  _packUint16LE(val) {
    const v = Math.max(0, Math.min(65535, Math.round(val)));
    return [v & 0xff, (v >> 8) & 0xff];
  }

  buildEqPacket() {
    const pkt = [0x00, 0x93, 0xff, 0x01, 0x00, 0x00, 0xfd, 0x04];

    // Kurva volume logaritmik presisi: 0% = -48 dB (True Mute), 80% = 0 dB, 100% = +3 dB
    let volTrimDb = 0.0;
    if (this.masterVolPercent <= 0) {
      volTrimDb = -48.0;
    } else if (this.masterVolPercent < 80) {
      const norm = this.masterVolPercent / 80;
      volTrimDb = -38.0 * Math.pow(1 - norm, 1.65);
    } else {
      volTrimDb = ((this.masterVolPercent - 80) / 20) * 3.0;
    }

    const totalPreTrim = this.isBypass ? volTrimDb : (this.preGainDb * 0.75 + volTrimDb);

    for (let i = 0; i < 10; i++) {
      const b = this.bands[i];
      let effectiveGain = b.gain;

      if (!this.isBypass) {
        if (i >= 3) {
          // Skala penguatan 1.25x pada band EQ agar perubahan dB lebih terasa nyata
          effectiveGain = b.gain * 1.25 + totalPreTrim;
        } else if (i === 1 || i === 2) {
          effectiveGain += Math.min(0, volTrimDb);
        }

        // Bobot Bass & Trebel lebih tegas (1.3x)
        if (i === 3) effectiveGain += this.bassBoostDb * 1.1;
        if (i === 4) effectiveGain += this.bassBoostDb * 1.35;
        if (i === 5) effectiveGain += this.bassBoostDb * 0.45;
        if (i === 8) effectiveGain += this.trebleBoostDb * 0.75;
        if (i === 9) effectiveGain += this.trebleBoostDb * 1.3;
      } else {
        effectiveGain = i === 0 ? 0.0 : (i === 1 || i === 2 ? b.gain : 0.0) + Math.min(0, volTrimDb);
      }

      effectiveGain = Math.max(-48.0, Math.min(18.0, effectiveGain));

      if (i === 0) {
        pkt.push(0x00, 0x01, 0x00, 0x00, 0x00);
      } else {
        pkt.push(b.enable ? 0x01 : 0x00, 0x00, 0x00, 0x00);
      }

      pkt.push(...this._packUint16LE(b.freq));
      pkt.push(...this._packUint16LE(b.q * 1000));
      pkt.push(...this._packInt16LE(effectiveGain * 100));
    }

    return pkt;
  }

  // Latensi dipangkas dari 120ms ke 45ms untuk respons jari jauh lebih instan
  syncEq() {
    if (!this.isConnected) return;
    clearTimeout(this.sendTimer);
    this.sendTimer = setTimeout(() => {
      const packet = this.buildEqPacket();
      this.sendPacket(packet).catch((err) => console.warn("Gagal kirim EQ:", err));
    }, 45);
  }

  setMasterVolume(percent) {
    this.masterVolPercent = Math.max(0, Math.min(100, Number(percent) || 0));
    this.syncEq();
  }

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
    if (presetName === "bypass" || presetName === "asli") {
      this.setBypass(true);
      return;
    }
    this.isBypass = false;
    const presets = {
      dangdut: [11.0, 13.5, 5.5, 1.5, -3.0, 2.5, 4.5],
      studio:  [8.0, 10.0, 4.0, 1.0, -2.0, 2.0, 3.5],
      vokal:   [-2.5, 0.0, 1.0, 2.0, 3.5, 5.0, 3.0],
      flat:    [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]
    };
    const curve = presets[presetName] || presets.flat;
    for (let i = 0; i < 7; i++) {
      this.bands[i + 3].gain = curve[i];
    }
    this.syncEq();
  }

  resetAll() {
    this.preGainDb = 0;
    this.bassBoostDb = 0;
    this.trebleBoostDb = 0;
    this.isBypass = false;
    for (let i = 3; i <= 9; i++) {
      this.bands[i].gain = 0;
    }
    this.syncEq();
  }
}

export const lf100Ble = new LF100BleController();
export default lf100Ble;
window.lf100Ble = lf100Ble;

export function initBleController() {
  document.querySelectorAll("button, div, span").forEach((el) => {
    if (el.children.length === 0 && /^(hubungkan|agdy)$/i.test(el.textContent.trim())) {
      const target = el.closest("button, .ble-pill, .status-pill") || el;
      if (target.dataset.bleBound) return;
      target.dataset.bleBound = "true";
      target.style.cursor = "pointer";
      target.addEventListener("click", async () => {
        try {
          await lf100Ble.toggleConnection();
        } catch (err) {
          console.warn("BLE dibatalkan / gagal:", err.message);
        }
      });
    }
  });
  return lf100Ble;
}