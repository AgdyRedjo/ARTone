import { initHamburger } from "javascript/menu/hamburger.js";
import { initKnobControllers } from "javascript/knob/KnobControllers.js";
import { initPwa } from "javascript/launch/pwa.js";
document.addEventListener("DOMContentLoaded", () => {
    initHamburger();
    initKnobControllers();
    initPwa();
    
});
