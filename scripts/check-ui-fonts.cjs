// Check the rendered production bundle, including its emitted font CSS/files.
// Usage: node scripts/check-ui-fonts.cjs http://127.0.0.1:3100
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

async function main() {
  const origin = new URL(process.argv[2]);
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
  });
  try {
    for (const width of [390, 1440]) {
      for (const colorScheme of ["light", "dark"]) {
        const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme });
        try {
          const response = await page.goto(new URL("/auth/signin", origin).href);
          assert.equal(response.status(), 200, "Sign-in must render successfully");
          await page.evaluate(() => document.fonts.ready);
          const fonts = await page.evaluate(() => {
            const visible = (selector) => [...document.querySelectorAll(selector)]
              .filter((element) => element.getBoundingClientRect().height > 0)
              .map((element) => getComputedStyle(element).fontFamily);
            return {
              body: getComputedStyle(document.body).fontFamily,
              headings: visible("h1,h2,h3"),
              controls: visible("button,input,select,textarea"),
              loaded: [...document.fonts].filter((font) => font.status === "loaded").map((font) => font.family.replace(/["']/g, "")),
              overflow: document.documentElement.scrollWidth > innerWidth,
            };
          });
          assert.match(fonts.body, /Inter/, `Body font: ${fonts.body}`);
          assert.ok(fonts.headings.length, "A heading must be checked");
          assert.ok(fonts.controls.length, "A form control must be checked");
          for (const family of fonts.headings) assert.match(family, /Plus Jakarta Sans/, `Heading font: ${family}`);
          for (const family of fonts.controls) assert.match(family, /Inter/, `Control font: ${family}`);
          assert.ok(fonts.loaded.includes("Inter"), "Inter font file must load");
          assert.ok(fonts.loaded.includes("Plus Jakarta Sans"), "Heading font file must load");
          assert.equal(fonts.overflow, false, "Typography must not cause horizontal overflow");
          console.log(JSON.stringify({ width, colorScheme, body: fonts.body, heading: fonts.headings[0], loaded: true }));
        } finally {
          await page.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
