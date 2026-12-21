import { NextResponse } from "next/server";
import adsManager from "./lib/ads-manager.js";
import { isSensitivePage } from "./lib/sensitive-pages.js";

const { contentSecurityPolicy, publicAdsPlan } = adsManager;

// Content Security Policy built per request from the ads switched on in
// /admin/ads (Advertising Manager): while ads are off, no ad network is
// allowed at all; on sensitive pages (sign-in, account, CV, admin, employer,
// posting, apply) never. The ads setting is read at most once a minute; if it
// cannot be read, the policy allows no ad network (the site keeps working).
const TTL_MS = 60_000;
const cache = { plan: [], at: 0, loading: null };

async function currentPlan() {
  if (Date.now() - cache.at < TTL_MS) return cache.plan;
  cache.loading ||= (async () => {
    try {
      const { default: prisma } = await import("./lib/prisma.js");
      const row = await prisma.siteSetting.findUnique({ where: { key: "ads.manager" }, select: { value: true } });
      cache.plan = publicAdsPlan(row?.value);
    } catch (error) {
      console.error("Ads setting unavailable; no ad network allowed:", error.message);
      cache.plan = [];
    } finally {
      cache.at = Date.now();
      cache.loading = null;
    }
  })();
  await cache.loading;
  return cache.plan;
}

export async function proxy(request) {
  const { pathname, search } = request.nextUrl;
  const sensitive = isSensitivePage(pathname, search);
  const plan = sensitive ? [] : await currentPlan();
  // Tells the root layout which page this is, so it can write the
  // self-placing ad tags into the HTML (ad networks check the page source).
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-daraja-path", `${pathname}${search}`);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", contentSecurityPolicy(plan, { sensitive }));
  return response;
}

// Pages only: not static files, images, the isolated ad frames (they set their
// own policy) or plain files such as ads.txt and the sitemap.
export const config = {
  matcher: ["/((?!_next/static|_next/image|ads/frame/|.*\\.(?:png|jpe?g|gif|svg|webp|avif|ico|txt|xml|webmanifest|js|css|map)$).*)"],
};
