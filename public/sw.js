// Inert on purpose (security, 3 December 2026). This file used to import a
// third-party push-notification worker (3nbf4.com). A service worker controls
// every page and request on ajira.daraja.co.tz, including sign-in, CVs and
// admin, so no third-party code may run here. If an old copy is installed in
// a browser, this version removes itself.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(self.registration.unregister());
});
