export function initPwa() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker
      .register("./sw.js")
      .then((registration) => {
        console.log("AR Tone SW aktif:", registration.scope);
      })
      .catch((error) => {
        console.error("SW gagal:", error);
      });
  }
}
