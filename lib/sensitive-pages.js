// Pages where no third-party script (ads, analytics) may run: sign-in,
// account and CV Builder, admin, employer tools (applicants), posting a job,
// and the Apply with Daraja CV sheet (?apply=1). Third-party code on these
// pages could read personal data, CVs or admin screens (owner rule, Dec 2026).
const SENSITIVE_PREFIXES = ["/auth", "/account", "/admin", "/employer", "/post-job", "/api", "/alerts"];

export function isSensitivePage(pathname = "", search = "") {
  const path = String(pathname || "/");
  if (SENSITIVE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) return true;
  return /^\/jobs\/[^/]+$/.test(path) && new URLSearchParams(search || "").get("apply") === "1";
}

// Set when an ad or analytics script has loaded in this document. Entering a
// sensitive page then needs a fresh page load so that code is gone.
export const THIRD_PARTY_FLAG = "__darajaThirdPartyLoaded";
