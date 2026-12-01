import * as cheerio from "cheerio";

export interface RawHit {
  title: string;
  url: string;
  snippet?: string;
  query?: string;
}

export type ProviderName = "brave" | "tavily" | "serper" | "ddg";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 AutoCarePK-DocFinder/1.0";

export function resolveProvider(requested?: string): ProviderName {
  if (requested && requested !== "auto") return requested as ProviderName;
  if (process.env.BRAVE_API_KEY) return "brave";
  if (process.env.TAVILY_API_KEY) return "tavily";
  if (process.env.SERPER_API_KEY) return "serper";
  return "ddg";
}

export function availableProviders(): ProviderName[] {
  const out: ProviderName[] = [];
  if (process.env.BRAVE_API_KEY) out.push("brave");
  if (process.env.TAVILY_API_KEY) out.push("tavily");
  if (process.env.SERPER_API_KEY) out.push("serper");
  out.push("ddg");
  return out;
}

async function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  let t: NodeJS.Timeout;
  const timeout = new Promise<never>((_, rej) => {
    t = setTimeout(() => rej(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  try {
    return await Promise.race([p, timeout]);
  } finally {
    clearTimeout(t!);
  }
}

export async function search(provider: ProviderName, query: string, count = 10): Promise<RawHit[]> {
  const run = async (): Promise<RawHit[]> => {
    switch (provider) {
      case "brave":
        return brave(query, count);
      case "tavily":
        return tavily(query, count);
      case "serper":
        return serper(query, count);
      case "ddg":
      default:
        return ddg(query, count);
    }
  };
  const hits = await withTimeout(run(), 12000, `${provider} search`);
  return hits.map((h) => ({ ...h, query }));
}

async function brave(q: string, count: number): Promise<RawHit[]> {
  const key = process.env.BRAVE_API_KEY;
  if (!key) throw new Error("BRAVE_API_KEY not set");
  const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(q)}&count=${count}&safesearch=off`;
  const res = await fetch(url, {
    headers: { Accept: "application/json", "X-Subscription-Token": key },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Brave ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const items: any[] = data?.web?.results ?? [];
  return items.map((it) => ({ title: it.title, url: it.url, snippet: it.description }));
}

async function tavily(q: string, count: number): Promise<RawHit[]> {
  const key = process.env.TAVILY_API_KEY;
  if (!key) throw new Error("TAVILY_API_KEY not set");
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ api_key: key, query: q, max_results: count, search_depth: "basic" }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Tavily ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const items: any[] = data?.results ?? [];
  return items.map((it) => ({ title: it.title, url: it.url, snippet: it.content }));
}

async function serper(q: string, count: number): Promise<RawHit[]> {
  const key = process.env.SERPER_API_KEY;
  if (!key) throw new Error("SERPER_API_KEY not set");
  const res = await fetch("https://google.serper.dev/search", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-API-KEY": key },
    body: JSON.stringify({ q, num: count }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Serper ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const items: any[] = data?.organic ?? [];
  return items.map((it) => ({ title: it.title, url: it.link, snippet: it.snippet }));
}

/** Keyless fallback: DuckDuckGo HTML endpoint. Works without an API key but can be rate-limited. */
async function ddg(q: string, count: number): Promise<RawHit[]> {
  const res = await fetch("https://html.duckduckgo.com/html/", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": UA,
      Accept: "text/html",
    },
    body: new URLSearchParams({ q, kl: "us-en" }).toString(),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`DuckDuckGo ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);
  const hits: RawHit[] = [];
  $(".result").each((_, el) => {
    if (hits.length >= count) return;
    const a = $(el).find("a.result__a").first();
    let href = a.attr("href") || "";
    const title = a.text().trim();
    const snippet = $(el).find(".result__snippet").text().trim();
    if (!href || !title) return;
    // DDG wraps links: //duckduckgo.com/l/?uddg=<encoded>&rut=...
    try {
      const u = new URL(href.startsWith("//") ? "https:" + href : href, "https://duckduckgo.com");
      const real = u.searchParams.get("uddg");
      if (real) href = decodeURIComponent(real);
      else href = u.toString();
    } catch {
      /* keep href */
    }
    if (!/^https?:\/\//i.test(href)) return;
    hits.push({ title, url: href, snippet });
  });
  return hits;
}
