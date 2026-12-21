const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const ads = require("../lib/ads-manager");

const read = (...parts) => readFileSync(path.join(__dirname, "..", ...parts), "utf8");
const KEY = "0123456789abcdef0123456789abcdef";

// Codes shaped like the ones each network's dashboard gives a publisher
// (AdSense: official help pages; Monetag: the tags this site used until
// December 2026; Adsterra: banner, native banner and social bar templates).
const CODES = {
  adsenseAuto: '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-5101856964689063" crossorigin="anonymous"></script>',
  adsenseUnit: '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-5101856964689063" crossorigin="anonymous"></script>\n<ins class="adsbygoogle" style="display:block" data-ad-client="ca-pub-5101856964689063" data-ad-slot="1234567890" data-ad-format="auto" data-full-width-responsive="true"></ins>\n<script>(adsbygoogle = window.adsbygoogle || []).push({});</script>',
  adsenseFixed: '<ins class="adsbygoogle" style="display:inline-block;width:728px;height:90px" data-ad-client="ca-pub-5101856964689063" data-ad-slot="1234567890"></ins>',
  monetagPush: '<script src="https://nap5k.com/tag.min.js" data-zone="11974650" async data-cfasync="false"></script>',
  monetagVignette: '<script src="https://n6wxm.com/vignette.min.js" data-zone="11974652"></script>',
  adsterraBanner: `<script type="text/javascript">\n\tatOptions = {\n\t\t'key' : '${KEY}',\n\t\t'format' : 'iframe',\n\t\t'height' : 250,\n\t\t'width' : 300,\n\t\t'params' : {}\n\t};\n</script>\n<script type="text/javascript" src="//www.highperformanceformat.com/${KEY}/invoke.js"></script>`,
  adsterraNative: `<script async="async" data-cfasync="false" src="//pl12345678.effectiveratecpm.com/${KEY}/invoke.js"></script>\n<div id="container-${KEY}"></div>`,
  adsterraSocial: `<script type='text/javascript' src='//pl12345678.effectiveratecpm.com/ab/cd/ef/${KEY}.js'></script>`,
};

test("each supported network's code is read into known values only", () => {
  // Daraja does not run Google AdSense (owner decision, D-048).
  for (const code of [CODES.adsenseAuto, CODES.adsenseUnit, CODES.adsenseFixed]) {
    assert.match(ads.parseAdCode(code).error, /does not run Google AdSense/);
  }
  assert.ok(!Object.keys(ads.FORMATS).some((key) => key.startsWith("adsense")));
  assert.deepEqual(ads.parseAdCode(CODES.monetagPush), { format: "monetag-in-page-push", params: { zone: "11974650", host: "nap5k.com", src: "https://nap5k.com/tag.min.js" } });
  assert.equal(ads.parseAdCode(CODES.monetagVignette).format, "monetag-vignette");
  // Monetag's JavaScript-style tag (as the Monetag dashboard shows it, Dec 2026).
  const jsVignette = "<script>(function(s){s.dataset.zone='11974652',s.src='https://n6wxm.com/vignette.min.js'})([document.documentElement, document.body].filter(Boolean).pop().appendChild(document.createElement('script')))</script>";
  assert.deepEqual(ads.parseAdCode(jsVignette), { format: "monetag-vignette", params: { zone: "11974652", host: "n6wxm.com", src: "https://n6wxm.com/vignette.min.js" } });
  assert.equal(ads.parseAdCode(jsVignette.replace("vignette.min.js", "tag.min.js")).format, "monetag-in-page-push");
  assert.deepEqual(ads.parseAdCode(CODES.adsterraBanner).params, { key: KEY, width: 300, height: 250, host: "www.highperformanceformat.com", src: `https://www.highperformanceformat.com/${KEY}/invoke.js` });
  assert.equal(ads.parseAdCode(CODES.adsterraNative).format, "adsterra-native");
  // A Social Bar code looks like a Popunder: the administrator must say which.
  assert.ok(ads.parseAdCode(CODES.adsterraSocial).error);
  assert.equal(ads.parseAdCode(CODES.adsterraSocial, { format: "adsterra-social-bar" }).format, "adsterra-social-bar");
});

test("pop-unders, on-click, push workers, redirects and unknown code are refused", () => {
  for (const code of [
    `<script>(function(d,z,s){s.src='https://'+d+'/401/'+z;try{(document.body||document.documentElement).appendChild(s)}catch(e){}})('x.com',123,document.createElement('script'))</script>`,
    '<script src="https://x.com/pfe/current/tag.min.js?z=123"></script><script>navigator.serviceWorker.register("/sw.js")</script>',
    '<script src="https://x.com/popunder.js" data-zone="12345"></script>',
    '<script>window.location.href="https://x.com"</script>',
    '<script>alert(document.cookie)</script>',
    '<script src="http://nap5k.com/tag.min.js" data-zone="11974650"></script>',
    '<script src="https://10.0.0.1/tag.min.js" data-zone="11974650"></script>',
    '<script src="https://ajira.daraja.co.tz/tag.min.js" data-zone="11974650"></script>',
    "",
  ]) {
    assert.ok(ads.parseAdCode(code).error, code.slice(0, 60));
  }
  assert.ok(ads.parseAdCode(CODES.adsterraSocial, { format: "adsterra-popunder" }).error);
});

test("an ad can only be placed where its format works, with validated values", () => {
  const push = ads.parseAdCode(CODES.monetagPush);
  assert.match(ads.validateUnit({ format: push.format, placement: "jobs-list-bottom", params: push.params }).error, /can only go on/);
  const banner = ads.parseAdCode(CODES.adsterraBanner);
  assert.match(ads.validateUnit({ format: banner.format, placement: "site", params: banner.params }).error, /can only go on/);
  const saved = ads.validateUnit({ format: push.format, placement: "site", pages: "jobs", params: push.params, extraHosts: "cdn.example.net, 10.0.0.1, localhost, ajira.daraja.co.tz, https://img.example.org/x" }).unit;
  assert.equal(saved.enabled, false, "new ads start off");
  assert.deepEqual(saved.params.extraHosts, ["cdn.example.net", "img.example.org"]);
  assert.equal(saved.pages, "jobs");
  // Tampered values are rejected even if they skip the code check.
  assert.ok(ads.validateUnit({ format: push.format, placement: "site", params: { ...push.params, src: "https://evil.example.com/x.js" } }).error);
  assert.ok(ads.validateUnit({ format: "adsense-display", placement: "jobs-list-bottom", params: { client: "ca-pub-1", slot: "1234567" } }).error);
  // Sponsored links: https, marked Sponsored, never worded as jobs.
  const link = ads.validateUnit({ format: "sponsored-link", placement: "jobs-list-bottom", params: { link: "https://uplcm.com/4/12539851", label: "See today's offers" } });
  assert.deepEqual(link.unit.params, { link: "https://uplcm.com/4/12539851", label: "See today's offers" });
  assert.equal(ads.publicAdsPlan({ enabled: true, units: [{ ...link.unit, enabled: true }] })[0].mode, "html");
  assert.match(ads.validateUnit({ format: "sponsored-link", placement: "jobs-list-bottom", params: { link: "https://uplcm.com/4/1", label: "Free jobs" } }).error, /cannot be worded as jobs/);
  assert.ok(ads.validateUnit({ format: "sponsored-link", placement: "jobs-list-bottom", params: { link: "javascript:alert(1)", label: "Offers" } }).error);
  assert.ok(ads.validateUnit({ format: "sponsored-link", placement: "site", params: { link: "https://uplcm.com/4/1", label: "Offers" } }).error, "never floating");
  const slot = read("components", "AdPlacement.js");
  assert.match(slot, /unit\.format === "sponsored-link" \? "Sponsored"/);
  assert.match(slot, /className="ad-link" href=\{unit\.params\.link\} target="_blank" rel="sponsored noopener noreferrer"/);
  // Image ads: https image and link, and a description.
  assert.ok(ads.validateUnit({ format: "direct-image", placement: "home-after-jobs", params: { image: "http://x.co.tz/a.png", link: "https://x.co.tz", alt: "Offer" } }).error);
  assert.ok(ads.validateUnit({ format: "direct-image", placement: "home-after-jobs", params: { image: "https://x.co.tz/a.png", link: "javascript:alert(1)", alt: "Offer" } }).error);
  const image = ads.validateUnit({ format: "direct-image", placement: "home-after-jobs", params: { image: "https://x.co.tz/a.png", link: "https://ajira.daraja.co.tz/advertise", alt: "Advertise <b>here</b>" } }).unit;
  assert.equal(image.params.alt, "Advertise bhere/b");
});

test("full workflow: nothing loads until the ad and the global switch are on; the policy follows", () => {
  let config = ads.defaultAdsConfig();
  assert.deepEqual(ads.publicAdsPlan(config), []);
  assert.doesNotMatch(ads.contentSecurityPolicy(ads.publicAdsPlan(config)), /nap5k|googlesyndication|highperformanceformat/);
  const add = (code, placement, format) => {
    const parsed = ads.parseAdCode(code, { format });
    const { unit } = ads.validateUnit({ format: parsed.format, placement, params: parsed.params });
    config = { ...config, units: [...config.units, unit] };
    return unit;
  };
  const push = add(CODES.monetagPush, "site");
  const banner = add(CODES.adsterraBanner, "jobs-list-bottom");
  const image = ads.validateUnit({ format: "direct-image", placement: "job-page-bottom", params: { image: "https://x.co.tz/a.png", link: "https://x.co.tz", alt: "Offer" } }).unit;
  config = { ...config, units: [...config.units, image] };
  assert.deepEqual(ads.publicAdsPlan(config), [], "saved ads are off");
  config.units = config.units.map((unit) => ({ ...unit, enabled: true }));
  assert.deepEqual(ads.publicAdsPlan(config), [], "the global switch is still off");
  config.enabled = true;
  const plan = ads.publicAdsPlan(config);
  assert.deepEqual(plan.map((unit) => unit.id), [push.id, banner.id, image.id]);
  assert.deepEqual(plan.map((unit) => [unit.mode, unit.consent]), [["page", false], ["frame", false], ["html", false]]);
  const csp = ads.contentSecurityPolicy(plan);
  assert.match(csp, /script-src [^;]*https:\/\/nap5k\.com/);
  // Monetag calls rotating addresses for the ad and its view count.
  for (const directive of ["script-src", "connect-src", "frame-src"]) assert.match(csp, new RegExp(`${directive} [^;]* https:(?: |;|$)`), directive);
  assert.doesNotMatch(csp, /googlesyndication/);
  // The framed Adsterra banner runs on Daraja's own frame page, not this page.
  assert.doesNotMatch(csp, /highperformanceformat/);
  assert.match(csp, /frame-src 'self'/);
  // Sensitive pages allow no ad network at all.
  assert.doesNotMatch(ads.contentSecurityPolicy(plan, { sensitive: true }), /nap5k|googlesyndication/);
  assert.doesNotMatch(ads.contentSecurityPolicy(plan, { sensitive: true }), /(?:script|connect|frame)-src [^;]* https:(?: |;|$)/, "sensitive pages: no open addresses");
  assert.doesNotMatch(ads.contentSecurityPolicy([]), /(?:script|connect|frame)-src [^;]* https:(?: |;|$)/, "ads off: no open addresses");
  // Switching one ad off removes it.
  config.units = config.units.map((unit) => (unit.id === push.id ? { ...unit, enabled: false } : unit));
  assert.doesNotMatch(ads.contentSecurityPolicy(ads.publicAdsPlan(config)), /nap5k/);
});

test("the isolated ad frame runs only its own network, with no access to Daraja's page", () => {
  const parsed = ads.parseAdCode(CODES.adsterraBanner);
  const { unit } = ads.validateUnit({ format: parsed.format, placement: "jobs-list-bottom", params: parsed.params });
  const { html, csp } = ads.frameDocument(unit);
  assert.match(csp, /^default-src 'none'; script-src 'unsafe-inline' https:\/\/www\.highperformanceformat\.com;/);
  assert.match(html, /atOptions = \{"key":"0123456789abcdef0123456789abcdef","format":"iframe","height":250,"width":300,"params":\{\}\}/);
  assert.match(html, /<meta name="referrer" content="no-referrer">/);
  const route = read("app", "ads", "frame", "[id]", "route.js");
  assert.match(route, /entry\.mode === "frame"/);
  assert.match(route, /frame-ancestors 'self'/);
  const config = read("next.config.mjs");
  assert.match(config, /source: "\/ads\/frame\/:id", headers: \[\.\.\.common, \{ key: "X-Frame-Options", value: "SAMEORIGIN" \}\]/);
});

test("site verification and ads.txt accept only their real shapes", () => {
  assert.ok(ads.validateVerification({ monetag: '"><script>' }).error);
  assert.deepEqual(ads.validateVerification({ adsenseAccount: "ca-pub-5101856964689063", monetag: "24ec21c9a26eaee13c92a0b60e24c6c8" }).verification, { monetag: "24ec21c9a26eaee13c92a0b60e24c6c8" });
  assert.deepEqual(ads.defaultAdsConfig().adsTxt, []);
  // The whole tag Monetag shows is accepted too.
  assert.deepEqual(ads.validateVerification({ monetag: '<meta name="monetag" content="2d2764cd08aac0394490f81fbab8059d">' }).verification, { monetag: "2d2764cd08aac0394490f81fbab8059d" });
  assert.deepEqual(ads.validateAdsTxt("google.com, pub-5101856964689063, DIRECT, f08c47fec0942fa0\n# comment\nadsterra.com, 12345, DIRECT").adsTxt.length, 3);
  assert.ok(ads.validateAdsTxt("<script>alert(1)</script>").error);
});

test("the Ads page saves only validated values, for administrators only, with an audit trail", () => {
  const route = read("app", "api", "admin", "ads", "route.js");
  assert.match(route, /if \(!isAdmin\(actor\)\)/);
  assert.match(route, /requireOrigin: true/);
  assert.match(route, /enabled: existing \? existing\.enabled : false/, "a new ad starts off");
  // Pasted code is only read by the parser, never stored.
  assert.equal((route.match(/body\.code/g) || []).length, 1);
  assert.match(route, /parseAdCode\(body\.code,/);
  assert.doesNotMatch(route, /value: body/);
  assert.match(route, /prisma\.auditEvent\.create/);
  const settings = read("app", "api", "admin", "settings", "route.js");
  assert.match(settings, /definition\.type === "ads"/, "the general settings form cannot write ads");
  assert.match(read("lib", "dashboard-navigation.js"), /\{ href: "\/admin\/ads", label: "Ads"/);
});

test("every placement used on a page exists, and the job-page scope works", async () => {
  for (const [file, name] of [["app/page.js", "home-after-jobs"], ["app/jobs/JobsPageClient.js", "jobs-list-bottom"], ["app/jobs/[id]/JobDetailPageClient.js", "job-page-bottom"]]) {
    assert.match(read(file), new RegExp(`<AdPlacement name="${name}" />`));
    assert.ok(ads.PLACEMENTS[name], name);
  }
  const { adInScope } = await import("../lib/ad-scope.js");
  assert.equal(adInScope({ pages: "jobs" }, "/jobs"), true);
  assert.equal(adInScope({ pages: "jobs" }, "/jobs/abc"), true);
  assert.equal(adInScope({ pages: "jobs" }, "/jobsfoo"), false);
  assert.equal(adInScope({ pages: "jobs" }, "/"), false);
  assert.equal(adInScope({ pages: "all" }, "/"), true);
});

test("self-placing ads are written into the page HTML, never on sensitive pages, never twice", () => {
  // Ad networks' installation checks read the page source (Monetag, Dec 2026).
  const proxy = read("proxy.js");
  assert.match(proxy, /requestHeaders\.set\("x-daraja-path", `\$\{pathname\}\$\{search\}`\)/);
  assert.match(proxy, /NextResponse\.next\(\{ request: \{ headers: requestHeaders \} \}\)/);
  const layout = read("app", "layout.js");
  assert.match(layout, /pagePath && !isSensitivePage\(pagePath, pageQuery \? `\?\$\{pageQuery\}` : ""\)/);
  assert.match(layout, /unit\.mode === "page" && !unit\.consent && adInScope\(unit, pagePath\)/);
  assert.match(layout, /<script key=\{unit\.id\} async src=\{unit\.params\.src\} data-zone=\{unit\.params\.zone \|\| undefined\} data-cfasync="false" data-daraja-ad=\{unit\.id\} \/>/);
  const privacy = read("components", "PrivacyControls.js");
  assert.match(privacy, /inHtml && !inHtml\.includes\(unit\.id\)/);
  assert.match(privacy, /if \(ids\.length\) window\[THIRD_PARTY_FLAG\] = true;/);
});
