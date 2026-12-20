import listingExpiry from "./listing-expiry.js";

const { endOfTanzaniaDay, closesAt } = listingExpiry;
const formatDate = new Intl.DateTimeFormat("sw-TZ", {
  timeZone: "Africa/Dar_es_Salaam", day: "numeric", month: "long", year: "numeric",
});

export function recentVacancyStart(now) {
  return new Date(endOfTanzaniaDay(now, -2).getTime() + 1);
}

function oneLine(value) {
  return String(value ?? "").replace(/\s+/gu, " ").trim();
}

export function vacancyShareDraft(jobs, seen = [], now = new Date(), origin) {
  const from = recentVacancyStart(now);
  const used = new Set(seen);
  const selected = [];
  for (const job of jobs) {
    const title = oneLine(job.title);
    const company = oneLine(job.company);
    const key = JSON.stringify([title, company].map((word) => word.normalize("NFKC").toLowerCase()));
    const id = `id:${job.id}`;
    const created = new Date(job.createdAt);
    const close = closesAt(job);
    if (!title || !company || !job.id || !job.active || job.moderationStatus !== "PUBLISHED" ||
        !Number.isFinite(created.getTime()) || created < from || created > now ||
        !close || close < now || used.has(key) || used.has(id)) continue;
    selected.push({ job, title, company, key, id });
    used.add(key);
    used.add(id);
    if (selected.length === 6) break;
  }
  if (!selected.length) return { text: "", seen: [] };

  const { job, title, company } = selected[0];
  const url = (path) => new URL(path, origin).href;
  const footer = "Usilipe pesa ili kuomba kazi.\n\n#AjiraTanzania #KaziNaFursa #Daraja";
  const text = selected.length === 1
    ? [
      "💼 NAFASI YA KAZI", title, `🏢 ${company}`,
      job.deadline ? `⏳ Mwisho wa kutuma maombi: ${formatDate.format(new Date(job.deadline))}` : "⏳ Tarehe ya mwisho haijatajwa",
      `👉 Soma zaidi na utume maombi: ${url(`/jobs/${encodeURIComponent(job.slug || job.id)}`)}`, "", footer,
    ].join("\n")
    : [
      "NAFASI MPYA ZA KAZI", "",
      ...selected.slice(0, 5).map((entry) => `• ${entry.title} at ${entry.company}`),
      ...(selected.length > 5 ? ["", "Na nafasi nyingine nyingi."] : []), "",
      `👉 Tazama nafasi nyingine na utume maombi: ${url("/jobs")}`, "", footer,
    ].join("\n");

  return { text, seen: selected.slice(0, 5).flatMap((entry) => [entry.key, entry.id]) };
}
