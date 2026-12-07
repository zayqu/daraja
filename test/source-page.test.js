const test = require("node:test");
const assert = require("node:assert/strict");

const {
  extractApplicationDestination,
  extractSourceMedia,
  fetchSourcePageMetadata,
} = require("../scraper/lib/source-page");

const PAGE = "https://careers.example.co.tz/jobs/accountant";

test("extracts a direct application form destination", () => {
  assert.equal(
    extractApplicationDestination(
      '<a href="https://careers.example.co.tz/apply/123">Apply now</a>',
      PAGE
    ),
    "https://careers.example.co.tz/apply/123"
  );
});

test("extracts an external recruitment portal destination", () => {
  assert.equal(
    extractApplicationDestination(
      '<a href="https://jobs.smartrecruiters.com/Example/123-accountant">Apply for this job</a>',
      PAGE
    ),
    "https://jobs.smartrecruiters.com/Example/123-accountant"
  );
});

test("extracts login or register required application flows", () => {
  assert.equal(
    extractApplicationDestination(
      '<a href="/auth/login">Login to Apply</a><a href="/register">Register</a>',
      PAGE
    ),
    "https://careers.example.co.tz/auth/login"
  );
});

test("preserves email application methods", () => {
  assert.equal(
    extractApplicationDestination(
      '<a href="mailto:jobs@example.co.tz?subject=Accountant">Email your application</a>',
      PAGE
    ),
    "mailto:jobs@example.co.tz?subject=Accountant"
  );
});

test("uses the source page itself when it genuinely contains the application form", () => {
  const html = `
    <form method="post">
      <h2>Submit application</h2>
      <input name="full-name" />
      <input type="email" name="email" />
      <input type="file" name="cv" />
      <button type="submit">Submit application</button>
    </form>
  `;

  assert.equal(extractApplicationDestination(html, PAGE), PAGE);
});

test("prefers official structured organisation logos over representative images", () => {
  const html = `
    <script type="application/ld+json">
      {
        "@context": "https://schema.org",
        "@type": "JobPosting",
        "hiringOrganization": {
          "@type": "Organization",
          "name": "Example",
          "logo": "https://careers.example.co.tz/assets/logo.png"
        },
        "image": "https://careers.example.co.tz/assets/job-photo.jpg"
      }
    </script>
    <meta property="og:image" content="https://careers.example.co.tz/assets/social.jpg" />
  `;

  assert.deepEqual(extractSourceMedia(html, PAGE), {
    companyLogo: "https://careers.example.co.tz/assets/logo.png",
    representativeImage: "https://careers.example.co.tz/assets/job-photo.jpg",
  });
});

test("uses a representative source image when no official logo is available", () => {
  assert.deepEqual(
    extractSourceMedia(
      '<meta property="og:image" content="/media/team-at-work.jpg">',
      PAGE
    ),
    {
      companyLogo: null,
      representativeImage: "https://careers.example.co.tz/media/team-at-work.jpg",
    }
  );
});

test("returns no media when the source exposes nothing reliable", () => {
  assert.deepEqual(extractSourceMedia("<main>No images</main>", PAGE), {
    companyLogo: null,
    representativeImage: null,
  });
});


test("reads lazy-loaded official logo markup", () => {
  assert.deepEqual(
    extractSourceMedia(
      '<header><a class="navbar-brand" href="/"><img data-src="/assets/employer-mark.svg" alt="Example brand logo"></a></header>',
      PAGE
    ),
    {
      companyLogo: "https://careers.example.co.tz/assets/employer-mark.svg",
      representativeImage: null,
    }
  );
});

test("does not treat a generic company UI icon as an employer logo", () => {
  assert.deepEqual(
    extractSourceMedia(
      '<main><img src="/icons/company.svg" alt="Company"><p>Example Bank</p></main>',
      PAGE
    ),
    {
      companyLogo: null,
      representativeImage: null,
    }
  );
});

test("fetches source-page metadata from the official posting page", async () => {
  const metadata = await fetchSourcePageMetadata(PAGE, {
    fetchFn: async () => ({
      ok: true,
      headers: new Headers({ "content-type": "text/html; charset=utf-8" }),
      text: async () =>
        '<img alt="Example logo" src="/assets/logo.png"><a href="/apply/123">Apply now</a>',
    }),
  });

  assert.equal(
    metadata.companyLogo,
    "https://careers.example.co.tz/assets/logo.png"
  );
  assert.equal(
    metadata.applicationUrl,
    "https://careers.example.co.tz/apply/123"
  );
});

test("Apply links are followed to the page where the application starts", async () => {
  const { deepenApplicationUrl } = require("../scraper/lib/source-page");
  const pages = {
    "https://employer.co.tz/jobs/1":
      '<body><h1>Accountant</h1><p>Duties and requirements.</p><a href="/jobs/1/details">Apply now</a></body>',
    "https://employer.co.tz/jobs/1/details":
      '<body><h1>Accountant</h1><p>Full details of the vacancy.</p><a href="/jobs/1/process">Continue to apply</a></body>',
    "https://employer.co.tz/jobs/1/process":
      '<body><p>Continue through the employer recruitment process to submit your application.</p><a href="/auth/login?job=1">Login to apply</a></body>',
    "https://employer.co.tz/auth/login?job=1":
      '<body><h1>Sign in</h1><form><input type="email" name="email"></form></body>',
    "https://portal.ajira.go.tz/auth":
      '<body><nav><a href="/auth/login">LOGIN</a></nav><main></main></body>',
    "https://portal.ajira.go.tz/auth/login":
      '<body><h1>Login</h1><form><input type="email" name="email"><input type="password" name="password"></form></body>',
  };
  const fetchFn = async (url) =>
    pages[url]
      ? { ok: true, url, text: async () => pages[url] }
      : { ok: false, status: 404 };

  assert.equal(
    await deepenApplicationUrl("https://employer.co.tz/jobs/1", { fetchFn }),
    "https://employer.co.tz/auth/login?job=1"
  );
  assert.equal(
    await deepenApplicationUrl("https://portal.ajira.go.tz/auth", { fetchFn }),
    "https://portal.ajira.go.tz/auth/login"
  );
  assert.equal(
    await deepenApplicationUrl("mailto:hr@employer.co.tz", { fetchFn }),
    "mailto:hr@employer.co.tz"
  );
});


test("parallel source verification shares one browser and respects budget", async () => {
  const { createPageRenderer } = require("../scraper/lib/source-page");
  let launches = 0;
  let closings = 0;
  let openedPages = 0;
  const fakeBrowser = {
    newPage: async () => {
      openedPages += 1;
      let currentUrl = "";
      return {
        goto: async (url) => { currentUrl = url; },
        evaluate: async () => "Verified vacancy details",
        content: async () => "<main>Verified vacancy details</main>",
        url: () => currentUrl,
        close: async () => {},
      };
    },
    close: async () => { closings += 1; },
  };
  const renderer = createPageRenderer({
    budget: 2,
    launch: async () => {
      launches += 1;
      await new Promise((resolve) => setTimeout(resolve, 10));
      return fakeBrowser;
    },
  });
  const results = await Promise.all([
    renderer.render("https://portal.ajira.go.tz/view-advert/100"),
    renderer.render("https://portal.ajira.go.tz/view-advert/200"),
  ]);
  assert.equal(launches, 1);
  assert.equal(openedPages, 2);
  assert.equal(results[0].url, "https://portal.ajira.go.tz/view-advert/100");
  assert.equal(results[1].url, "https://portal.ajira.go.tz/view-advert/200");
  assert.equal(await renderer.render("https://portal.ajira.go.tz/view-advert/300"), null);
  await renderer.close();
  assert.equal(closings, 1);
});


test("metadata fetch rejects unsafe redirect destinations before fetching", async () => {
  let calls = 0;
  const result = await fetchSourcePageMetadata(PAGE, {
    fetchFn: async (_url, options) => {
      calls++;
      assert.equal(options.redirect, "manual");
      return new Response(null, { status: 302, headers: { location: "http://localhost/" } });
    },
  });
  assert.equal(calls, 1);
  assert.equal(result.applicationUrl, null);
});

test("metadata fetch follows bounded public redirects using final URL", async () => {
  let calls = 0;
  const result = await fetchSourcePageMetadata(PAGE, {
    fetchFn: async () => {
      calls++;
      return calls === 1
        ? new Response(null, { status: 302, headers: { location: "/new/jobs/1" } })
        : new Response('<a href="apply">Apply now</a>', { headers: { "content-type": "text/html" } });
    },
  });
  assert.equal(calls, 2);
  assert.equal(result.applicationUrl, "https://careers.example.co.tz/new/jobs/apply");
});

test("metadata fetch rejects an oversized streamed response", async () => {
  const result = await fetchSourcePageMetadata(PAGE, {
    fetchFn: async () => new Response("x".repeat(2 * 1024 * 1024 + 1), {
      headers: { "content-type": "text/html" },
    }),
  });
  assert.deepEqual(result, { applicationUrl: null, companyLogo: null, representativeImage: null });
});
