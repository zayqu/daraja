/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  // The admin "Test source" button reuses the scraper adapters; their optional
  // browser renderer must stay a runtime dependency, never bundled.
  serverExternalPackages: ["playwright"],
  reactCompiler: true,
  // The Content Security Policy is set per request by proxy.js, from the ads
  // switched on in /admin/ads (lib/ads-manager.js contentSecurityPolicy).
  async headers() {
    const common = [
      { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
      { key: "X-Content-Type-Options", value: "nosniff" },
    ];
    return [
      // Every page except the isolated ad frames may never be framed.
      { source: "/((?!ads/frame/).*)", headers: [...common, { key: "X-Frame-Options", value: "DENY" }] },
      // Plain files (images, ads.txt, sitemap) are not pages: proxy.js skips
      // them, so they get a policy that runs nothing (an SVG cannot script).
      {
        source: "/:file(.*\\.(?:svg|png|jpe?g|gif|webp|avif|ico|txt|xml|webmanifest))",
        headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; sandbox" }],
      },
      // Isolated ad frames: shown only inside Daraja's own pages.
      { source: "/ads/frame/:id", headers: [...common, { key: "X-Frame-Options", value: "SAMEORIGIN" }] },
    ];
  },
};

export default nextConfig;
