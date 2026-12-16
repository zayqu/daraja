import { NextResponse } from "next/server";
import { getActor, isAdmin } from "@/lib/employer-access";
import { readProtectedJson } from "@/lib/request-security";
import platforms from "@/scraper/sources/platforms";

const { detectPlatform } = platforms;

// Which careers platform a pasted link belongs to, so the source form can
// propose that platform's reader. Reads nothing from the link itself.
export async function POST(request) {
  const actor = await getActor();
  if (!isAdmin(actor)) return NextResponse.json({ error: "Admin access required" }, { status: actor ? 403 : 401 });
  const { body, error } = await readProtectedJson(request, {
    scope: "admin-source-detect",
    limit: 60,
    maxBytes: 4_096,
    requireOrigin: true,
    rateIdentity: actor.id,
  });
  if (error) return error;
  const found = detectPlatform(String(body.url || "").slice(0, 2_000));
  return NextResponse.json({ platform: found ? { adapter: found.adapter, label: found.label } : null });
}
