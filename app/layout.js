import { Suspense } from "react";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import PrivacyControls from "@/components/PrivacyControls";
import SiteFooterLinks from "@/components/SiteFooterLinks";
import WebVitals from "@/components/WebVitals";
import TrafficTracker from "@/components/TrafficTracker";
import MobileDock from "@/components/ui/MobileDock";
import {
  adsManagerConfig,
  candidateCareerEnabled,
  employerPortalEnabled,
  loadSiteSettings,
} from "@/lib/features";
import adsManager from "@/lib/ads-manager";
import { AdsProvider } from "@/components/AdPlacement";
import { cookies, headers } from "next/headers";
import { isSensitivePage } from "@/lib/sensitive-pages";
import { adInScope } from "@/lib/ad-scope";
import { auth } from "@/auth";
import { LanguageProvider } from "@/components/LanguageProvider";
import { LOCALE_COOKIE, normalizeLocale, translate } from "@/lib/i18n";
import { getAdminQueueCounts } from "@/lib/admin-queue";
import { SITE_ORIGIN } from "@/lib/site-config";

const { normalizeConfig, publicAdsPlan } = adsManager;

// Ads come only from the Ads page (/admin/ads, Advertising Manager): no ad
// network, zone or script address is written here. No ad or analytics script
// loads on sensitive pages (lib/sensitive-pages.js). public/sw.js is inert: no
// third-party service worker may run on this origin (3 Dec 2026).

// Two families, loaded once (D-025): Inter for text, Plus Jakarta Sans for
// headings. Pages use the --font-daraja / --font-display tokens, never a font name.
const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  display: "swap",
});

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#1b2a3f" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export const metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  title: {
    default: "Daraja | Kazi na Fursa Tanzania",
    template: "%s | Daraja",
  },
  description:
    "Find current government, NGO, finance, health, education, IT and engineering jobs across Tanzania.",
  applicationName: "Daraja Jobs",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/icon.png", type: "image/png" }],
  },
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_TZ",
    siteName: "Daraja Jobs",
    title: "Daraja | Kazi na Fursa Tanzania",
    description:
      "Find current jobs and career opportunities across Tanzania.",
    url: "/",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default async function RootLayout({ children }) {
  const analyticsId =
    process.env.NEXT_PUBLIC_GOOGLE_ANALYTICS_ID || "G-89Q157X930";
  await loadSiteSettings();
  const adsConfig = normalizeConfig(adsManagerConfig());
  const adsPlan = publicAdsPlan(adsConfig);
  const showEmployerCta = employerPortalEnabled();
  const showCandidateProfile = candidateCareerEnabled();
  const session = await auth();
  const userRole = session?.user?.role || null;
  const userName = session?.user ? session.user.name || session.user.email?.split("@")[0] || "" : null;
  // Admins see how many reviews are waiting on their phone dock tabs.
  const dockCounts = userRole === "ADMIN" ? await getAdminQueueCounts().catch(() => null) : null;
  const rootFontStyle = {
    "--font-inter": inter.style.fontFamily,
    "--font-jakarta": jakarta.style.fontFamily,
  };
  const locale = normalizeLocale((await cookies()).get(LOCALE_COOKIE)?.value);
  // Self-placing ads (In-Page Push, Vignette, Social Bar) go into the HTML
  // itself, as the networks instruct and as their installation check expects.
  // The path comes from proxy.js; without it, or on sensitive pages, none.
  const requestPath = (await headers()).get("x-daraja-path") || "";
  const [pagePath, pageQuery = ""] = requestPath.split("?");
  const headAds = pagePath && !isSensitivePage(pagePath, pageQuery ? `?${pageQuery}` : "")
    ? adsPlan.filter((unit) => unit.mode === "page" && !unit.consent && adInScope(unit, pagePath))
    : [];

  return (
    <html lang={locale} style={rootFontStyle} suppressHydrationWarning>
      <head>
        {adsConfig.verification.monetag ? <meta name="monetag" content={adsConfig.verification.monetag} /> : null}
        {headAds.map((unit) => (
          <script key={unit.id} async src={unit.params.src} data-zone={unit.params.zone || undefined} data-cfasync="false" data-daraja-ad={unit.id} />
        ))}
        {/* Applies a saved Light/Dark choice before paint (D-039). */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              'try{var t=localStorage.getItem("daraja-theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}',
          }}
        />
      </head>
      <body>
        <LanguageProvider locale={locale}>
        <AdsProvider plan={adsPlan}>
        <a className="skip-link" href="#main-content">
          {translate(locale, "Skip to main content")}
        </a>
        {children}
        <SiteFooterLinks />
        <Suspense fallback={null}>
          <MobileDock
            showEmployerCta={showEmployerCta}
            showCandidateProfile={showCandidateProfile}
            userRole={userRole}
            userName={userName}
            counts={dockCounts}
          />
        </Suspense>
        <Suspense fallback={null}>
          <TrafficTracker />
        </Suspense>
        <WebVitals analyticsId={analyticsId} />
        <PrivacyControls analyticsId={analyticsId} adsPlan={adsPlan} />
        </AdsProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
