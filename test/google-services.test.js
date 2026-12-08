import assert from "node:assert/strict";
import test from "node:test";
import {
  PRIVACY_SETTINGS_EVENT,
  isValidAdSenseClient,
  isValidAdSenseSlot,
  isValidGoogleAnalyticsId,
} from "../lib/google-services.js";

test("exposes a stable explicit privacy settings event", () => {
  assert.equal(PRIVACY_SETTINGS_EVENT, "daraja:privacy-settings-open");
});

test("accepts production-shaped Google Analytics measurement IDs", () => {
  assert.equal(isValidGoogleAnalyticsId("G-ABC1234"), true);
  assert.equal(isValidGoogleAnalyticsId("UA-12345"), false);
  assert.equal(isValidGoogleAnalyticsId("G-"), false);
});

test("accepts only complete AdSense publisher IDs", () => {
  assert.equal(isValidAdSenseClient("ca-pub-1234567890123456"), true);
  assert.equal(isValidAdSenseClient("pub-1234567890123456"), false);
  assert.equal(isValidAdSenseClient("ca-pub-123"), false);
});

test("accepts numeric AdSense slot IDs only", () => {
  assert.equal(isValidAdSenseSlot("1234567890"), true);
  assert.equal(isValidAdSenseSlot("slot-123"), false);
  assert.equal(isValidAdSenseSlot("123"), false);
});


test("privacy consent does not leave a persistent floating control after a choice", async () => {
  const { readFile } = await import("node:fs/promises");
  const path = await import("node:path");
  const source = await readFile(
    path.join(process.cwd(), "components", "PrivacyControls.js"),
    "utf8"
  );

  assert.match(source, /consent === null \|\| isOpen/);
  assert.doesNotMatch(source, /className="privacy-settings"/);
  assert.match(source, /PRIVACY_SETTINGS_EVENT/);
});

test("Monetag uses only AdSense-compatible formats and requires affirmative consent", async () => {
  const { readFile } = await import("node:fs/promises");
  const path = await import("node:path");
  const { isValidMonetagZone } = await import("../lib/google-services.js");
  const controls = await readFile(path.join(process.cwd(), "components", "PrivacyControls.js"), "utf8");
  const layout = await readFile(path.join(process.cwd(), "app", "layout.js"), "utf8");

  assert.equal(isValidMonetagZone("11974650"), true);
  assert.equal(isValidMonetagZone("abc"), false);
  assert.match(controls, /!sensitive && consent === "accepted" && inPagePushZone/);
  assert.match(controls, /!sensitive && consent === "accepted" && vignetteZone/);
  assert.match(controls, /consent === "accepted" && adsEnabled/);
  // Pop-under formats conflict with AdSense policy and must not be loaded.
  for (const source of [controls, layout]) {
    assert.doesNotMatch(source, /apu\.php|src=["'][^"']*(onclick|popunder)/i);
  }
  assert.match(layout, /<meta name="monetag"/);
  // Paused during AdSense review; only an explicit opt-in turns Monetag back on.
  assert.match(layout, /monetagEnabled\(\)/);
  assert.match(await readFile(path.join(process.cwd(), "lib", "features.js"), "utf8"), /NEXT_PUBLIC_MONETAG_ENABLED === "true"/);
});
