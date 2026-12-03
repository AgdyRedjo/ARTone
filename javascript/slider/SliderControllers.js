export function initSliderControllers() {
  /** @type {Array<() => void>} */
  const sliderResetters = [];

  document.querySelectorAll("[data-slider]").forEach((el) => {
    const htmlEl = /** @type {HTMLElement} */ (el);
    const label = htmlEl.dataset.label || "";
    const min = parseFloat(htmlEl.dataset.min || "-15");
    const max = parseFloat(htmlEl.dataset.max || "15");
    let val = parseFloat(htmlEl.dataset.val || "0");
    const defaultVal = parseFloat(htmlEl.dataset.default || "0");
    const color = htmlEl.dataset.color || "#22c55e";
    const showGlow = htmlEl.dataset.showGlow !== "false";

    htmlEl.innerHTML = `
      <div class="slider-item">
        <div class="slider-track-area">
          <div class="slider-rail"></div>
          <div class="slider-tick top"></div>
          <div class="slider-tick mid"></div>
          <div class="slider-tick bot"></div>
          ${showGlow ? `<div class="slider-glow" style="background:${color}; box-shadow: 0 0 8px ${color};"></div>` : ""}
          <div class="slider-thumb"></div>
        </div>
        <div class="slider-label">${label}</div>
        <div class="slider-value">0,0</div>
      </div>
    `;

    const trackArea = /** @type {HTMLElement} */ (htmlEl.querySelector(".slider-track-area"));
    const thumb = /** @type {HTMLElement} */ (htmlEl.querySelector(".slider-thumb"));
    const glow = /** @type {HTMLElement | null} */ (htmlEl.querySelector(".slider-glow"));
    const valueDisplay = /** @type {HTMLElement} */ (htmlEl.querySelector(".slider-value"));

    const paddingY = 22;

    /** @param {number} newVal */
    function updateSlider(newVal) {
      val = Math.min(max, Math.max(min, newVal));
      if (Math.abs(val) < 0.15) val = 0;

      const ratio = (val - min) / (max - min);
      const trackHeight = trackArea.clientHeight || 245;
      const usableHeight = trackHeight - paddingY * 2;
      const bottomPx = paddingY + ratio * usableHeight;

      thumb.style.top = `${trackHeight - bottomPx}px`;

      if (glow) {
        const glowHeight = Math.max(0, bottomPx - 16);
        glow.style.height = `${glowHeight}px`;
      }

      valueDisplay.textContent = val.toFixed(1).replace(".", ",");
    }

    /** @param {PointerEvent} e */
    function setValFromPointer(e) {
      const rect = trackArea.getBoundingClientRect();
      const relY = e.clientY - rect.top;
      const usableHeight = rect.height - paddingY * 2;
      const clampedY = Math.min(rect.height - paddingY, Math.max(paddingY, relY));
      const ratio = 1 - (clampedY - paddingY) / usableHeight;
      updateSlider(min + ratio * (max - min));
    }

    let isDragging = false;

    trackArea.addEventListener("pointerdown", (e) => {
      isDragging = true;
      trackArea.setPointerCapture(e.pointerId);
      setValFromPointer(e);
    });

    trackArea.addEventListener("pointermove", (e) => {
      if (!isDragging) return;
      setValFromPointer(e);
    });

    trackArea.addEventListener("pointerup", (e) => {
      isDragging = false;
      trackArea.releasePointerCapture(e.pointerId);
    });

    trackArea.addEventListener("pointercancel", (e) => {
      isDragging = false;
      trackArea.releasePointerCapture(e.pointerId);
    });

    trackArea.addEventListener("dblclick", () => updateSlider(defaultVal));

    updateSlider(val);
    sliderResetters.push(() => updateSlider(defaultVal));
  });

  return () => {
    sliderResetters.forEach((resetFn) => resetFn());
  };
}
