import { adsManagerConfig, loadSiteSettings } from "@/lib/features";
import adsManager from "@/lib/ads-manager";

const { normalizeConfig } = adsManager;

export const dynamic = "force-dynamic";

// /ads.txt lists the ad networks allowed to sell this site's ad space. Its
// lines are edited on the Ads page (/admin/ads).
export async function GET() {
  await loadSiteSettings();
  const { adsTxt } = normalizeConfig(adsManagerConfig());
  return new Response(`${adsTxt.join("\n")}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=300" },
  });
}
