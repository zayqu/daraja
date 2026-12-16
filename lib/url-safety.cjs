// One shared URL-safety and host module for the app and the scrapers
// (Phase 3.1; hardcoding register HC-08 and HC-09).
//
// - isSafePublicHttpUrl(): fast text check (scheme, credentials, IP literals,
//   local names). Used for links that are only shown or redirected to.
// - assertPublicUrl(): the text check plus a DNS lookup; every address the
//   name resolves to must be public (IPv4 and IPv6, including mapped forms).
// - safeFetch(): the only way server code should fetch a URL that came from a
//   website or an administrator. Redirects are followed by hand and every hop
//   is checked again, with a hop limit and a timeout.
//
// DNS rebinding: in production the request itself is made with node:http(s)
// and a guarded `lookup`, so the address that is checked is the address the
// socket connects to (no second lookup to race). Test doubles passed as
// `fetchFn` keep the earlier pre-check only.
// CommonJS so the scrapers (require) and Next.js (import) share one copy.

const net = require("node:net");
const http = require("node:http");
const https = require("node:https");
const dnsCallback = require("node:dns");
const dns = dnsCallback.promises;

// Tests replace the resolver so they never depend on real DNS.
let defaultLookup = dns.lookup;
function setDefaultLookupForTests(lookup) {
  defaultLookup = lookup || dns.lookup;
}

// Host groups. Each consumer composes the groups it needs, so one host never
// means different things in different files by accident.
const SOCIAL_HOSTS = [
  "facebook.com",
  "instagram.com",
  "linkedin.com",
  "x.com",
  "twitter.com",
  "youtube.com",
  "tiktok.com",
];
const MESSAGING_HOSTS = ["whatsapp.com", "wa.me", "wa.link", "t.me", "telegram.me"];
const AD_HOSTS = ["doubleclick.net", "googlesyndication.com"];
const SEARCH_AND_SHORTENER_HOSTS = ["google.com", "googleusercontent.com", "bit.ly", "tinyurl.com", "forms.gle"];
// Recruitment platforms (applicant tracking systems). An employer's own
// careers site often lives on one of these; the Phase 3 platform adapters
// are keyed on the same list.
const RECRUITMENT_PLATFORM_HOSTS = [
  "greenhouse.io",
  "jobs.smartrecruiters.com",
  "smartrecruiters.com",
  "lever.co",
  "myworkdayjobs.com",
  "workdayjobs.com",
  "oraclecloud.com",
  "successfactors.com",
  "successfactors.eu",
  "taleo.net",
  // Seen behind Tanzanian vacancy leads (16 Dec 2026).
  "myworkdaysite.com",
  "workable.com",
  "bamboohr.com",
  "csod.com",
  "brassring.com",
  "icims.com",
  "breezy.hr",
  "applytojob.com",
  "peoplehum.com",
  "careers-page.com",
  "ultipro.com",
  "pinpointhq.com",
  "sage.hr",
  "mcidirecthire.com",
  "zohorecruit.com",
  "recruitee.com",
  "teamtailor.com",
];
// Sites that republish other employers' adverts.
const JOB_BOARD_HOSTS = [
  "ajiraweb.com",
  "indeed.com",
  "glassdoor.com",
  "brightermonday.co.ke",
  "brightermonday.co.tz",
  "fuzu.com",
];
const REFERENCE_HOSTS = ["wikipedia.org"];

function normalizeHost(hostname) {
  return String(hostname || "")
    .toLowerCase()
    .replace(/^\[/, "")
    .replace(/\]$/, "")
    .replace(/\.$/, "")
    .replace(/^www\./, "");
}

function isHostOrSubdomain(hostname, expected) {
  const host = normalizeHost(hostname);
  const target = normalizeHost(expected);
  return Boolean(host && target) && (host === target || host.endsWith(`.${target}`));
}

function hostMatches(hostname, list) {
  return list.some((expected) => isHostOrSubdomain(hostname, expected));
}

function hostOf(value) {
  try {
    return normalizeHost(new URL(String(value || "")).hostname);
  } catch {
    return "";
  }
}

function ipv4Parts(address) {
  const parts = String(address).split(".").map(Number);
  return parts.length === 4 && parts.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)
    ? parts
    : null;
}

function isPrivateIpv4(address) {
  const parts = ipv4Parts(address);
  if (!parts) return false;
  const [a, b] = parts;
  return (
    a === 0 || // "this network"
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
    (a === 169 && b === 254) || // link-local, cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && parts[2] === 0) ||
    (a === 192 && b === 0 && parts[2] === 2) || // documentation
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) || // benchmarking
    (a === 198 && b === 51 && parts[2] === 100) ||
    (a === 203 && b === 0 && parts[2] === 113) ||
    a >= 224 // multicast, reserved, broadcast
  );
}

// Expands an IPv6 address to eight 16-bit groups (handles "::" and an
// embedded IPv4 tail). Returns null when it is not a valid IPv6 address.
function ipv6Groups(address) {
  let value = String(address).toLowerCase().replace(/^\[|\]$/g, "").split("%")[0];
  if (net.isIP(value) !== 6) return null;
  const tail = value.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (tail) {
    const parts = ipv4Parts(tail[1]);
    if (!parts) return null;
    value = value.slice(0, -tail[1].length) +
      ((parts[0] << 8) | parts[1]).toString(16) + ":" + ((parts[2] << 8) | parts[3]).toString(16);
  }
  const [head, rest] = value.split("::");
  const left = head ? head.split(":") : [];
  const right = rest !== undefined && rest ? rest.split(":") : [];
  const missing = 8 - left.length - right.length;
  const groups = value.includes("::") ? [...left, ...Array(missing).fill("0"), ...right] : left;
  return groups.length === 8 ? groups.map((group) => parseInt(group || "0", 16)) : null;
}

function embeddedIpv4(groups) {
  return [groups[6] >> 8, groups[6] & 255, groups[7] >> 8, groups[7] & 255].join(".");
}

function isPrivateIpv6(address) {
  const groups = ipv6Groups(address);
  if (!groups) return false;
  const first = groups[0];
  if (groups.every((group) => group === 0)) return true; // ::
  if (groups.slice(0, 7).every((group) => group === 0) && groups[7] === 1) return true; // ::1
  // IPv4-mapped (::ffff:a.b.c.d), IPv4-compatible (::a.b.c.d) and NAT64 (64:ff9b::/96).
  if (groups.slice(0, 5).every((group) => group === 0) && (groups[5] === 0xffff || groups[5] === 0)) {
    return isPrivateIpv4(embeddedIpv4(groups));
  }
  if (first === 0x64 && groups[1] === 0xff9b) return isPrivateIpv4(embeddedIpv4(groups));
  return (
    (first & 0xfe00) === 0xfc00 || // unique local fc00::/7
    (first & 0xffc0) === 0xfe80 || // link-local fe80::/10
    (first & 0xffc0) === 0xfec0 || // site-local (deprecated)
    (first & 0xff00) === 0xff00 || // multicast
    (first === 0x2001 && groups[1] === 0x0db8) || // documentation
    first === 0x2002 // 6to4 can carry any IPv4 address
  );
}

function isPrivateAddress(address) {
  const version = net.isIP(String(address).replace(/^\[|\]$/g, "").split("%")[0]);
  if (version === 4) return isPrivateIpv4(address);
  if (version === 6) return isPrivateIpv6(address);
  return true; // not an address: treat as unsafe
}

function isLocalName(host) {
  return (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".lan") ||
    host.endsWith(".home.arpa") ||
    !host.includes(".")
  );
}

// Text-only check. Rejects IP literals outright: real sources use names.
function isSafePublicHttpUrl(value, { httpsOnly = false } = {}) {
  try {
    const url = new URL(String(value || ""));
    const allowed = httpsOnly ? ["https:"] : ["http:", "https:"];
    if (!allowed.includes(url.protocol)) return false;
    if (url.username || url.password) return false;
    const host = normalizeHost(url.hostname);
    if (net.isIP(host)) return false;
    if (/^0x|^\d+$/i.test(host)) return false; // numeric host forms
    return !isLocalName(host);
  } catch {
    return false;
  }
}

class UnsafeUrlError extends Error {
  constructor(message) {
    super(message);
    this.name = "UnsafeUrlError";
  }
}

// Text check plus DNS: every resolved address must be public.
async function assertPublicUrl(value, { lookup = defaultLookup, httpsOnly = false } = {}) {
  if (!isSafePublicHttpUrl(value, { httpsOnly })) {
    throw new UnsafeUrlError("URL is not a public web address");
  }
  const host = normalizeHost(new URL(value).hostname);
  let addresses;
  try {
    addresses = await lookup(host, { all: true, verbatim: true });
  } catch {
    throw new UnsafeUrlError("URL host could not be resolved");
  }
  const list = (Array.isArray(addresses) ? addresses : [addresses]).map((entry) =>
    typeof entry === "string" ? entry : entry?.address
  );
  if (!list.length || list.some((address) => !address || isPrivateAddress(address))) {
    throw new UnsafeUrlError("URL resolves to a private or reserved network address");
  }
  return list;
}

// Used as the socket's `lookup`: resolves, refuses private or reserved
// addresses, and hands the checked address straight to the connection.
function guardedSocketLookup(hostname, options, callback) {
  const opts = typeof options === "object" && options ? options : {};
  dnsCallback.lookup(hostname, { ...opts, all: true, verbatim: true }, (error, addresses) => {
    if (error) return callback(error);
    const list = Array.isArray(addresses) ? addresses : [];
    if (!list.length || list.some((entry) => isPrivateAddress(entry.address))) {
      return callback(new UnsafeUrlError("URL resolves to a private or reserved network address"));
    }
    if (opts.all) return callback(null, list);
    return callback(null, list[0].address, list[0].family);
  });
}

const PINNED_MAX_BYTES = 5_000_000;

// A fetch-shaped request over node:http(s) whose connection uses
// guardedSocketLookup. Never follows redirects itself; asks for an
// uncompressed body and stops reading at PINNED_MAX_BYTES.
function pinnedRequest(url, { method = "GET", headers = {}, signal, body } = {}) {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    const client = target.protocol === "https:" ? https : http;
    const plainHeaders = {};
    for (const [key, value] of Object.entries(headers || {})) plainHeaders[key] = value;
    plainHeaders["Accept-Encoding"] = "identity";
    const request = client.request(
      target,
      { method, headers: plainHeaders, lookup: guardedSocketLookup, signal, agent: false },
      (response) => {
        const chunks = [];
        let total = 0;
        response.on("data", (chunk) => {
          total += chunk.length;
          if (total > PINNED_MAX_BYTES) {
            response.destroy(new Error("Response exceeds the size limit"));
            return;
          }
          chunks.push(chunk);
        });
        response.on("error", reject);
        response.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          const status = response.statusCode || 0;
          resolve({
            status,
            ok: status >= 200 && status < 300,
            url: target.toString(),
            headers: {
              get: (name) => {
                const value = response.headers[String(name).toLowerCase()];
                return Array.isArray(value) ? value.join(", ") : value ?? null;
              },
            },
            text: async () => text,
            json: async () => JSON.parse(text),
          });
        });
      }
    );
    request.on("error", reject);
    if (body) request.write(body);
    request.end();
  });
}

// Fetch with every redirect re-checked. Returns the final response with
// `finalUrl` set. Throws UnsafeUrlError for unsafe hops.
async function safeFetch(
  url,
  {
    fetchFn = fetch,
    lookup = defaultLookup,
    maxRedirects = 5,
    timeoutMs = 20_000,
    signal,
    httpsOnly = false,
    ...init
  } = {}
) {
  let current = String(url);
  const timeout = AbortSignal.timeout(timeoutMs);
  const combined = signal && AbortSignal.any ? AbortSignal.any([signal, timeout]) : signal || timeout;
  // The real network goes through pinnedRequest (checked address = connected
  // address). A substituted fetchFn (tests) gets the pre-check only.
  const request = !fetchFn || fetchFn === globalThis.fetch ? pinnedRequest : fetchFn;
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    await assertPublicUrl(current, { lookup, httpsOnly });
    const response = await request(current, { ...init, redirect: "manual", signal: combined });
    const status = Number(response?.status || 0);
    if (status < 300 || status >= 400) {
      try {
        Object.defineProperty(response, "finalUrl", { value: current, configurable: true });
      } catch {
        // Some test doubles are frozen; callers fall back to the input URL.
      }
      return response;
    }
    const location = response.headers?.get?.("location");
    if (!location) return response;
    current = new URL(location, current).toString();
  }
  throw new UnsafeUrlError("Too many redirects");
}

// Reads a response body up to maxBytes (stops early; never buffers more).
async function readBoundedText(response, maxBytes = 2_000_000) {
  const declared = Number(response.headers?.get?.("content-length") || 0);
  if (declared > maxBytes) throw new Error("Response exceeds the size limit");
  if (!response.body?.getReader) {
    const text = await response.text();
    if (Buffer.byteLength(text) > maxBytes) throw new Error("Response exceeds the size limit");
    return text;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new Error("Response exceeds the size limit");
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks).toString("utf8");
}

module.exports = {
  SOCIAL_HOSTS,
  MESSAGING_HOSTS,
  AD_HOSTS,
  SEARCH_AND_SHORTENER_HOSTS,
  RECRUITMENT_PLATFORM_HOSTS,
  JOB_BOARD_HOSTS,
  REFERENCE_HOSTS,
  UnsafeUrlError,
  assertPublicUrl,
  hostMatches,
  hostOf,
  isHostOrSubdomain,
  isPrivateAddress,
  isSafePublicHttpUrl,
  normalizeHost,
  readBoundedText,
  guardedSocketLookup,
  pinnedRequest,
  safeFetch,
  setDefaultLookupForTests,
};
