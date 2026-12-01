export interface Options {
  refreshIntervalMs: number
  /** Show the per-model weekly windows (Opus, Sonnet) when the plan has them. */
  models: boolean
  credentialsPath: string | undefined
}

const MIN_INTERVAL_S = 60

/** Reads `plugins[].options` leniently: anything malformed falls back to the default. */
export function parseOptions(raw: unknown): Options {
  const o = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {}
  const seconds = typeof o.refreshIntervalSeconds === "number" && Number.isFinite(o.refreshIntervalSeconds) ? o.refreshIntervalSeconds : 300
  return {
    refreshIntervalMs: Math.max(MIN_INTERVAL_S, seconds) * 1000,
    models: o.models !== false,
    credentialsPath: typeof o.credentialsPath === "string" && o.credentialsPath.trim() ? o.credentialsPath.trim() : undefined,
  }
}
