// Modul Web Bluetooth untuk DSP LF100 (MVSilicon BLE Protocol)
const MVS_COMMON_SERVICES = [
  0xfff0,
  0xff00,
  0xffe0,
  "0000fff0-0000-1000-8000-00805f9b34fb",
  "0000ff00-0000-1000-8000-00805f9b34fb",
  "0000ffe0-0000-1000-8000-00805f9b34fb"
];

class LF100BluetoothController {
  constructor() {
    this.device = null;
    this.server = null;
    this.writeChar = null;
    this.notifyChar = null;
    this.isConnected = false;
  }

  updateUI(connected, labelText) {
    this.isConnected = connected;
    const pill = document.getElementById("btn-ble-connect");
    const statusText = document.getElementById("ble-status-text");
    if (!pill || !statusText) return;

    pill.classList.toggle("connected", connected);
    pill.classList.toggle("disconnected", !connected);
    statusText.textContent = labelText;
  }

  async connect() {
    if (!("bluetooth" in navigator)) {
      alert("Browser ini belum mendukung Web Bluetooth. Gunakan Google Chrome di Android/PC.");
      return false;
    }

    // Jika sudah terhubung, ketuk ulang untuk memutuskan koneksi
    if (this.isConnected && this.device?.gatt?.connected) {
      this.device.gatt.disconnect();
      return false;
    }

    try {
      this.updateUI(false, "Mencari...");

      // Filter nama perangkat AGDYREDJO ("AR") atau bawaan LF100/MVS
      this.device = await navigator.bluetooth.requestDevice({
        filters: [
          { namePrefix: "AR" },
          { namePrefix: "LF" },
          { namePrefix: "MVS" },
          { namePrefix: "BP" }
        ],
        optionalServices: MVS_COMMON_SERVICES
      });

      this.device.addEventListener("gattserverdisconnected", () => {
        this.writeChar = null;
        this.updateUI(false, "Hubungkan");
      });

      this.updateUI(false, "Menyambung...");
      this.server = await this.device.gatt.connect();

      // Cari GATT Service & Characteristic Write milik MVSilicon DSP
      const services = await this.server.getPrimaryServices();
      for (const service of services) {
        const chars = await service.getCharacteristics();
        for (const char of chars) {
          if (char.properties.writeWithoutResponse || char.properties.write) {
            this.writeChar = char;
          }
          if (char.properties.notify) {
            this.notifyChar = char;
            await char.startNotifications().catch(() => {});
            char.addEventListener("characteristicvaluechanged", (e) => {
              const bytes = new Uint8Array(e.target.value.buffer);
              console.log("DSP RX:", Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join(" "));
            });
          }
        }
        if (this.writeChar) break;
      }

      if (!this.writeChar) {
        throw new Error("Karakteristik kontrol DSP tidak ditemukan pada perangkat ini.");
      }

      const devName = this.device.name || "LF100 DSP";
      this.updateUI(true, devName);
      if ("vibrate" in navigator) navigator.vibrate([20, 40, 20]);
      return true;
    } catch (err) {
      console.warn("BLE Batal/Gagal:", err);
      this.updateUI(false, "Hubungkan");
      return false;
    }
  }

  /**
   * Mengirim paket byte Hex mentah ke board LF100
   * @param {number[]} byteArray
   */
  async sendPacket(byteArray) {
    if (!this.isConnected || !this.writeChar) return;
    const data = new Uint8Array(byteArray);
    try {
      if (this.writeChar.properties.writeWithoutResponse) {
        await this.writeChar.writeValueWithoutResponse(data);
      } else {
        await this.writeChar.writeValue(data);
      }
      console.log("DSP TX:", byteArray.map((b) => b.toString(16).padStart(2, "0")).join(" "));
    } catch (err) {
      console.error("Gagal kirim ke DSP:", err);
    }
  }

  // Kerangka perintah dasar MVSilicon (Header 0xA5 0x5A + Length + Cmd + Payload + Checksum)
  buildMvsFrame(cmd, payload = []) {
    const len = payload.length + 1;
    const frame = [0xa5, 0x5a, len, cmd, ...payload];
    const checksum = frame.slice(2).reduce((acc, val) => (acc + val) & 0xff, 0);
    frame.push(checksum);
    return frame;
  }

  // Contoh kontrol Volume Master (0 - 100 -> skala step LF100 0 - 32)
  async setMasterVolume(percent) {
    const step = Math.round((percent / 100) * 32);
    const packet = this.buildMvsFrame(0x01, [0x01, step]);
    await this.sendPacket(packet);
  }
}

export const lf100Ble = new LF100BluetoothController();

export function initBleController() {
  const connectBtn = document.getElementById("btn-ble-connect");
  connectBtn?.addEventListener("click", () => {
    lf100Ble.connect();
  });
}