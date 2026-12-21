export const CONSENT_STORAGE_KEY = "daraja-privacy-consent-v1";
export const CONSENT_EVENT = "daraja:privacy-consent";
export const PRIVACY_SETTINGS_EVENT = "daraja:privacy-settings-open";

export function isValidGoogleAnalyticsId(value) {
  return /^G-[A-Z0-9]{4,20}$/.test(value || "");
}
