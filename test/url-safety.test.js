const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const urlSafety = require("../lib/url-safety.cjs");

const publicLookup = async () => [{ address: "93.184.215.14", family: 4 }];
const lookupTo = (...addresses) => async () => addresses.map((address) => ({ address, family: address.includes(":") ? 6 : 4 }));
const response = (status, location) => ({ status, ok: status >= 200 && status < 300, headers: { get: (name) => (name === "location" ? location : null) } });

test("private, reserved and mapped addresses are recognised (IPv4 and IPv6)", () => {
  for (const address of [
    "0.0.0.0", "10.1.2.3", "100.64.0.1", "127.0.0.1", "169.254.169.254", "172.16.0.1", "172.31.255.255",
    "192.168.1.1", "198.18.0.1", "224.0.0.1", "255.255.255.255",
    "::", "::1", "fc00::1", "fd12:3456::1", "fe80::1", "ff02::1", "2001:db8::1",
    "::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:169.254.169.254", "64:ff9b::a9fe:a9fe", "2002:7f00:1::",
    "not-an-ip",
  ]) {
    assert.equal(urlSafety.isPrivateAddress(address), true, address);
  }
  for (const address of ["93.184.215.14", "8.8.8.8", "172.32.0.1", "2606:4700::1111", "::ffff:8.8.8.8"]) {
    assert.equal(urlSafety.isPrivateAddress(address), false, address);
  }
});

test("text check rejects IP literals, credentials, local names and other schemes", () => {
  for (const url of [
    "https://127.0.0.1/", "https://[::1]/", "https://2130706433/", "https://0x7f000001/", "http://169.254.169.254/latest",
    "https://user:pass@example.com/", "file:///etc/passwd", "ftp://example.com/", "https://localhost/", "https://printer.local/",
    "https://metadata.internal/", "https://intranet/", "javascript:alert(1)", "not a url",
  ]) {
    assert.equal(urlSafety.isSafePublicHttpUrl(url), false, url);
  }
  assert.equal(urlSafety.isSafePublicHttpUrl("https://careers.example.co.tz/jobs"), true);
  assert.equal(urlSafety.isSafePublicHttpUrl("http://careers.example.co.tz/jobs", { httpsOnly: true }), false);
});

test("a public name that resolves to a private address is rejected (DNS check)", async () => {
  await assert.doesNotReject(urlSafety.assertPublicUrl("https://careers.example.co.tz/", { lookup: publicLookup }));
  await assert.rejects(
    urlSafety.assertPublicUrl("https://evil.example.com/", { lookup: lookupTo("169.254.169.254") }),
    /private or reserved/
  );
  await assert.rejects(
    urlSafety.assertPublicUrl("https://mixed.example.com/", { lookup: lookupTo("93.184.215.14", "10.0.0.5") }),
    /private or reserved/,
    "every resolved address must be public"
  );
  await assert.rejects(
    urlSafety.assertPublicUrl("https://nx.example.com/", { lookup: async () => { throw new Error("ENOTFOUND"); } }),
    /could not be resolved/
  );
});

test("safeFetch re-checks every redirect and limits the hops", async () => {
  const calls = [];
  const lookup = async (host) => [{ address: host === "metadata.example.com" ? "169.254.169.254" : "93.184.215.14", family: 4 }];
  const fetchFn = async (url, init) => {
    calls.push({ url, redirect: init.redirect });
    if (url === "https://a.example.com/") return response(302, "https://b.example.com/next");
    if (url === "https://b.example.com/next") return response(301, "https://metadata.example.com/latest");
    return response(200);
  };
  await assert.rejects(urlSafety.safeFetch("https://a.example.com/", { fetchFn, lookup }), /private or reserved/);
  assert.deepEqual(calls.map((call) => call.url), ["https://a.example.com/", "https://b.example.com/next"], "never fetched the private hop");
  assert.ok(calls.every((call) => call.redirect === "manual"));

  const ok = await urlSafety.safeFetch("https://a.example.com/", {
    lookup,
    fetchFn: async (url) => (url === "https://a.example.com/" ? response(302, "/final") : response(200)),
  });
  assert.equal(ok.finalUrl, "https://a.example.com/final");

  let hops = 0;
  await assert.rejects(
    urlSafety.safeFetch("https://loop.example.com/", { lookup, maxRedirects: 3, fetchFn: async () => { hops += 1; return response(302, "https://loop.example.com/"); } }),
    /Too many redirects/
  );
  assert.equal(hops, 4);
});

test("bounded body reads stop at the size limit", async () => {
  const big = { headers: { get: () => "5000000" }, text: async () => "x" };
  await assert.rejects(urlSafety.readBoundedText(big, 1000), /size limit/);
  const small = { headers: { get: () => null }, text: async () => "hello" };
  assert.equal(await urlSafety.readBoundedText(small, 1000), "hello");
});

test("one host module: no private-address checks or host lists left in the consumers", () => {
  const read = (file) => readFileSync(path.join(__dirname, "..", file), "utf8");
  for (const file of [
    "lib/application-target.js",
    "scraper/lib/source-page.js",
    "scraper/sources/discovery-feed.js",
    "scraper/lib/source-settings.js",
  ]) {
    assert.doesNotMatch(read(file), /192\\\.168|169\\\.254|isPrivateIpv4|PRIVATE_HOST/, file);
  }
  for (const file of ["scraper/sources/verified-agency.js", "scraper/lib/employer-media.js", "scraper/lib/source-page.js", "scraper/sources/discovery-feed.js"]) {
    assert.match(read(file), /safeFetch\(/, `${file} fetches through the guard`);
    assert.doesNotMatch(read(file), /redirect: "follow"/, file);
  }
  // Host semantics kept per use.
  assert.match(read("lib/application-target.js"), /BLOCKED_HOSTS = \[\.\.\.SOCIAL_HOSTS, "whatsapp\.com", \.\.\.AD_HOSTS\]/);
  assert.match(read("scraper/lib/job-policy.js"), /hostMatches\(new URL\(job\.applicationUrl\)\.hostname, MESSAGING_HOSTS\)/);
  assert.match(read("package.json"), /--require \.\/test\/helpers\/fake-dns\.cjs/);
});

test("WhatsApp application links still count as messaging-only (held), not as unsafe", () => {
  assert.equal(urlSafety.hostMatches("wa.me", urlSafety.MESSAGING_HOSTS), true);
  assert.equal(urlSafety.hostMatches("chat.whatsapp.com", urlSafety.MESSAGING_HOSTS), true);
  assert.equal(urlSafety.isSafePublicHttpUrl("https://wa.me/255700000000"), true);
});

test("DNS rebinding: the connection itself refuses private addresses (checked address = connected address)", async () => {
  // guardedSocketLookup is the socket's resolver in production requests.
  const lookupResult = await new Promise((resolve) =>
    urlSafety.guardedSocketLookup("localhost", {}, (error, address) => resolve(error ? error.message : address))
  );
  assert.match(lookupResult, /private or reserved/);

  // Even with the text pre-check bypassed, the request cannot reach a local service.
  const http = require("node:http");
  const server = http.createServer((request, response) => response.end("internal"));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    await assert.rejects(
      urlSafety.pinnedRequest(`http://localhost:${server.address().port}/`),
      /private or reserved/
    );
  } finally {
    server.close();
  }

  // Production requests (no substitute fetchFn) use the pinned client.
  const source = readFileSync(path.join(__dirname, "..", "lib/url-safety.cjs"), "utf8");
  assert.match(source, /const request = !fetchFn \|\| fetchFn === globalThis\.fetch \? pinnedRequest : fetchFn;/);
  assert.match(source, /lookup: guardedSocketLookup/);
  assert.match(source, /"Accept-Encoding"\] = "identity"/);
});
