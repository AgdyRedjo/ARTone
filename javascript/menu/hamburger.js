export function initHamburger() {
  const hamburgerBtn = document.getElementById("hamburger-btn");
  const navMenu = document.getElementById("nav-menu");
  const navTabs = document.querySelectorAll(".nav-tab");
  const pages = document.querySelectorAll(".page");

  function closeMenu() {
    navMenu?.classList.remove("active");
    hamburgerBtn?.classList.remove("active");
    hamburgerBtn?.setAttribute("aria-expanded", "false");
  }

  /** @param {string} targetId */
  function switchPage(targetId) {
    const targetPage = document.getElementById(targetId);
    if (!targetPage) return;

    // Sembunyikan semua halaman & nonaktifkan tab
    pages.forEach((p) => p.classList.remove("active"));
    navTabs.forEach((t) => t.classList.remove("active"));

    // Tampilkan halaman yang dipilih
    targetPage.classList.add("active");

    // Sinkronkan status aktif pada tombol navbar bawah
    const activeTab = document.querySelector(`.nav-tab[data-target="${targetId}"]`);
    activeTab?.classList.add("active");
  }

  // Klik tombol tab di navbar bawah (Equalizer / Kompresor)
  navTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const targetId = /** @type {HTMLElement} */ (tab).dataset.target;
      if (targetId) {
        switchPage(targetId);
        closeMenu();
      }
    });
  });

  // Buka / tutup popup hamburger
  hamburgerBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    const isOpen = navMenu?.classList.toggle("active") ?? false;
    hamburgerBtn.classList.toggle("active", isOpen);
    hamburgerBtn.setAttribute("aria-expanded", String(isOpen));
  });

  // Klik link di dalam kotak popup menu
  navMenu?.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", (e) => {
      const targetId = link.dataset.navLink;
      if (targetId) {
        e.preventDefault();
        switchPage(targetId);
      }
      closeMenu();
    });
  });

  // Tutup menu otomatis jika klik/sentuh di luar kotak navMenu dan tombol hamburger
  document.addEventListener("pointerdown", (e) => {
    const target = /** @type {Node} */ (e.target);
    if (!navMenu?.classList.contains("active")) return;

    const clickedInsideMenu = navMenu.contains(target);
    const clickedHamburger = hamburgerBtn?.contains(target);

    if (!clickedInsideMenu && !clickedHamburger) {
      closeMenu();
    }
  });

  // Tombol toggle pill di page Equalizer (Equ, Batas, Gelombang)
  document.querySelectorAll("[data-toggle-btn]").forEach((btn) => {
    btn.addEventListener("click", () => {
      btn.classList.toggle("active");
    });
  });
}
