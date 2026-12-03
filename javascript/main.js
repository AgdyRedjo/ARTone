import { initHamburger } from "./menu/hamburger.js";
import { initKnobControllers } from "./knob/KnobControllers.js";
import { initPwa } from "./launch/pwa.js";
import { initSliderControllers } from "./slider/SliderControllers.js";
document.addEventListener("DOMContentLoaded", () => {
  initHamburger();
  initKnobControllers();
  initPwa();
  initSliderControllers();
});
