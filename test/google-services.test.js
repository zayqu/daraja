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

test("no ad network is written in code: ads come only from the Ads page", async () => {
  const { readFile } = await import("node:fs/promises");
  const path = await import("node:path");
  const read = (...parts) => readFile(path.join(process.cwd(), ...parts), "utf8");
  const controls = await read("components", "PrivacyControls.js");
  const layout = await read("app", "layout.js");
  const config = await read("next.config.mjs");
  const features = await read("lib", "features.js");
  for (const source of [controls, layout, config, features]) {
    assert.doesNotMatch(source, /nap5k|n6wxm|3nbf4|11974650|11974652|24ec21c9a26eaee13c92a0b60e24c6c8|NEXT_PUBLIC_MONETAG/);
    // Pop-under formats conflict with AdSense policy and must not be loaded.
    assert.doesNotMatch(source, /apu\.php|src=["'][^"']*(onclick|popunder)/i);
  }
  // Non-Google networks load for every visitor (D-032); Google after consent.
  assert.match(controls, /!sensitive && hasLoadedConsent && pageScripts\.map/);
  assert.match(controls, /\(!unit\.consent \|\| consent === "accepted"\)/);
  assert.match(controls, /consent === "accepted" && adsEnabled/);
  assert.match(layout, /publicAdsPlan\(adsConfig\)/);
  assert.match(layout, /adsConfig\.verification\.monetag \?/);
});
