import * as cheerio from "cheerio";
import { DEFAULT_SEED_KEYWORDS } from "./catalog";
import { hostOf, isPdfUrl } from "./classify";
import type { RawHit } from "./providers";

const UA =
  "Mozilla/5.0 (compatible; AutoCarePK-DocFinder/1.0; +https://github.com/) AppleWebKit/537.36 Chrome/124.0 Safari/537.36";

export interface CrawlOptions {
  /** total pages to fetch (seed included) */
  maxPages?: number;
  /** total time budget in ms */
  budgetMs?: number;
  /** terms that make a link worth following / recording */
  keywords?: string[];
  /** model / make terms to boost relevance */
  focus?: string[];
  /** stay on the seed's hostname */
  sameHostOnly?: boolean;
}

export interface CrawlOutcome {
  seed: string;
  pagesFetched: number;
  documents: RawHit[];
  pages: RawHit[];
  errors: string[];
}

const GENERIC_TEXT = /^(download( now| pdf| brochure| manual)?|click here|pdf|view|read more|see all features|explore|here|open|link|e-?brou?cher)$/i;

function docTitle(text: string, url: string): string {
  const file = decodeURIComponent((url.split("/").pop() || url).split("?")[0]).replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").trim();
  if (!text || GENERIC_TEXT.test(text.trim())) return file || url;
  return `${text} (${file})`;
}

const SKIP_EXT = /\.(jpg|jpeg|png|gif|svg|webp|css|js|ico|woff2?|ttf|mp4|zip|rar|xml)(\?|#|$)/i;
const DOC_EXT = /\.(pdf|docx?|xlsx?|pptx?)(\?|#|$)/i;

function normalize(href: string, base: string): string | null {
  try {
    const u = new URL(href, base);
    if (!/^https?:$/.test(u.protocol)) return null;
    u.hash = "";
    return u.toString();
  } catch {
    return null;
  }
}

async function fetchHtml(url: string, timeoutMs: number): Promise<{ html: string; contentType: string } | null> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml,*/*;q=0.8" },
      redirect: "follow",
      signal: ctrl.signal,
      cache: "no-store",
    });
    const contentType = res.headers.get("content-type") || "";
    if (!res.ok) return null;
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
      return { html: "", contentType };
    }
    const html = await res.text();
    return { html: html.slice(0, 1_500_000), contentType };
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

/**
 * Bounded, polite, same-host crawler. Collects document links (PDF etc.) and
 * HTML pages whose link text / URL mention manuals, service, parts, etc.
 */
export async function crawl(seed: string, opts: CrawlOptions = {}): Promise<CrawlOutcome> {
  const maxPages = Math.min(opts.maxPages ?? 8, 25);
  const budgetMs = Math.min(opts.budgetMs ?? 20000, 50000);
  const keywords = (opts.keywords ?? DEFAULT_SEED_KEYWORDS).map((k) => k.toLowerCase());
  const focus = (opts.focus ?? []).map((k) => k.toLowerCase()).filter(Boolean);
  const sameHostOnly = opts.sameHostOnly ?? true;

  const start = Date.now();
  const seedHost = hostOf(seed);
  const queue: { url: string; depth: number; score: number }[] = [{ url: seed, depth: 0, score: 100 }];
  const visited = new Set<string>();
  const documents = new Map<string, RawHit>();
  const pages = new Map<string, RawHit>();
  const errors: string[] = [];
  let pagesFetched = 0;

  const relevance = (text: string, url: string) => {
    const t = `${text} ${url}`.toLowerCase();
    let s = 0;
    for (const k of keywords) if (t.includes(k)) s += 10;
    for (const f of focus) if (t.includes(f)) s += 20;
    if (DOC_EXT.test(url)) s += 30;
    return s;
  };

  while (queue.length && pagesFetched < maxPages && Date.now() - start < budgetMs) {
    queue.sort((a, b) => b.score - a.score);
    const { url, depth } = queue.shift()!;
    if (visited.has(url)) continue;
    visited.add(url);

    const remaining = budgetMs - (Date.now() - start);
    const got = await fetchHtml(url, Math.min(8000, Math.max(2000, remaining)));
    pagesFetched++;
    if (!got) {
      errors.push(`fetch failed: ${url}`);
      continue;
    }
    if (!got.html) {
      // non-HTML (a direct document) — record it
      if (DOC_EXT.test(url) || got.contentType.includes("pdf")) {
        documents.set(url, { title: url.split("/").pop() || url, url, snippet: `content-type: ${got.contentType}` });
      }
      continue;
    }

    const $ = cheerio.load(got.html);
    const pageTitle = $("title").first().text().trim();
    $("a[href]").each((_, el) => {
      const href = $(el).attr("href") || "";
      const abs = normalize(href, url);
      if (!abs || SKIP_EXT.test(abs)) return;
      const text = $(el).text().replace(/\s+/g, " ").trim() || $(el).attr("title") || "";
      const host = hostOf(abs);
      const rel = relevance(text, abs);

      if (DOC_EXT.test(abs) || isPdfUrl(abs)) {
        if (!documents.has(abs)) {
          documents.set(abs, {
            title: docTitle(text, abs),
            url: abs,
            snippet: `Found on: ${pageTitle || url}`,
          });
        }
        return;
      }

      if (sameHostOnly && host !== seedHost) return;
      if (rel <= 0) return;
      if (!pages.has(abs) && rel >= 10) {
        pages.set(abs, { title: text || pageTitle || abs, url: abs, snippet: `Linked from: ${pageTitle || url}` });
      }
      if (!visited.has(abs) && depth < 2) queue.push({ url: abs, depth: depth + 1, score: rel });
    });

    // also catch PDFs referenced in iframes / embeds / data attributes
    $("iframe[src], embed[src], object[data], [data-pdf], [data-href]").each((_, el) => {
      const raw = $(el).attr("src") || $(el).attr("data") || $(el).attr("data-pdf") || $(el).attr("data-href") || "";
      const abs = normalize(raw, url);
      if (abs && isPdfUrl(abs) && !documents.has(abs)) {
        documents.set(abs, { title: abs.split("/").pop() || abs, url: abs, snippet: `Embedded on: ${pageTitle || url}` });
      }
    });
  }

  return {
    seed,
    pagesFetched,
    documents: [...documents.values()],
    pages: [...pages.values()],
    errors,
  };
}
