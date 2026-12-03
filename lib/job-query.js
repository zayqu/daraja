import listingExpiry from "./listing-expiry.js";

const { closedListingWhere, listableWhere, openListingWhere } = listingExpiry;

// Public vacancies: published, with an official deadline or (after admin
// verification) an internal listing expiry. Conditions sit in AND so callers
// can still add their own OR (search).
export function buildPublicJobWhere(status = "active", now = new Date()) {
  const where = { moderationStatus: "PUBLISHED", AND: [listableWhere()] };

  if (status === "expired") {
    where.AND.push({ OR: [{ active: false }, ...closedListingWhere(now).OR] });
    return where;
  }

  if (status === "all") return where;

  where.active = true;
  where.AND.push(openListingWhere(now));
  return where;
}
