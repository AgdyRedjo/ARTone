import { initHomeController } from "./home/homeController.js";
import { initKnobControllers } from "./knob/KnobControllers.js";
import { initSliderControllers } from "./slider/SliderControllers.js";
import { initBleController } from "./ble/lf100Ble.js";
import { initPwa } from "./launch/pwa.js";

document.addEventListener("DOMContentLoaded", () => {
  initHomeController();
  const resetAllKnobs = initKnobControllers();
  const resetAllSliders = initSliderControllers();
  initBleController();
  initPwa();

  document.getElementById("reset-all-knobs")?.addEventListener("click", () => {
    if ("vibrate" in navigator) navigator.vibrate(15);
    resetAllKnobs();
  });

  document.getElementById("reset-eq")?.addEventListener("click", () => {
    if ("vibrate" in navigator) navigator.vibrate(15);
    resetAllSliders();
  });
});