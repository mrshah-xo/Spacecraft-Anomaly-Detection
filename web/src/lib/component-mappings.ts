/**
 * Component mapping registry (SYSTEM-ARCHITECTURE-DOC section 7).
 *
 * The registry is intentionally separate from the 3D asset and from the UI.
 * The packaged SMAP/MSL anomaly dataset ships anonymized channel IDs. It does
 * not, by itself, establish which wheel, motor, camera, battery, or physical
 * subsystem a channel represents. A mapping may only enter this registry with
 * status "verified" after an authoritative engineering source or validated
 * project evidence is recorded in `evidence` and reviewed in `reviewedAt`.
 *
 * Until such evidence exists, the registry stays empty of verified entries and
 * the UI must show the explicit "Component mapping not verified" state. The 3D
 * viewer must never highlight a physical part based on a guessed mapping.
 */

export type MappingStatus = "verified" | "unverified" | "rejected";

export interface ComponentMapping {
  /** Stable registry id, e.g. "cand-msl-001". */
  id: string;
  /** Mission the channel belongs to. SMAP is a satellite; MSL is the rover. */
  spacecraft: "SMAP" | "MSL";
  /** Channel ID or channel-ID pattern from the dataset (never a guessed part name). */
  channelPattern: string;
  /** Physical component name, null until verified. */
  component: string | null;
  /** Physical subsystem, null until verified. */
  subsystem: string | null;
  status: MappingStatus;
  /** Authoritative source or validated evidence; required for "verified". */
  evidence: string | null;
  /** ISO date of the last evidence review, null when never reviewed. */
  reviewedAt: string | null;
  /** Free-text reviewer note kept short and factual. */
  note: string;
}

export const MAPPING_REGISTRY_NOTE =
  "The SMAP/MSL anomaly dataset ships anonymized channel IDs (for example " +
  "T-1, P-15, M-7). Nothing in the dataset, the Kaggle package, or the source " +
  "guide maps a channel to a physical part of either spacecraft. Verified " +
  "mappings therefore number zero, and the 3D explorer shows the rover in " +
  "context without highlighting any component. Channel-level evidence stays " +
  "available in the Channels and Alerts views.";

export const MAPPING_REGISTRY_META = {
  /** Last time a human reviewed the registry (even to confirm emptiness). */
  lastReviewedAt: "2026-12-02",
  /** Source of the channel-ID anonymization claim. */
  evidenceBasis: "Dataset audit: docs/DATASET-AUDIT.md (channel IDs are anonymized; no subsystem metadata in the Kaggle package).",
} as const;

/**
 * No verified mappings exist. Candidate rows would need evidence references;
 * adding an unverified guess here is forbidden by the non-goals
 * (SYSTEM-ARCHITECTURE-DOC section 2: do not invent mappings).
 */
export const COMPONENT_MAPPINGS: ComponentMapping[] = [];

export function summarizeRegistry() {
  return {
    note: MAPPING_REGISTRY_NOTE,
    meta: MAPPING_REGISTRY_META,
    mappings: COMPONENT_MAPPINGS,
    counts: {
      verified: COMPONENT_MAPPINGS.filter((m) => m.status === "verified").length,
      unverified: COMPONENT_MAPPINGS.filter((m) => m.status === "unverified").length,
      total: COMPONENT_MAPPINGS.length,
    },
  };
}
