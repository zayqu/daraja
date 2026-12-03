import { Suspense } from "react";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import PrivacyControls from "@/components/PrivacyControls";
import SiteFooterLinks from "@/components/SiteFooterLinks";
import WebVitals from "@/components/WebVitals";
import TrafficTracker from "@/components/TrafficTracker";
import MobileDock from "@/components/ui/MobileDock";
import {
  candidateCareerEnabled,
  employerPortalEnabled,
  loadSiteSettings,
  monetagEnabled,
} from "@/lib/features";
import { cookies } from "next/headers";
import { auth } from "@/auth";
import { LanguageProvider } from "@/components/LanguageProvider";
import { LOCALE_COOKIE, normalizeLocale, translate } from "@/lib/i18n";
import { getAdminQueueCounts } from "@/lib/admin-queue";
import { SITE_ORIGIN } from "@/lib/site-config";

const ADSENSE_CLIENT = "ca-pub-5101856964689063";
// Monetag zones for ajira.daraja.co.tz (site 3521615). Only AdSense-compatible
// formats are used: In-Page Push and Vignette. Never add Onclick/Popunder or
// MultiTag here — AdSense does not allow pop-unders on the same site.
// AdSense was declined twice (October and November 2026), so Monetag is the
// active ad network (D-036). Switch it on or off in /admin/settings
// ("Monetag ads"); the NEXT_PUBLIC_MONETAG_ENABLED === "true" environment value
// is only the default. Keep it off during any future AdSense review.
// The monetag meta tag stays for site verification. public/sw.js is inert:
// no third-party service worker may run on this origin (3 Dec 2026). No ad or
// analytics script loads on sensitive pages (lib/sensitive-pages.js).
function monetagZones() {
  return monetagEnabled()
    ? {
        inPagePush: process.env.NEXT_PUBLIC_MONETAG_IN_PAGE_PUSH_ZONE || "11974650",
        vignette: process.env.NEXT_PUBLIC_MONETAG_VIGNETTE_ZONE || "11974652",
      }
    : {};
}

// Two families, loaded once (D-025): Inter for text, Plus Jakarta Sans for
// headings. Pages use the --font-daraja / --font-display tokens, never a font name.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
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
  const adsenseClient =
    process.env.NEXT_PUBLIC_GOOGLE_ADSENSE_CLIENT || ADSENSE_CLIENT;
  const analyticsId =
    process.env.NEXT_PUBLIC_GOOGLE_ANALYTICS_ID || "G-89Q157X930";
  await loadSiteSettings();
  const showEmployerCta = employerPortalEnabled();
  const showCandidateProfile = candidateCareerEnabled();
  const session = await auth();
  const userRole = session?.user?.role || null;
  const userName = session?.user ? session.user.name || session.user.email?.split("@")[0] || "" : null;
  // Admins see how many reviews are waiting on their phone dock tabs.
  const dockCounts = userRole === "ADMIN" ? await getAdminQueueCounts().catch(() => null) : null;
  const rootFontClass = `${inter.variable} ${jakarta.variable}`;
  const locale = normalizeLocale((await cookies()).get(LOCALE_COOKIE)?.value);

  return (
    <html lang={locale} className={rootFontClass} suppressHydrationWarning>
      <head>
        <meta name="google-adsense-account" content={ADSENSE_CLIENT} />
        <meta name="monetag" content="24ec21c9a26eaee13c92a0b60e24c6c8" />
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
        <PrivacyControls
          analyticsId={analyticsId}
          adsenseClient={adsenseClient}
          monetagZones={monetagZones()}
        />
        </LanguageProvider>
      </body>
    </html>
  );
}
