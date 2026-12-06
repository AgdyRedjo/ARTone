import { lf100Ble } from "../ble/lf100Ble.js";

export function initKnobControllers() {
  /** @type {Array<() => void>} */
  const knobControllers = [];

  document.querySelectorAll("[data-knob]").forEach((el) => {
    const htmlEl = /** @type {HTMLElement} */ (el);
    const label = htmlEl.dataset.label || "";
    const valTargetId = htmlEl.dataset.valTarget || "";
    const min = parseFloat(htmlEl.dataset.min || "0");
    const max = parseFloat(htmlEl.dataset.max || "100");
    let val = parseFloat(htmlEl.dataset.val || "0");
    const defaultVal = parseFloat(htmlEl.dataset.default || "0");
    const unit = htmlEl.dataset.unit || "";
    const color = htmlEl.dataset.color || "#3b82f6";
    const size = parseInt(htmlEl.dataset.size || "90", 10);
    const isBipolar = htmlEl.dataset.bipolar === "true";

    const center = size / 2;
    const strokeWidth = size > 120 ? 5 : 4;
    const arcRadius = center - strokeWidth - 2;
    const dialRadius = arcRadius - 7;

    const totalAngle = 270;
    const circumference = 2 * Math.PI * arcRadius;
    const arcLength = (totalAngle / 360) * circumference;

    htmlEl.innerHTML = `
      <div class="knob-wrapper" style="width:${size}px; height:${size}px;">
        <svg class="knob-svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
          <circle
            cx="${center}" cy="${center}" r="${arcRadius}"
            fill="none" stroke="#27272a" stroke-width="${strokeWidth}"
            stroke-dasharray="${arcLength} ${circumference}"
            stroke-linecap="round"
            transform="rotate(135 ${center} ${center})"
          />
          <circle
            class="knob-progress"
            cx="${center}" cy="${center}" r="${arcRadius}"
            stroke="${color}" stroke-width="${strokeWidth}"
            stroke-dasharray="${arcLength} ${circumference}"
            style="filter: drop-shadow(0 0 6px ${color});"
            transform="rotate(135 ${center} ${center})"
          />
          <circle
            cx="${center}" cy="${center}" r="${dialRadius}"
            fill="#262629" stroke="#3f3f46" stroke-width="1.5"
          />
          <g class="knob-dial" style="transform-origin: ${center}px ${center}px;">
            <rect
              x="${center - 2}"
              y="${center - dialRadius + 6}"
              width="4"
              height="${size > 120 ? 10 : 8}"
              rx="2"
              fill="#e4e4e7"
            />
          </g>
        </svg>
      </div>
      ${label ? `<div class="knob-label">${label}</div>` : ""}
      ${!valTargetId ? `<div class="knob-value"></div>` : ""}
    `;

    const wrapper = /** @type {HTMLElement} */ (htmlEl.querySelector(".knob-wrapper"));
    const progressCircle = /** @type {SVGCircleElement} */ (htmlEl.querySelector(".knob-progress"));
    const dialGroup = /** @type {SVGGElement} */ (htmlEl.querySelector(".knob-dial"));
    const valueDisplay = valTargetId
      ? document.getElementById(valTargetId)
      : /** @type {HTMLElement | null} */ (htmlEl.querySelector(".knob-value"));

    /** @param {number} v */
    function formatValue(v) {
      if (unit === "%") return `${Math.round(v)}%`;
      if (unit === "Hz") {
        return v >= 1000 ? `${(v / 1000).toFixed(1).replace(".", ",")}K` : `${Math.round(v)}Hz`;
      }
      if (isBipolar) return v.toFixed(2).replace(".", ",");
      return `${v.toFixed(1).replace(".", ",")}${unit}`;
    }

    /** @param {number} v */
    function sendKnobToDsp(v) {
      const knobKey = label.toLowerCase().trim();
      if (knobKey.includes("volume")) {
        lf100Ble.setMasterVolume(v);
      } else if (knobKey.includes("gain")) {
        lf100Ble.setPreamp(v);
      }
    }

    /** @param {number} newVal @param {boolean} [syncDsp=true] */
    function updateKnob(newVal, syncDsp = true) {
      val = Math.min(max, Math.max(min, newVal));
      const ratio = (val - min) / (max - min);
      const angle = -135 + ratio * totalAngle;

      dialGroup.style.transform = `rotate(${angle}deg)`;

      if (isBipolar) {
        const midRatio = 0.5;
        const diff = Math.abs(ratio - midRatio);
        const activeLen = diff * arcLength;
        progressCircle.style.strokeDasharray = `${activeLen} ${circumference}`;
        const startAngle = ratio >= midRatio ? 270 : 270 - diff * totalAngle;
        progressCircle.setAttribute("transform", `rotate(${startAngle} ${center} ${center})`);
      } else {
        const offset = arcLength - ratio * arcLength;
        progressCircle.style.strokeDashoffset = `${offset}`;
      }

      if (valueDisplay) {
        valueDisplay.textContent = formatValue(val);
      }

      if (syncDsp) sendKnobToDsp(val);
    }

    let isDragging = false;
    let prevAngle = 0;

    /** @param {PointerEvent} e */
    function getPointerAngle(e) {
      const rect = wrapper.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const rad = Math.atan2(e.clientY - centerY, e.clientX - centerX);
      return rad * (180 / Math.PI);
    }

    wrapper.addEventListener("pointerdown", (e) => {
      isDragging = true;
      prevAngle = getPointerAngle(e);
      wrapper.setPointerCapture(e.pointerId);
    });

    wrapper.addEventListener("pointermove", (e) => {
      if (!isDragging) return;
      const currentAngle = getPointerAngle(e);
      let deltaAngle = currentAngle - prevAngle;

      if (deltaAngle > 180) deltaAngle -= 360;
      if (deltaAngle < -180) deltaAngle += 360;

      const deltaVal = (deltaAngle / totalAngle) * (max - min);
      updateKnob(val + deltaVal, true);

      prevAngle = currentAngle;
    });

    wrapper.addEventListener("pointerup", (e) => {
      isDragging = false;
      wrapper.releasePointerCapture(e.pointerId);
    });

    wrapper.addEventListener("pointercancel", (e) => {
      isDragging = false;
      wrapper.releasePointerCapture(e.pointerId);
    });

    wrapper.addEventListener("dblclick", () => updateKnob(defaultVal, true));

    updateKnob(val, false);
    knobControllers.push(() => updateKnob(defaultVal, false));
  });

  return () => {
    knobControllers.forEach((resetFn) => resetFn());
  };
}