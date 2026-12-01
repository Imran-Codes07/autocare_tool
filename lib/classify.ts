import { AGGREGATOR_DOMAINS, DOC_TYPES, LOW_VALUE_DOMAINS, MAKES } from "./catalog";
import type { DocTypeId, SearchResult } from "./types";

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

export function isPdfUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return /\.pdf(\?|#|$)/i.test(u.pathname + u.search);
  } catch {
    return /\.pdf(\?|#|$)/i.test(url);
  }
}

export function isOfficialFor(makeId: string, domain: string): boolean {
  const make = MAKES.find((m) => m.id === makeId);
  if (!make) return false;
  return make.officialDomains.some((d) => domain === d || domain.endsWith("." + d));
}

export function isLocalFor(makeId: string, domain: string): boolean {
  const make = MAKES.find((m) => m.id === makeId);
  const local = make?.officialDomains[0];
  if (local && (domain === local || domain.endsWith("." + local))) return true;
  return domain.endsWith(".pk");
}

export function isAggregator(domain: string): boolean {
  return AGGREGATOR_DOMAINS.some((d) => domain === d || domain.endsWith("." + d));
}

export function isLowValue(domain: string): boolean {
  return LOW_VALUE_DOMAINS.some((d) => domain === d || domain.endsWith("." + d));
}

export function classifyDocType(text: string, preferred?: DocTypeId[]): DocTypeId | "other" {
  const t = text.toLowerCase();
  const order = preferred && preferred.length ? [...preferred, ...DOC_TYPES.map((d) => d.id)] : DOC_TYPES.map((d) => d.id);
  const seen = new Set<DocTypeId>();
  for (const id of order) {
    if (seen.has(id)) continue;
    seen.add(id);
    const dt = DOC_TYPES.find((d) => d.id === id)!;
    if (dt.patterns.some((p) => new RegExp(p, "i").test(t))) return id;
  }
  return "other";
}

export function scoreResult(r: Omit<SearchResult, "score">, makeLabel: string, model: string): number {
  let s = 0;
  const text = `${r.title} ${r.snippet} ${r.url}`.toLowerCase();
  if (r.isOfficial) s += 40;
  if (r.isPdf) s += 25;
  if (r.docType !== "other") s += 15;
  if (text.includes("pakistan") || r.domain.endsWith(".pk")) s += 15;
  if (r.isLocal) s += 10;
  if (model && text.includes(model.toLowerCase())) s += 15;
  if (makeLabel && text.includes(makeLabel.toLowerCase())) s += 5;
  if (isAggregator(r.domain)) s -= 5;
  if (isLowValue(r.domain)) s -= 40;
  if (/forum|thread|review|price in pakistan|for sale|olx/i.test(text)) s -= 10;
  return s;
}

export function makeId(url: string): string {
  let h = 0;
  for (let i = 0; i < url.length; i++) h = (h * 31 + url.charCodeAt(i)) | 0;
  return "r" + Math.abs(h).toString(36);
}

export function buildResult(
  raw: { title: string; url: string; snippet?: string; query?: string },
  ctx: { makeId: string; makeLabel: string; model: string; docTypes: DocTypeId[]; source: "search" | "crawl" }
): SearchResult {
  const domain = hostOf(raw.url);
  const base: Omit<SearchResult, "score"> = {
    id: makeId(raw.url),
    title: (raw.title || raw.url).trim().slice(0, 200),
    url: raw.url,
    snippet: (raw.snippet || "").trim().slice(0, 400),
    domain,
    isPdf: isPdfUrl(raw.url),
    isOfficial: isOfficialFor(ctx.makeId, domain),
    isLocal: isLocalFor(ctx.makeId, domain),
    docType: (() => {
      // title + URL are more reliable than the snippet (which often names the page that linked here)
      const primary = classifyDocType(`${raw.title} ${raw.url}`, ctx.docTypes);
      return primary !== "other" ? primary : classifyDocType(raw.snippet || "", ctx.docTypes);
    })(),
    make: ctx.makeLabel,
    model: ctx.model,
    source: ctx.source,
    query: raw.query,
  };
  return { ...base, score: scoreResult(base, ctx.makeLabel, ctx.model) };
}

export function dedupe(results: SearchResult[]): SearchResult[] {
  const seen = new Map<string, SearchResult>();
  for (const r of results) {
    const key = r.url.replace(/[#?].*$/, "").replace(/\/$/, "").toLowerCase();
    const prev = seen.get(key);
    if (!prev || r.score > prev.score) seen.set(key, r);
  }
  return [...seen.values()].sort((a, b) => b.score - a.score);
}
