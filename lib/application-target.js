import { SITE_ORIGIN } from "./site-config.js";
import * as cheerio from "cheerio";
import urlSafety from "./url-safety.cjs";
import sourceSettings from "../scraper/lib/source-settings.js";

const { getSourceCatalog } = sourceSettings;

const {
  AD_HOSTS,
  RECRUITMENT_PLATFORM_HOSTS,
  SOCIAL_HOSTS,
  hostMatches,
  isHostOrSubdomain,
  isSafePublicHttpUrl: isPublicWebAddress,
  normalizeHost,
} = urlSafety;

// Not application destinations: social profiles, WhatsApp pages and ad hosts.
const BLOCKED_HOSTS = [...SOCIAL_HOSTS, "whatsapp.com", ...AD_HOSTS];
const DIRECT_ATS_HOSTS = RECRUITMENT_PLATFORM_HOSTS;

// Hosts the apply route may read for a source come from the catalogue
// (collection.applicationResolverHosts), not from code.
function resolverHosts(source) {
  const entry = getSourceCatalog().find((item) => item.id === source);
  const hosts = entry?.collection?.applicationResolverHosts;
  return Array.isArray(hosts) ? hosts.map((host) => String(host).toLowerCase()).filter(Boolean) : [];
}

export const MAX_APPLICATION_HTML_BYTES = 1_000_000;

export function isSafePublicHttpUrl(value) {
  if (!isPublicWebAddress(value)) return false;
  return !hostMatches(normalizeHost(new URL(value).hostname), BLOCKED_HOSTS);
}

export function isLikelyDirectApplicationUrl(value) {
  if (!isSafePublicHttpUrl(value)) return false;
  const url = new URL(value);
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const target = `${url.pathname}${url.search}`.toLowerCase();
  if (DIRECT_ATS_HOSTS.some((expected) => isHostOrSubdomain(host, expected))) {
    return true;
  }
  return /(?:^|[\/_-])(?:apply|application|candidate|login|log-in|signin|sign-in|auth)(?:[\/_?=&-]|$)/i.test(
    target
  );
}

export function isAllowedResolverUrl(source, value) {
  try {
    const url = new URL(value);
    const hostname = url.hostname.toLowerCase().replace(/^www\./, "");
    const allowedHosts = resolverHosts(source);
    return Boolean(
      allowedHosts.length > 0 &&
        url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        (!url.port || url.port === "443") &&
        allowedHosts.some((expected) => isHostOrSubdomain(hostname, expected))
    );
  } catch {
    return false;
  }
}

export async function fetchAllowedApplicationPage({
  source,
  url,
  fetchFn = fetch,
  signal,
  maxRedirects = 3,
}) {
  let currentUrl = url;

  for (let redirectCount = 0; redirectCount <= maxRedirects; redirectCount += 1) {
    if (!isAllowedResolverUrl(source, currentUrl)) {
      throw new Error("Application resolver destination is not allowlisted");
    }

    const response = await fetchFn(currentUrl, {
      headers: {
        Accept: "text/html,application/xhtml+xml",
        "User-Agent": `DarajaJobsBot/1.0 (+${SITE_ORIGIN})`,
      },
      redirect: "manual",
      cache: "no-store",
      signal,
    });

    if (response.status < 300 || response.status >= 400) {
      return { response, url: currentUrl };
    }

    if (redirectCount === maxRedirects) {
      throw new Error("Application resolver exceeded its redirect limit");
    }
    const location = response.headers.get("location");
    if (!location) {
      throw new Error("Application resolver received an invalid redirect");
    }
    currentUrl = new URL(location, currentUrl).toString();
  }

  throw new Error("Application resolver could not complete the request");
}

export async function readBoundedApplicationHtml(
  response,
  maxBytes = MAX_APPLICATION_HTML_BYTES
) {
  const declaredLength = Number(response.headers.get("content-length") || 0);
  if (declaredLength > maxBytes) {
    throw new Error("Application page exceeds the response-size limit");
  }

  if (!response.body?.getReader) {
    const text = await response.text();
    if (new TextEncoder().encode(text).byteLength > maxBytes) {
      throw new Error("Application page exceeds the response-size limit");
    }
    return text;
  }

  const reader = response.body.getReader();
  const chunks = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > maxBytes) {
      await reader.cancel();
      throw new Error("Application page exceeds the response-size limit");
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

function cleanLabel(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function candidateScore(label, url) {
  const text = cleanLabel(label).toLowerCase();
  let score = 0;
  if (
    /(?:login|log in|sign in)\s+to\s+apply|apply\s+(?:now|here|for)|submit\s+(?:an?\s+)?application|start\s+(?:an?\s+)?application|continue\s+(?:an?\s+)?application|proceed\s+to\s+apply/.test(
      text
    )
  ) {
    score = 100;
  } else if (/\bapply\b|\bapplication\b/.test(text)) {
    score = 80;
  } else if (/\blog\s*in\b|\bsign\s*in\b/.test(text)) {
    score = 40;
  }
  if (isLikelyDirectApplicationUrl(url)) score += 30;
  return score;
}

function getElementTarget($, element, pageUrl) {
  const node = $(element);
  const raw = node.attr("href") || node.attr("formaction") || node.attr("action") || "";
  if (!raw || raw.startsWith("#") || /^javascript:/i.test(raw)) return null;
  try {
    const url = new URL(raw, pageUrl).toString();
    if (!isSafePublicHttpUrl(url)) return null;
    return url;
  } catch {
    return null;
  }
}

export function extractFinalApplicationUrl(html, pageUrl) {
  if (!isSafePublicHttpUrl(pageUrl)) return null;
  const $ = cheerio.load(html || "");
  let best = null;

  $("a[href], button[formaction], form[action]").each((index, element) => {
    const url = getElementTarget($, element, pageUrl);
    if (!url) return;
    const node = $(element);
    const label = [
      node.text(),
      node.attr("aria-label"),
      node.attr("title"),
      node.attr("value"),
    ]
      .filter(Boolean)
      .join(" ");
    const score = candidateScore(label, url);
    if (!score) return;

    if (!best || score > best.score || (score === best.score && index > best.index)) {
      best = { url, score, index };
    }
  });

  return best?.url || null;
}
