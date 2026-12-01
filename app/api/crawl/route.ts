import { NextResponse } from "next/server";
import { DOC_TYPES, MAKES } from "@/lib/catalog";
import { buildResult, dedupe } from "@/lib/classify";
import { crawl } from "@/lib/crawl";
import type { CrawlRequest } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

/** Deep-crawl one page (same host, bounded) and return every document / relevant page it links to. */
export async function POST(req: Request) {
  let body: CrawlRequest;
  try {
    body = (await req.json()) as CrawlRequest;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  let url: string;
  try {
    const u = new URL(body.url);
    if (!/^https?:$/.test(u.protocol)) throw new Error();
    url = u.toString();
  } catch {
    return NextResponse.json({ error: "Invalid URL" }, { status: 400 });
  }

  const make = MAKES.find((m) => m.id === body.make) || MAKES[0];
  const model = (body.model || "").trim();
  const focus = [make.label, model].filter(Boolean);

  const out = await crawl(url, {
    maxPages: Math.min(body.maxPages ?? 12, 25),
    budgetMs: 40000,
    focus,
  });

  const allTypes = DOC_TYPES.map((d) => d.id);
  const results = dedupe(
    [...out.documents, ...out.pages].map((h) =>
      buildResult(h, { makeId: make.id, makeLabel: make.label, model, docTypes: allTypes, source: "crawl" })
    )
  );

  return NextResponse.json({
    seed: out.seed,
    pagesFetched: out.pagesFetched,
    documents: out.documents.length,
    pages: out.pages.length,
    results,
    errors: out.errors,
  });
}
