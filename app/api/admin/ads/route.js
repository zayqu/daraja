import { NextResponse } from "next/server";
import { getActor, isAdmin } from "@/lib/employer-access";
import { invalidateSiteSettings } from "@/lib/features";
import adsManager from "@/lib/ads-manager";
import prisma from "@/lib/prisma";
import { readProtectedJson } from "@/lib/request-security";

const { normalizeConfig, parseAdCode, validateAdsTxt, validateUnit, validateVerification } = adsManager;
const KEY = "ads.manager";

// The Ads page (/admin/ads). Actions:
//   { action: "check", code, format? }  read an ad network's code (saves nothing)
//   { action: "save", unit }            add or edit one ad
//   { action: "toggle", id, enabled }   switch one ad on or off
//   { action: "delete", id }            remove one ad
//   { action: "master", enabled }       the global switch for all ads
//   { action: "verification", verification }  site verification codes
//   { action: "adsTxt", adsTxt }        lines served at /ads.txt
// Pasted code is never stored: only the values read from it.
export async function POST(request) {
  const actor = await getActor();
  if (!isAdmin(actor)) return NextResponse.json({ error: "Admin access required" }, { status: actor ? 403 : 401 });
  const { body, error } = await readProtectedJson(request, {
    scope: "admin-ads",
    limit: 60,
    maxBytes: 16_384,
    requireOrigin: true,
    rateIdentity: actor.id,
  });
  if (error) return error;

  if (body.action === "check") {
    const result = parseAdCode(body.code, { format: typeof body.format === "string" ? body.format : "" });
    return NextResponse.json(result, { status: result.error ? 422 : 200 });
  }

  const current = await prisma.siteSetting.findUnique({ where: { key: KEY } }).catch(() => null);
  const config = normalizeConfig(current?.value);
  let action = "ADS_EDITED";
  let detail = {};

  if (body.action === "save") {
    const existing = config.units.find((unit) => unit.id === body.unit?.id);
    const { unit, error: invalid } = validateUnit(
      { ...body.unit, enabled: existing ? existing.enabled : false },
      { id: existing?.id },
    );
    if (invalid) return NextResponse.json({ error: invalid }, { status: 400 });
    config.units = existing ? config.units.map((entry) => (entry.id === unit.id ? unit : entry)) : [...config.units, unit].slice(-50);
    action = existing ? "AD_EDITED" : "AD_ADDED";
    detail = { id: unit.id, format: unit.format, placement: unit.placement };
  } else if (body.action === "toggle" || body.action === "delete") {
    const unit = config.units.find((entry) => entry.id === body.id);
    if (!unit) return NextResponse.json({ error: "Unknown ad" }, { status: 404 });
    if (body.action === "toggle") {
      if (typeof body.enabled !== "boolean") return NextResponse.json({ error: "Choose on or off" }, { status: 400 });
      unit.enabled = body.enabled;
      action = body.enabled ? "AD_ENABLED" : "AD_DISABLED";
    } else {
      config.units = config.units.filter((entry) => entry.id !== body.id);
      action = "AD_DELETED";
    }
    detail = { id: unit.id, format: unit.format };
  } else if (body.action === "master") {
    if (typeof body.enabled !== "boolean") return NextResponse.json({ error: "Choose on or off" }, { status: 400 });
    config.enabled = body.enabled;
    action = body.enabled ? "ADS_ENABLED" : "ADS_DISABLED";
  } else if (body.action === "verification") {
    const { verification, error: invalid } = validateVerification(body.verification);
    if (invalid) return NextResponse.json({ error: invalid }, { status: 400 });
    config.verification = verification;
  } else if (body.action === "adsTxt") {
    const { adsTxt, error: invalid } = validateAdsTxt(body.adsTxt);
    if (invalid) return NextResponse.json({ error: invalid }, { status: 400 });
    config.adsTxt = adsTxt;
    detail = { lines: adsTxt.length };
  } else {
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  }

  await prisma.$transaction([
    prisma.siteSetting.upsert({
      where: { key: KEY },
      create: { key: KEY, value: config, updatedById: actor.id },
      update: { value: config, updatedById: actor.id },
    }),
    prisma.auditEvent.create({
      data: { actorUserId: actor.id, action, entityType: "SiteSetting", entityId: KEY, metadata: detail },
    }),
  ]);
  invalidateSiteSettings();
  return NextResponse.json({ ok: true, config });
}
