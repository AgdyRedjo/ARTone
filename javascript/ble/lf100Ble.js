const MVS_COMMON_SERVICES = [
  0xab00,
  "0000ab00-0000-1000-8000-00805f9b34fb"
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

  async setupGatt(device) {
    this.device = device;
    this.device.addEventListener("gattserverdisconnected", () => {
      this.writeChar = null;
      this.updateUI(false, "Hubungkan");
    });

    this.updateUI(false, "Menyambung...");
    this.server = await this.device.gatt.connect();

    const service = await this.server.getPrimaryService(0xab00);
    const chars = await service.getCharacteristics();

    for (const char of chars) {
      console.log("0xab00 Char:", char.uuid, char.properties);
      if (!this.writeChar && (char.properties.writeWithoutResponse || char.properties.write)) {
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

    if (!this.writeChar) {
      throw new Error("Write characteristic tidak ditemukan di 0xab00");
    }

    this.updateUI(true, this.device.name || "AGDY");
    if ("vibrate" in navigator) navigator.vibrate([20, 40, 20]);
  }

  // Sambung otomatis saat halaman dibuka/reload jika perangkat sudah pernah dipasangkan
  async autoReconnect() {
    if (!("bluetooth" in navigator) || !navigator.bluetooth.getDevices) return;
    try {
      const devices = await navigator.bluetooth.getDevices();
      const target = devices.find((d) => d.name && d.name.startsWith("AGDY"));
      if (target) {
        await this.setupGatt(target);
      }
    } catch (err) {
      console.log("Auto-reconnect menunggu klik manual:", err.message);
    }
  }

  async connect() {
    if (!("bluetooth" in navigator)) {
      alert("Browser belum mendukung Web Bluetooth.");
      return false;
    }

    if (this.isConnected && this.device?.gatt?.connected) {
      this.device.gatt.disconnect();
      return false;
    }

    try {
      this.updateUI(false, "Mencari...");
      const device = await navigator.bluetooth.requestDevice({
        filters: [{ namePrefix: "AGDY" }],
        optionalServices: MVS_COMMON_SERVICES
      });
      await this.setupGatt(device);
      return true;
    } catch (err) {
      console.warn("BLE Batal/Gagal:", err);
      this.updateUI(false, "Hubungkan");
      return false;
    }
  }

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

  // Format paket MVSilicon BLE standar (0xA5 0x5A + Cmd + Len + Data + Checksum)
  async setMasterVolume(percent) {
    const step = Math.round((percent / 100) * 32);
    // Paket MVSilicon Music Volume (Cmd 0x04 / Sub 0x01)
    const body = [0x04, 0x02, 0x01, step];
    const sum = body.reduce((a, b) => (a + b) & 0xff, 0);
    await this.sendPacket([0xa5, 0x5a, ...body, sum]);
  }
}

export const lf100Ble = new LF100BluetoothController();
window.lf100Ble = lf100Ble; // Ekspos ke Console untuk tes paket cepat

export function initBleController() {
  const connectBtn = document.getElementById("btn-ble-connect");
  connectBtn?.addEventListener("click", () => {
    lf100Ble.connect();
  });
  lf100Ble.autoReconnect();
}