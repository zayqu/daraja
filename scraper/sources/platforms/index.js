const smartrecruiters = require("./smartrecruiters");
const workday = require("./workday");
const greenhouse = require("./greenhouse");

// The recruitment-platform readers an administrator can choose for a source
// (Phase 3.3). Each entry pairs the reader with its link detector and its own
// settings check, so a source added from /admin/sources is validated exactly
// as a catalogue source is. Platform sources read Tanzania postings.
const PLATFORMS = {
  smartrecruiters: {
    label: "SmartRecruiters",
    detect: smartrecruiters.detectSmartRecruiters,
    settings: smartrecruiters.platformSettings,
    collect: smartrecruiters.collectSmartRecruitersJobs,
    country: { country: "tz" },
  },
  workday: {
    label: "Workday",
    detect: workday.detectWorkday,
    settings: workday.platformSettings,
    collect: workday.collectWorkdayJobs,
    country: { countryName: "Tanzania" },
  },
  greenhouse: {
    label: "Greenhouse",
    detect: greenhouse.detectGreenhouse,
    settings: greenhouse.platformSettings,
    collect: greenhouse.collectGreenhouseJobs,
    country: { countryName: "Tanzania" },
  },
};

// The platform a careers link belongs to: { adapter, label, platform } or null.
function detectPlatform(url) {
  for (const [adapter, entry] of Object.entries(PLATFORMS)) {
    const found = entry.detect(url);
    if (found) return { adapter, label: entry.label, platform: found.platform };
  }
  return null;
}

// Settings for a platform source: only what the link identifies, the target
// country and the employer name. Throws when the reader rejects them.
// Like the catalogue's platform sources, it is a snapshot source: a run in
// which the reader listed and read every advert (completeSnapshot) closes
// the adverts the employer removed; any other run closes nothing.
function platformConfig(adapter, detected, { defaultCompanyName = "" } = {}) {
  const entry = PLATFORMS[adapter];
  if (!entry) throw new Error("Unknown careers platform");
  const platform = { ...detected, ...entry.country, ...(defaultCompanyName ? { defaultCompanyName } : {}) };
  entry.settings({ id: "check", platform });
  return { platform, collection: { authoritativeSnapshot: true } };
}

// What identifies one platform board (so the same board is not read twice).
function platformKey(adapter, platform = {}) {
  const value = (key) => String(platform[key] || "").toLowerCase();
  if (adapter === "workday") return `workday:${value("tenant")}:${value("instance")}:${value("site")}`;
  if (adapter === "greenhouse") return `greenhouse:${value("board")}`;
  if (adapter === "smartrecruiters") return `smartrecruiters:${value("company")}`;
  return null;
}

module.exports = { PLATFORMS, detectPlatform, platformConfig, platformKey };
