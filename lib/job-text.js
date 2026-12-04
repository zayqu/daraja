// Internal review notes that the discovery reader writes into a lead's
// description ("Discovery lead: ...", "An administrator must verify ...").
// They are for admins only and must never be shown or indexed publicly.
const INTERNAL_LINE = /^(?:Discovery lead:|An administrator must verify\b|Candidate-payment risk found in source:)/i;

export function hasInternalReviewText(text) {
  return String(text || "").split(/\r?\n/).some((line) => INTERNAL_LINE.test(line.trim()));
}

export function publicDescription(text) {
  return String(text || "")
    .split(/\r?\n/)
    .filter((line) => !INTERNAL_LINE.test(line.trim()))
    .join("\n")
    .trim();
}
