import { NextResponse } from "next/server";
import { DOC_TYPES, MAKES } from "@/lib/catalog";
import { buildResult, dedupe } from "@/lib/classify";
import { crawl } from "@/lib/crawl";
import { availableProviders, resolveProvider, search, type RawHit } from "@/lib/providers";
import type { DocTypeId, SearchRequest, SearchResult } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    providers: availableProviders(),
    default: resolveProvider(),
    makes: MAKES.map(({ id, label, localName, member, models, officialDomains, seedUrls }) => ({
      id,
      label,
      localName,
      member,
      models,
      officialDomains,
      seedUrls,
    })),
    docTypes: DOC_TYPES.map(({ id, label, priority }) => ({ id, label, priority })),
  });
}

export async function POST(req: Request) {
  let body: SearchRequest;
  try {
    body = (await req.json()) as SearchRequest;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const make = MAKES.find((m) => m.id === body.make);
  if (!make) return NextResponse.json({ error: "Unknown make" }, { status: 400 });
  const models = (body.models || []).map((m) => m.trim()).filter(Boolean).slice(0, 6);
  if (!models.length) return NextResponse.json({ error: "Pick at least one model" }, { status: 400 });
  const docTypes = (body.docTypes || []).filter((d): d is DocTypeId => DOC_TYPES.some((t) => t.id === d));
  if (!docTypes.length) return NextResponse.json({ error: "Pick at least one document type" }, { status: 400 });

  const provider = resolveProvider(body.provider);
  const extra = (body.extra || "").trim();

  // Build queries: one per (model x docType x phrase), cap total to keep within the function time limit.
  const queries: { q: string; model: string }[] = [];
  for (const model of models) {
    for (const dt of docTypes) {
      const def = DOC_TYPES.find((d) => d.id === dt)!;
      for (const phrase of def.queries) {
        queries.push({ q: `${make.label} ${model} ${phrase}${extra ? " " + extra : ""}`, model });
      }
    }
  }
  const MAX_QUERIES = provider === "ddg" ? 10 : 24;
  const limited = queries.slice(0, MAX_QUERIES);

  const errors: string[] = [];
  const results: SearchResult[] = [];

  // Run searches with limited concurrency (DDG is sensitive to bursts).
  const concurrency = provider === "ddg" ? 2 : 6;
  let idx = 0;
  const worker = async () => {
    while (idx < limited.length) {
      const item = limited[idx++];
      try {
        const hits = await search(provider, item.q, 10);
        for (const h of hits) {
          results.push(
            buildResult(h, { makeId: make.id, makeLabel: make.label, model: item.model, docTypes, source: "search" })
          );
        }
      } catch (e: any) {
        errors.push(`${item.q}: ${e?.message || e}`);
      }
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));

  // Optional: crawl official seed pages for direct document links.
  const crawlSummaries: { seed: string; pagesFetched: number; found: number }[] = [];
  if (body.includeSeedCrawl !== false && make.seedUrls.length) {
    const focus = [make.label, ...models];
    const seedRuns = make.seedUrls.slice(0, 2).map(async (seed) => {
      try {
        const out = await crawl(seed, { maxPages: 6, budgetMs: 15000, focus });
        const hits: RawHit[] = [...out.documents, ...out.pages];
        for (const h of hits) {
          // attach the most plausible model from the text, else first model
          const text = `${h.title} ${h.url}`.toLowerCase();
          const model = models.find((m) => text.includes(m.toLowerCase())) || models[0];
          results.push(
            buildResult(h, { makeId: make.id, makeLabel: make.label, model, docTypes, source: "crawl" })
          );
        }
        crawlSummaries.push({ seed, pagesFetched: out.pagesFetched, found: hits.length });
      } catch (e: any) {
        errors.push(`crawl ${seed}: ${e?.message || e}`);
      }
    });
    await Promise.all(seedRuns);
  }

  return NextResponse.json({
    provider,
    queriesRun: limited.length,
    queriesSkipped: queries.length - limited.length,
    results: dedupe(results),
    crawls: crawlSummaries,
    errors,
  });
}
