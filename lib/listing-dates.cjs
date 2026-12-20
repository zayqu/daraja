// Pure date rules shared by server and browser.
const EAT_OFFSET_MS = 3 * 60 * 60 * 1000; // Africa/Dar_es_Salaam, UTC+3, no daylight saving

function toDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

// 23:59:59.999 in Tanzania on the calendar day of `date` + `days`.
function endOfTanzaniaDay(date, days = 0) {
  const start = toDate(date);
  if (!start) return null;
  const local = new Date(start.getTime() + EAT_OFFSET_MS);
  const endLocal = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + days, 23, 59, 59, 999);
  return new Date(endLocal - EAT_OFFSET_MS);
}

function closesAt(job) {
  if (!job) return null;
  return toDate(job.deadline) || toDate(job.listingExpiresAt);
}

module.exports = { toDate, endOfTanzaniaDay, closesAt };
