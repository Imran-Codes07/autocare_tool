import type { DocType, Make } from "./types";

/**
 * Catalog derived from the AutoCare PK data-collection plan (Part A2 / A6 / Part C).
 * Edit freely: adding a make or model here is all that is needed, no code changes.
 */

export const DOC_TYPES: DocType[] = [
  {
    id: "owner_manual",
    label: "Owner's manual",
    priority: "High",
    queries: ["owner's manual pdf", "owner manual Pakistan"],
    patterns: ["owner'?s? manual", "owners? handbook", "user manual", "owner guide"],
  },
  {
    id: "service_manual",
    label: "Workshop / service manual",
    priority: "Very high",
    queries: ["service manual pdf", "workshop manual", "repair manual"],
    patterns: ["service manual", "workshop manual", "repair manual", "shop manual", "service repair"],
  },
  {
    id: "maintenance_schedule",
    label: "Maintenance schedule",
    priority: "High",
    queries: ["maintenance schedule", "periodic maintenance chart Pakistan"],
    patterns: ["maintenance schedule", "periodic maintenance", "maintenance chart", "maintenance guide", "service interval", "pms chart", "service schedule", "service booklet"],
  },
  {
    id: "parts_catalogue",
    label: "Parts catalogue / EPC",
    priority: "Very high",
    queries: ["parts catalogue pdf", "EPC parts catalog", "genuine parts price list Pakistan"],
    patterns: ["parts? catalog", "\\bepc\\b", "parts? list", "spare parts", "part numbers?", "genuine parts"],
  },
  {
    id: "wiring_diagram",
    label: "Wiring diagrams",
    priority: "High",
    queries: ["wiring diagram pdf", "electrical wiring diagram ECU connector"],
    patterns: ["wiring", "electrical diagram", "pinout", "circuit diagram"],
  },
  {
    id: "tsb_recall",
    label: "TSBs / recalls",
    priority: "High",
    queries: ["technical service bulletin", "recall"],
    patterns: ["\\btsb", "service bulletin", "recall", "campaign"],
  },
  {
    id: "brochure_spec",
    label: "Brochure / spec sheet",
    priority: "Medium",
    queries: ["brochure pdf Pakistan", "specifications engine transmission"],
    patterns: ["brochure", "broucher", "brocher", "specs? ?sheet", "specifications?", "price list", "catalogue"],
  },
  {
    id: "dtc_reference",
    label: "DTC references",
    priority: "High",
    queries: ["OBD DTC codes list", "diagnostic trouble codes manufacturer specific"],
    patterns: ["\\bdtc", "trouble codes?", "\\bp0\\d{3}", "\\bp1\\d{3}", "obd-?ii? codes?", "fault codes?"],
  },
];

export const MAKES: Make[] = [
  {
    id: "suzuki",
    label: "Suzuki",
    localName: "Pak Suzuki Motor Co.",
    member: "Taha",
    models: ["Alto", "Cultus", "Wagon R", "Mehran", "Swift", "Bolan", "Ravi", "Every"],
    officialDomains: ["suzukipakistan.com", "globalsuzuki.com", "suzuki.co.jp", "marutisuzuki.com"],
    seedUrls: ["https://suzukipakistan.com/", "https://suzukipakistan.com/automobile"],
  },
  {
    id: "toyota",
    label: "Toyota",
    localName: "Indus Motor Company (Toyota Indus)",
    member: "Imran",
    models: ["Corolla", "Yaris", "Fortuner", "Hilux", "Corolla Cross", "Camry", "Prius"],
    officialDomains: ["toyota-indus.com", "toyota.com", "toyota-tech.eu", "toyota.jp", "toyota-global.com"],
    seedUrls: ["https://toyota-indus.com/?p=27206", "https://toyota-indus.com/"],
  },
  {
    id: "hyundai",
    label: "Hyundai",
    localName: "Hyundai Nishat Motor",
    member: "Inshal",
    models: ["Tucson", "Elantra", "Sonata", "Santa Fe", "Porter H-100", "Staria"],
    officialDomains: ["hyundai-nishat.com", "hyundai.com", "ownersmanual.hyundai.com", "service.hyundai-motor.com"],
    seedUrls: ["https://hyundai-nishat.com/owners-manual/", "https://hyundai-nishat.com/"],
  },
  {
    id: "changan",
    label: "Changan",
    localName: "Master Changan Motors",
    member: "Asim",
    models: ["Alsvin", "Oshan X7", "Karvaan", "M9"],
    officialDomains: ["changan.com.pk", "changaninternational.com", "changan.com"],
    seedUrls: ["https://changan.com.pk/", "https://www.changaninternational.com/"],
  },
  {
    id: "mitsubishi",
    label: "Mitsubishi (optional track)",
    localName: "Mitsubishi Motors Pakistan",
    member: "unassigned",
    models: ["Lancer", "Pajero", "L200", "Outlander"],
    officialDomains: ["mitsubishi-motors.com", "mitsubishi-motors.com.pk"],
    seedUrls: [],
  },
];

/** domains that are usually aggregators / unofficial but still useful; flagged in UI, never marked official */
export const AGGREGATOR_DOMAINS = [
  "manualslib.com",
  "manuals.plus",
  "manualmachine.com",
  "scribd.com",
  "pakwheels.com",
  "carmanualsonline.info",
  "emanualonline.com",
  "autodoc.co.uk",
];

/** domains that are typically paywalled / low-value junk; de-prioritised */
export const LOW_VALUE_DOMAINS = [
  "everybodystreet.com",
  "crm.avenza.com",
  "ahecdata.utah.edu",
  "topperlearning.motion.ac.in",
  "cfstack.com",
];

export const DEFAULT_SEED_KEYWORDS = [
  "manual",
  "owner",
  "service",
  "maintenance",
  "brochure",
  "download",
  "pdf",
  "parts",
  "after-sales",
  "aftersales",
  "warranty",
];
