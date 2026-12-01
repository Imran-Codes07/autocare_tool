export type DocTypeId =
  | "owner_manual"
  | "service_manual"
  | "maintenance_schedule"
  | "parts_catalogue"
  | "wiring_diagram"
  | "tsb_recall"
  | "brochure_spec"
  | "dtc_reference";

export interface DocType {
  id: DocTypeId;
  label: string;
  priority: "Very high" | "High" | "Medium";
  /** search phrases appended to "<make> <model>" */
  queries: string[];
  /** regex fragments used to classify a result */
  patterns: string[];
}

export interface Make {
  id: string;
  label: string;
  /** local assembler / importer name from the plan */
  localName: string;
  member: string;
  models: string[];
  /** hostnames treated as "official" for this make (local + global OEM) */
  officialDomains: string[];
  /** pages the crawler starts from */
  seedUrls: string[];
}

export interface SearchResult {
  id: string;
  title: string;
  url: string;
  snippet: string;
  domain: string;
  isPdf: boolean;
  isOfficial: boolean;
  /** hosted by the Pakistan assembler/importer (first officialDomains entry) or a .pk domain */
  isLocal: boolean;
  docType: DocTypeId | "other";
  score: number;
  make: string;
  model: string;
  source: "search" | "crawl";
  query?: string;
}

export interface SearchRequest {
  make: string;
  models: string[];
  docTypes: DocTypeId[];
  extra?: string;
  provider?: "auto" | "brave" | "tavily" | "serper" | "ddg";
  includeSeedCrawl?: boolean;
}

export interface CrawlRequest {
  url: string;
  make?: string;
  model?: string;
  maxPages?: number;
}
