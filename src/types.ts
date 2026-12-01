export type WindowId = "five_hour" | "seven_day" | "seven_day_opus" | "seven_day_sonnet"

export interface UsageWindow {
  id: WindowId
  label: string
  /** Percent of the window already used, clamped to 0–100. */
  utilization: number
  resetsAt: Date | null
}

export interface UsageSnapshot {
  windows: UsageWindow[]
}

export type FailureKind = "missing" | "invalid" | "expired" | "network" | "unauthorized" | "rate_limited" | "http" | "parse"

export interface Failure {
  ok: false
  kind: FailureKind
  message: string
  /** Server-requested wait (`Retry-After`), when it sent one. */
  retryAfterMs?: number
}

export type FetchResult = { ok: true; snapshot: UsageSnapshot } | Failure

export type TokenResult = { ok: true; token: string; expiresAt: Date | null } | Failure

/** What the UI renders: the last good snapshot plus the most recent problem, if any. */
export interface UsageState {
  snapshot: UsageSnapshot | null
  fetchedAt: Date | null
  error: { kind: FailureKind; message: string; retryAt: Date | null } | null
}
