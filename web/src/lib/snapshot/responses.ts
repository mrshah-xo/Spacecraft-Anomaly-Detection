/**
 * Copy shown when a write action is not possible on a snapshot deployment.
 * Plain, specific, no marketing: the visitor can do this locally instead.
 */
export const SNAPSHOT_QUEUE_MESSAGE =
  "LSTM training needs the full pipeline environment (Python and the dataset on disk). This deployment serves precomputed results from the real NASA dataset — clone the repository and run it locally to queue new runs."

export const SNAPSHOT_NARRATE_MESSAGE =
  "LLM mission-log notes need the full pipeline environment. This deployment serves the deterministic alert summaries baked from the real run artifacts."
