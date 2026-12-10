// Standard Bank (Stanbic Bank Tanzania) on SmartRecruiters. Kept as a thin
// wrapper for existing imports and tests; the reader is the reusable
// platform adapter (scraper/sources/platforms/smartrecruiters.js) and the
// catalogue entry now names that adapter with these settings.
const platform = require("./platforms/smartrecruiters");

const SOURCE = {
  id: "standardbank-tanzania",
  name: "Standard Bank official careers",
  platform: {
    company: "StandardBankGroup",
    country: "tz",
    defaultCompanyName: "Stanbic Bank Tanzania",
    sourceIdPrefix: "standardbank",
  },
};
const API_ROOT = platform.apiRoot(SOURCE.platform.company);

function collectStandardBankJobs(options = {}) {
  return platform.collectSmartRecruitersJobs(SOURCE, options);
}

function mapPosting(posting) {
  return platform.mapPosting(posting, platform.platformSettings(SOURCE));
}

module.exports = {
  API_ROOT,
  collectStandardBankJobs,
  getOfficialApplyUrl: platform.getOfficialApplyUrl,
  getOfficialPostingUrl: platform.getOfficialPostingUrl,
  htmlToText: platform.htmlToText,
  mapPosting,
};
