"use client";

import { useEffect, useMemo, useState } from "react";
import type { DocTypeId, SearchResult } from "@/lib/types";

type Catalog = {
  providers: string[];
  default: string;
  makes: { id: string; label: string; localName: string; member: string; models: string[]; officialDomains: string[]; seedUrls: string[] }[];
  docTypes: { id: DocTypeId; label: string; priority: string }[];
};

type SavedRow = SearchResult & {
  savedAt: string;
  reviewer: string;
  licence: "public_open" | "permission_granted" | "restricted" | "unknown";
  year_from: string;
  year_to: string;
  engine_code: string;
  notes: string;
};

const LS_KEY = "acp_source_register_v1";

const DOC_LABEL: Record<string, string> = {
  owner_manual: "Owner's manual",
  service_manual: "Service manual",
  maintenance_schedule: "Maintenance schedule",
  parts_catalogue: "Parts catalogue",
  wiring_diagram: "Wiring diagram",
  tsb_recall: "TSB / recall",
  brochure_spec: "Brochure / spec",
  dtc_reference: "DTC reference",
  other: "Other",
};

const AGG = ["manualslib.com", "manuals.plus", "manualmachine.com", "scribd.com", "pakwheels.com", "carmanualsonline.info", "emanualonline.com", "autodoc.co.uk"];

function csvEscape(v: unknown): string {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export default function Page() {
  const [cat, setCat] = useState<Catalog | null>(null);
  const [makeId, setMakeId] = useState("suzuki");
  const [models, setModels] = useState<string[]>([]);
  const [customModel, setCustomModel] = useState("");
  const [docTypes, setDocTypes] = useState<DocTypeId[]>(["owner_manual", "service_manual", "maintenance_schedule", "parts_catalogue"]);
  const [extra, setExtra] = useState("");
  const [provider, setProvider] = useState("auto");
  const [seedCrawl, setSeedCrawl] = useState(true);

  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [meta, setMeta] = useState<{ provider?: string; queriesRun?: number; queriesSkipped?: number; crawls?: any[]; errors?: string[] }>({});
  const [error, setError] = useState("");

  const [tab, setTab] = useState<"results" | "saved">("results");
  const [filter, setFilter] = useState("");
  const [onlyOfficial, setOnlyOfficial] = useState(false);
  const [onlyPdf, setOnlyPdf] = useState(false);
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [crawling, setCrawling] = useState<string | null>(null);

  const [saved, setSaved] = useState<SavedRow[]>([]);

  useEffect(() => {
    fetch("/api/search")
      .then((r) => r.json())
      .then((c: Catalog) => {
        setCat(c);
        const first = c.makes.find((m) => m.id === makeId) || c.makes[0];
        setMakeId(first.id);
        setModels(first.models.slice(0, 2));
      })
      .catch(() => setError("Could not load catalog."));
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) setSaved(JSON.parse(raw));
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(saved));
    } catch {}
  }, [saved]);

  const make = cat?.makes.find((m) => m.id === makeId);

  function pickMake(id: string) {
    setMakeId(id);
    const m = cat?.makes.find((x) => x.id === id);
    setModels(m ? m.models.slice(0, 2) : []);
  }
  function toggle<T>(arr: T[], v: T): T[] {
    return arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
  }

  async function runSearch() {
    if (!make || !models.length || !docTypes.length) return;
    setLoading(true);
    setError("");
    setTab("results");
    try {
      const r = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ make: make.id, models, docTypes, extra, provider, includeSeedCrawl: seedCrawl }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
      setResults(data.results || []);
      setMeta({ provider: data.provider, queriesRun: data.queriesRun, queriesSkipped: data.queriesSkipped, crawls: data.crawls, errors: data.errors });
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  }

  async function deepCrawl(r: SearchResult) {
    setCrawling(r.id);
    try {
      const res = await fetch("/api/crawl", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: r.url, make: makeId, model: r.model, maxPages: 12 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      const incoming: SearchResult[] = data.results || [];
      setResults((prev) => {
        const have = new Set(prev.map((p) => p.url));
        const fresh = incoming.filter((x) => !have.has(x.url));
        return [...prev, ...fresh].sort((a, b) => b.score - a.score);
      });
      setMeta((m) => ({ ...m, errors: [...(m.errors || []), ...(data.errors || []).map((e: string) => `deep-crawl: ${e}`)] }));
      alert(`Deep crawl of ${r.domain}: ${data.pagesFetched} pages fetched, ${data.documents} documents, ${data.pages} relevant pages found.`);
    } catch (e: any) {
      alert(`Deep crawl failed: ${e?.message || e}`);
    } finally {
      setCrawling(null);
    }
  }

  const savedUrls = useMemo(() => new Set(saved.map((s) => s.url)), [saved]);

  function toggleSave(r: SearchResult) {
    if (savedUrls.has(r.url)) {
      setSaved((s) => s.filter((x) => x.url !== r.url));
    } else {
      setSaved((s) => [
        ...s,
        {
          ...r,
          savedAt: new Date().toISOString(),
          reviewer: "",
          licence: r.isOfficial ? "public_open" : "unknown",
          year_from: "",
          year_to: "",
          engine_code: "",
          notes: "",
        },
      ]);
    }
  }
  function updateSaved(url: string, patch: Partial<SavedRow>) {
    setSaved((s) => s.map((x) => (x.url === url ? { ...x, ...patch } : x)));
  }

  function exportCsv() {
    // Column order follows Part G2 of the data collection plan (document/source register).
    const cols = [
      "source_id", "publisher", "document_title", "document_type", "source_url", "make", "model", "generation",
      "year_from", "year_to", "engine_code", "market", "version_publication_date", "retrieved_at",
      "licence_permission_status", "access_restrictions", "file_name", "page_count", "extraction_status",
      "OCR_required", "reviewer", "notes",
    ];
    const lines = [cols.join(",")];
    saved.forEach((s, i) => {
      const fileName = s.isPdf ? s.url.split("/").pop()?.split("?")[0] || "" : "";
      const row = [
        `SRC-${String(i + 1).padStart(4, "0")}`,
        s.domain,
        s.title,
        DOC_LABEL[s.docType] || s.docType,
        s.url,
        s.make,
        s.model,
        "",
        s.year_from,
        s.year_to,
        s.engine_code,
        s.isLocal ? "Pakistan" : s.isOfficial ? "global/other market (verify)" : "unknown",
        "",
        s.savedAt.slice(0, 10),
        s.licence,
        s.isOfficial ? "" : AGG.some((d) => s.domain.endsWith(d)) ? "third-party aggregator; verify rights" : "",
        fileName,
        "",
        "not_started",
        "",
        s.reviewer,
        s.notes,
      ];
      lines.push(row.map(csvEscape).join(","));
    });
    download(`source_register_${new Date().toISOString().slice(0, 10)}.csv`, lines.join("\n"), "text/csv");
  }
  function exportJson() {
    download(`source_register_${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(saved, null, 2), "application/json");
  }
  function importJson(file: File) {
    file.text().then((t) => {
      try {
        const rows: SavedRow[] = JSON.parse(t);
        setSaved((s) => {
          const have = new Set(s.map((x) => x.url));
          return [...s, ...rows.filter((r) => r?.url && !have.has(r.url))];
        });
      } catch {
        alert("Invalid JSON file.");
      }
    });
  }
  function download(name: string, content: string, type: string) {
    const blob = new Blob([content], { type });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const visible = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return results.filter((r) => {
      if (onlyOfficial && !r.isOfficial) return false;
      if (onlyPdf && !r.isPdf) return false;
      if (typeFilter !== "all" && r.docType !== typeFilter) return false;
      if (f && !`${r.title} ${r.snippet} ${r.url} ${r.model}`.toLowerCase().includes(f)) return false;
      return true;
    });
  }, [results, filter, onlyOfficial, onlyPdf, typeFilter]);

  const counts = useMemo(() => {
    const c = { official: 0, pdf: 0, byType: {} as Record<string, number> };
    for (const r of results) {
      if (r.isOfficial) c.official++;
      if (r.isPdf) c.pdf++;
      c.byType[r.docType] = (c.byType[r.docType] || 0) + 1;
    }
    return c;
  }, [results]);

  return (
    <div className="app">
      <aside className="sidebar">
        <h1>AutoCare PK · Document Finder</h1>
        <p className="muted small" style={{ marginTop: 0 }}>
          Searches the web and crawls official portals for manuals, parts catalogues and technical documents. Save hits to the shared source register (Part G2 format).
        </p>

        <div className="field">
          <label className="title">Manufacturer</label>
          <select value={makeId} onChange={(e) => pickMake(e.target.value)}>
            {cat?.makes.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label} · {m.localName} ({m.member})
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label className="title">Models</label>
          <div className="chips">
            {make?.models.map((m) => (
              <span key={m} className={"chip " + (models.includes(m) ? "on" : "")} onClick={() => setModels(toggle(models, m))}>
                {m}
              </span>
            ))}
            {models.filter((m) => !make?.models.includes(m)).map((m) => (
              <span key={m} className="chip on" onClick={() => setModels(toggle(models, m))}>
                {m} ×
              </span>
            ))}
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            <input
              type="text"
              placeholder="Add model / variant, e.g. Corolla 1.6 Altis"
              value={customModel}
              onChange={(e) => setCustomModel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && customModel.trim()) {
                  setModels([...models, customModel.trim()]);
                  setCustomModel("");
                }
              }}
            />
          </div>
        </div>

        <div className="field">
          <label className="title">Document types</label>
          <div className="chips">
            {cat?.docTypes.map((d) => (
              <span key={d.id} className={"chip " + (docTypes.includes(d.id) ? "on" : "")} onClick={() => setDocTypes(toggle(docTypes, d.id))}>
                {d.label}
                <span className="tag">{d.priority}</span>
              </span>
            ))}
          </div>
        </div>

        <div className="field">
          <label className="title">Extra keywords (optional)</label>
          <input type="text" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder='e.g. 2018 1KR-FE  or  "11th generation"' />
        </div>

        <div className="field">
          <label className="title">Search provider</label>
          <select value={provider} onChange={(e) => setProvider(e.target.value)}>
            <option value="auto">auto ({cat?.default || "…"})</option>
            {cat?.providers.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <label className="small muted" style={{ display: "block", marginTop: 8 }}>
            <input type="checkbox" checked={seedCrawl} onChange={(e) => setSeedCrawl(e.target.checked)} /> Also crawl official portal
            {make?.seedUrls?.length ? ` (${make.seedUrls.map((u) => new URL(u).hostname).join(", ")})` : " (no seed for this make)"}
          </label>
        </div>

        <button className="primary" disabled={loading || !models.length || !docTypes.length} onClick={runSearch}>
          {loading ? "Searching & crawling… (up to ~45 s)" : "Find documents"}
        </button>
        {error && <p className="err">{error}</p>}

        <p className="small muted" style={{ marginTop: 14 }}>
          Rules from the plan: only download through permitted access, record licence/permission for every source, never treat similar-looking parts as interchangeable.
        </p>
      </aside>

      <main className="main">
        <div className="tabs">
          <button className={tab === "results" ? "on" : ""} onClick={() => setTab("results")}>
            Results ({results.length})
          </button>
          <button className={tab === "saved" ? "on" : ""} onClick={() => setTab("saved")}>
            Source register ({saved.length})
          </button>
        </div>

        {tab === "results" && (
          <>
            {results.length > 0 && (
              <div className="stats">
                <span>provider: <b>{meta.provider}</b></span>
                <span>queries: <b>{meta.queriesRun}</b>{meta.queriesSkipped ? ` (+${meta.queriesSkipped} skipped, narrow your selection)` : ""}</span>
                <span>official: <b>{counts.official}</b></span>
                <span>PDF: <b>{counts.pdf}</b></span>
                {meta.crawls?.map((c) => (
                  <span key={c.seed}>crawl {new URL(c.seed).hostname}: <b>{c.found}</b> links / {c.pagesFetched} pages</span>
                ))}
              </div>
            )}
            <div className="toolbar">
              <input type="text" placeholder="Filter results…" value={filter} onChange={(e) => setFilter(e.target.value)} />
              <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                <option value="all">All types</option>
                {Object.entries(DOC_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}{counts.byType[k] ? ` (${counts.byType[k]})` : ""}
                  </option>
                ))}
              </select>
              <label className="small"><input type="checkbox" checked={onlyOfficial} onChange={(e) => setOnlyOfficial(e.target.checked)} /> official only</label>
              <label className="small"><input type="checkbox" checked={onlyPdf} onChange={(e) => setOnlyPdf(e.target.checked)} /> PDF only</label>
              <button className="sm ghost" onClick={() => visible.forEach((r) => !savedUrls.has(r.url) && toggleSave(r))} disabled={!visible.length}>
                Save all visible
              </button>
            </div>

            {!results.length && !loading && (
              <div className="empty">Pick a manufacturer, models and document types, then click <b>Find documents</b>.</div>
            )}
            {loading && <div className="empty">Running searches and crawling the official portal…</div>}

            {visible.length > 0 && (
              <table>
                <thead>
                  <tr>
                    <th style={{ width: 36 }}></th>
                    <th>Document</th>
                    <th style={{ width: 110 }}>Model</th>
                    <th style={{ width: 70 }}>Score</th>
                    <th style={{ width: 120 }}></th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <input type="checkbox" checked={savedUrls.has(r.url)} onChange={() => toggleSave(r)} title="Save to source register" />
                      </td>
                      <td className="title">
                        <a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a>
                        <div className="domain">{r.domain}</div>
                        <div style={{ marginTop: 4 }}>
                          <span className="badge type">{DOC_LABEL[r.docType]}</span>
                          {r.isOfficial && <span className="badge official">{r.isLocal ? "official · Pakistan" : "official · global OEM"}</span>}
                          {r.isPdf && <span className="badge pdf">PDF</span>}
                          {AGG.some((d) => r.domain.endsWith(d)) && <span className="badge agg">aggregator · check rights</span>}
                          {r.source === "crawl" && <span className="badge crawl">crawled</span>}
                        </div>
                        {r.snippet && <div className="snippet">{r.snippet}</div>}
                      </td>
                      <td>{r.model}</td>
                      <td className="score">{r.score}</td>
                      <td>
                        {!r.isPdf && (
                          <button className="sm" disabled={crawling === r.id} onClick={() => deepCrawl(r)} title="Fetch this page and its sub-pages to find PDFs / document links">
                            {crawling === r.id ? "crawling…" : "Deep crawl"}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {results.length > 0 && visible.length === 0 && <div className="empty">No results match the current filters.</div>}

            {!!meta.errors?.length && (
              <details className="errors" style={{ marginTop: 12 }}>
                <summary>{meta.errors.length} warning(s) during search/crawl</summary>
                <pre>{meta.errors.join("\n")}</pre>
              </details>
            )}
          </>
        )}

        {tab === "saved" && (
          <>
            <div className="notice">
              Saved items live in this browser. Export <b>JSON</b> to share with a teammate (they can import it), export <b>CSV</b> for the
              shared source register (Part G2 columns). Fill licence / years / engine before exporting.
            </div>
            <div className="toolbar">
              <button onClick={exportCsv} disabled={!saved.length}>Export CSV (source register)</button>
              <button onClick={exportJson} disabled={!saved.length}>Export JSON</button>
              <label className="small">
                Import JSON <input type="file" accept="application/json" onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])} />
              </label>
              <button className="ghost sm" onClick={() => confirm("Clear the whole saved list?") && setSaved([])} disabled={!saved.length}>
                Clear
              </button>
            </div>
            {!saved.length && <div className="empty">Nothing saved yet. Tick results to add them here.</div>}
            {saved.length > 0 && (
              <table>
                <thead>
                  <tr>
                    <th>Document</th>
                    <th style={{ width: 150 }}>Type</th>
                    <th style={{ width: 150 }}>Licence</th>
                    <th style={{ width: 170 }}>Years / engine</th>
                    <th style={{ width: 110 }}>Reviewer</th>
                    <th>Notes</th>
                    <th style={{ width: 40 }}></th>
                  </tr>
                </thead>
                <tbody>
                  {saved.map((s) => (
                    <tr key={s.url}>
                      <td className="title">
                        <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a>
                        <div className="domain">{s.make} {s.model} · {s.domain} {s.isOfficial && <span className="badge official">official</span>} {s.isPdf && <span className="badge pdf">PDF</span>}</div>
                      </td>
                      <td>
                        <select value={s.docType} onChange={(e) => updateSaved(s.url, { docType: e.target.value as any })}>
                          {Object.entries(DOC_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                      </td>
                      <td>
                        <select value={s.licence} onChange={(e) => updateSaved(s.url, { licence: e.target.value as any })}>
                          <option value="public_open">public_open</option>
                          <option value="permission_granted">permission_granted</option>
                          <option value="restricted">restricted</option>
                          <option value="unknown">unknown</option>
                        </select>
                      </td>
                      <td>
                        <div className="row">
                          <input type="text" placeholder="from" value={s.year_from} style={{ width: 52 }} onChange={(e) => updateSaved(s.url, { year_from: e.target.value })} />
                          <input type="text" placeholder="to" value={s.year_to} style={{ width: 52 }} onChange={(e) => updateSaved(s.url, { year_to: e.target.value })} />
                        </div>
                        <input type="text" placeholder="engine code" value={s.engine_code} style={{ marginTop: 4 }} onChange={(e) => updateSaved(s.url, { engine_code: e.target.value })} />
                      </td>
                      <td><input type="text" value={s.reviewer} placeholder="name" onChange={(e) => updateSaved(s.url, { reviewer: e.target.value })} /></td>
                      <td><textarea className="notes" value={s.notes} onChange={(e) => updateSaved(s.url, { notes: e.target.value })} /></td>
                      <td><button className="sm ghost" onClick={() => setSaved((x) => x.filter((y) => y.url !== s.url))}>✕</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
      </main>
    </div>
  );
}
