const test = require("node:test");
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const path = require("node:path");

test("global response headers enforce the browser security baseline", async () => {
  const { default: config } = await import("../next.config.mjs");
  const entries = await config.headers();
  const headers = Object.fromEntries(
    entries[0].headers.map(({ key, value }) => [key, value])
  );

  // Every page except Daraja's own isolated ad frames.
  assert.equal(entries[0].source, "/((?!ads/frame/).*)");
  assert.equal(headers["X-Content-Type-Options"], "nosniff");
  assert.equal(headers["X-Frame-Options"], "DENY");
  assert.equal(headers["Referrer-Policy"], "strict-origin-when-cross-origin");
  assert.equal(
    headers["Permissions-Policy"],
    "camera=(), microphone=(), geolocation=(), payment=()"
  );
  assert.match(headers["Strict-Transport-Security"], /max-age=31536000/);
  // The Content Security Policy is set per request by proxy.js from the ads
  // switched on (lib/ads-manager.js); with no ads it allows no ad network.
  const { contentSecurityPolicy } = (await import("../lib/ads-manager.js")).default;
  const csp = contentSecurityPolicy([]);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /object-src 'none'/);
  assert.doesNotMatch(csp, /googlesyndication|nap5k|n6wxm|3nbf4/);
  const proxy = await readFile(path.join(__dirname, "..", "proxy.js"), "utf8");
  assert.match(proxy, /response\.headers\.set\("Content-Security-Policy", contentSecurityPolicy\(plan, \{ sensitive \}\)\)/);
});

test("robots rules protect private endpoints and publish the sitemap", async () => {
  const { default: robots } = await import("../app/robots.js");
  const result = robots();

  assert.deepEqual(result.rules[0].disallow, ["/api/", "/alerts/"]);
  const { absoluteSiteUrl } = await import("../lib/site-config.js");
  assert.equal(result.sitemap, absoluteSiteUrl("/sitemap.xml"));
});

test("public sitemap includes employer entry points only when enabled", async () => {
  const { staticSitemapEntries: sitemap } = await import("../app/sitemap.js");
  const previousFlag = process.env.EMPLOYER_PORTAL_ENABLED;
  try {
    delete process.env.EMPLOYER_PORTAL_ENABLED;
    const urls = sitemap().map((entry) => entry.url);

    const { SITE_ORIGIN } = await import("../lib/site-config.js");
    const { CAREER_GUIDES } = await import("../lib/career-guides.js");
    const { SECTOR_GUIDES } = await import("../lib/sector-guides.js");
    assert.deepEqual(urls, [
      SITE_ORIGIN,
      `${SITE_ORIGIN}/jobs`,
      `${SITE_ORIGIN}/career-guides`,
      ...CAREER_GUIDES.map((guide) => `${SITE_ORIGIN}/career-guides/${guide.slug}`),
      `${SITE_ORIGIN}/sectors`,
      ...SECTOR_GUIDES.map((sector) => `${SITE_ORIGIN}/sectors/${sector.slug}`),
      `${SITE_ORIGIN}/about`,
      `${SITE_ORIGIN}/editorial-policy`,
      `${SITE_ORIGIN}/contact`,
      `${SITE_ORIGIN}/privacy`,
      `${SITE_ORIGIN}/terms`,
    ]);

    process.env.EMPLOYER_PORTAL_ENABLED = "true";
    assert.ok(
      sitemap().some(
        (entry) => entry.url === `${SITE_ORIGIN}/post-job`
      )
    );
  } finally {
    if (previousFlag === undefined) delete process.env.EMPLOYER_PORTAL_ENABLED;
    else process.env.EMPLOYER_PORTAL_ENABLED = previousFlag;
  }
});

test("disabled employer entry points are not advertised publicly", async () => {
  const nav = await readFile(
    path.join(__dirname, "..", "components", "PublicSiteNav.js"),
    "utf8"
  );
  const siteNav = await readFile(
    path.join(__dirname, "..", "components", "SiteNav.js"),
    "utf8"
  );
  const home = await readFile(
    path.join(__dirname, "..", "app", "page.js"),
    "utf8"
  );
  const jobsPage = await readFile(
    path.join(__dirname, "..", "app", "jobs", "page.js"),
    "utf8"
  );
  const jobPage = await readFile(
    path.join(__dirname, "..", "app", "jobs", "[id]", "page.js"),
    "utf8"
  );

  assert.match(nav, /showEmployerCta=\{employerPortalEnabled\(\)\}/);
  assert.match(siteNav, /showEmployerCta \? \(/);
  assert.match(home, /const employerEnabled = employerPortalEnabled\(\)/);
  assert.equal((home.match(/\{employerEnabled && \(/g) || []).length, 1);
  assert.match(jobsPage, /showEmployerCta=\{employerPortalEnabled\(\)\}/);
  assert.match(jobPage, /showEmployerCta=\{employerPortalEnabled\(\)\}/);
});

test("every public page provides a valid target for the global skip link", async () => {
  const pages = [
    "app/page.js",
    "app/jobs/JobsPageClient.js",
    "app/jobs/[id]/JobDetailPageClient.js",
    "app/alerts/unsubscribe/page.js",
    "app/alerts/unsubscribed/page.js",
    "components/ContentPage.js",
  ];

  for (const page of pages) {
    const source = await readFile(path.join(__dirname, "..", page), "utf8");
    assert.match(source, /<main[\s\S]*?id="main-content"/, page);
  }

  // Signed-in dashboards (/account, /employer, /post-job, /admin) get the
  // target from the shared dashboard frame.
  const shell = await readFile(
    path.join(__dirname, "..", "components", "dashboard", "DashboardShell.js"),
    "utf8"
  );
  assert.match(shell, /<main id="main-content"/);

  const privacyPage = await readFile(
    path.join(__dirname, "..", "app", "privacy", "page.js"),
    "utf8"
  );
  assert.match(privacyPage, /ContentPage/);
});

test("company information pages use the accessible shared content layout", async () => {
  for (const page of [
    "app/about/page.js",
    "app/contact/page.js",
    "app/editorial-policy/page.js",
    "app/terms/page.js",
    "app/career-guides/page.js",
    "app/career-guides/[slug]/page.js",
    "app/sectors/page.js",
    "app/sectors/[slug]/page.js",
  ]) {
    const source = await readFile(path.join(__dirname, "..", page), "utf8");
    assert.match(source, /import ContentPage/);
    assert.match(source, /<ContentPage/);
  }
});

test("AdSense publisher authorization is available at the standard path", async () => {
  // Served by app/ads.txt/route.js from the Ads page; this is the default.
  const { normalizeConfig } = (await import("../lib/ads-manager.js")).default;
  assert.deepEqual(normalizeConfig(undefined).adsTxt, ["google.com, pub-5101856964689063, DIRECT, f08c47fec0942fa0"]);
  const route = await readFile(path.join(__dirname, "..", "app", "ads.txt", "route.js"), "utf8");
  assert.match(route, /adsTxt\.join\("\\n"\)/);
});

test("advertising remains consent-gated and isolated from application actions", async () => {
  const slot = await readFile(path.join(__dirname, "..", "components", "AdPlacement.js"), "utf8");
  const jobs = await readFile(path.join(__dirname, "..", "app", "jobs", "JobsPageClient.js"), "utf8");
  const detail = await readFile(path.join(__dirname, "..", "app", "jobs", "[id]", "JobDetailPageClient.js"), "utf8");

  assert.match(slot, /!unit\.consent \|\| state\.consent === "accepted"/);
  assert.match(slot, /isSensitivePage\(window\.location\.pathname, window\.location\.search\)/);
  assert.match(slot, /className="ad-placement"/);
  assert.match(jobs, /<AdPlacement name="jobs-list-bottom" \/>/);
  // The job-page ad sits after the article (description and apply box), never inside it.
  assert.match(detail, /<\/article>\s*<AdPlacement name="job-page-bottom" \/>/);
  assert.doesNotMatch(slot, /Apply/);
});

test("Google services use consent mode and privacy-gated Web Vitals", async () => {
  const controls = await readFile(
    path.join(__dirname, "..", "components", "PrivacyControls.js"),
    "utf8"
  );
  const vitals = await readFile(
    path.join(__dirname, "..", "components", "WebVitals.js"),
    "utf8"
  );

  for (const permission of [
    "ad_storage",
    "analytics_storage",
    "ad_user_data",
    "ad_personalization",
  ]) {
    assert.match(controls, new RegExp(permission));
  }
  assert.match(controls, /'denied'/);
  assert.match(vitals, /useReportWebVitals/);
  assert.match(vitals, /CONSENT_STORAGE_KEY/);
});

test("company and legal information is linked from every page", async () => {
  const layout = await readFile(
    path.join(__dirname, "..", "app", "layout.js"),
    "utf8"
  );
  const footer = await readFile(
    path.join(__dirname, "..", "components", "SiteFooterLinks.js"),
    "utf8"
  );

  assert.match(layout, /<SiteFooterLinks \/>/);
  for (const pathName of [
    "/about",
    "/editorial-policy",
    "/contact",
    "/privacy",
    "/terms",
  ]) {
    assert.match(footer, new RegExp(`"${pathName}"`));
  }
});

test("public pages do not depend on runtime Google Fonts imports", async () => {
  const pages = [
    "app/page.js",
    "app/jobs/page.js",
    "app/jobs/[id]/page.js",
    "app/post-job/page.js",
  ];

  for (const page of pages) {
    const source = await readFile(path.join(__dirname, "..", page), "utf8");
    assert.doesNotMatch(source, /fonts\.googleapis\.com/, page);
  }
});




test("homepage hero uses the Figma mint discover canvas rather than a photo background", async () => {
  const home = await readFile(
    path.join(__dirname, "..", "app", "page.js"),
    "utf8"
  );
  const tokens = await readFile(path.join(__dirname, "..", "styles", "tokens.css"), "utf8");

  assert.match(tokens, /--color-primary-soft:/);
  assert.match(home, /background:\s*var\(--color-primary-soft\)/);
  assert.doesNotMatch(home, /#[0-9a-f]{6}/i, "homepage colours come from light/dark tokens");
  assert.match(home, /Welcome! Find your next job\./);
  assert.doesNotMatch(home, /daraja-career-hero\.webp/);
  assert.doesNotMatch(home, /className="hero-visual"/);
});


test("homepage discover layout is server-rendered and respects reduced motion", async () => {
  const home = await readFile(path.join(__dirname, "..", "app", "page.js"), "utf8");

  assert.doesNotMatch(home, /^"use client"/m);
  assert.doesNotMatch(home, /HomeHeroBridge/);
  assert.match(home, /prefers-reduced-motion: reduce/);
  assert.match(home, /className="discover"/);
  assert.match(home, /aria-label=\{t\("Daraja for job seekers"\)\}/);
  assert.match(home, /t\("Make it yours"\)/);
  assert.match(home, /\{WHATSAPP_CHANNEL_URL && \(/);
});

test("homepage lists the newest and closing-soon public jobs with the shared job card", async () => {
  const home = await readFile(path.join(__dirname, "..", "app", "page.js"), "utf8");
  const stats = await readFile(path.join(__dirname, "..", "lib", "home-stats.js"), "utf8");

  assert.match(stats, /export async function getLatestJobs\(\)/);
  assert.match(stats, /export async function getClosingSoonJobs\(\)/);
  assert.match(stats, /take: 6/);
  assert.match(stats, /orderBy: \[\{ deadline: "asc" \}/);
  assert.match(stats, /buildPublicJobWhere\("active", new Date\(\)\)/);
  assert.match(home, /<JobCard key=\{job\.id\} job=\{job\} listName="Homepage latest jobs" variant="tile" \/>/);
  assert.match(home, /<JobCard key=\{job\.id\} job=\{job\} listName="Homepage closing soon" \/>/);
  assert.match(home, /!newestIds\.has\(job\.id\)/);
});


test("original Daraja browser favicon is provided through Next.js file metadata", async () => {
  const icon = await readFile(path.join(__dirname, "..", "app", "icon.png"));
  const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  assert.ok(icon.subarray(0, 8).equals(pngSignature));
});


test("mobile homepage hero keeps search readable without browser focus zoom", async () => {
  const home = await readFile(path.join(__dirname, "..", "app", "page.js"), "utf8");

  assert.match(home, /@media \(max-width: 640px\)[\s\S]*\.hero-search[\s\S]*grid-template-columns:\s*1fr/);
  assert.match(home, /@media \(max-width: 640px\)[\s\S]*\.hero-field,[\s\S]*\.hero-submit[\s\S]*font-size:\s*1rem/);
  assert.match(home, /name="location"/);
});


test("privacy consent waits for stored choice before showing and stays compact", async () => {
  const controls = await readFile(
    path.join(__dirname, "..", "components", "PrivacyControls.js"),
    "utf8"
  );
  const styles = await readFile(
    path.join(__dirname, "..", "components", "PrivacyControls.css"),
    "utf8"
  );

  assert.match(controls, /hasLoadedConsent/);
  assert.match(controls, /localStorage\.setItem\(CONSENT_STORAGE_KEY/);
  assert.match(controls, /Max-Age=31536000/);
  assert.match(controls, /hasLoadedConsent && \(consent === null \|\| isOpen\)/);
  assert.match(styles, /max-width:\s*44rem/);
  assert.match(styles, /bottom:\s*calc\(74px \+ env\(safe-area-inset-bottom\)\)/);
});


test("shared navigation and layout use the centralized light UI system", async () => {
  const nav = await readFile(
    path.join(__dirname, "..", "components", "SiteNav.module.css"),
    "utf8"
  );
  const tokens = await readFile(
    path.join(__dirname, "..", "styles", "tokens.css"),
    "utf8"
  );
  const pageHero = await readFile(
    path.join(__dirname, "..", "components", "ui", "PageHero.module.css"),
    "utf8"
  );
  const home = await readFile(
    path.join(__dirname, "..", "app", "page.js"),
    "utf8"
  );

  assert.match(nav, /\.nav\s*\{[\s\S]*position:\s*sticky/);
  assert.match(nav, /background:\s*color-mix\(in srgb, var\(--color-surface\) 96%, transparent\)/);
  // Figma Site header: the shared bridge logo, active link in teal.
  assert.match(await readFile(path.join(__dirname, "..", "components", "SiteNav.js"), "utf8"), /<DarajaLogo \/>/);
  assert.match(nav, /\.linkActive,[\s\S]*color: var\(--color-link\)/);
  assert.match(tokens, /--content-max:\s*1120px/);
  assert.match(tokens, /--section-padding-block:/);
  assert.match(pageHero, /background:\s*var\(--color-surface-warm\)/);
  assert.match(home, /\.hero h1[\s\S]*font-weight:\s*700/);
  assert.doesNotMatch(home, /max-width:\s*1080px/);
});


test("Daraja PWA manifest owns installed-app branding", async () => {
  const manifestSource = await readFile(
    path.join(__dirname, "..", "app", "manifest.js"),
    "utf8"
  );
  const layout = await readFile(
    path.join(__dirname, "..", "app", "layout.js"),
    "utf8"
  );
  const appIcon = await readFile(
    path.join(__dirname, "..", "public", "daraja-app-icon.svg"),
    "utf8"
  );

  assert.match(manifestSource, /name: "Daraja Jobs"/);
  assert.match(manifestSource, /short_name: "Daraja"/);
  assert.match(manifestSource, /display: "standalone"/);
  assert.match(manifestSource, /src: "\/daraja-app-icon\.svg"/);
  assert.match(manifestSource, /purpose: "any maskable"/);
  assert.match(layout, /manifest: "\/manifest\.webmanifest"/);
  assert.match(layout, /themeColor: \[[\s\S]*color: "#1b2a3f"[\s\S]*color: "#000000"/);
  assert.match(appIcon, /data:image\/png;base64/);
  assert.doesNotMatch(manifestSource, /vercel/i);
});

test("page titles leave the Daraja suffix to the root title template", async () => {
  const fs = require("node:fs");
  const appDir = path.join(__dirname, "..", "app");
  const layout = await readFile(path.join(appDir, "layout.js"), "utf8");
  assert.match(layout, /template: "%s \| Daraja"/);

  // A page title that already ends in "| Daraja" is shown as
  // "... | Daraja | Daraja". Only absolute titles and Open Graph titles,
  // which the template does not touch, may carry the brand themselves.
  const offenders = [];
  for (const file of fs.readdirSync(appDir, { recursive: true })) {
    if (!/(^|[\\/])(page|layout)\.js$/.test(file)) continue;
    const lines = fs.readFileSync(path.join(appDir, file), "utf8").split("\n");
    lines.forEach((line, index) => {
      if (!/\btitle:\s*["'`][^"'`]*\|\s*daraja["'`]/i.test(line)) return;
      if (/absolute/.test(line) || /openGraph|absolute/.test(lines[index - 1] || "")) return;
      offenders.push(`app/${file}:${index + 1}`);
    });
  }
  assert.deepEqual(offenders, []);
});
