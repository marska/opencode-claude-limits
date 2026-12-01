import type { UsageSnapshot, UsageWindow, WindowId } from "./types"

const WINDOWS: ReadonlyArray<readonly [WindowId, string]> = [
  ["five_hour", "5h"],
  ["seven_day", "Week"],
  ["seven_day_opus", "Opus"],
  ["seven_day_sonnet", "Sonnet"],
]

type Obj = Record<string, unknown>

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v)
const clamp = (n: number): number => Math.min(100, Math.max(0, n))

function parseDate(v: unknown): Date | null {
  if (typeof v !== "string" || v === "") return null
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Reads the `/api/oauth/usage` body. Unknown fields are ignored; missing or null windows are skipped. */
export function parseUsageResponse(raw: unknown): UsageSnapshot {
  if (!isObj(raw)) throw new Error("usage response is not a JSON object")
  const windows: UsageWindow[] = []
  for (const [id, label] of WINDOWS) {
    const w = raw[id]
    if (!isObj(w)) continue
    const utilization = w.utilization
    if (typeof utilization !== "number" || !Number.isFinite(utilization)) continue
    windows.push({ id, label, utilization: clamp(utilization), resetsAt: parseDate(w.resets_at) })
  }
  return { windows }
}
