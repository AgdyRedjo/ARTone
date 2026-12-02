import { initHamburger } from "./menu/hamburger.js";
import { initKnopControllers } from "../knob/KnopControllers.js";
import { initPwa } from "./launch/pwa.js";
document.addEventListener("DOMContentLoaded", () => {
    initHamburger();
    initKnopControllers();
    initPwa();
    
});
