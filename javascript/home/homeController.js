import { lf100Ble } from "../ble/lf100Ble.js";

export function initHomeController() {
  const pulse = () => {
    if ("vibrate" in navigator) navigator.vibrate(10);
  };

  // 1. Perpindahan Tab Layar Utama <-> Mode Studio
  const dockBtns = document.querySelectorAll(".dock-btn");
  const views = document.querySelectorAll(".view-panel");

  dockBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      pulse();
      const targetId = btn.dataset.target;
      dockBtns.forEach((b) => b.classList.remove("active"));
      views.forEach((v) => v.classList.remove("active"));

      btn.classList.add("active");
      document.getElementById(targetId)?.classList.add("active");
    });
  });

  // 2. Pemilih Sumber Input (BT / AUX / USB)
  const sourceBtns = document.querySelectorAll("#input-source-group .seg-btn");
  sourceBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      pulse();
      sourceBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      localStorage.setItem("ar_source", btn.dataset.source || "");
    });
  });

  // 3. Pemilih Situasi Mendengarkan
  const sceneCards = document.querySelectorAll("#scene-preset-group .scene-card");
  sceneCards.forEach((card) => {
    card.addEventListener("click", () => {
      pulse();
      sceneCards.forEach((c) => c.classList.remove("active"));
      card.classList.add("active");
      const scene = card.dataset.scene || "flat";
      localStorage.setItem("ar_scene", scene);
      lf100Ble.applyPreset(scene);
    });
  });

  // 4. Slider Volume & Ketebalan Bass
  const volSlider = /** @type {HTMLInputElement | null} */ (document.getElementById("master-vol"));
  const volOut = document.getElementById("master-vol-val");
  volSlider?.addEventListener("input", () => {
    const nilaiVolume = Number(volSlider.value);
    if (volOut) volOut.textContent = `${nilaiVolume}%`;
    lf100Ble.setMasterVolume(nilaiVolume);
  });

  const bassSlider = /** @type {HTMLInputElement | null} */ (document.getElementById("bass-punch"));
  const bassOut = document.getElementById("bass-punch-val");
  bassSlider?.addEventListener("input", () => {
    const val = Number(bassSlider.value);
    if (val === 0) pulse();
    if (bassOut) bassOut.textContent = val > 0 ? `+${val} dB` : `${val} dB`;
    lf100Ble.setBass(val);
  });
}