import { adsManagerConfig, loadSiteSettings } from "@/lib/features";
import adsManager from "@/lib/ads-manager";

const { frameDocument, publicAdsPlan } = adsManager;

export const dynamic = "force-dynamic";

// The isolated page for one in-content network ad (Advertising Manager). It is
// shown only inside Daraja's own sandboxed iframe, runs only that ad's script
// host (its own Content Security Policy) and holds no page data or cookies.
export async function GET(request, { params }) {
  const { id } = await params;
  await loadSiteSettings();
  const unit = publicAdsPlan(adsManagerConfig()).find((entry) => entry.id === id && entry.mode === "frame");
  if (!unit) return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  const { html, csp } = frameDocument(unit);
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": `${csp}; frame-ancestors 'self'`,
      "X-Frame-Options": "SAMEORIGIN",
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
