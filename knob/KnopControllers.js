export function initKnopControllers(){
   const knobControllers = [];

    document.querySelectorAll("[data-knob]").forEach((el) => {
      const label = el.dataset.label;
      const min = parseFloat(el.dataset.min);
      const max = parseFloat(el.dataset.max);
      let val = parseFloat(el.dataset.val);
      const defaultVal = parseFloat(el.dataset.default);
      const unit = el.dataset.unit || "";
      const color = el.dataset.color || "#3b82f6";
      const size = parseInt(el.dataset.size) || 90;
      const isBipolar = el.dataset.bipolar === "true";

      const center = size / 2;
      const strokeWidth = size > 120 ? 5 : 4;
      const arcRadius = center - strokeWidth - 2;
      const dialRadius = arcRadius - 7;

      // Sudut bukaan busur: 270 derajat (dari -135 deg ke +135 deg)
      const totalAngle = 270;
      const circumference = 2 * Math.PI * arcRadius;
      const arcLength = (totalAngle / 360) * circumference;

      // Render SVG Knop
      el.innerHTML = `
        <div class="knob-wrapper" style="width:${size}px; height:${size}px;">
          <svg class="knob-svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
            <!-- Cincin latar belakang gelap -->
            <circle
              cx="${center}" cy="${center}" r="${arcRadius}"
              fill="none" stroke="#27272a" stroke-width="${strokeWidth}"
              stroke-dasharray="${arcLength} ${circumference}"
              stroke-linecap="round"
              transform="rotate(135 ${center} ${center})"
            />
            <!-- Cincin LED menyala -->
            <circle
              class="knob-progress"
              cx="${center}" cy="${center}" r="${arcRadius}"
              stroke="${color}" stroke-width="${strokeWidth}"
              stroke-dasharray="${arcLength} ${circumference}"
              style="filter: drop-shadow(0 0 6px ${color});"
              transform="rotate(135 ${center} ${center})"
            />
            <!-- Badan Knop Bulat -->
            <circle
              cx="${center}" cy="${center}" r="${dialRadius}"
              fill="#262629" stroke="#3f3f46" stroke-width="1.5"
            />
            <!-- Jarum / Titik Indikator Putaran -->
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
        <div class="knob-label">${label}</div>
        <div class="knob-value"></div>
      `;

      const wrapper = el.querySelector(".knob-wrapper");
      const progressCircle = el.querySelector(".knob-progress");
      const dialGroup = el.querySelector(".knob-dial");
      const valueDisplay = el.querySelector(".knob-value");

      /** @param {number} v */
      function formatValue(v) {
        if (unit === "%") return `${Math.round(v)}%`;
        if (unit === "Hz") {
          return v >= 1000 ? `${(v / 1000).toFixed(1).replace(".", ",")}K` : `${Math.round(v)}Hz`;
        }
        if (isBipolar) return v.toFixed(2).replace(".", ",");
        return `${v.toFixed(1).replace(".", ",")}${unit}`;
      }

      /** @param {number} newVal */
      function updateKnob(newVal) {
        val = Math.min(max, Math.max(min, newVal));
        const ratio = (val - min) / (max - min); // 0 sampai 1
        const angle = -135 + ratio * totalAngle; // -135 deg sampai +135 deg

        // Putar indikator
        dialGroup.style.transform = `rotate(${angle}deg)`;

        // Atur panjang cahaya cincin LED
        if (isBipolar) {
          // Untuk Keseimbangan: menyala dari titik tengah (0) ke kiri atau kanan
          const midRatio = 0.5;
          const diff = Math.abs(ratio - midRatio);
          const activeLen = diff * arcLength;
          progressCircle.style.strokeDasharray = `${activeLen} ${circumference}`;
          const startAngle = ratio >= midRatio ? 270 : 270 - diff * totalAngle;
          progressCircle.setAttribute("transform", `rotate(${startAngle} ${center} ${center})`);
        } else {
          const offset = arcLength - ratio * arcLength;
          progressCircle.style.strokeDashoffset = offset;
        }

        valueDisplay.textContent = formatValue(val);
      }

     // Interaksi Putar Melingkar (Rotary Angular Drag)
      let isDragging = false;
      let prevAngle = 0;

      // Fungsi menghitung sudut jari terhadap titik tengah knop (dalam derajat)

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

        // Mengatasi loncatan sudut di batas -180 / +180 derajat (sisi kiri knop)
        if (deltaAngle > 180) deltaAngle -= 360;
        if (deltaAngle < -180) deltaAngle += 360;

        // Konversi perubahan sudut putaran menjadi perubahan nilai knop
        const deltaVal = (deltaAngle / totalAngle) * (max - min);
        updateKnob(val + deltaVal);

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


      // Double click / double tap untuk reset knop satuan
      wrapper.addEventListener("dblclick", () => updateKnob(defaultVal));

      // Inisialisasi tampilan awal
      updateKnob(val);
      knobControllers.push(() => updateKnob(defaultVal));
    });

    // Tombol Setel Ulang Semua
    document.getElementById("reset-all").addEventListener("click", () => {
      knobControllers.forEach((resetFn) => resetFn());
    });
}